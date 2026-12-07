# Textzeilen im entzerrten Bild messen: Grundlinie (als Funktion von x), linker Anfang, x-Höhe
import numpy as np, cv2, json, sys
def ink_mask(img):
    g=cv2.cvtColor(img,cv2.COLOR_BGR2GRAY).astype(np.float32)
    bg=cv2.morphologyEx(g,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(41,41)))
    bg=cv2.GaussianBlur(bg,(0,0),15)
    n=g/np.maximum(bg,1)
    return (n<0.72).astype(np.uint8), n
def measure(img, xr, yr, dbg=None):
    m,n=ink_mask(img)
    sub=m[yr[0]:yr[1],xr[0]:xr[1]]
    prof=sub.sum(1).astype(float)
    prof=np.convolve(prof,np.ones(5)/5,'same')
    thr=0.12*np.percentile(prof,95)
    on=prof>thr
    bands=[];s=None
    for y,o in enumerate(on):
        if o and s is None: s=y
        if not o and s is not None:
            if y-s>12: bands.append((s+yr[0],y+yr[0]))
            s=None
    res=[]
    for (a,b) in bands:
        pad=14
        band=m[a-pad:b+pad,xr[0]:xr[1]]
        nc,lab,st,cen=cv2.connectedComponentsWithStats(band,connectivity=8)
        comps=[(st[i,0]+xr[0],st[i,1]+a-pad,st[i,2],st[i,3]) for i in range(1,nc) if st[i,4]>25 and st[i,3]>14]
        if len(comps)<4: continue
        comps.sort()
        xs=np.array([c[0]+c[2]/2 for c in comps]); bot=np.array([c[1]+c[3] for c in comps],float); top=np.array([c[1] for c in comps],float)
        # robuste Grundlinie: Modus der Unterkanten, dann Polynom 2. Grades auf die Punkte nahe am Modus
        med=np.median(bot); sel=np.abs(bot-med)<5
        for _ in range(4):
            deg=2 if sel.sum()>12 else 1
            p=np.polyfit(xs[sel],bot[sel],deg); r=bot-np.polyval(p,xs); sel=np.abs(r)<3.0
        # x-Höhe: Modus der Oberkanten relativ zur Grundlinie
        hgt=np.polyval(p,xs)-top
        hist,edges=np.histogram(hgt,bins=np.arange(10,90,2)); xh=edges[np.argmax(hist)]+1
        res.append(dict(band=[int(a),int(b)],poly=[float(v) for v in p],deg=int(deg),x0=float(comps[0][0]),x1=float(comps[-1][0]+comps[-1][2]),
                        ymid=float(np.polyval(p,(comps[0][0]+comps[-1][0])/2)),xh=float(xh),n=int(sel.sum()),
                        rms=float(np.sqrt(np.mean(r[sel]**2))),comps=[[float(c[0]),float(c[1]),float(c[2]),float(c[3])] for c in comps]))
    return res
if __name__=='__main__':
    img=cv2.imread(sys.argv[1]); xr=(int(sys.argv[2]),int(sys.argv[3])); yr=(int(sys.argv[4]),int(sys.argv[5]))
    res=measure(img,xr,yr)
    json.dump(res,open(sys.argv[6],'w'))
    vis=img.copy()
    prev=None
    for i,l in enumerate(res):
        xs=np.arange(l['x0'],l['x1'],8); ys=np.polyval(l['poly'],xs)
        for x,y in zip(xs,ys): cv2.circle(vis,(int(x),int(round(y))),1,(0,0,255),-1)
        sag=float(np.polyval(l['poly'],[l['x0'],(l['x0']+l['x1'])/2,l['x1']]) @ np.array([-.5,1,-.5]))
        slope=(np.polyval(l['poly'],l['x1'])-np.polyval(l['poly'],l['x0']))/(l['x1']-l['x0'])*1000
        print(f"{i:2d} y={l['ymid']:7.1f} dy={(l['ymid']-prev) if prev else 0:6.1f} x0={l['x0']:6.0f} x1={l['x1']:6.0f} xh={l['xh']:4.0f} n={l['n']:3d} rms={l['rms']:.2f} Neigung={slope:6.2f}px/1000 Bauch={sag:5.2f}")
        prev=l['ymid']
    cv2.imwrite(sys.argv[6].replace('.json','_vis.jpg'),vis)
