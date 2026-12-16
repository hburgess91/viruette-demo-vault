import json,sys
A=[]
T=" Full body, side view, standing still on the ground, realistic adult proportions, tall and slim, small head, long legs, near-black silhouette figure with only a thin crimson and orange rim light along one edge, no face details. Retro 16-bit Amiga game sprite, crisp hard-edged pixel art, no outline, no anti-aliasing, whole figure inside the frame with margin."
P={
 'drink_a':"A tall broad-shouldered man with short cropped hair in a long heavy overcoat down to the calves, standing still at a bar, seen in profile facing right, holding a small whisky glass in one hand in front of his chest, the other hand in his coat pocket. Cold War Berlin nightclub, 1977, bored and cool.",
 'drink_b':"A slim woman with a short sharp chin-length bob haircut, in a straight narrow knee-length belted trench coat and heels, standing still, seen in profile facing right, holding a beer bottle by the neck in one hand at chest height, the other arm hanging at her side. Cold War Berlin nightclub, 1977, bored and cool.",
 'smoke_a':"A very thin tall man with slicked-back hair in a narrow fitted suit jacket and narrow trousers, standing still, seen three-quarter view facing right, one hand in his trouser pocket, the other arm hanging straight down by his hip holding a cigarette. Cold War Berlin nightclub, 1977, bored and cool.",
 'smoke_b':"A man in a wide-brimmed fedora hat and a mid-length coat with a big turned-up collar, standing still with his weight on one leg, the other knee slightly bent, seen in profile facing right, one bent arm holding a cigarette up beside his face, the other hand in his coat pocket. Cold War Berlin nightclub, 1977, bored and sinister.",
 'talk_a':"A woman with a high ponytail in a short waist-length fur jacket and wide flared trousers, standing still, seen exactly in profile facing right, talking: one hand raised in front of her chest with an open palm gesturing, the other hand holding a drink glass low at her waist. Cold War Berlin nightclub, 1977, cool.",
 'talk_b':"A stocky bald man in a tight turtleneck sweater and straight trousers, standing still and listening, seen exactly in profile facing right, one arm folded across his stomach, the other hand holding a glass at his chest. Cold War Berlin nightclub, 1977, bored and cool.",
 'lean':"A lanky young man with shaggy shoulder-length hair in a short leather jacket and tight jeans, leaning his back against an invisible wall behind him, one knee bent with that foot flat against the wall behind him, the other leg straight, a beer bottle hanging from one hand at his side, head facing right, seen in profile facing right. No wall drawn. Cold War Berlin nightclub, 1977, bored and cool.",
}
for k,p in P.items():
    for j,seed in enumerate((701,702)):
        A.append({"id":f"wretched/raw_patron_{k}_{j+1}","prompt":p+T,"w":64,"h":64,"palette":"wretched","no_background":True,"seed":seed+10*list(P).index(k),"style":"art/raw/wretched/raw_dancer_a.1.png"})
json.dump({"assets":A},open(sys.argv[1],'w'),indent=1)
