const http=require('http'),fs=require('fs');
http.createServer((q,s)=>{
 const m=/^\/p(\d)$/.exec(q.url);
 if(m){s.writeHead(200,{'Content-Type':'text/html'});return s.end(`<html><head><title>Titulo ${m[1]}</title><meta property="og:title" content="Fonte ${m[1]}: Casal famoso anuncia separação"><meta property="og:site_name" content="Portal ${m[1]}"><meta property="og:image" content="/img${m[1]}.jpg"></head><body>x</body></html>`)}
 if(q.url==='/p4'){s.writeHead(200,{'Content-Type':'text/html'});return s.end('<meta property="og:image" content="/small.png"><title>Pequena</title>')}
 const i=/^\/img(\d)\.jpg$/.exec(q.url);if(i){s.writeHead(200,{'Content-Type':'image/jpeg'});return s.end(fs.readFileSync(__dirname+`/rs${i[1]}.jpg`))}
 if(q.url==='/small.png'){s.writeHead(200,{'Content-Type':'image/png'});return s.end(fs.readFileSync(__dirname+'/rs_small.png'))}
 s.writeHead(404);s.end()}).listen(5055);
