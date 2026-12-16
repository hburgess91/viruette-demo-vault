import json,base64,sys
R='/home/user/viruette-demo-vault/'
def b64(p): return {"type":"base64","base64":base64.b64encode(open(R+p,'rb').read()).decode(),"format":"png"}
A=[]
T=" Slow, understated, cool and bored. Everything else stays completely still: the body, clothes, legs and feet stay planted on exactly the same pixels. Faceless near-black silhouette with a thin rim light, no eyes, no face details, same character."
def anim(id,k,prompt,seed,n=16,last='rest'):
    e={"id":"wretched/"+id,"endpoint":"animate-with-text-v3","prompt":prompt+T,"first_frame":f"art/raw/wretched/key_patron_{k}_rest.png","no_background":True,"seed":seed,"extra":{"frame_count":n}}
    if last: e["extra"]["last_frame"]=b64(f"art/raw/wretched/key_patron_{k}_{last}.png")
    A.append(e)
TB="He stands on the spot and listens to someone in front of him: a slow small nod of the head, then he shifts his weight slightly onto his other leg, hips swaying a little, and shifts back. His feet never leave the floor, no steps, no walking. He does not drink: the glass stays still at his chest."
anim('anim16_patron_talk_b_2','talk_b',TB,852); anim('anim16_patron_talk_b_3','talk_b',TB,853)
TA="She is talking and gesturing with her raised hand at chest height: the open hand turns palm up, dips, lifts and rolls forward in small lively conversational gestures, her head nodding and tilting slightly as she speaks. Her other hand holds the glass perfectly still."
anim('anim16_patron_talk_a_3','talk_a',TA,843); anim('anim16_patron_talk_a_4','talk_a',TA,844)
LE="Leaning back against a wall, he slowly turns his head away to look over at the far side of the room, holds the look, then slowly turns his head back. The bottle hangs still from his hand. Only the head and hair move."
anim('anim16_patron_lean_2','lean',LE,862); anim('anim16_patron_lean_3','lean',LE,863)
json.dump({"assets":A},open(sys.argv[1],'w'),indent=1)
