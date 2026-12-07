"""Converte os cursores animados .ani (Windows) em folhas de sprites PNG + manifest.json para o site.
Uso: python3 tools/ani-para-sprites.py   (precisa do Pillow). Lê assets-fonte/cursores-gta6, grava em public/assets/cursors/gta6."""
import struct,io,json,os,sys
from PIL import Image
def parse(path):
    d=open(path,'rb').read(); assert d[:4]==b'RIFF' and d[8:12]==b'ACON'
    i=12; hdr=None; rates=None; seq=None; frames=[]
    def chunks(buf,i,end):
        while i+8<=end:
            cid=buf[i:i+4]; sz=struct.unpack('<I',buf[i+4:i+8])[0]
            yield cid,i+8,sz
            i+=8+sz+(sz&1)
    for cid,off,sz in chunks(d,12,len(d)):
        if cid==b'anih': hdr=struct.unpack('<9I',d[off:off+36])
        elif cid==b'rate': rates=struct.unpack('<%dI'%(sz//4),d[off:off+sz])
        elif cid==b'seq ': seq=struct.unpack('<%dI'%(sz//4),d[off:off+sz])
        elif cid==b'LIST' and d[off:off+4]==b'fram':
            for c2,o2,s2 in chunks(d,off+4,off+sz):
                if c2==b'icon': frames.append(d[o2:o2+s2])
    return hdr,rates,seq,frames
def cur_best(b,want=48):
    n=struct.unpack('<H',b[4:6])[0]; ents=[]
    for k in range(n):
        w,h,_,_,hx,hy,sz,off=struct.unpack('<BBBBHHII',b[6+16*k:22+16*k]); ents.append((w or 256,h or 256,hx,hy,sz,off))
    return ents

SRC=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets-fonte','cursores-gta6'); SIZE=48
MAP={'pointer':'Grand Theft Auto VI - Pointer','alternate':'Grand Theft Auto VI - Alternate','help':'gta-6-help','working':'Grand Theft Auto VI - Working',
'busy':'gta-6-busy','precision':'Grand Theft Auto VI Precision','text':'gta-6-text','handwriting':'gta-6-handwriting','unavailable':'Grand Theft Auto VI - Unavailable',
'move':'Grand Theft Auto VI - Move','link':'gta-6-link','person':'gta-6-person','location':'gta-6-location','resize-h':'gta-6-horizontal-resize','resize-v':'gta-6-vertical-resize',
'resize-d1':'gta-6-diagonal-resize-1','resize-d2':'gta-6-diagonal-resize-2'}
def frame_img(b,size):
    ents=cur_best(b); e=[x for x in ents if x[0]==size][0]
    w,h,hx,hy,sz,off=e; data=b[off:off+sz]
    if data[:4]==b'\x89PNG': im=Image.open(io.BytesIO(data)).convert('RGBA')
    else:
        ico=struct.pack('<HHH',0,2,1)+struct.pack('<BBBBHHII',w if w<256 else 0,h if h<256 else 0,0,0,hx,hy,sz,22)+data
        im=Image.open(io.BytesIO(ico)).convert('RGBA')
    return im,(hx,hy)
out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','assets','cursors','gta6'); os.makedirs(out,exist_ok=True)
man={}
for key,base in MAP.items():
    hdr,rates,seq,fr=parse(f'{SRC}/{base}_32-48-64.ani')
    n=hdr[2]; jr=hdr[7]; rate=rates[0] if rates else jr
    ims=[];hs=None
    for k,b in enumerate(fr):
        im,h=frame_img(b,SIZE); hs=hs or h; ims.append(im)
    # remove frames duplicados consecutivos mantendo o tempo
    sheet=Image.new('RGBA',(SIZE*len(ims),SIZE),(0,0,0,0))
    for k,im in enumerate(ims): sheet.paste(im,(k*SIZE,0))
    q=sheet.quantize(colors=256,method=Image.Quantize.FASTOCTREE,dither=Image.Dither.NONE)
    q.save(f'{out}/{key}.png',optimize=True)
    man[key]={'frames':len(ims),'d':[max(16,round(r*1000/60)) for r in (rates or [jr]*len(ims))],'hx':hs[0],'hy':hs[1],'size':SIZE}
    print(key,len(ims),hs,os.path.getsize(f'{out}/{key}.png')//1024,'KB')
json.dump(man,open(f'{out}/manifest.json','w'))
