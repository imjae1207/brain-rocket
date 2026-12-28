import json,base64,subprocess,os
L=json.load(open('lines.json'));out={}
for k,(w,t) in L.items():
    f=f'b/{k}.mp3';d=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]))
    out[k]=[w,t,round(d,2),base64.b64encode(open(f,'rb').read()).decode()]
conn=open('conn.js',encoding='utf-8').read().replace('바탕화면 폴더의 뇌파로켓.exe를 다시 더블클릭해 주세요.','뇌파로켓 프로그램을 다시 더블클릭해 주세요.')
js=open('game.js',encoding='utf-8').read().replace('@@CONN@@',conn).replace('@@DRAW@@',open('draw.js',encoding='utf-8').read())
page=open('page.html',encoding='utf-8').read()
chars=''.join(sorted(set(page+js+''.join(t for _,t in L.values()))|set(map(chr,range(32,127)))))
open('chars.txt','w',encoding='utf-8').write(chars)
subprocess.check_call(['v/bin/pyftsubset','jua.ttf','--text-file=chars.txt','--flavor=woff2','--output-file=jua.woff2'])
page=page.replace('@@FONT@@',base64.b64encode(open('jua.woff2','rb').read()).decode()).replace('@@LINES@@',json.dumps(out,ensure_ascii=False)).replace('@@JS@@',js)
open('index.html','w',encoding='utf-8').write(page);print(len(page.encode()),os.path.getsize('jua.woff2'))
