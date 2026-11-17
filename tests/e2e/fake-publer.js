const http=require('http');const log=[];const POSTS=[];let jobs={};
http.createServer((q,s)=>{let b=[];q.on('data',c=>b.push(c));q.on('end',()=>{const body=Buffer.concat(b);const u=q.url;const J=(c,o)=>{s.writeHead(c,{'Content-Type':'application/json'});s.end(JSON.stringify(o))};
 log.push({m:q.method,u,auth:q.headers.authorization,ws:q.headers['publer-workspace-id'],len:body.length});
 if(u.startsWith('/posts?')){const q=new URL('http://x'+u).searchParams;const ids=q.getAll('account_ids[]');return J(200,{posts:POSTS.filter(p=>ids.includes(p.account_id))})}
 if(u==='/__log')return J(200,log);
 if(q.headers.authorization!=='Bearer-API KEYKEYKEYKEY')return J(401,{error:'bad'});
 if(u==='/workspaces')return J(200,[{id:'w1',name:'Beetake'}]);
 if(u==='/accounts')return J(200,[{id:'a1',provider:'instagram',name:'uoow'},{id:'a2',provider:'tiktok',name:'uoow tt'},{id:'a3',provider:'youtube',name:'uoow yt'},{id:'a4',provider:'facebook',name:'uoow fb'}]);
 if(u==='/media')return J(200,{id:'m1',path:'x'});
 if(u.startsWith('/posts/schedule')){const j=JSON.parse(body);const aid=j.bulk.posts[0].accounts[0].id;POSTS.push({account_id:aid,text:Object.values(j.bulk.posts[0].networks)[0].text||'',state:aid==='a4'?'failed':'published_posted',post_link:'https://x/'+aid});const id='j'+Object.keys(jobs).length;jobs[id]={n:0,fail:JSON.stringify(j).includes('"tiktok"')};log.push({post:j,u});return J(200,{job_id:id})}
 if(u.startsWith('/job_status/')){const j=jobs[u.split('/').pop()];j.n++;if(j.n<2)return J(200,{status:'working'});return J(200,{status:'complete',result:{payload:{failures:j.fail?{a2:{message:'privacidade inválida'}}:[]}}})}
 if(u==='/__log')return J(200,log);
 J(404,{error:'nf'})})}).listen(4999);
