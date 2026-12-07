# Unabhängige Maßprobe: Breite/Höhe des Wortteils "templ" an allen Fundstellen (2D-Skalensuche)
import numpy as np, cv2, sys
def find(img, tpl_box, sx=np.arange(0.80,1.2001,0.01), sy=np.arange(0.80,1.2001,0.02), thr=0.72):
    g=cv2.cvtColor(img,cv2.COLOR_BGR2GRAY).astype(np.float32)
    bg=cv2.GaussianBlur(cv2.morphologyEx(g,cv2.MORPH_CLOSE,np.ones((41,41),np.uint8)),(0,0),15)
    n=np.clip(g/np.maximum(bg,1),0,1.1).astype(np.float32)
    x,y,w,h=tpl_box; tpl=n[y:y+h,x:x+w]
    # grobe Fundstellen bei Maßstab 1 und zwei Nachbarn
    cand=[]
    for s in (0.9,1.0,1.1):
        t=cv2.resize(tpl,None,fx=s,fy=s,interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC)
        r=cv2.matchTemplate(n,t,cv2.TM_CCOEFF_NORMED)
        ys,xs=np.where(r>thr-0.12)
        for yy,xx in zip(ys,xs): cand.append((r[yy,xx],xx+t.shape[1]/2,yy+t.shape[0]/2))
    cand.sort(reverse=True); pts=[]
    for c,cx,cy in cand:
        if all(abs(cx-p[0])>w*0.6 or abs(cy-p[1])>h*0.6 for p in pts): pts.append((cx,cy))
    out=[]
    for cx,cy in pts:
        x0=int(cx-w*0.9); y0=int(cy-h*0.9); roi=n[max(y0,0):int(cy+h*0.9),max(x0,0):int(cx+w*0.9)]
        best=(-1,)
        for a in sx:
            for b in sy:
                t=cv2.resize(tpl,None,fx=a,fy=b,interpolation=cv2.INTER_LINEAR)
                if t.shape[0]>=roi.shape[0] or t.shape[1]>=roi.shape[1]: continue
                r=cv2.matchTemplate(roi,t,cv2.TM_CCOEFF_NORMED); v=r.max()
                if v>best[0]: best=(v,a,b)
        if best[0]>thr: out.append((cx,cy,best[1],best[2],best[0]))
    return sorted(out,key=lambda p:p[1])
if __name__=='__main__':
    img=cv2.imread(sys.argv[1]); box=tuple(int(v) for v in sys.argv[2:6])
    for cx,cy,a,b,v in find(img,box): print(f"x={cx:6.0f} y={cy:6.0f} Breite={a:.3f} Höhe={b:.3f} corr={v:.2f}")
