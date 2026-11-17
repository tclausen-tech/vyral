import os,sys,time,json,subprocess,tempfile
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.abspath(os.path.join(HERE,'..','..'));TMP=tempfile.mkdtemp(prefix='vyral-e2e-')
from playwright.sync_api import sync_playwright
def ctx(b):
    c=b.new_context(viewport={'width':1920,'height':1080});c.route(lambda u:'googleapis' in u or 'gstatic' in u,lambda r:r.abort());return c
env=dict(os.environ,PORT='3999',DATA_DIR=TMP+'/data',APP_USER='u',APP_PASSWORD='pass12345pass',PUBLER_BASE_URL='http://127.0.0.1:4999',TOKEN_ENC_KEY='k',X_SOURCE='mock',AI_PROVIDER='mock',AI_MOCK_VISION=os.environ.get('VIS','{}'))

f=subprocess.Popen(['node',HERE+'/fake-publer.js']);sv=subprocess.Popen(['node','server.js'],cwd=ROOT,env=env,stdout=subprocess.DEVNULL);time.sleep(2)
try:
 with sync_playwright() as p:
  b=p.chromium.launch();c=b.new_context(viewport={'width':1100,'height':1500});c.route(lambda u:'googleapis' in u or 'gstatic' in u,lambda r:r.abort());pg=c.new_page()
  errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  R=pg.request;B='http://127.0.0.1:3999'
  print(R.post(B+'/api/auth/setup',data={'name':'A','email':'a@a.com','password':'senhaforte123','code':'pass12345pass'}).status)
  print(R.post(B+'/api/publer/connect',data={'key':'KEYKEYKEYKEY'}).status)
  print(R.put(B+'/api/news/settings',data={'skipNoMedia':False}).status)
  print(R.post(B+'/api/news/profiles',data={'handle':'teste','backfill':5}).status);time.sleep(6)
  items=[i for i in R.get(B+'/api/news/items?tab=pendentes').json() if i['stage']=='pronto'];print(len(items))
  sv.kill();time.sleep(1)
  from PIL import Image
  d=TMP+'/data/';os.makedirs(d+'news-media',exist_ok=True);Image.new('RGB',(1200,900),(30,90,160)).save(d+'news-media/t1.jpg')
  db=json.load(open(d+'news.json'));its=db['items'] if isinstance(db['items'],list) else list(db['items'].values())
  for it in its:
   if it['id'] in [i['id'] for i in items[:2]]: it['media']=[{'type':'photo','file':'t1.jpg','mime':'image/jpeg','size':1000,'width':400,'height':300},{'type':'photo','file':'t1.jpg','mime':'image/jpeg','size':1000,'width':1200,'height':900},{'type':'photo','file':'t1.jpg','mime':'image/jpeg','size':1000,'width':1100,'height':800}]
  json.dump(db,open(d+'news.json','w'))
  sv=subprocess.Popen(['node','server.js'],cwd=ROOT,env=env,stdout=subprocess.DEVNULL);time.sleep(2)
  for i in items[:2]:print(R.post(B+'/api/news/items/%s/approve'%i['id']).status)
  pg.goto(B+'/');pg.wait_for_timeout(2000);pg.evaluate("show('news')");pg.wait_for_timeout(500)
  pg.select_option('#amdl','m4');pg.check('#aaccs input[value=a1]');pg.click('#apilot');pg.wait_for_timeout(25000);print(pg.evaluate("[document.getElementById('st').textContent,!!P.bl,busy,PUBGO,location.hash,[...document.querySelectorAll('.cv')].filter(x=>!x.hidden).map(x=>x.id)]"));pg.wait_for_timeout(20000)
  print(pg.inner_text('#astat'));print('TOAST',pg.evaluate("[NF.n,NF.last]"));print('MODEL',pg.evaluate("document.getElementById('card').dataset.m"));pg.screenshot(path=TMP+'/news.png',full_page=True);print(pg.inner_text('#alog'));print(errs)
  print('PEND',[(i['status'],i.get('reviewNote')) for i in R.get(B+'/api/news/items?tab=pendentes').json()][:3])
  print([ (i['job'] and i['job']['status']) for i in R.get(B+'/api/news/items?tab=aprovadas').json()])
  pg.evaluate("show('cards')");pg.wait_for_timeout(800);print(pg.evaluate("[document.getElementById('ttl').value,document.getElementById('cat').value,document.getElementById('mdl').value,document.getElementById('lay').value,[0,1,2].map(n=>document.getElementById('z'+n).value)]"));pg.locator('#card').screenshot(path=TMP+'/ap.png')
  b.close()
finally: sv.kill();f.kill()
