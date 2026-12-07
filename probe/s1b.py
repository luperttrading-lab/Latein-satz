# Stufe 1b: aus gespeicherten Parametern eine erweiterte Karte bauen (mehr Rand links/rechts)
import numpy as np, cv2
from page_dewarp.projection import project_xy
from page_dewarp.normalisation import norm2pix
d=np.load('dw/map1.npz'); params=d['params']; pd=d['pd']
img=cv2.imread('dw/seite.jpg')
Z=2.0
ppu=0.5*Z*img.shape[0]   # Pixel je Seiteneinheit
x0,x1,y0,y1=-0.30,pd[0]+0.25,-0.06,pd[1]+0.08
W=int((x1-x0)*ppu); H=int((y1-y0)*ppu); D=8
px,py=np.meshgrid(np.linspace(x0,x1,W//D),np.linspace(y0,y1,H//D))
xy=np.stack([px.ravel(),py.ravel()],1).astype(np.float32)
ip=norm2pix(img.shape,project_xy(xy,params),False)
mx=cv2.resize(ip[:,0,0].reshape(px.shape).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)
my=cv2.resize(ip[:,0,1].reshape(px.shape).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)
np.savez('dw/map1b.npz',mx=mx,my=my)
out=cv2.remap(img,mx,my,cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_CONSTANT,borderValue=(0,255,0))
cv2.imwrite('dw/s1b.png',out); print(out.shape)
cv2.imwrite('dw/s1b_small.jpg',cv2.resize(out,None,fx=0.3,fy=0.3,interpolation=cv2.INTER_AREA))
