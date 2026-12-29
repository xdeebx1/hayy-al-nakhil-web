import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import os
T='textures'; os.makedirs(T, exist_ok=True)
rng = np.random.default_rng(7)

def norm(a):
    a = a - a.min(); m = a.max()
    return a/m if m > 0 else a

def seamless_noise(size, octaves=((8,1.0),(16,0.5),(32,0.28),(64,0.15),(128,0.08))):
    """periodic value noise: build in freq domain via random grids + wrap-blur"""
    acc = np.zeros((size,size), np.float32)
    for freq, amp in octaves:
        g = rng.random((freq, freq)).astype(np.float32)
        # upsample by tiling + blur (wrap-safe because we tile)
        img = Image.fromarray((g*255).astype(np.uint8), 'L').resize((size,size), Image.BICUBIC)
        a = np.asarray(img, np.float32)/255.0
        acc += (a - a.mean())*amp
    return norm(acc)

def sobel_normal(gray, strength=1.0):
    g = gray.astype(np.float32)
    dx = np.zeros_like(g); dy = np.zeros_like(g)
    dx = np.roll(g,-1,1) - np.roll(g,1,1)
    dy = np.roll(g,-1,0) - np.roll(g,1,0)
    nx = -dx*strength; ny = dy*strength
    nz = np.ones_like(g)*1.0
    l = np.sqrt(nx*nx+ny*ny+nz*nz)
    out = np.stack([nx/l, ny/l, nz/l], -1)
    return ((out*0.5+0.5)*255).astype(np.uint8)

# ---------- asphalt ----------
base = Image.open(T+'/asphalt_atlas_512.png').convert('RGB').resize((1024,1024), Image.LANCZOS)
det  = Image.open(T+'/asphalt_detail_512.png').convert('RGB').resize((1024,1024), Image.LANCZOS)
b = np.asarray(base, np.float32)/255.0
d = np.asarray(det, np.float32)/255.0
d = d/d.mean()
b = b*np.clip(d,0.55,1.5)**0.65                      # 2nd-scale detail
macro = seamless_noise(1024, ((3,1.0),(6,0.55),(12,0.3)))      # large blotches
b = b*(0.82 + 0.36*macro[...,None])
fine = seamless_noise(1024, ((256,0.5),(512,0.3)))
b = b*(0.96 + 0.07*fine[...,None])
# keep asphalt dark, slightly desaturated blue-grey, never black
lum = b[...,0]*0.299 + b[...,1]*0.587 + b[...,2]*0.114
b = lum[...,None]*np.array([0.90,0.945,1.03],np.float32)*0.60
b = np.clip(b, 0.028, 0.40)
alb = Image.fromarray((b*255).astype(np.uint8), 'RGB')
alb.save(T+'/asphalt_albedo_1024.png')
gray = np.asarray(alb.convert('L'), np.float32)/255.0
Image.fromarray(sobel_normal(gray*1.0+ (seamless_noise(1024,((512,0.9),(256,0.5)))-0.5)*0.55, strength=2.2)).save(T+'/asphalt_normal_1024.png')
# roughness: dark/cracked areas rougher, aggregate grain, occasional smooth polished strip
crack = norm(np.clip(1.0-gray, 0, 1))
rough = 0.74 + 0.20*crack + (fine-0.5)*0.10 + (macro-0.5)*0.08
Image.fromarray((np.clip(rough,0.35,0.98)*255).astype(np.uint8),'L').save(T+'/asphalt_rough_1024.png')
print('asphalt done', alb.size)

# ---------- worn paint (white dash + solid line share this) ----------
def worn_line(w,h,chips=0.55):
    a = Image.new('L',(w,h),255)
    dr = ImageDraw.Draw(a)
    n = np.asarray(Image.effect_noise((w,h), 42), np.float32)/255.0
    arr = np.ones((h,w), np.float32)
    wear = norm(seamless_noise(max(w,h), ((16,1.0),(32,0.6),(64,0.4))))
    wear = np.asarray(Image.fromarray((wear*255).astype(np.uint8)).resize((w,h), Image.BICUBIC), np.float32)/255.0
    arr = (wear > chips*0.55).astype(np.float32)*0.75 + 0.25*wear
    arr[:, :3] *= 0.35; arr[:, -3:] *= 0.35       # eroded ends
    arr[:2,:] *= 0.4; arr[-2:,:] *= 0.4
    return arr
paint = worn_line(512,128)
p = np.dstack([np.ones_like(paint), np.ones_like(paint), np.ones_like(paint), paint])
Image.fromarray((p*255).astype(np.uint8),'RGBA').save(T+'/paint_dash_512.png')

