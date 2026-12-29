import {test} from 'node:test';
import assert from 'node:assert/strict';
import handler from '../netlify/functions/family-ai.mjs';
const origin='https://haya-bina-kids.netlify.app';
test('the public API proxy permits only app endpoints and rejects cross-origin writes',async()=>{
 let r=await handler(new Request(origin+'/api/ai/setup',{method:'POST'}),{});assert.equal(r.status,404);
 r=await handler(new Request(origin+'/api/ai/plan',{method:'POST',headers:{Origin:'https://other.test','Content-Type':'application/json'},body:'{}'}),{});assert.equal(r.status,403);
});
test('proxy strips owner identity and authenticates its visitor token without forwarding browser cookies',async()=>{
 const savedFetch=globalThis.fetch;globalThis.Netlify={env:{get:()=> 'unit-test-shared-secret'}};
 let captured;
 globalThis.fetch=async(url,init)=>{captured={url,init};return new Response(JSON.stringify({configured:true,owner:true}));};
 try{
  const r=await handler(new Request(origin+'/api/ai/status',{headers:{Cookie:'private=value',Authorization:'private'}}),{ip:'192.0.2.1'});
  assert.deepEqual(await r.json(),{configured:true,owner:false});assert.equal(captured.init.headers.Cookie,undefined);assert.equal(captured.init.headers.Authorization,undefined);assert.match(captured.init.headers['X-Haya-Visitor'],/^[a-f0-9]{64}$/);assert.ok(!JSON.stringify(captured).includes('192.0.2.1'));
 }finally{globalThis.fetch=savedFetch;delete globalThis.Netlify;}
});
