import sys, numpy as np, cv2, os
from page_dewarp.options import cfg
cfg.NO_BINARY=1; cfg.PAGE_MARGIN_X=20; cfg.PAGE_MARGIN_Y=20; cfg.OUTPUT_DIR='dw'
if len(sys.argv)>2: cfg.FOCAL_LENGTH=float(sys.argv[2])
from page_dewarp.image import WarpedImage
from page_dewarp.projection import project_xy
from page_dewarp.normalisation import norm2pix
src=sys.argv[1]
w=WarpedImage(src)
img=cv2.imread(src)
Z=2.0
pd=w.page_dims; params=w.params
H=int(round(0.5*pd[1]*Z*img.shape[0])); W=int(round(H*pd[0]/pd[1]))
D=8
hs,ws=H//D,W//D
px,py=np.meshgrid(np.linspace(0,pd[0],ws),np.linspace(0,pd[1],hs))
xy=np.stack([px.ravel(),py.ravel()],1).astype(np.float32)
ip=norm2pix(img.shape,project_xy(xy,params),False)
mx=cv2.resize(ip[:,0,0].reshape(px.shape).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)
my=cv2.resize(ip[:,0,1].reshape(px.shape).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)
np.savez('dw/map1.npz',mx=mx,my=my,params=params,pd=pd)
out=cv2.remap(img,mx,my,cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_REPLICATE)
cv2.imwrite('dw/s1.png',out); print(out.shape)
