# Stufe 5: Zuschnitt, gleichmäßige Ausleuchtung (Papierfläche schätzen und herausteilen), Weißabgleich, Tonwerte
import numpy as np, cv2, sys
img=cv2.imread('../dw/s4.png'); d=np.load('../dw/map4.npz'); fx=d['fx']; fy=d['fy']
valid=((fx>=0)&(fx<=1511)&(fy>=0)&(fy<=2015))
x0,x1,y0,y1=[int(v) for v in sys.argv[1:5]]
img=img[y0:y1,x0:x1].astype(np.float32); valid=valid[y0:y1,x0:x1].copy()
bx0,bx1,by0=[int(v) for v in sys.argv[5:8]]
blank=np.zeros(valid.shape,bool); blank[by0-y0:,bx0-x0:bx1-x0]=True; np.save('../dw/blank.npy',blank)
valid_fit=valid&~blank
H,W=img.shape[:2]; S=4
sm=cv2.resize(img,(W//S,H//S),interpolation=cv2.INTER_AREA); vs=cv2.resize(valid_fit.astype(np.float32),(W//S,H//S),interpolation=cv2.INTER_AREA)>0.999
sm[~vs]=255
k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(15,15))
C=np.stack([cv2.morphologyEx(sm[:,:,c],cv2.MORPH_CLOSE,k) for c in range(3)],-1)
C=cv2.GaussianBlur(C,(0,0),2)
g=C.mean(2)
loc=cv2.dilate(g*vs,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(161,161)))
mask=vs&(g>0.62*loc)
# dunkle Gegenstände (Münze) festhalten: dort darf die Papiermaske später nicht hineinwachsen
dark0=(vs&(g<=0.62*loc)).astype(np.uint8)
dark0=cv2.morphologyEx(dark0,cv2.MORPH_OPEN,np.ones((9,9),np.uint8))
dark0=cv2.morphologyEx(dark0,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(81,81)))
dark0=cv2.dilate(dark0,np.ones((11,11),np.uint8))>0
print('geschützte dunkle Fläche %.3f'%dark0.mean())
mask=cv2.erode(mask.astype(np.uint8),np.ones((5,5),np.uint8))>0
h,w=g.shape; yy,xx=np.mgrid[0:h,0:w]; a=(xx/w-0.5)*2; b=(yy/h-0.5)*2
deg=4; Bs=np.stack([a**p*b**q for p in range(deg+1) for q in range(deg+1) if p+q<=deg],-1)
lC=np.log(np.maximum(C,1.0))
for it in range(6):
    fit=np.stack([Bs@np.linalg.lstsq(Bs[mask],lC[:,:,c][mask],rcond=None)[0] for c in range(3)],-1)
    r=lC-fit
    lum=r.mean(2); chroma=np.abs(r-lum[:,:,None]).max(2)
    mask=vs&(lum>-0.10)&(lum<0.12)&(chroma<0.035)
    mask=cv2.erode(mask.astype(np.uint8),np.ones((7,7),np.uint8))>0
    print("Durchgang",it,"Papieranteil %.3f"%mask.mean(),"Rest rms %.4f"%np.sqrt(np.mean(r[mask]**2)))
# örtliche Verfeinerung: normierte Faltung des Rests auf der Papiermaske, mit breitem Rückfallkern
def nconv(r,m,s):
    n=cv2.GaussianBlur(r*m[:,:,None],(0,0),s); dd=cv2.GaussianBlur(m.astype(np.float32),(0,0),s); return n,dd
def local(mask):
    m=mask.astype(np.float32)
    n1,d1=nconv(r,m,18); n2,d2=nconv(r,m,120)
    return (n1+0.02*n2)/np.maximum(d1+0.02*d2,1e-6)[:,:,None]
# Kopfzeile (farbige Balken) ganz ausnehmen
rows=np.where((~mask[:int(0.06*h)]).mean(1)>0.35)[0]
head=np.zeros_like(mask); 
if len(rows): head[max(rows.min()-4,0):rows.max()+5,:]=True
print("Kopfband Zeilen",rows.min()*S if len(rows) else None,rows.max()*S if len(rows) else None)
mask&=~head
# Maske wachsen lassen: Papier ist, was örtlich zur Schätzung passt (fängt Farbstich-Zonen ein, nicht Münze/Balken)
for it in range(16):
    lr=local(mask); q=r-lr; lum=q.mean(2); chroma=np.abs(q-lum[:,:,None]).max(2)
    near=cv2.dilate(mask.astype(np.uint8),np.ones((21,21),np.uint8))>0
    new=vs&near&(~head)&(lum>-0.16)&(lum<0.10)&(chroma<0.03)&(~dark0)
    new=cv2.morphologyEx(new.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3),np.uint8))>0
    mask=mask|new
    print("Wachstum",it,"Papieranteil %.3f"%mask.mean())
loc_r=local(mask)
bg=np.exp(fit+loc_r)
cv2.imwrite('../dw/bg_mask.png',(mask*255).astype(np.uint8))
cv2.imwrite('../dw/bg.png',np.clip(bg,0,255).astype(np.uint8))
bgF=cv2.resize(bg,(W,H),interpolation=cv2.INTER_CUBIC)
ratio=img/np.maximum(bgF,1.0)
np.save('../dw/ratio.npy',ratio.astype(np.float16)); np.save('../dw/valid.npy',valid)
print("Verhältnis Papier: Median",np.median(ratio[::7,::7][valid[::7,::7]],axis=0))
