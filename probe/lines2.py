# Zeilenmessung, Version 2: Bänder aus dem linken Spaltenteil, Buchstaben je nach Block
import numpy as np, cv2, json, sys
from lines import ink_mask
def measure(img, prof_x=(520,1500), yr=(600,4150), xr_fn=lambda y:(480,3300), minh=14, small_frac=0.7):
    m,n=ink_mask(img)
    prof=m[yr[0]:yr[1],prof_x[0]:prof_x[1]].sum(1).astype(float)
    prof=np.convolve(prof,np.ones(5)/5,'same')
    on=prof>0.10*np.percentile(prof,95)
    bands=[];s=None
    for y,o in enumerate(on):
        if o and s is None: s=y
        if (not o) and s is not None:
            if y-s>16: bands.append((s+yr[0],y+yr[0]))
            s=None
    res=[]
    for (a,b) in bands:
        xr=xr_fn((a+b)/2); pad=14
        band=m[a-pad:b+pad,xr[0]:xr[1]]
        nc,lab,st,cen=cv2.connectedComponentsWithStats(band,connectivity=8)
        comps=[(st[i,0]+xr[0],st[i,1]+a-pad,st[i,2],st[i,3]) for i in range(1,nc) if st[i,4]>25 and st[i,3]>minh and st[i,3]<140 and st[i,2]<200]
        if len(comps)<5: continue
        comps.sort()
        xs=np.array([c[0]+c[2]/2 for c in comps]); bot=np.array([c[1]+c[3] for c in comps],float); top=np.array([c[1] for c in comps],float)
        hh=np.array([c[3] for c in comps],float)
        med=np.median(bot); sel=np.abs(bot-med)<6
        for _ in range(5):
            deg=2 if (sel.sum()>14 and np.ptp(xs[sel])>900) else 1
            p=np.polyfit(xs[sel],bot[sel],deg); r=bot-np.polyval(p,xs); sel=np.abs(r)<3.0
        xh=np.median(hh[sel])
        big=[c for c in comps if c[3]>=small_frac*xh]
        res.append(dict(band=[int(a),int(b)],poly=[float(v) for v in p],x0=float(big[0][0]),x1=float(big[-1][0]+big[-1][2]),
                        xh=float(xh),n=int(sel.sum()),rms=float(np.sqrt(np.mean(r[sel]**2))),
                        pts=[[float(x),float(y)] for x,y,s in zip(xs,bot,sel) if s]))
    return res
def report(res,uref=1200):
    prev=None
    for i,l in enumerate(res):
        y=np.polyval(l['poly'],uref)
        ya,yb,yc=np.polyval(l['poly'],[l['x0'],(l['x0']+l['x1'])/2,l['x1']])
        print(f"{i:2d} y={y:7.1f} dy={(y-prev) if prev else 0:6.1f} x0={l['x0']:6.0f} x1={l['x1']:6.0f} xh={l['xh']:4.0f} n={l['n']:3d} rms={l['rms']:.2f} Ende-Anfang={yc-ya:5.1f} Bauch={yb-(ya+yc)/2:5.2f}")
        prev=y
if __name__=='__main__':
    img=cv2.imread(sys.argv[1])
    res=measure(img, xr_fn=lambda y:(480,3300) if y<2960 else (480,2325))
    json.dump(res,open(sys.argv[2],'w')); report(res)
