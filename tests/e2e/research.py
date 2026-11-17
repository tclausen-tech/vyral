import os,sys,time,json,subprocess,tempfile
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.abspath(os.path.join(HERE,'..','..'));TMP=tempfile.mkdtemp(prefix='vyral-e2e-')
from playwright.sync_api import sync_playwright
def ctx(b):
    c=b.new_context(viewport={'width':1920,'height':1080});c.route(lambda u:'googleapis' in u or 'gstatic' in u,lambda r:r.abort());return c
env=dict(os.environ,PORT='3997',DATA_DIR=TMP+'/data',APP_USER='u',APP_PASSWORD='pass12345pass',TOKEN_ENC_KEY='k',X_SOURCE='mock',AI_PROVIDER='mock',ALLOW_PRIVATE_FETCH='1',AI_MOCK_SOURCES='["http://127.0.0.1:5055/p1","http://127.0.0.1:5055/p2","http://127.0.0.1:5055/p3","http://127.0.0.1:5055/p4","http://127.0.0.1:5055/p1","http://127.0.0.1:5055/404"]')

f=subprocess.Popen(['node',HERE+'/fake-site.js']);sv=subprocess.Popen(['node','server.js'],cwd=ROOT,env=env,stdout=subprocess.DEVNULL);time.sleep(2)
try:
 with sync_playwright() as p:
  b=p.chromium.launch();c=b.new_context(viewport={'width':1920,'height':1080});c.route(lambda u:'googleapis' in u or 'gstatic' in u,lambda r:r.abort());pg=c.new_page()
  errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  R=pg.request;B='http://127.0.0.1:3997'
  R.post(B+'/api/auth/setup',data={'name':'A','email':'a@a.com','password':'senhaforte123','code':'pass12345pass'})
  pg.goto(B+'/');pg.wait_for_timeout(1500);pg.evaluate("show('content')")
  pg.fill('#cq','casal famoso separação');pg.click('#cgo');pg.wait_for_selector('#cqres:not([hidden])',timeout=30000);pg.wait_for_timeout(800)
  print(pg.inner_text('#cqs')[:120]);print(pg.input_value('#cqh'));print(pg.evaluate("[CW.r.images.length,CW.r.sources.length,CW.sel]"))
  pg.screenshot(path=TMP+'/rs_content.png')
  pg.click('#cqm');pg.wait_for_timeout(2500)
  print(pg.evaluate("[$('ttl').value,$('cat').value,S.map(s=>!!s.el),$('lay').value]"));pg.screenshot(path=TMP+'/rs_card.png')
  r=R.post(B+'/api/research',data={'topic':'x'});print(r.status)
  print('ssrf',R.get(B+'/api/research/aaaaaaaaaaaa/img/0').status);print(errs);b.close()
finally: sv.kill();f.kill()
