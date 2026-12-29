import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const budgetScript=await readFile(new URL('../public/budget.js',import.meta.url),'utf8');
const budgetSandbox={};vm.runInNewContext(budgetScript,budgetSandbox);
const script=await readFile(new URL('../public/ai.js',import.meta.url),'utf8');
class Node {
 constructor(tag='div'){this.tag=tag;this.children=[];this.listeners={};this.dataset={};this.hidden=false;this.checked=false;this.disabled=false;this.value='';this.text='';}
 set textContent(value){this.text=String(value);this.children=[];}
 get textContent(){return this.text+this.children.map(child=>child.textContent||'').join('');}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.text='';this.children=[...nodes];}
 setAttribute(name,value){this[name]=value;}
 addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}
 async emit(name){for(const fn of this.listeners[name]||[])await fn({preventDefault(){}});}
 querySelectorAll(){return this.choices||[];}
}
const plan={title:'يوم العطاء',activities:[{type:'صدقة',title:'مساهمة خيرية',minutes:30,cost:20,before:[{actor:'والد',task:'اختر جهة تبرع مرخصة'}],during:[{actor:'طفل',task:'جهّز المساهمة'}],after:[{actor:'عائلة',task:'اذكروا ما تعلمتم'}]}]};
async function page(storage=new Map(),parent=true){
 const nodes=new Map();const get=id=>{if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id);};
 get('aiCity').value='جدة';get('aiAge').value='9';get('aiBudget').value='50';get('aiConsent').checked=true;get('aiForm').choices=[{value:'صدقة'}];
 const listeners={};let generationCalls=0;
 const window={HayaBudget:{allocateBudget:budgetSandbox.allocateBudget},hayaContext:{active:true,parent,panel:'flow',step:0,name:parent?'بابا':'سلمان'},addEventListener(type,fn){(listeners[type]??=[]).push(fn);},dispatchEvent(event){for(const fn of listeners[event.type]||[])fn(event);}};
 const document={getElementById:get,createElement:tag=>new Node(tag),createTextNode:text=>({textContent:text})};
 const localStorage={getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)};
 const fetch=async(path)=>{if(path.endsWith('/plan')){generationCalls++;return {ok:true,json:async()=>({plan})};}return {ok:true,json:async()=>({configured:true,owner:true})};};
 vm.runInNewContext(script,{window,document,localStorage,fetch,AbortSignal,CustomEvent});
 await new Promise(resolve=>setImmediate(resolve));
 return {get,window,storage,calls:()=>generationCalls};
}
function descendants(node){return [node,...node.children.flatMap(child=>child instanceof Node?descendants(child):[])];}
test('consent is presented only in the parent flow and children cannot submit generation',async()=>{
 const child=await page(new Map(),false);assert.equal(child.get('aiForm').hidden,false);assert.equal(child.get('parentSetup').hidden,true);assert.equal(child.get('sendSuggestion').hidden,false);assert.equal(child.get('aiConsent').checked,false);assert.equal(child.get('ownerTools').hidden,true);
 await child.get('aiForm').emit('submit');assert.equal(child.calls(),0);
 const parent=await page();assert.equal(parent.get('aiForm').hidden,false);assert.equal(parent.get('generateAI').disabled,false);assert.equal(parent.get('ownerTools').hidden,false);
});
test('task statuses persist after reload and parent tasks become read-only for children',async()=>{
 const first=await page();await first.get('aiForm').emit('submit');assert.equal(first.calls(),1);
 let nodes=descendants(first.get('aiResult'));const statuses=nodes.filter(node=>node.tag==='input'&&node.type==='radio');assert.equal(statuses.length,12);
 assert.deepEqual(statuses.slice(0,4).map(node=>node.value),['تم','لم يتم','غير متاح','غير ضروري']);
 const done=statuses.find(node=>node.name==='task-0:during:0'&&node.value==='تم');done.checked=true;await done.emit('change');assert.match(first.get('aiStatus').textContent,/حُفظت حالة المهمة/);
 const reloaded=await page(first.storage,false);nodes=descendants(reloaded.get('aiResult'));
 const restored=nodes.find(node=>node.tag==='input'&&node.name==='task-0:during:0'&&node.value==='تم');assert.equal(restored.checked,true);
 const taskGroups=nodes.filter(node=>node.className==='task-options');assert.equal(taskGroups[0].disabled,true);assert.equal(taskGroups[1].disabled,false);assert.equal(taskGroups[2].disabled,false);
 assert.match(reloaded.get('aiResult').textContent,/لك يا سلمان/);assert.match(reloaded.get('aiResult').textContent,/1 تم/);
});