# ---------- manhole cover ----------
S=512; im = Image.new('RGBA',(S,S),(0,0,0,0)); dr=ImageDraw.Draw(im)
cx=cy=S//2; R=int(S*0.47)
dr.ellipse([cx-R,cy-R,cx+R,cy+R], fill=(52,50,47,255))
dr.ellipse([cx-R+6,cy-R+6,cx+R-6,cy+R-6], outline=(30,29,27,255), width=5)
for i,r in enumerate(range(int(R*0.86),int(R*0.2),-int(R*0.13))):
    dr.ellipse([cx-r,cy-r,cx+r,cy+r], outline=(38,36,33,255), width=3)
for a in range(0,360,15):
    x1=cx+int(R*0.25*np.cos(np.radians(a))); y1=cy+int(R*0.25*np.sin(np.radians(a)))
    x2=cx+int(R*0.8*np.cos(np.radians(a))); y2=cy+int(R*0.8*np.sin(np.radians(a)))
    dr.line([x1,y1,x2,y2], fill=(40,38,35,255), width=2)
n = Image.effect_noise((S,S), 30).filter(ImageFilter.GaussianBlur(0.6))
arr = np.asarray(im, np.float32); nn = (np.asarray(n, np.float32)/255.0-0.5)
arr[...,:3] = np.clip(arr[...,:3] + nn[...,None]*34, 0, 255)
im = Image.fromarray(arr.astype(np.uint8),'RGBA')
al = im.split()[3].filter(ImageFilter.GaussianBlur(2.0))
im.putalpha(al); im.save(T+'/manhole_512.png')

