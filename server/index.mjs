import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {analyzeWithAI,configuration,validateInput} from './ai.mjs';

const files=new Map([
  ['/',['index.html','text/html; charset=utf-8']],
  ['/index.html',['index.html','text/html; charset=utf-8']],
  ['/styles.css',['styles.css','text/css; charset=utf-8']],
  ['/app.mjs',['app.mjs','text/javascript; charset=utf-8']],
  ['/engine.mjs',['engine.mjs','text/javascript; charset=utf-8']]
]);
const maxBody=6_000_000;
const security={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Permissions-Policy':'camera=(self), microphone=()','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
function respond(res,status,data){res.writeHead(status,{...security,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function jsonBody(req){
  let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>maxBody){throw Object.assign(new Error('Request is too large.'),{status:413});}chunks.push(chunk);}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Object.assign(new Error('Invalid JSON.'),{status:400});}
}
export function makeServer({analyze=analyzeWithAI,liveAI=Boolean(configuration.apiKey),port=Number(process.env.PORT||8787)}={}){
  let inflight=0;const attempts=[];
  return createServer(async(req,res)=>{
    try{
      const path=new URL(req.url,'http://localhost').pathname;
      if(req.method==='GET'&&path==='/api/health')return respond(res,200,{ok:true,liveAI});
      if(req.method==='POST'&&path==='/api/analyze'){
        // Origin checking and localhost binding protect a developer's API key from arbitrary websites.
        const origin=req.headers.origin;if(origin&&!['http://localhost:'+port,'http://127.0.0.1:'+port,'http://[::1]:'+port].includes(origin))return respond(res,403,{error:'Cross-origin requests are not allowed.'});
        if(!req.headers['content-type']?.startsWith('application/json'))return respond(res,415,{error:'Send application/json.'});
        if(!liveAI)return respond(res,503,{error:'Live AI is not configured. Start the included Node server with OPENAI_API_KEY.'});
        while(attempts.length&&Date.now()-attempts[0]>60_000)attempts.shift();
        if(inflight>=2||attempts.length>=10)return respond(res,429,{error:'Rate limit reached. Try again in a minute.'});
        attempts.push(Date.now());inflight++;
        try{const body=await jsonBody(req);try{validateInput(body);}catch(e){return respond(res,400,{error:e.message});}const result=await analyze(body);return respond(res,200,result);}catch(e){return respond(res,e.status||502,{error:e.status?e.message:'Live analysis failed. '+(e.message.startsWith('Model')?e.message:'Check server configuration and try again.')});}finally{inflight--;}
      }
      if(req.method!=='GET'&&req.method!=='HEAD')return respond(res,405,{error:'Method not allowed.'});
      const file=files.get(path);if(!file)return respond(res,404,{error:'Not found.'});
      const bytes=await readFile(new URL('../docs/'+file[0],import.meta.url));
      res.writeHead(200,{...security,'Content-Type':file[1],'Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:bytes);
    }catch{if(!res.headersSent)respond(res,500,{error:'Server error.'});else res.end();}
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||8787);
  // Do not expose an unauthenticated model endpoint to the public internet.
  makeServer({port}).listen(port,'127.0.0.1',()=>console.log('PromiseGap at http://127.0.0.1:'+port+' · live AI '+(configuration.apiKey?'enabled':'disabled')));
}
