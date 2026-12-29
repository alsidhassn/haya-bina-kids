const form=document.getElementById('setupForm');
form.addEventListener('submit',async event=>{
 event.preventDefault();const field=document.getElementById('apiKey'),status=document.getElementById('status'),button=document.getElementById('save');
 button.disabled=true;status.textContent='جارٍ اختبار الاتصال وحفظ المفتاح…';
 try{
  const response=await fetch('/api/ai/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:field.value.trim(),confirm:document.getElementById('confirm').checked})});
  const data=await response.json();if(!response.ok)throw Error(data.error||'تعذر حفظ المفتاح.');
  field.value='';form.hidden=true;status.textContent=data.message;document.getElementById('success').hidden=false;
 }catch(error){status.textContent=error.message||'تعذر الاتصال. تحقق من الإنترنت.';}finally{button.disabled=false;}
});
window.addEventListener('pagehide',()=>{document.getElementById('apiKey').value='';});
