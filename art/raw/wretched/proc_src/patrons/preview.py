import sys; sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-patrons')
from finalize import *
def final_sheet(OUT,path,scale=4):
    names=list(OUT); W=16*(64*scale+4); H=len(names)*(64*scale+4)
    fr=sum([OUT[k] for k in names],[]); sheet(fr,path,scale,16)
def in_room(OUT,path,frame=0,scale=3):
    bg=Image.open(R+'public/art/wretched/bg_club.png').convert('RGBA')
    y0,y1=440,620; crop=bg.crop((0,y0,384,y1))
    # (name, x of sprite centre, y of feet, flip)
    place=[('patron_drink_a',60,128,False),('patron_talk_b',100,132,True),('patron_smoke_a',150,150,False),('patron_drink_b',196,140,False),('patron_talk_a',232,140,True),('patron_smoke_b',290,128,True),('patron_lean',340,120,True)]
    for k,cx,fy,flip in sorted(place,key=lambda p:p[2]):
        im=Image.fromarray(idx_to_rgba(OUT[k][frame if k!='patron_drink_a' else 9]))
        if flip: im=im.transpose(Image.FLIP_LEFT_RIGHT)
        crop.alpha_composite(im,(cx-32,fy-61))
    crop=crop.resize((384*scale,(y1-y0)*scale),Image.NEAREST); crop.save(path)
if __name__=='__main__':
    OUT,PTS=build_all()
    final_sheet(OUT,S+'FINAL_patrons.png'); in_room(OUT,S+'in_room.png')
