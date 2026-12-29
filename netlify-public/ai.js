const aiForm=document.getElementById('aiForm');
const aiStatus=document.getElementById('aiStatus');
const taskStorageKey='haya-bina-family-tasks-v2';
const taskStatuses=['تم','لم يتم','غير متاح','غير ضروري'];
let context=window.hayaContext||{active:false,parent:false,panel:'flow',name:''};
let ready=false,siteOwner=false,busy=false;
let saved=(()=>{try{const value=JSON.parse(localStorage.getItem(taskStorageKey)||'null');return value?.version===2&&validPlan(value.plan)?value:null;}catch{return null;}})();
let latestPlan=saved?.plan||null;
let taskState=saved?.statuses||{};
function validPlan(plan){
 return plan&&typeof plan.title==='string'&&Array.isArray(plan.activities)&&plan.activities.length>0&&plan.activities.every(item=>['before','during','after'].every(phase=>Array.isArray(item[phase])&&item[phase].every(entry=>entry&&typeof entry.task==='string'&&['طفل','والد','عائلة'].includes(entry.actor))));
}
function saveTasks(){
 try{localStorage.setItem(taskStorageKey,JSON.stringify({version:2,plan:latestPlan,statuses:taskState}));return true;}
 catch{aiStatus.textContent='تعذر حفظ التغييرات. احتفظ بهذه الصفحة مفتوحة وحاول مجددًا.';return false;}
}
function element(tag,text,className){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;}
function setupMatchesPlan(){
 if(!latestPlan)return false;
 const chosen=Array.from(aiForm.querySelectorAll('[name=aiType]:checked'),input=>input.value);
 return Number(document.getElementById('aiBudget').value)===Number(latestPlan.budget)&&chosen.length===latestPlan.activities.length&&latestPlan.activities.every(item=>chosen.includes(item.type));
}
function updateContext(next){
 const wasParent=context.parent;const previousName=context.name;context=next;const step=context.step||0;
 document.getElementById('aiPanel').hidden=!context.active||context.panel!=='flow'||(context.parent&&step>0&&!latestPlan);
 aiForm.hidden=!context.active||step>0;
 document.getElementById('parentSetup').hidden=!context.parent;
 document.getElementById('parentActions').hidden=!context.parent;
 document.getElementById('allocationPreview').hidden=!context.parent;
 document.getElementById('sendSuggestion').hidden=context.parent;
 for(const id of ['aiCity','aiAge','aiBudget','aiConsent'])document.getElementById(id).disabled=!context.parent;
 document.getElementById('aiTitle').textContent=context.parent&&step===0?'رتّب يوم عائلتكم':'مهام يومنا';
 document.getElementById('aiGreeting').textContent=!context.active?'':context.parent?(step===0?context.name+'، اختر الأنشطة وحدد الميزانية مرة واحدة. نوزّع المبلغ تلقائيًا.':'تابعوا مهام الأنشطة هنا، وأكملوا الوجهات أدناه.') :context.name+'، اختر الأنشطة وأرسل اقتراحك للعائلة، ثم تابع مهامك هنا.';
 document.getElementById('ownerTools').hidden=!siteOwner||!context.parent;
 document.getElementById('generateAI').disabled=!ready||busy||!context.parent;
 document.getElementById('useAI').hidden=!latestPlan||!context.parent||step>0;
 document.getElementById('useAI').disabled=!setupMatchesPlan();
 document.getElementById('taskDetails').hidden=!latestPlan;
 document.getElementById('taskDetails').open=!context.parent||step===0||step===3;
 if(!context.parent)document.getElementById('aiConsent').checked=false;
 if(!latestPlan&&!context.parent&&context.active)aiStatus.textContent='اختر نشاطًا أو أكثر، ثم اضغط «أرسل اقتراحي للعائلة».';
 if(context.parent&&!wasParent&&!latestPlan)aiStatus.textContent=ready?'اضغط «جهّز خطة عائلتنا» بعد اختيار الأنشطة.':'يمكنك تحديد الوجهات دون اقتراح حتى يتاح الاتصال.';
 if(context.parent!==wasParent||context.name!==previousName)renderPlan();
}
function summary(node){
 let total=0,done=0,skipped=0,marked=0;
 latestPlan.activities.forEach((activity,index)=>['before','during','after'].forEach(phase=>activity[phase].forEach((entry,i)=>{
  total++;const status=taskState[index+':'+phase+':'+i]?.status;
  if(status){marked++;if(status==='تم')done++;if(status==='غير ضروري')skipped++;}
 })));
 node.textContent='مهامنا: '+done+' تم · '+(total-marked)+' بانتظار اختيار الحالة'+(skipped?' · '+skipped+' غير ضروري':'');
}
function renderPlan(){
 const result=document.getElementById('aiResult');result.replaceChildren();
 if(!latestPlan)return;
 result.append(element('h3',latestPlan.title));
 const progress=element('p',undefined,'ai-progress');progress.setAttribute('role','status');summary(progress);result.append(progress);
 latestPlan.activities.forEach((activity,index)=>{
  const card=element('article',undefined,'card');card.append(element('h3',activity.title));
  card.append(element('p',activity.minutes+' دقيقة · '+activity.cost+' ريال مخصصة'+(activity.percentage!==undefined?' · '+activity.percentage+'٪ من الميزانية':'')));
  for(const [phase,label] of [['before','قبل النشاط'],['during','أثناء النشاط'],['after','بعد النشاط']]){
   card.append(element('h4',label));
   activity[phase].forEach((entry,i)=>{
    const key=index+':'+phase+':'+i;const selected=taskState[key];
    const task=element('div',undefined,'ai-task');task.dataset.status=selected?.status||'';
    const who=entry.actor==='والد'?'للأب أو الأم':entry.actor==='عائلة'?'للعائلة معًا':context.parent?'للأبناء':'لك يا '+context.name;
    task.append(element('div',who,'task-person'));task.append(element('p',entry.task));
    const options=element('fieldset',undefined,'task-options');options.append(element('legend','ما حالة المهمة؟'));
    const mayEdit=context.active&&(context.parent||entry.actor!=='والد');options.disabled=!mayEdit;
    const caption=element('p',selected?.by?'سجّلها: '+selected.by:'', 'task-caption');
    for(const status of taskStatuses){
     const label=element('label');const input=document.createElement('input');input.type='radio';input.name='task-'+key;input.value=status;input.checked=selected?.status===status;
     input.addEventListener('change',()=>{
      const previous=taskState[key];taskState[key]={status,by:context.name};
      if(!saveTasks()){if(previous)taskState[key]=previous;else delete taskState[key];renderPlan();return;}
      task.dataset.status=status;caption.textContent='سجّلها: '+context.name;summary(progress);aiStatus.textContent='حُفظت حالة المهمة: '+status+'.';
     });label.append(input,document.createTextNode(status));options.append(label);
    }
    task.append(options,caption);card.append(task);
   });
  }
  result.append(card);
 });
}
async function checkAI(){
 try{const response=await fetch('/api/ai/status');if(!response.ok)throw Error();const data=await response.json();ready=data.configured;siteOwner=data.owner;
  if(context.parent)aiStatus.textContent=ready?'اختر الأنشطة وحدد الميزانية، ثم اضغط «جهّز خطة عائلتنا».':'اختر الأنشطة وحدد الميزانية، ثم أكمل تحديد الوجهات دون اقتراح.';
 }catch{if(context.parent)aiStatus.textContent='تعذر إعداد الاقتراح الآن. يمكنك إكمال تحديد الوجهات دون اقتراح.';}
 updateContext(context);
}
window.addEventListener('haya-context',event=>updateContext(event.detail));
aiForm.addEventListener('submit',async event=>{
 event.preventDefault();if(busy)return;
 if(!context.parent){window.dispatchEvent(new CustomEvent('haya-child-suggestions'));return;}
 busy=true;document.getElementById('generateAI').disabled=true;
 aiStatus.textContent='نجهّز مهام عائلتكم…';
 try{
  const input={city:document.getElementById('aiCity').value.trim(),age:Number(document.getElementById('aiAge').value),budget:Number(document.getElementById('aiBudget').value),types:Array.from(aiForm.querySelectorAll('[name=aiType]:checked'),el=>el.value),consent:document.getElementById('aiConsent').checked};
  if(!input.types.length)throw Error('اختر نشاطًا واحدًا على الأقل.');
  const response=await fetch('/api/ai/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(70000)});
  const data=await response.json();if(!response.ok)throw Error(data.error||'لم تكتمل الخطة.');
  if(!validPlan(data.plan))throw Error('تعذر ترتيب المهام. اضغط «جهّز خطة عائلتنا» للمحاولة مجددًا.');
  const allocations=window.HayaBudget.allocateBudget(input.budget,input.types);
  latestPlan={...data.plan,budget:input.budget,activities:data.plan.activities.map(item=>{const share=allocations.find(share=>share.type===item.type);return {...item,cost:share.amount,percentage:share.percentage};})};taskState={};
  const savedOK=saveTasks();renderPlan();updateContext(context);
  if(savedOK)aiStatus.textContent='ابدؤوا بمهام «قبل النشاط»، واختاروا حالة كل مهمة.';
 }catch(error){aiStatus.textContent=error.name==='TimeoutError'?'تأخر إعداد المهام. حاول مجددًا.':error.message||'تعذر الاتصال. حاول مجددًا.';}finally{busy=false;document.getElementById('generateAI').disabled=!ready||!context.parent;}
});
document.getElementById('useAI').addEventListener('click',()=>{
 if(latestPlan&&context.parent&&setupMatchesPlan())window.dispatchEvent(new CustomEvent('haya-ai-plan',{detail:latestPlan}));
});
window.addEventListener('storage',event=>{
 if(event.key!==taskStorageKey)return;
 try{const next=JSON.parse(event.newValue||'null');if(next?.version===2&&validPlan(next.plan)){latestPlan=next.plan;taskState=next.statuses||{};renderPlan();updateContext(context);}}catch{}
});
window.addEventListener('haya-setup-change',()=>{
 updateContext(context);
 if(latestPlan&&context.parent&&!setupMatchesPlan())aiStatus.textContent='تغيّرت الاختيارات. اضغط «جهّز خطة عائلتنا» لتحديث المهام، أو أكمل تحديد الوجهات دون اقتراح.';
});
function clearGuide(){latestPlan=null;taskState={};saveTasks();renderPlan();updateContext(context);}
window.addEventListener('haya-manual-plan',clearGuide);
window.addEventListener('haya-new-plan',clearGuide);
renderPlan();updateContext(context);checkAI();
