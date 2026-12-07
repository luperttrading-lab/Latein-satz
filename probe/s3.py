# Stufe 3: örtliche Feinkorrektur der Grundlinien (Kernglättung der gemessenen Restabweichung), wieder eine einzige Abtastung
import numpy as np, cv2, json, sys
src_lines, map_in, map_out, img_out = sys.argv[1:5]
L=json.load(open(src_lines))
blocks=[[0],[1,2,3],list(range(4,22)),list(range(22,28)),[28,29],[30]]
lvl=np.array([np.median([p[1]-np.polyval(l['poly'],p[0]) for p in l['pts']])+np.polyval(l['poly'],np.mean([p[0] for p in l['pts']])) for l in L])
T=lvl.copy()
for b in blocks:
    if len(b)>=3:
        k=np.arange(len(b)); p=np.polyfit(k,lvl[b],1); r=lvl[b]-np.polyval(p,k); s=np.abs(r)<1.5
        p=np.polyfit(k[s],lvl[b][s],1); T[b]=np.polyval(p,k)
        print("Block %d-%d: Zeilenabstand %.2f px, größte Abweichung einer Zeile %.2f px"%(b[0],b[-1],p[0],np.abs(lvl[b]-T[b]).max()))
px=[];py=[];pr=[]
for j,l in enumerate(L):
    if j==30: continue
    P=np.array(l['pts'])
    px+=list(P[:,0]); py+=[T[j]]*len(P); pr+=list(P[:,1]-T[j])
px=np.array(px);py=np.array(py);pr=np.array(pr)
print("Restabweichung vor Feinkorrektur: rms %.2f px, max %.2f px"%(np.sqrt(np.mean(pr**2)),np.abs(pr).max()))
d=np.load(map_in); fx=d['fx']; fy=d['fy']; H,W=fx.shape
step=16
gx,gy=np.meshgrid(np.arange(0,W+step,step,dtype=np.float64),np.arange(0,H+step,step,dtype=np.float64))
num=np.zeros_like(gx); den=np.zeros_like(gx)
for sx,sy,wt in ((160,100,1.0),(900,500,0.003)):
    for a,b,r in zip(px,py,pr):
        w=wt*np.exp(-0.5*(((gx-a)/sx)**2+((gy-b)/sy)**2)); num+=w*r; den+=w
D=(num/np.maximum(den,1e-12)).astype(np.float32)
D=cv2.resize(D,(gx.shape[1]*step,gx.shape[0]*step),interpolation=cv2.INTER_CUBIC)[:H,:W]
X,Y=np.meshgrid(np.arange(W,dtype=np.float32),np.arange(H,dtype=np.float32))
Yn=Y+D
nfx=cv2.remap(fx,X,Yn,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
nfy=cv2.remap(fy,X,Yn,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
np.savez(map_out,fx=nfx,fy=nfy)
img=cv2.imread('../dw/seite.jpg')
out=cv2.remap(img,nfx,nfy,cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_CONSTANT,borderValue=(0,255,0))
cv2.imwrite(img_out,out)
