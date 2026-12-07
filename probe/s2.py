# Stufe 2: Kippung (Möbius in v), linker Rand senkrecht, Grundlinien exakt waagerecht; eine einzige Abtastung des Originals
import numpy as np, cv2, json, sys
L=json.load(open('dw/lines1.json')); UREF=1200.0
blocks=[[0],[1,2,3],list(range(4,22)),list(range(22,28)),[28,29],[30]]
vref=np.array([np.polyval(l['poly'],UREF) for l in L])
# 1) Möbius aus dem lateinischen Block: i = (A v + B)/(1 + h v)
lat=blocks[2]; i=np.arange(len(lat),dtype=float); v=vref[lat]/1000
M=np.stack([v,np.ones_like(v),-i*v],1); A,B,h=np.linalg.lstsq(M,i,rcond=None)[0]
fit=(A*v+B)/(1+h*v); print("Möbius: h=%.4f je 1000px, Restfehler Zeilenindex rms=%.4f (=%.2f px)"%(h,np.sqrt(np.mean((fit-i)**2)),np.sqrt(np.mean((fit-i)**2))*97))
# Maßstab: Y in Pixel, so dass Zeilenabstand = Abstand in Blockmitte
vm=v.mean(); lead=1000*(1+h*vm)**2/(A-B*h)       # dv/di in der Mitte
Yof=lambda vv: lead*(A*vv/1000+B)/(1+h*vv/1000)   # Ziel-Y (px) aus gemessenem v (px)
vof=lambda Y: 1000*(Y/lead-B)/(A-h*Y/lead)        # Umkehrung
# 2) Ziel-Y je Zeile: Möbiuswert, innerhalb jedes Blocks auf exakt gleichen Abstand gezogen
Yt=Yof(vref).copy()
for b in blocks:
    if len(b)>=3:
        k=np.arange(len(b)); p=np.polyfit(k,Yt[b],1); print("Block",b[0],"-",b[-1],"Zeilenabstand %.2f, Abweichung vor Glättung max %.2f px"%(p[0],np.abs(Yt[b]-np.polyval(p,k)).max())); Yt[b]=np.polyval(p,k)
# 3) linker Rand: u_L(v) robust linear (nur Fließtextzeilen)
idx=[j for j in range(1,28)]
uu=np.array([L[j]['x0'] for j in idx]); vv=vref[idx]; sel=np.ones(len(idx),bool)
# deutsche Blöcke haben einen anderen Einzug -> eigener Versatz je Block, gemeinsame Steigung
grp=np.array([0 if j<4 else (1 if j<22 else 2) for j in idx])
for _ in range(6):
    Mx=np.stack([vv/(1) , grp==0, grp==1, grp==2],1).astype(float)
    # Rand ist nach Entkippung senkrecht: u_L(v) = a_g*(1+h v) + c  -> Ansatz u = c + a_g*(1+h v/1000)
    Mx=np.stack([np.ones_like(vv),(grp==0)*(1+h*vv/1000),(grp==1)*(1+h*vv/1000),(grp==2)*(1+h*vv/1000)],1)
    co=np.linalg.lstsq(Mx[sel],uu[sel],rcond=None)[0]; r=uu-Mx@co; sel=np.abs(r)<6
print("linker Rand: c=%.1f, Einzüge=%s, benutzt %d/%d, rms=%.2f px"%(co[0],np.round(co[1:],1),sel.sum(),len(sel),np.sqrt(np.mean(r[sel]**2))))
c0=co[0]   # Fluchtachse: u = c0 bleibt senkrecht
# 4) Feinkorrektur: v = vof(Y) + P(u,Y) aus allen Grundlinienpunkten
pu=[];pY=[];pv=[];w=[]
for j,l in enumerate(L):
    if j==30: continue
    for (x,y) in l['pts']:
        pu.append(x);pY.append(Yt[j]);pv.append(y)
pu=np.array(pu);pY=np.array(pY);pv=np.array(pv)
un=lambda u:(u-1900)/1400; Yn=lambda Y:(Y-Yt[4:22].mean())/1500
def basis(u,Y):
    a=un(u);b=Yn(Y); return np.stack([a**p*b**q for p in range(4) for q in range(5) if p+q<=5],-1)
res=pv-vof(pY); selp=np.ones(len(pu),bool)
for _ in range(4):
    cf=np.linalg.lstsq(basis(pu,pY)[selp],res[selp],rcond=None)[0]; rr=res-basis(pu,pY)@cf; selp=np.abs(rr)<4
print("Feinkorrektur: %d Punkte, Rest rms=%.2f px, max=%.2f px (bei 2x-Maßstab)"%(selp.sum(),np.sqrt(np.mean(rr[selp]**2)),np.abs(rr[selp]).max()))
np.savez('dw/s2model.npz',A=A,B=B,h=h,lead=lead,c0=c0,cf=cf,Yt=Yt)
# 5) Zielraster -> (u,v) -> Original
d=np.load('dw/map1b.npz'); mx=d['mx']; my=d['my']; H1,W1=mx.shape
Ytop=Yof(0.0)+10; Ybot=Yof(H1-1.0)-10
gm=(1+h*vm)   # waagerechter Maßstab = 1 in Blockmitte
Xl=(0-c0)/(1+h*np.array([0,H1-1])/1000)*gm; Xr=(W1-1-c0)/(1+h*np.array([0,H1-1])/1000)*gm
X0=Xl.min(); X1=Xr.max()
Wo=int(X1-X0); Ho=int(Ybot-Ytop)
X,Y=np.meshgrid(np.arange(Wo,dtype=np.float64)+X0,np.arange(Ho,dtype=np.float64)+Ytop)
v0=vof(Y); u=c0+X*(1+h*v0/1000)/gm
# Feinkorrektur außerhalb des vermessenen Bereichs festhalten (kein Ausschwingen des Polynoms)
uc=np.clip(u,pu.min(),pu.max()); Yc=np.clip(Y,pY.min(),pY.max())
v=v0+basis(uc,Yc)@cf
u=u.astype(np.float32); v=v.astype(np.float32)
fx=cv2.remap(mx,u,v,cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT,borderValue=-1e4)
fy=cv2.remap(my,u,v,cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT,borderValue=-1e4)
np.savez('dw/map2.npz',fx=fx,fy=fy)
img=cv2.imread('dw/seite.jpg')
out=cv2.remap(img,fx,fy,cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_CONSTANT,borderValue=(0,255,0))
cv2.imwrite('dw/s2.png',out); print(out.shape)
cv2.imwrite('dw/s2_small.jpg',cv2.resize(out,None,fx=0.3,fy=0.3,interpolation=cv2.INTER_AREA))
