// Serve the local workshop on a separate origin without account or sync access.
import {createServer} from 'node:http';
import {request} from 'node:http';
const port=Number(process.env.DEMO_PORT)||8796;
const upstreamPort=Number(process.env.LOCAL_PORT)||8794;
if(port===upstreamPort)throw Error('La demo necesita un puerto distinto del taller.');
createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const path=new URL(req.url,'http://localhost').pathname;
  if(req.method==='GET'&&path==='/api/supporters'){
    res.setHeader('Content-Type','application/json');
    return res.end(JSON.stringify({ok:true,count:0,supporter:false}));
  }
  if(req.method==='GET'&&(path==='/api/auth/me'||(path==='/api/workshop'&&new URL(req.url,'http://localhost').searchParams.get('bootstrap')==='1'))){
    res.setHeader('Content-Type','application/json');
    return res.end(JSON.stringify({ok:true,demo:true,user:null,otherSessions:0}));
  }
  if(path.startsWith('/api/')||req.method!=='GET'){
    res.writeHead(403);return res.end();
  }
  const upstream=request({hostname:'127.0.0.1',port:upstreamPort,path:req.url},response=>{
    for(const header of ['content-type','location'])if(response.headers[header])res.setHeader(header,response.headers[header]);
    res.writeHead(response.statusCode);
    response.pipe(res);
  });
  upstream.on('error',()=>{res.writeHead(502);res.end('Iniciá el taller local en el puerto '+upstreamPort+'.')});
  upstream.end();
}).listen(port,'127.0.0.1');
