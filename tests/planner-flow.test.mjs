import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {parseHTML} from 'linkedom';
const root=new URL('../public/',import.meta.url);
async function planner(){
 const {window,document}=parseHTML(await readFile(new URL('index.html',root),'utf8'));
 Object.defineProperty(window.HTMLInputElement.prototype,'checked',{get(){return this.hasAttribute('checked');},set(value){if(value)this.setAttribute('checked','');else this.removeAttribute('checked');},configurable:true});
 window.HTMLElement.prototype.scrollIntoView=function(){};
 window.HTMLInputElement.prototype.reportValidity=function(){return this.value!==''&&Number(this.value)>=0&&Number(this.value)<=1000;};
 window.scrollTo=()=>{};window.open=()=>{};
 const values=new Map();const localStorage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};
 const sandbox={window,document,localStorage,crypto:globalThis.crypto,TextEncoder,Intl,URL,URLSearchParams,AbortSignal,CustomEvent:window.CustomEvent,Image:class{},console};
 sandbox.fetch=async path=>({ok:true,json:async()=>path.endsWith('/status')?{configured:true,owner:false}:{plan:{title:'خطة الأسرة',activities:['طلعة','صدقة','زيارة قريب','زيارة مريض'].map(type=>({type,title:type,place:'مكان تختاره الأسرة',minutes:30,cost:0,before:[{actor:'والد',task:'نسّق الموعد'}],during:[{actor:'طفل',task:'شارك مع عائلتك'}],after:[{actor:'عائلة',task:'سجّلوا إنجازكم'}]}))}}});
 const context=vm.createContext(sandbox);
 for(const name of ['budget.js','haya-app-v5.js','ai.js'])vm.runInContext(await readFile(new URL(name,root),'utf8'),context,{filename:name});
 await new Promise(resolve=>setImmediate(resolve));
 return {window,document,context,get:id=>document.getElementById(id),run:code=>vm.runInContext(code,context)};
}
function selectAll(page,budget=200){for(const input of page.get('choices').querySelectorAll('input')){input.checked=true;input.dispatchEvent(new page.window.Event('change'));}page.get('aiBudget').value=String(budget);page.get('aiBudget').dispatchEvent(new page.window.Event('input'));}
test('manual planning uses one activity picker and one editable budget through review and back',async()=>{
 const p=await planner();p.run('login(0)');selectAll(p);
 assert.equal(p.document.querySelectorAll('#choices').length,1);assert.equal(p.document.querySelectorAll('[name=aiType]').length,4);assert.equal(p.get('flow').hidden,true);
 p.get('manualPlan').onclick();assert.equal(p.get('plan').hidden,false);assert.equal(p.get('aiForm').hidden,true);assert.equal(p.get('budget').type,'hidden');assert.equal(p.get('budget').value,'200');
 assert.deepEqual(JSON.parse(p.run('JSON.stringify(rows.map(row=>Number(row.cost.value)))')),[100,50,30,20]);assert.equal(p.get('destinations').querySelectorAll('output').length,4);
 p.run("rows.forEach(row=>{row.place.value='مكان مناسب في جدة';row.travel.value='10';})");
 p.get('flow').onsubmit({preventDefault(){}});assert.equal(p.get('review').hidden,false);
 p.get('approve').checked=true;p.get('flow').onsubmit({preventDefault(){}});
 assert.equal(p.run('state.plan.budget'),'200');assert.equal(p.run('state.plan.stops.reduce((sum,stop)=>sum+Number(stop.cost),0)'),200);
 p.get('back').onclick();p.get('back').onclick();p.get('back').onclick();assert.equal(p.get('aiForm').hidden,false);assert.equal(p.get('aiBudget').value,'200');assert.equal(p.run('rows.filter(row=>row.check.checked).length'),4);
});
test('children submit their choices from that same picker without budget or consent inputs',async()=>{
 const p=await planner();p.run('login(2)');assert.equal(p.get('parentSetup').hidden,true);assert.equal(p.get('aiBudget').disabled,true);assert.equal(p.get('aiConsent').disabled,true);assert.equal(p.get('flow').hidden,true);
 const check=p.get('choices').querySelector('input');check.checked=true;p.get('aiForm').dispatchEvent(new p.window.Event('submit',{cancelable:true}));
 assert.deepEqual(JSON.parse(p.run('JSON.stringify(state.suggestions)')),['طلعة']);
});
test('AI transfers chosen activities and allocated amounts without a second selection or budget entry',async()=>{
 const p=await planner();p.run('login(0)');selectAll(p,50);p.get('aiCity').value='جدة';p.get('aiConsent').checked=true;
 p.get('aiForm').dispatchEvent(new p.window.Event('submit',{cancelable:true}));await new Promise(resolve=>setImmediate(resolve));
 assert.equal(p.get('useAI').hidden,false);p.get('useAI').dispatchEvent(new p.window.Event('click'));
 assert.equal(p.get('plan').hidden,false);assert.equal(p.get('aiForm').hidden,true);assert.equal(p.get('budget').value,'50');assert.deepEqual(JSON.parse(p.run('JSON.stringify(rows.map(row=>Number(row.cost.value)))')),[25,12.5,7.5,5]);
 p.get('back').onclick();assert.equal(p.get('aiForm').hidden,false);assert.equal(p.get('aiBudget').value,'50');
 p.get('aiBudget').value='100';p.get('aiBudget').dispatchEvent(new p.window.Event('input'));assert.equal(p.get('useAI').disabled,true);
});
