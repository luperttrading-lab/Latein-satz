# Variante "Papierfarbe belassen": Licht angleichen, aber kein Weißziehen, keine Tonwertspreizung
import numpy as np, cv2
from PIL import Image
r=np.load('../dw/ratio.npy').astype(np.float32); valid=np.load('../dw/valid.npy'); blank=np.load('../dw/blank.npy')
pm=cv2.imread('../dw/bg_mask.png',0)>0; bg=cv2.imread('../dw/bg.png').astype(np.float32)
# Bezugsfarbe: Papier dort, wo das Foto am besten ausgeleuchtet ist (oberes Viertel der Helligkeit)
lum=bg.mean(2); thr=np.percentile(lum[pm],75); ref=np.median(bg[pm&(lum>=thr)],axis=0)
print("Bezugsfarbe Papier (B,G,R):",np.round(ref,1), "| dunkelste Papierstelle im Foto:",np.round(np.percentile(lum[pm],1),1),"hellste:",np.round(np.percentile(lum[pm],99),1))
rs=cv2.resize(r,(pm.shape[1],pm.shape[0]),interpolation=cv2.INTER_AREA)
pap=(pm&(rs.min(2)>0.90)&(rs.max(2)<1.10)).astype(np.float32)
def nc(s): return cv2.GaussianBlur(rs*pap[:,:,None],(0,0),s),cv2.GaussianBlur(pap,(0,0),s)
n1,d1=nc(14); n2,d2=nc(120)
m2=(n1+0.02*n2)/np.maximum(d1+0.02*d2,1e-6)[:,:,None]
r=r/cv2.resize(m2,(r.shape[1],r.shape[0]),interpolation=cv2.INTER_CUBIC)
bl=cv2.GaussianBlur(r,(0,0),2.0); r=r+0.4*(r-bl)
o=np.clip(r*ref[None,None,:],0,255)
inv=cv2.dilate((~valid).astype(np.uint8),np.ones((9,9),np.uint8))>0; inv|=blank
o[inv]=ref
o=(o+0.5).astype(np.uint8)
# Kontrolle: Papierhelligkeit in 6x6 Feldern nach der Angleichung
g=o.mean(2); H,W=g.shape; pmF=cv2.resize(pm.astype(np.uint8),(W,H))>0; v=[]
for i in range(6):
    for j in range(6):
        a=g[i*H//6:(i+1)*H//6,j*W//6:(j+1)*W//6]; m=pmF[i*H//6:(i+1)*H//6,j*W//6:(j+1)*W//6]&(a>0.9*ref.mean())
        if m.sum()>5000: v.append(np.median(a[m]))
print("Papierhelligkeit je Feld nachher: min %.1f max %.1f (Spanne %.1f %%)"%(min(v),max(v),100*(max(v)-min(v))/np.mean(v)))
pad=40; o=cv2.copyMakeBorder(o,pad,pad,pad,pad,cv2.BORDER_CONSTANT,value=[float(x) for x in ref])
icc=Image.open('../dw/seite.jpg').info.get('icc_profile')
Image.fromarray(cv2.cvtColor(o,cv2.COLOR_BGR2RGB)).save('../scan/4_seite_papierfarbe.jpg',quality=93,subsampling=0,icc_profile=icc,dpi=(300,300))
cv2.imwrite('../dw/v10.jpg',cv2.resize(o,None,fx=0.33,fy=0.33,interpolation=cv2.INTER_AREA),[cv2.IMWRITE_JPEG_QUALITY,90])
