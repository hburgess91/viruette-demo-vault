import sys; sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-anim')
from dancers import *
SEQ={
 'dancer_a':[('anim8_dancer_a_8',i) for i in (0,1,2,3,4)]+[('anim4_dancer_a_9',2)]+[('anim8_dancer_a_8',i) for i in (5,6,8)]+[('anim16_dancer_a_4',i) for i in range(9,16)],
 'dancer_b':[('anim16_dancer_b_2',i) for i in range(16)],
 'dancer_c':[('anim8_dancer_c_8',i) for i in range(9)]+[('anim16_dancer_c_7',i) for i in range(9,16)],
 'dancer_d':[('anim8_dancer_d_5',i) for i in range(8)]+[('anim8_dancer_d_6',i) for i in range(8)],
 'dancer_e':[('anim8_dancer_e_5',i) for i in range(8)]+[('anim8_dancer_e_6',i) for i in range(8)],
}
def lock_feet(fr,y0=57):
    """plant the feet: rows y0..60 of every frame become frame 0's rows (they differ by a few px at most)"""
    out=[]
    for f in fr:
        g=f.copy(); g[y0:61]=fr[0][y0:61]
        lab,sizes=components(g>=0)
        assert len(sizes)==1,('lock broke the figure',sizes)
        out.append(g)
    return out
def all_frames():
    F={}
    for k,v in SEQ.items():
        for clip,i in v:
            p=RAW+clip+('' if i==0 else f'.{i}')+'.png'
            assert (load(p)[0,:,3]<128).all(), 'pixels on raw row 0 would wrap: '+p
        F[k]=lock_feet(build(v))
    return F
if __name__=='__main__':
    F=all_frames()
    for k,fr in F.items():
        report(k,fr); sheet(fr,S+f'prev_{k}.png',5,8)
    sheet(sum([F[k] for k in F],[]),S+'prev_dancers_all.png',3,16)
    import pickle; pickle.dump(F,open(S+'dancers.pkl','wb'))