# ---------- tar patch / trench ----------
def patch(w, h, seam=6, tone=0.86):
    """A road repair: the same asphalt a shade darker and flatter, cut with a straight-ish edge,
    with a thin tar seam round the cut. Never black - the interior stays close to the road tone."""
    rng = np.random.default_rng(11)
    mask = Image.new('L', (w, h), 0); dr = ImageDraw.Draw(mask)
    # rounded rectangle (superellipse) with a little edge jitter: reads as a saw cut
    m = 8; n = 7; steps = 96; pts = []
    for i in range(steps):
        a = 2 * np.pi * i / steps
        ca, sa = np.cos(a), np.sin(a)
        x = np.sign(ca) * abs(ca) ** (2 / n) * (w / 2 - m)
        y = np.sign(sa) * abs(sa) ** (2 / n) * (h / 2 - m)
        pts.append((w / 2 + x + rng.normal(0, 1.1), h / 2 + y + rng.normal(0, 1.1)))
    dr.polygon(pts, fill=255)
    arr_m = np.asarray(mask.filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255.0
    arr_m = np.clip((arr_m - 0.35) * 3.0, 0, 1)                      # hard edge, 1px AA
    inner = np.asarray(mask.filter(ImageFilter.MinFilter(seam * 2 + 1)).filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255.0
    ring = np.clip(arr_m - np.clip((inner - 0.35) * 3.0, 0, 1), 0, 1)
    fill = np.asarray(Image.fromarray((norm(seamless_noise(max(w, h), ((8, 1.0), (16, 0.6), (32, 0.4)))) * 255).astype(np.uint8)).resize((w, h)), np.float32) / 255.0
    grain = np.asarray(Image.effect_noise((w, h), 26), np.float32) / 255.0 - 0.5
    grit = np.asarray(Image.effect_noise((w, h), 46), np.float32) / 255.0 - 0.5
    tone_rgb = np.array([0.94, 0.97, 1.00], np.float32)
    body = ((0.268 + 0.030 * fill + 0.34 * grain + 0.26 * grit) * (tone / 0.86))[..., None] * tone_rgb
    body = np.clip(body, 0.12, 0.46)
    tex = np.zeros((h, w, 4), np.float32)
    tex[..., :3] = body
    seam_rgb = np.array([0.130, 0.133, 0.140], np.float32)            # tar seam: darker, not black
    tex[..., :3] = tex[..., :3] * (1 - ring[..., None]) + seam_rgb * ring[..., None]
    tex[..., 3] = np.clip(np.maximum(arr_m, ring), 0, 1)
    return Image.fromarray((np.clip(tex, 0, 1) * 255).astype(np.uint8), 'RGBA')
patch(512,512).save(T+'/patch_tar_512.png')
patch(1024,256).save(T+'/trench_1024.png')

# ---------- wet kerb strip (alpha gradient) ----------
w,h=64,256; a=np.zeros((h,w,4),np.float32)
x=np.linspace(0,1,w)[None,:]
g=np.clip(1-x,0,1)**1.6
a[...,0]=0.13; a[...,1]=0.14; a[...,2]=0.15; a[...,3]=g*0.62
Image.fromarray((a*255).astype(np.uint8),'RGBA').save(T+'/wet_strip_64x256.png')

# ---------- concrete (kerb / gutter) ----------
c = seamless_noise(512, ((6,1.0),(12,0.6),(32,0.35),(128,0.25),(256,0.12)))
stain = norm(seamless_noise(512, ((4,1.0),(9,0.5))))
v = 0.52 + 0.16*(c-0.5)*2 + 0.10*(stain-0.5)
v = np.clip(v, 0.30, 0.72)
rgb = np.dstack([v*1.02, v*1.0, v*0.96])
Image.fromarray((rgb*255).astype(np.uint8),'RGB').save(T+'/concrete_512.png')
cg = np.asarray(Image.fromarray((np.clip(v,0,1)*255).astype(np.uint8)), np.float32)/255.0
Image.fromarray(sobel_normal(cg, 1.1)).save(T+'/concrete_normal_512.png')

# ---------- paver grain ----------
g2 = norm(seamless_noise(256, ((16,1.0),(32,0.6),(64,0.4),(128,0.3))))
Image.fromarray((np.clip(0.80+0.16*(g2-0.5),0,1)*255).astype(np.uint8),'L').save(T+'/paver_grain_256.png')

# ---------- earth / soil ----------
e = Image.open(T+'/earth_512.png').convert('RGB').resize((1024,1024), Image.LANCZOS)
ea = np.asarray(e, np.float32)/255.0
n1 = seamless_noise(1024, ((4,1.0),(10,0.6),(32,0.35),(128,0.2)))
ea = ea*(0.80+0.40*n1[...,None])
Image.fromarray((np.clip(ea,0,1)*255).astype(np.uint8),'RGB').save(T+'/earth_1024.png')
soil = np.asarray(Image.open(T+'/earth_512.png').convert('RGB').resize((256,256),Image.LANCZOS), np.float32)/255.0*0.62
Image.fromarray((np.clip(soil,0,1)*255).astype(np.uint8),'RGB').save(T+'/soil_256.png')

# ---------- lamp light pool ----------
S=256; y,x=np.mgrid[0:S,0:S]; r=np.sqrt((x-S/2)**2+(y-S/2)**2)/(S/2)
a=np.clip(1-r,0,1)**2.2
img=np.dstack([np.ones_like(a)*255, np.ones_like(a)*232, np.ones_like(a)*196, a*255])
Image.fromarray(img.astype(np.uint8),'RGBA').save(T+'/lightpool_256.png')

# ---------- puddle mask ----------
S=512; im=Image.new('L',(S,S),0); dr=ImageDraw.Draw(im)
pts=[]
for i in range(22):
    a=2*np.pi*i/22; rr=0.40+0.11*np.sin(a*3+1.1)+0.05*np.sin(a*5+0.4)
    pts.append((S/2+np.cos(a)*S*rr, S/2+np.sin(a)*S*rr))
dr.polygon(pts, fill=255)
im=im.filter(ImageFilter.GaussianBlur(9))
al=np.asarray(im,np.float32)/255.0
arr=np.dstack([np.full_like(al,0.05),np.full_like(al,0.062),np.full_like(al,0.072),np.clip(al*0.94,0,1)])
Image.fromarray((arr*255).astype(np.uint8),'RGBA').save(T+'/puddle_512.png')
# ---------- tyre wear strip ----------
w,h=128,1024; x=np.linspace(-1,1,w)[None,:]; g=np.exp(-(x**2)*3.0)*np.ones((h,1))
arr=np.dstack([np.full((h,w),0.085),np.full((h,w),0.09),np.full((h,w),0.096),np.clip(g*0.62,0,1)])
Image.fromarray((arr*255).astype(np.uint8),'RGBA').save(T+'/wear_128x1024.png')

# ---------- tree-pit soil: warm earth, grit and debris ----------
S=512
base=np.asarray(Image.open(T+'/earth_512.png').convert('RGB').resize((S,S),Image.LANCZOS),np.float32)/255.0
grit=seamless_noise(S,((64,1.0),(128,0.7),(256,0.5)))
v=base*0.72+0.05
img=np.dstack([np.clip(v[...,0]*1.24+0.045,0,1),np.clip(v[...,1]*1.06+0.03,0,1),np.clip(v[...,2]*0.82+0.02,0,1)])
img=img*(0.78+0.5*grit[...,None])
im=Image.fromarray((np.clip(img,0,1)*255).astype(np.uint8),'RGB')
dr=ImageDraw.Draw(im); rg=np.random.default_rng(11)
for i in range(320):
    x,y=[int(q) for q in rg.integers(0,S,2)]; r=int(rg.integers(1,3)); tone=int(rg.integers(26,92))
    dr.ellipse([x-r,y-r,x+r,y+r], fill=(tone,int(tone*0.93),int(tone*0.86)))
im.filter(ImageFilter.GaussianBlur(0.4)).save(T+'/soil_pit_512.png')
# ---------- mottled concrete for the pit frame ----------
c2=seamless_noise(512,((5,1.0),(11,0.6),(24,0.4),(64,0.25)))
blot=norm(seamless_noise(512,((3,1.0),(7,0.5))))
v2=0.38+0.15*(c2-0.5)*2-0.06*np.clip(blot-0.5,0,1)
rgb2=np.dstack([v2*1.01,v2*1.0,v2*0.985])
im2=Image.fromarray((np.clip(rgb2,0,1)*255).astype(np.uint8),'RGB'); dr2=ImageDraw.Draw(im2)
for i in range(110):
    x,y=[int(q) for q in rg.integers(0,512,2)]; r=int(rg.integers(1,4)); tone=int(rg.integers(62,92))
    dr2.ellipse([x-r,y-r,x+r,y+r], fill=(tone,int(tone*0.97),int(tone*0.92)))
im2.save(T+'/pit_frame_512.png')

# ---------- rolling shutter (corrugated steel, grimy) ----------
W,H=512,512
sh=np.zeros((H,W,3),np.float32)
yy=np.arange(H)[:,None]
rib=0.5+0.5*np.sin(yy*0.55)
grime=norm(seamless_noise(512,((4,1.0),(16,0.5),(64,0.3))))
base=0.30+0.14*rib
sh[...,0]=base*1.00; sh[...,1]=base*1.01; sh[...,2]=base*1.02
sh*= (0.78+0.34*grime[...,None])
sh[...,0]+=0.02*grime
Image.fromarray((np.clip(sh,0,1)*255).astype(np.uint8),'RGB').save(T+'/shutter_512.png')
# ---------- glazed wall tile ----------
S=512; tile=64
tv=0.42+0.06*norm(seamless_noise(S,((8,1.0),(32,0.4))))
img=np.dstack([tv*0.72,tv*0.94,tv*0.86])
im=Image.fromarray((np.clip(img,0,1)*255).astype(np.uint8),'RGB'); dr=ImageDraw.Draw(im)
for y in range(0,S,tile):
    for x in range(0,S,tile):
        dr.rectangle([x,y,x+tile-2,y+tile-2], outline=(120,124,120))
        if rg.random()<0.12: dr.rectangle([x+2,y+2,x+tile-4,y+tile-4], fill=(96,104,100))
im.save(T+'/tiles_glazed_512.png')
# ---------- grime gradient (dark at the bottom) ----------
h=256; y=np.linspace(0,1,h)[:,None]; a=(y**2.2)*0.85
arr=np.dstack([np.full((h,1),0.045)*np.ones((h,1)),np.full((h,1),0.042)*np.ones((h,1)),np.full((h,1),0.038)*np.ones((h,1)),a])
Image.fromarray((np.clip(arr,0,1)*255).astype(np.uint8),'RGBA').save(T+'/grime_256.png')

# ---------- awning canvas: weave, fade, water marks ----------
S=512
warp=(np.sin(np.arange(S)[None,:]*2.0)*0.5+0.5)*0.10
weft=(np.sin(np.arange(S)[:,None]*2.0)*0.5+0.5)*0.10
weave=0.72+warp+weft
fade=0.86+0.20*norm(seamless_noise(S,((3,1.0),(9,0.5),(40,0.25))))
v=weave*fade
cv=np.dstack([v*1.0,v*0.985,v*0.96])
Image.fromarray((np.clip(cv,0,1)*255).astype(np.uint8),'RGB').save(T+'/canvas_512.png')

# ---------- shop interior seen through glass ----------
W,H=512,384
img=np.zeros((H,W,3),np.float32)
yy=np.linspace(0,1,H)[:,None]
img[...,0]=0.34-0.12*yy; img[...,1]=0.25-0.10*yy; img[...,2]=0.17-0.07*yy
im=Image.fromarray((np.clip(img,0,1)*255).astype(np.uint8),'RGB'); dr=ImageDraw.Draw(im)
for row in range(3):                       # shelf silhouettes
    y=90+row*70
    dr.rectangle([20,y,W-20,y+10], fill=(38,30,22))
    for k in range(9):
        x=30+k*52
        dr.rectangle([x,y-26,x+34,y], fill=(58,46,32))
dr.rectangle([0,300,W,384], fill=(46,36,26))   # counter
dr.rectangle([300,230,420,300], fill=(30,24,18))
im=im.filter(ImageFilter.GaussianBlur(2.2))
im.save(T+'/interior_512.png')
print('all textures written:', sorted(os.listdir(T)))
