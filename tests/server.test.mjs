import test from 'node:test';import assert from 'node:assert/strict';
import {analyzeWithAI,validateInput} from '../server/ai.mjs';
import {makeServer} from '../server/index.mjs';
const input={source:'From: Shop\nWe will refund ₹500 tomorrow.',sourceDate:'2026-12-17',image:null};
test('AI adapter verifies evidence; rejects fabricated evidence',async()=>{
  const good={merchant:'Shop',title:'Refund',category:'Refund',promisedDate:'2026-12-17',dueDate:'2026-12-18',amount:500,currency:'INR',evidence:'We will refund ₹500 tomorrow.',reviewRequired:false};
  const fetcher=async(url,options)=>{assert.equal(url,'https://api.openai.com/v1/responses');const request=JSON.parse(options.body);assert.equal(request.store,false);assert.equal(request.text.format.strict,true);return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({candidates:[good,{...good,evidence:'Fabricated quote'}]})}]}]})};};
  const result=await analyzeWithAI(input,{apiKey:'test-only',fetcher});assert.equal(result.candidates.length,1);assert.equal(result.candidates[0].merchant,'Shop');
});
test('invalid input and no key',async()=>{assert.throws(()=>validateInput({...input,sourceDate:'bad'}));assert.throws(()=>validateInput({...input,image:'https://evil.example/'}));await assert.rejects(()=>analyzeWithAI(input,{apiKey:''}),/not configured/);});
test('HTTP integration serves the demo, validates input and protects endpoint',async(t)=>{
  const server=makeServer({liveAI:true,port:8787,analyze:async()=>({mode:'live',candidates:[]})});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  assert.equal((await fetch(base)).status,200);
  assert.deepEqual(await (await fetch(base+'/api/health')).json(),{ok:true,liveAI:true});
  const post=(value,headers={})=>fetch(base+'/api/analyze',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(value)});
  assert.equal((await post(input,{'Origin':'https://other.example'})).status,403);
  assert.equal((await post({...input,sourceDate:'bad'})).status,400);
  const ok=await post(input);assert.equal(ok.status,200);assert.deepEqual(await ok.json(),{mode:'live',candidates:[]});
  assert.equal((await fetch(base+'/.env')).status,404);
});
test('unconfigured live mode returns 503',async(t)=>{
  const server=makeServer({liveAI:false});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});assert.equal(res.status,503);
});
