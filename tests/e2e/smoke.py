import os,sys,time,json,subprocess,tempfile
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.abspath(os.path.join(HERE,'..','..'));TMP=tempfile.mkdtemp(prefix='vyral-e2e-')
from playwright.sync_api import sync_playwright
def ctx(b):
    c=b.new_context(viewport={'width':1920,'height':1080});c.route(lambda u:'googleapis' in u or 'gstatic' in u,lambda r:r.abort());return c
env=dict(os.environ,PORT='3998',DATA_DIR=TMP+'/data',APP_USER='u',APP_PASSWORD='pass12345pass',TOKEN_ENC_KEY='k',X_SOURCE='mock',AI_PROVIDER='mock')

sv=subprocess.Popen(['node','server.js'],cwd=ROOT,env=env,stdout=subprocess.DEVNULL);time.sleep(2)
try:
 with sync_playwright() as p:
  b=p.chromium.launch();c=b.new_context(viewport={'width':1920,'height':1080});c.route(lambda u:'googleapis' in u or 'gstatic' in u,lambda r:r.abort());pg=c.new_page()
  errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('response',lambda r:r.status>=400 and errs.append('HTTP %s %s'%(r.status,r.url)))
  R=pg.request;B='http://127.0.0.1:3998'
  print(R.post(B+'/api/auth/setup',data={'name':'A','email':'a@a.com','password':'senhaforte123','code':'pass12345pass'}).status)
  print('trav',R.get(B+'/assets/..%2fserver.js').status, R.get(B+'/assets/js/00-base-navegacao.js').status)
  pg.goto(B+'/');pg.wait_for_timeout(2000)
  for v in ['cards','news','pub','content','team']:
    pg.evaluate("show('%s')"%v);pg.wait_for_timeout(400);pg.screenshot(path=TMP+'/sm_%s.png'%v)
  print(errs);b.close()
finally: sv.kill()
