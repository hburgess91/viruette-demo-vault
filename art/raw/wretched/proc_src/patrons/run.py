"""scratch runner: same as tools/pixellab.py but logs usage per call. usage: run.py manifest.json [workers]"""
import sys, json, os, time, base64, concurrent.futures as cf
sys.path.insert(0,'/home/user/viruette-demo-vault/tools')
import pixellab as P
def run(entry,palettes):
    out=os.path.join(P.ROOT,'art','raw',entry['id']+'.png')
    if os.path.exists(out): return entry['id'],'exists'
    ep,body=P.build(entry,palettes); t0=time.time()
    res=P.call('POST','/'+ep,body); usage=res.get('usage')
    job=res.get('background_job_id')
    if job:
        while True:
            time.sleep(5); st=P.call('GET',f'/background-jobs/{job}')
            if st.get('status')=='completed': res=st.get('last_response') or {}; usage=usage or res.get('usage') or st.get('usage'); break
            if st.get('status')=='failed': raise RuntimeError(json.dumps(st)[:400])
            if time.time()-t0>1500: raise RuntimeError('timeout')
    imgs=[]; P.collect_images(res,imgs)
    if not imgs: raise RuntimeError('no images '+json.dumps(res)[:300])
    for i,b in enumerate(imgs):
        if b.startswith('data:'): b=b.split(',',1)[1]
        open(out if i==0 else out[:-4]+f'.{i}.png','wb').write(base64.b64decode(b))
    meta=dict(entry); meta['images']=len(imgs); meta['usage']=usage
    if 'extra' in meta and 'last_frame' in meta['extra']: meta['extra']=dict(meta['extra'],last_frame='(base64 omitted)')
    json.dump(meta,open(out[:-4]+'.json','w'),indent=1)
    return entry['id'],f'ok {len(imgs)} img {round(time.time()-t0)}s usage={usage}'
if __name__=='__main__':
    es=json.load(open(sys.argv[1]))['assets']; pal=P.load_palettes()
    with cf.ThreadPoolExecutor(int(sys.argv[2]) if len(sys.argv)>2 else 3) as ex:
        futs={ex.submit(run,e,pal):e for e in es}
        for fu in cf.as_completed(futs):
            try: print(*fu.result(),flush=True)
            except Exception as e: print(futs[fu]['id'],'ERROR',str(e)[:500],flush=True)
