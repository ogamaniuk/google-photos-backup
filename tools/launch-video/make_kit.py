from PIL import Image, ImageDraw, ImageFont, ImageFilter
F='C:/Windows/Fonts/'
def font(n,s): return ImageFont.truetype(F+n,s)
W,H=1920,1080
VX,VY,VW,VH=110,170,1700,876
# background: navy -> blue diagonal gradient
def bg():
    im=Image.new('RGB',(W,H)); px=im.load()
    a=(11,22,52); b=(23,78,170)
    for y in range(H):
        for x in range(0,W):
            t=min(1,max(0,(x/W*0.6+y/H*0.4)))
            px[x,y]=tuple(int(a[i]+(b[i]-a[i])*t) for i in range(3))
    return im
base=bg(); base.save('kit/bg_plain.png')
# shadow under the video box
sh=Image.new('L',(W,H),0); ImageDraw.Draw(sh).rounded_rectangle((VX,VY+14,VX+VW,VY+VH+14),22,fill=150)
sh=sh.filter(ImageFilter.GaussianBlur(24))
b2=base.copy(); b2.paste((0,0,0),(0,0),sh); b2.save('kit/bg.png')
m=Image.new('L',(VW,VH),0); ImageDraw.Draw(m).rounded_rectangle((0,0,VW-1,VH-1),18,fill=255); m.save('kit/mask.png')
def center(d,y,text,f,fill):
    w=d.textlength(text,font=f); d.text(((W-w)/2,y),text,font=f,fill=fill)
caps=["Copies your whole Google Photos library, as original files",
      "Gentle, Normal or Fast: you choose the pace",
      "Every month from 2004 to today, filling in as it goes",
      "Straight to your own S3, Azure, R2 or PC. No server in between."]
for i,c in enumerate(caps,1):
    im=Image.new('RGBA',(W,VY),(0,0,0,0)); d=ImageDraw.Draw(im)
    f=font('seguisb.ttf',54)
    center(d,(VY-74)/2-4,c,f,(255,255,255,255)); im.save(f'kit/cap{i}.png')
# email patch in source-crop pixels
f=font('seguisb.ttf',10)
for s in range(18,34):
    if ImageDraw.Draw(Image.new('L',(1,1))).textlength('agamanuk@gmail.com',font=font('seguisb.ttf',s))>222: break
    size=s
pf=font('seguisb.ttf',size)
PW=232
p=Image.new('RGB',(PW,36),(255,255,255)); d=ImageDraw.Draw(p)
bb=d.textbbox((0,0),'agamanuk@gmail.com',font=pf)
d.text((5,41-34-bb[1]),'you@gmail.com',font=pf,fill=(22,24,29)); p.save('kit/email.png')
print('email font size',size)
logo=Image.open('kit/logo-300x300.png').convert('RGBA').resize((200,200),Image.LANCZOS)
# intro
im=base.copy(); d=ImageDraw.Draw(im)
im.paste(logo,((W-200)//2,318),logo)
center(d,560,'Photos Backup for Google Photos',font('segoeuib.ttf',84),(255,255,255))
center(d,682,'Your whole library, original files, in storage you own',font('segoeui.ttf',46),(200,214,240))
im.save('kit/intro.png')
# outro
im=base.copy(); d=ImageDraw.Draw(im)
im.paste(logo,((W-200)//2,200),logo)
center(d,430,'Your keys. Your bucket. No middleman.',font('segoeuib.ttf',72),(255,255,255))
center(d,540,'AWS S3  ·  Azure  ·  Cloudflare R2  ·  a folder on your PC',font('segoeui.ttf',44),(200,214,240))
center(d,630,'Free and open source (MIT)  ·  Chrome and Edge',font('segoeui.ttf',44),(200,214,240))
f=font('seguisb.ttf',48); t='github.com/ogamaniuk/google-photos-backup'; w=d.textlength(t,font=f)
d.rounded_rectangle(((W-w)/2-36,750,(W+w)/2+36,842),46,fill=(255,255,255))
d.text(((W-w)/2,763),t,font=f,fill=(26,115,232))
im.save('kit/outro.png')
