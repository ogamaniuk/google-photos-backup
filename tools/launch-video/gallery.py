from PIL import Image, ImageDraw, ImageFont, ImageFilter
F='C:/Windows/Fonts/'
def font(n,s): return ImageFont.truetype(F+n,s)
W,H=1270,760
bg=Image.open('kit/bg_plain.png').resize((W,H),Image.LANCZOS)
def center(d,y,t,f,fill):
    w=d.textlength(t,font=f); d.text(((W-w)/2,y),t,font=f,fill=fill)
def framed(src,cap,out,maxw=1150,maxh=600,top=112):
    im=bg.copy(); d=ImageDraw.Draw(im)
    center(d,30,cap,font('seguisb.ttf',40),(255,255,255))
    s=Image.open(src).convert('RGB'); r=min(maxw/s.width,maxh/s.height)
    s=s.resize((round(s.width*r),round(s.height*r)),Image.LANCZOS)
    x=(W-s.width)//2; y=top
    sh=Image.new('L',(W,H),0); ImageDraw.Draw(sh).rounded_rectangle((x,y+10,x+s.width,y+s.height+10),16,fill=140)
    im.paste((0,0,0),(0,0),sh.filter(ImageFilter.GaussianBlur(18)))
    m=Image.new('L',s.size,0); ImageDraw.Draw(m).rounded_rectangle((0,0,s.width-1,s.height-1),12,fill=255)
    im.paste(s,(x,y),m); im.save(out)
logo=Image.open('kit/logo-300x300.png').convert('RGBA')
im=bg.copy(); d=ImageDraw.Draw(im); L=logo.resize((150,150),Image.LANCZOS); im.paste(L,((W-150)//2,140),L)
center(d,320,'Photos Backup for Google Photos',font('segoeuib.ttf',62),(255,255,255))
center(d,410,'Your whole library, original files, in storage you own',font('segoeui.ttf',34),(200,214,240))
center(d,500,'AWS S3  ·  Azure  ·  Cloudflare R2  ·  a folder on your PC',font('segoeui.ttf',30),(200,214,240))
center(d,550,'Your keys. No server in between. Free and open source.',font('segoeui.ttf',30),(200,214,240))
im.save('ph/1-cover.png')
framed('src_48.png','Copies your whole library, as original files','ph/2-overview.png')
framed('src_32.png','Watch every month fill in, 2004 to today','ph/3-by-date.png')
framed('crop5.png','Pick a storage class and see the monthly cost first','ph/4-storage-class.png',maxh=610)
framed('crop3.png','Paste your key: it fills in the form and tests itself','ph/5-setup.png',maxh=610)
logo.resize((240,240),Image.LANCZOS).save('ph/thumbnail-240.png')
