import json,asyncio,edge_tts,os
L=json.load(open('lines.json'))
V={'T':dict(voice='ko-KR-InJoonNeural',rate='+8%',pitch='+0Hz'),'S':dict(voice='ko-KR-SunHiNeural',rate='+12%',pitch='+55Hz')}
sem=asyncio.Semaphore(4)
async def one(k,w,t):
    f=f'a/{k}.mp3'
    if os.path.exists(f) and os.path.getsize(f)>1000:return
    async with sem:
        for n in range(3):
            try: await edge_tts.Communicate(t,**V[w]).save(f);return
            except Exception as e: err=e
        print(k,repr(err)[:300])
async def main(): await asyncio.gather(*(one(k,*v) for k,v in L.items()))
asyncio.run(main())
