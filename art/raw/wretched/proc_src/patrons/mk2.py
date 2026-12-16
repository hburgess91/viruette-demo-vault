import json,base64,sys
sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-patrons')
from shrink import *
st=stills()
for k,(a,b,_) in st.items():
    save_idx(a,RAW+f'key_patron_{k}_rest.png')
    if b is not None: save_idx(b,RAW+f'key_patron_{k}_peak.png')
def b64(p): return {"type":"base64","base64":base64.b64encode(open(R+p,'rb').read()).decode(),"format":"png"}
A=[]
T=" Slow, understated, cool and bored. Everything else stays completely still: the body, clothes, legs and feet stay planted on exactly the same pixels. Faceless near-black silhouette with a thin rim light, same character."
def anim(id,k,prompt,seed,n=8,last=None):
    e={"id":"wretched/"+id,"endpoint":"animate-with-text-v3","prompt":prompt+T,"first_frame":f"art/raw/wretched/key_patron_{k}_rest.png","no_background":True,"seed":seed,"extra":{"frame_count":n}}
    if last: e["extra"]["last_frame"]=b64(f"art/raw/wretched/key_patron_{k}_{last}.png")
    A.append(e)
anim('anim8_patron_drink_a_1','drink_a',"He slowly raises the whisky glass from chest height up to his mouth and takes a sip. Only the arm holding the glass moves.",801,8,'peak')
anim('anim16_patron_drink_a_2','drink_a',"He slowly raises the whisky glass from chest height up to his mouth, takes a sip, then slowly lowers the glass back to chest height. Only the arm holding the glass moves.",802,16,'rest')
anim('anim8_patron_drink_b_1','drink_b',"She slowly raises the beer bottle to her lips, tilts her head back and drinks from the bottle. Only the arm holding the bottle and her head move.",811,8)
anim('anim16_patron_drink_b_2','drink_b',"She slowly raises the beer bottle to her lips, tilts her head back and drinks from the bottle, then slowly lowers the bottle back to chest height. Only the arm holding the bottle and her head move.",812,16,'rest')
anim('anim8_patron_smoke_a_1','smoke_a',"He slowly raises the hand holding the cigarette from down by his hip up to his mouth and takes a drag. Only the arm with the cigarette moves; his other hand stays in his pocket.",821,8,'peak')
anim('anim16_patron_smoke_a_2','smoke_a',"He slowly raises the hand holding the cigarette from down by his hip up to his mouth, takes a drag, then slowly lowers the hand back down to his hip. Only the arm with the cigarette moves; his other hand stays in his pocket.",822,16,'rest')
anim('anim8_patron_smoke_b_1','smoke_b',"He turns his head slightly and brings the cigarette to his lips for a short drag. Only the forearm with the cigarette and the head move.",831,8,'peak')
anim('anim16_patron_smoke_b_2','smoke_b',"Holding a cigarette up beside his face, he turns his head slightly, brings the cigarette to his lips for a short drag, then moves it away again. Only the forearm with the cigarette and the head move.",832,16,'rest')
anim('anim16_patron_talk_a_1','talk_a',"She is talking to someone in front of her: small relaxed open-hand gestures at chest height with her raised hand, her head bobbing slightly as she speaks. The other hand holds the glass perfectly still.",841,16,'rest')
anim('anim8_patron_talk_a_2','talk_a',"She is talking to someone in front of her: her raised hand turns and lifts a little in a small gesture, her head bobbing slightly as she speaks. The other hand holds the glass perfectly still.",842,8,'peak')
anim('anim16_patron_talk_b_1','talk_b',"He is listening to someone in front of him: he slowly nods his head, shifts his weight from one foot to the other and back again. He keeps the glass still at his chest.",851,16,'rest')
anim('anim16_patron_lean_1','lean',"Leaning back against a wall, he slowly turns his head to look across the room towards the viewer, then slowly turns it back. The bottle hangs still from his hand. Only the head moves.",861,16,'rest')
json.dump({"assets":A},open(sys.argv[1],'w'),indent=1)
