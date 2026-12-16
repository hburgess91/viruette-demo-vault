from prep import *
PLAN={ # name: [(n,y0,y1),...]
 'drink_a':[(1,13,20),(3,30,58)],
 'drink_b':[(1,5,9),(2,26,34),(5,35,59)],
 'smoke_a':[(1,14,22),(4,36,59)],
 'smoke_b':[(1,22,32),(4,33,59)],
 'talk_a':[(1,6,9),(1,10,30),(6,31,59)],
 'talk_b':[(2,5,31),(7,32,59)],
 'lean':[(1,5,9),(2,14,36),(4,37,59)],
}
def stills():
    out={}
    for k,(a,b,H) in SRC.items():
        fa=biggest(rawframe(*a)); fb=biggest(rawframe(*b)) if b else None
        fs=[fa]+([fb] if fb is not None else [])
        rows=[]
        for n,y0,y1 in PLAN[k]: rows+=pick_rows(fs,n,y0,y1,gap=3,forbid=rows)
        ga=delrows(fa,rows); gb=delrows(fb,rows) if fb is not None else None
        ys,xs=np.nonzero(ga>=0)
        out[k]=(ga,gb,rows)
        print(k,'del',rows,'-> rows',ys.min(),ys.max(),'h',ys.max()-ys.min()+1,'x',xs.min(),xs.max())
    return out
if __name__=='__main__':
    st=stills(); fr=[]
    for k,(a,b,_) in st.items(): fr+=[a]+([b] if b is not None else [])
    sheet(fr,S+'shrunk.png',7,6)
