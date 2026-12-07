# Stufe 6: Tonwerte, leichte Schärfung, Ausgabe
import numpy as np, cv2, sys
from PIL import Image
r=np.load('../dw/ratio.npy').astype(np.float32); valid=np.load('../dw/valid.npy')
wp=float(sys.argv[1]); bp=float(sys.argv[2]); out=sys.argv[3]
# zweiter Durchgang: Papier-Mittelwert örtlich auf 1 ziehen (die Hüllkurve aus Stufe 5 liegt in verrauschten Schattenzonen zu hoch)
pm=cv2.imread('../dw/bg_mask.png',0)>0
rs=cv2.resize(r,(pm.shape[1],pm.shape[0]),interpolation=cv2.INTER_AREA)
pap=(pm&(rs.min(2)>0.90)&(rs.max(2)<1.10)).astype(np.float32)
def nc(s): return cv2.GaussianBlur(rs*pap[:,:,None],(0,0),s),cv2.GaussianBlur(pap,(0,0),s)
n1,d1=nc(14); n2,d2=nc(120)
m2=(n1+0.02*n2)/np.maximum(d1+0.02*d2,1e-6)[:,:,None]
print('Papier-Mittel vor 2. Durchgang: min %.3f max %.3f'%(m2.min(),m2.max()))
r=r/cv2.resize(m2,(r.shape[1],r.shape[0]),interpolation=cv2.INTER_CUBIC)
bl=cv2.GaussianBlur(r,(0,0),2.0); r=r+0.7*(r-bl)            # Unschärfemaske
v=np.clip((r-bp)/(wp-bp),0,1)
v=v**1.08
# fehlende Bildfläche (außerhalb des Fotos) als Papierweiß
inv=cv2.dilate((~valid).astype(np.uint8),np.ones((9,9),np.uint8))>0
inv|=np.load('../dw/blank.npy')
v[inv]=1.0
o=(v*255+0.5).astype(np.uint8)
cv2.imwrite(out,o)
print(o.shape, "fehlende Fläche: %.2f %%"%(100*inv.mean()))
cv2.imwrite(out.replace('.png','_small.jpg'),cv2.resize(o,None,fx=0.42,fy=0.42,interpolation=cv2.INTER_AREA),[cv2.IMWRITE_JPEG_QUALITY,90])
