import json,sys
spec=json.load(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'..','art','.cache','pixellab_openapi.json')))
comps=spec['components']['schemas']
def res(s,depth=0):
    if '$ref' in s:
        n=s['$ref'].split('/')[-1]
        return res(comps[n],depth) if depth<3 else n
    return s
def show(path):
    op=spec['paths'][path]
    for m,o in op.items():
        print('==',m.upper(),path,'|',o.get('summary'))
        d=o.get('description','')
        print(d[:900])
        rb=o.get('requestBody')
        if rb:
            s=res(list(rb['content'].values())[0]['schema'])
            req=s.get('required',[])
            for k,v in s.get('properties',{}).items():
                v2=res(v,1)
                t=v2.get('type') or ('anyOf:'+','.join(str(res(x,2).get('type',res(x,2).get('title'))) for x in v2.get('anyOf',[])))
                extra={kk:v2[kk] for kk in ('enum','default','minimum','maximum','maxLength') if kk in v2}
                sub=''
                if v2.get('type')=='object' or 'properties' in v2:
                    sub=' {'+', '.join(v2.get('properties',{}).keys())+'}'
                for x in v2.get('anyOf',[]):
                    x2=res(x,1)
                    if 'properties' in x2: sub+=' {'+', '.join(x2['properties'].keys())+'}'
                    if 'enum' in x2: extra['enum']=x2['enum']
                print('  ',('*' if k in req else ' ')+k,':',t,extra,sub,'-',(v2.get('description') or v.get('description') or '')[:260].replace('\n',' '))
        for code,r in o.get('responses',{}).items():
            if code.startswith('2'):
                c=r.get('content',{})
                if c:
                    s=res(list(c.values())[0]['schema'])
                    print('  ->',code,list(s.get('properties',{}).keys()))
for p in sys.argv[1:]: show(p)
