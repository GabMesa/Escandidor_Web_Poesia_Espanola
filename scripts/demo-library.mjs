// Serve the local workshop on a separate origin without account or sync access.
import {createServer} from 'node:http';
import {request} from 'node:http';
createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/api/auth/me'){
    res.setHeader('Content-Type','application/json');
    return res.end(JSON.stringify({ok:true,user:null,otherSessions:0}));
  }
  if(path.startsWith('/api/')||req.method!=='GET'){
    res.writeHead(403);return res.end();
  }
  const upstream=request({hostname:'127.0.0.1',port:8794,path:req.url},response=>{
    for(const header of ['content-type','location'])if(response.headers[header])res.setHeader(header,response.headers[header]);
    res.writeHead(response.statusCode);
    response.pipe(res);
  });
  upstream.on('error',()=>{res.writeHead(502);res.end('Iniciá el taller local en el puerto 8794.')});
  upstream.end();
}).listen(8796,'127.0.0.1');
