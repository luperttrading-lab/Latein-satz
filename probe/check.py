import numpy as np, cv2, json, sys
from lines2 import measure, report
img=cv2.imread(sys.argv[1]); ysplit=int(sys.argv[2]); xa=int(sys.argv[3]); xcoin=int(sys.argv[4]); xb=int(sys.argv[5])
res=measure(img, prof_x=(xa+40,xa+1000), yr=(int(sys.argv[6]),int(sys.argv[7])), xr_fn=lambda y:(xa,xb) if y<ysplit else (xa,xcoin))
json.dump(res,open(sys.argv[8],'w')); report(res,uref=xa+600)
