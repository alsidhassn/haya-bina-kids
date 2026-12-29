import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';
const origin='https://haya-bina-demo.idarousone.chatgpt.site';
const fakeKey='sk-proj-'+ 'test_only_not_a_real_credential_'.repeat(3);
const auth={'oai-authenticated-user-id':'owner-test','oai-authenticated-user-email':'idarousone@gmail.com'};
function request(path,body,headers={}){return new Request(origin+path,body===undefined?{headers}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});}
async function fixture(){
 const db=new DatabaseSync(':memory:');db.exec(await readFile(new URL('../drizzle/0000_ai_settings.sql',import.meta.url),'utf8'));
 const env={CONFIG_ENCRYPTION_KEY:Buffer.alloc(32,23).toString('base64'),DB:{prepare(sql){return {bind(...args){const statement=db.prepare(sql);return {async first(){return statement.get(...args)||null;},async run(){return statement.run(...args);}};}};}}};
 return {db,env};
}
const completed=text=>new Response(JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text}]}]}),{headers:{'Content-Type':'application/json'}});
test('anonymous setup redirects to platform login; non-owner cannot save or see setup markup',async()=>{
 const {env}=await fixture();let r=await worker.fetch(request('/setup-ai'),env);assert.equal(r.status,302);assert.match(r.headers.get('Location'),/signin-with-chatgpt/);
 r=await worker.fetch(request('/api/ai/setup',{key:fakeKey,confirm:true}),env);assert.equal(r.status,403);
 r=await worker.fetch(request('/setup.html'),env);assert.equal(r.status,404);
 r=await worker.fetch(request('/setup-ai',undefined,{'oai-authenticated-user-id':'other','oai-authenticated-user-email':'other@example.test'}),env);assert.equal(r.status,403);
 r=await worker.fetch(request('/setup-ai',undefined,auth),env);assert.equal(r.status,200);assert.match(await r.text(),/حفظ واختبار الاتصال/);
});
test('cross-origin submissions are rejected before upstream work',async()=>{
 const {env}=await fixture();const r=await worker.fetch(request('/api/ai/setup',{key:fakeKey,confirm:true},{...auth,Origin:'https://evil.test'}),env);assert.equal(r.status,403);
});
test('setup validates with OpenAI, encrypts at rest, and never returns the key',async()=>{
 const {db,env}=await fixture();const original=globalThis.fetch;let calls=0;
 globalThis.fetch=async(url,opts)=>{calls++;assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(opts.headers.Authorization,'Bearer '+fakeKey);assert.equal(JSON.parse(opts.body).store,false);return completed('OK');};
 try{
  const r=await worker.fetch(request('/api/ai/setup',{key:fakeKey,confirm:true},auth),env);assert.equal(r.status,200);assert.equal(calls,1);assert.ok(!(await r.text()).includes(fakeKey));
  const row=db.prepare('SELECT * FROM ai_settings').get();assert.ok(row.ciphertext&&!row.ciphertext.includes(fakeKey));assert.equal(row.iv.length,16);
  const status=await (await worker.fetch(request('/api/ai/status'),env)).json();assert.equal(status.configured,true);assert.equal(status.owner,false);
 }finally{globalThis.fetch=original;}
});
test('missing setup and invalid input fail without fabricating AI results',async()=>{
 const {env}=await fixture();
 let r=await worker.fetch(request('/api/ai/plan',{city:'جدة',age:9,budget:50,types:['صدقة'],consent:true}),env);assert.equal(r.status,503);
 for(const invalid of [{age:2},{budget:-1},{types:['unknown']},{consent:false},{city:'x'.repeat(61)}]){
  r=await worker.fetch(request('/api/ai/plan',{city:'جدة',age:9,budget:50,types:['صدقة'],consent:true,...invalid}),env);assert.equal(r.status,400);
 }
 r=await worker.fetch(new Request(origin+'/api/ai/plan',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'x'.repeat(6000)}),env);assert.equal(r.status,413);
});
test('valid generation decrypts the configured key and limits repeated requests atomically',async()=>{
 const {db,env}=await fixture();const original=globalThis.fetch;let mode='setup',calls=0;
 const plan={title:'يوم العطاء',activities:[{type:'صدقة',title:'سلة عطاء',place:'جهة مرخصة يختارها الوالد',minutes:30,cost:20,before:[{actor:'والد',task:'اختر جهة تبرع مرخصة'}],during:[{actor:'طفل',task:'شارك في تجهيز المساهمة'}],after:[{actor:'طفل',task:'اذكر ما تعلمته'}]}],parent_note:'يراجع الوالد الجهة والكلفة.'};
 globalThis.fetch=async(url,opts)=>{calls++;assert.equal(opts.headers.Authorization,'Bearer '+fakeKey);const payload=JSON.parse(opts.body);if(mode==='plan'){assert.equal(payload.text.format.strict,true);assert.ok(!payload.input.includes('private-name'));}return completed(mode==='setup'?'OK':JSON.stringify(plan));};
 try{
  assert.equal((await worker.fetch(request('/api/ai/setup',{key:fakeKey,confirm:true},auth),env)).status,200);mode='plan';
  const input={city:'جدة',age:9,budget:50,types:['صدقة'],consent:true,name:'private-name'};
  for(let i=0;i<5;i++){const r=await worker.fetch(request('/api/ai/plan',input,{'CF-Connecting-IP':'192.0.2.1'}),env);assert.equal(r.status,200);assert.equal((await r.json()).plan.title,plan.title);}
  const r=await worker.fetch(request('/api/ai/plan',input,{'CF-Connecting-IP':'192.0.2.1'}),env);assert.equal(r.status,429);assert.equal(calls,6);
  const counters=db.prepare('SELECT bucket FROM ai_limits').all();assert.ok(!JSON.stringify(counters).includes('192.0.2.1'));
 }finally{globalThis.fetch=original;}
});
test('provider billing failures are actionable and do not overwrite saved settings',async()=>{
 const {db,env}=await fixture();const original=globalThis.fetch;globalThis.fetch=async()=>new Response('secret provider details '+fakeKey,{status:429});
 try{const r=await worker.fetch(request('/api/ai/setup',{key:fakeKey,confirm:true},auth),env);assert.equal(r.status,429);const text=await r.text();assert.match(text,/رصيد/);assert.ok(!text.includes(fakeKey));assert.equal(db.prepare('SELECT count(*) AS n FROM ai_settings').get().n,0);}finally{globalThis.fetch=original;}
});
test('incomplete, malformed and over-budget results are not accepted',async()=>{
 const {env}=await fixture();env.OPENAI_API_KEY=fakeKey;const original=globalThis.fetch;
 const plan={title:'test',activities:[{type:'صدقة',title:'test',place:'test',minutes:20,cost:51,before:[{actor:'والد',task:'اختر جهة مرخصة'}],during:[{actor:'طفل',task:'شارك في التجهيز'}],after:[{actor:'عائلة',task:'سجّلوا ما تعلمتم'}]}],parent_note:'test'};
 try{
  for(const result of [new Response(JSON.stringify({status:'incomplete',output:[]})),completed('bad json'),completed(JSON.stringify(plan))]){
   globalThis.fetch=async()=>result;const r=await worker.fetch(request('/api/ai/plan',{city:'جدة',age:9,budget:50,types:['صدقة'],consent:true}),env);assert.equal(r.status,502);
  }
 }finally{globalThis.fetch=original;}
});

test('report-style steps and invalid assignees cannot become family checklists',async()=>{
 const {env}=await fixture();env.OPENAI_API_KEY=fakeKey;const original=globalThis.fetch;
 const activity={type:'صدقة',title:'العطاء',place:'جهة مرخصة',minutes:20,cost:0,before:[{actor:'والد',task:'اختر جهة مرخصة'}],during:[{actor:'طفل',task:'شارك في التجهيز'}],after:[{actor:'عائلة',task:'اذكروا ما تعلمتم'}]};
 try{
  for(const before of [['يشرح ولي الأمر للطفل معنى الصدقة'],[{actor:'محكم',task:'راقب الأسرة'}],[{actor:'طفل',task:'x'.repeat(131)}]]){
   globalThis.fetch=async()=>completed(JSON.stringify({title:'يومنا',activities:[{...activity,before}]}));
   const r=await worker.fetch(request('/api/ai/plan',{city:'جدة',age:9,budget:50,types:['صدقة'],consent:true}),env);assert.equal(r.status,502);
  }
 }finally{globalThis.fetch=original;}
});
