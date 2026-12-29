const by = id => document.getElementById(id);
const svgIcon=paths=>'<svg viewBox="0 0 32 32" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
const activities = [
 [svgIcon('<path d="M16 26V16m-5 10h10M10 12a6 6 0 1 1 12 0 5 5 0 0 1-2 10H12a5 5 0 0 1-2-10Z"/>'),'طلعة'],
 [svgIcon('<path d="M5 21h5l5 4h6l6-7a2 2 0 0 0-3-2l-4 4m-10-2h7a2 2 0 0 1 0 4h-2M5 18v9m12-14c-5-3-6-6-4-8 2-2 4 0 4 1 1-2 3-3 5-1 3 3-1 6-5 8Z"/>'),'صدقة'],
 [svgIcon('<path d="m4 15 12-10 12 10M7 13v14h18V13M13 27v-9h6v9"/>'),'زيارة قريب'],
 [svgIcon('<path d="M16 27C5 20 2 14 6 9c3-4 8-2 10 1 2-3 7-5 10-1 4 5 1 11-10 18Z"/><path d="M10 16h4l2-4 3 8 2-4h3"/>'),'زيارة مريض']
];
const familyAvatar=svgIcon('<circle cx="16" cy="10" r="5"/><path d="M6 28v-3a10 10 0 0 1 20 0v3"/>');
const pages = ['choose','plan','review','track','result'];
const buttons = ['إعداد الخطة','معاينة الخطة','اعتماد الخطة والبدء','عرض إنجاز عائلتنا','ابدأ خطة جديدة'];
let step = 0, rows = [], finish = 0;
const familyKey = 'haya-bina-demo-family-v1';
const initialFamily = [
 {name:'بابا', icon:'👨', parent:true}, {name:'ماما', icon:'👩', parent:true},
 {name:'سلمان', icon:'🧒'}, {name:'نورة', icon:'👧'}, {name:'ريم', icon:'🧒'}
];
const defaults = {family:initialFamily, pin:null, plan:null, suggestions:[], background:null, earthDestination:null};
let state = (() => {
 try { return {...defaults, ...JSON.parse(localStorage.getItem(familyKey) || 'null')}; }
 catch { return {...defaults}; }
})();
let active = null, panel = 'flow', pendingParent = null, sceneReference = null;
const parent = () => active !== null && state.family[active].parent;
function persist(next) {
 try { localStorage.setItem(familyKey, JSON.stringify(next)); }
 catch { return false; }
 state = next;
 return true;
}
function launch(url) { window.open(url,'_blank','noopener,noreferrer'); }
function mapsUrl(value) {
 try {
   const parsed = new URL(value);
   const shared = ['maps.app.goo.gl','maps.google.com'].includes(parsed.hostname) ||
     (parsed.hostname === 'www.google.com' && parsed.pathname.startsWith('/maps'));
   if (parsed.protocol === 'https:' && shared) return parsed.href;
 } catch {}
 return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(value);
}
function renderHome() {
 by('members').replaceChildren();
 state.family.forEach((person, index) => {
   const button = document.createElement('button');
   button.type = 'button';
   button.className = 'member';
   const avatar = document.createElement(person.photo ? 'img' : 'span');
   avatar.className = 'avatar';
   if (person.photo) { avatar.src = person.photo; avatar.alt = ''; }
   else { avatar.innerHTML = familyAvatar; avatar.setAttribute('aria-hidden','true'); }
   button.append(avatar, document.createTextNode(person.name));
   const caption=document.createElement('small');caption.textContent=person.parent?'تنظيم واعتماد':'اختيار وإنجاز';button.append(caption);
   button.onclick = () => enter(index);
   by('members').append(button);
 });
}
function login(index) {
 active = index;
 step = 0;
 panel = 'flow';
 const plan = state.plan;
 const picks = parent() && state.suggestions.length ? state.suggestions : parent() && state.setup?.types ? state.setup.types : plan?.stops.map(stop => stop.name) || (parent()?['طلعة','صدقة']:[]);
 rows.forEach(row => {
   const saved = plan?.stops.find(stop => stop.name === row.name);
   row.check.checked = picks.includes(row.name);
   for (const key of ['place','coords','travel','duration','cost']) row[key].value = saved?.[key] ?? '';
 });
 by('start').value = plan?.start || '16:00';
 by('aiBudget').value = state.setup?.budget ?? plan?.budget ?? state.aiGuide?.budget ?? '50';
 refreshBudget();
 by('origin').value = plan?.origin || '';
 by('estimateStatus').textContent = '';
 show();
}
function enter(index) {
 if (!state.family[index].parent) { login(index); return; }
 pendingParent = index;
 by('gateTitle').textContent = state.pin ? 'دخول الوالدين' : 'أنشئ رمز الوالدين لهذا الجهاز';
 by('pin').value = '';
 by('pinStatus').textContent = '';
 const gate = by('gate');
 if (typeof gate.showModal === 'function') gate.showModal();
 else { gate.setAttribute('open',''); by('pin').focus(); }
}
async function pinHash(pin, salt) {
 const bytes = new TextEncoder().encode(salt + ':' + pin);
 const hash = await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2,'0')).join('');
}
by('pinForm').onsubmit = async event => {
 event.preventDefault();
 const button = event.submitter;
 if (button) button.disabled = true;
 const index = pendingParent;
 const code = by('pin').value;
 try {
   const stored = state.pin;
   const salt = stored?.salt || Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2,'0')).join('');
   const hash = await pinHash(code,salt);
   if (!by('gate').hasAttribute('open') || index !== pendingParent) return;
   if (stored && hash !== stored.hash) { by('pinStatus').textContent = 'الرمز غير صحيح.'; return; }
   if (!stored && !persist({...state,pin:{salt,hash}})) { by('pinStatus').textContent = 'تعذر حفظ الرمز على هذا المتصفح.'; return; }
   closeParentGate();
   login(index);
 } catch { by('pinStatus').textContent = 'تعذر التحقق من الرمز. افتح المنصة من رابطها الآمن.'; }
 finally { if (button) button.disabled = false; }
};
function closeParentGate() {
 const gate = by('gate');
 if (typeof gate.close === 'function') gate.close();
 else gate.removeAttribute('open');
}
by('closeGate').onclick = () => closeParentGate();
by('switch').onclick = () => { active = null; panel = 'flow'; clearScene(); renderHome(); show(); };
by('profiles').onclick = () => { if (parent()) { panel = 'profiles'; renderEditors(); show(); } };
by('closeProfiles').onclick = () => { panel = 'flow'; show(); };
async function readPhoto(file, size=480) {
 if (!file) throw Error('photo');
 if (file.size > 20 * 1024 * 1024) throw Error('photo-size');
 const mime = file.type.startsWith('image/') ? file.type :
   ({jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',avif:'image/avif'})[file.name.split('.').pop().toLowerCase()];
 if (!mime) throw Error('photo');
 const data = await new Promise((resolve,reject) => {
   const reader = new FileReader();
   reader.onload = () => resolve(reader.result);
   reader.onerror = reader.onabort = reject;
   reader.readAsDataURL(file.slice(0,file.size,mime));
 });
 const picture = await loadImage(data);
 const ratio = Math.min(1, size / Math.max(picture.naturalWidth,picture.naturalHeight));
 const canvas = document.createElement('canvas');
 canvas.width = Math.max(1, Math.round(picture.naturalWidth * ratio));
 canvas.height = Math.max(1, Math.round(picture.naturalHeight * ratio));
 const ctx = canvas.getContext('2d');
 ctx.fillStyle = '#fff';
 ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.drawImage(picture,0,0,canvas.width,canvas.height);
 return canvas.toDataURL('image/jpeg',.82);
}
function loadImage(url) {
 return new Promise((resolve,reject) => {
   const picture = new Image();
   picture.onload = () => resolve(picture);
   picture.onerror = reject;
   picture.src = url;
 });
}
function renderEditors() {
 by('profileEditors').replaceChildren();
 state.family.forEach((person,index) => {
   const editor = document.createElement('form');
   editor.className = 'card';
   editor.innerHTML = '<img class="avatar" alt="الصورة المحفوظة" hidden><label class="field">الاسم <input required maxlength="30"></label><label class="field">الصورة <input type="file" accept="image/*"></label><button type="submit">حفظ</button><button type="button" class="secondary">حذف الصورة</button><p role="status" hidden></p>';
   const [name,file] = editor.querySelectorAll('input');
   const [save,removePhoto] = editor.querySelectorAll('button');
   const avatar = editor.querySelector('img');
   const status = editor.querySelector('[role=status]');
   const showPhoto = photo => {
     if (photo) avatar.src = photo;
     else avatar.removeAttribute('src');
     avatar.hidden = !photo;
     removePhoto.disabled = !photo;
   };
   name.value = person.name;
   showPhoto(person.photo);
   const update = async remove => {
     if (!parent() || !name.value.trim() || save.disabled) return;
     const actor = active;
     const label = name.value.trim();
     const selected = file.files[0];
     save.disabled = removePhoto.disabled = file.disabled = true;
     status.hidden = false;
     status.textContent = 'جارٍ الحفظ…';
     try {
       const photo = remove ? null : selected ? await readPhoto(selected) : state.family[index].photo;
       if (active !== actor || panel !== 'profiles') return;
       const family = state.family.map((item,i) => i === index ? {...item,name:label,photo} : item);
       if (!persist({...state,family})) {
         status.textContent = 'تعذر الحفظ. تأكد أن هذا المتصفح يسمح بتخزين بيانات الموقع.';
         return;
       }
       showPhoto(photo);
       file.value = '';
       status.textContent = remove ? 'تم حذف الصورة.' : selected ? 'تم حفظ صورة ' + label + '.' : 'تم حفظ الاسم.';
     } catch (error) {
       status.textContent = error.message === 'photo-size' ? 'حجم الصورة أكبر من ٢٠ ميغابايت.' : 'تعذر فتح الصورة. جرّب اختيار صورة بصيغة JPG أو PNG.';
     } finally {
       save.disabled = file.disabled = false;
       removePhoto.disabled = !state.family[index].photo;
     }
   };
   editor.onsubmit = event => { event.preventDefault(); update(false); };
   removePhoto.onclick = () => update(true);
   by('profileEditors').append(editor);
 });
}
function clearScene() {
 sceneReference = null;
 by('scenePackage').hidden = true;
 by('extraPhoto').value = '';
 by('sceneBackground').value = '';
 by('sceneStatus').textContent = '';
 for (const [id,attr] of [['scenePreview','src'],['sceneDownload','href']]) by(id).removeAttribute(attr);
}
function sceneStops() {
 return parent() ? rows.filter(row => row.check.checked && row.place.value.trim()).map(row => ({
   name:row.name,place:row.place.value.trim(),coords:row.coords.value
 })) : state.plan?.stops || [];
}
function showScene() {
 clearScene();
 const stops = sceneStops();
 if (state.earthDestination) stops.unshift(state.earthDestination);
 by('earthDestination').hidden = !parent();
 by('earthName').value = parent() ? state.earthDestination?.place || '' : '';
 by('earthStatus').textContent = '';
 const select = by('sceneStop');
 select.replaceChildren();
 select.disabled = !stops.length;
 if (!stops.length) select.add(new Option('لا توجد وجهة مختارة', ''));
 for (const [i,stop] of stops.entries()) {
   const option = document.createElement('option');
   option.value = String(i);
   option.textContent = stop === state.earthDestination ? stop.place : stop.name + ' · ' + stop.place;
   by('sceneStop').append(option);
 }
 const update = () => {
   sceneReference = stops[Number(by('sceneStop').value)];
   by('scenePackage').hidden = true;
   by('sceneBackground').value = '';
   by('sceneMap').hidden = !sceneReference;
   if (sceneReference) by('sceneMap').href = mapsUrl(sceneReference.place);
   by('prepareScene').disabled = !sceneReference;
   by('sceneStatus').textContent = sceneReference ? '' : (parent() ? 'اكتب اسم المكان أو الصق عنوانه ثم اعتمد الوجهة.' : 'تظهر الوجهة بعد أن يعتمدها أحد الوالدين.');
 };
 by('sceneStop').onchange = update;
 update();
 by('scenePeople').replaceChildren();
 state.family.forEach((person,index) => {
   if (!person.photo) return;
   const label = document.createElement('label');
   const input = document.createElement('input');
   input.type = 'checkbox'; input.value = index; input.checked = parent() || index === active;
   const image = document.createElement('img'); image.src = person.photo; image.alt = '';
   label.append(input,image,document.createTextNode(person.name));
   by('scenePeople').append(label);
 });
 by('sceneBackgroundLabel').hidden = !parent();
 panel = 'scene';
 show();
}
by('earthDestination').onsubmit = event => {
 event.preventDefault();
 if (!parent()) return;
 const place = by('earthName').value.trim();
 const status = by('earthStatus');
 if (!place) {
   status.textContent = 'أدخل اسم المكان أو عنوانه.';
   return;
 }
 const saved = state.earthDestination;
 const destination = saved?.place === place ? saved : {name:place, place};
 if (!persist({...state, earthDestination:destination})) {
   status.textContent = 'تعذر حفظ الوجهة على هذا المتصفح.';
   return;
 }
 const selectedPeople = new Set(Array.from(by('scenePeople').querySelectorAll(':checked'), input => input.value));
 showScene();
 by('scenePeople').querySelectorAll('input').forEach(input => { input.checked = selectedPeople.has(input.value); });
 status.textContent = 'تم اعتماد الوجهة.';
};
by('openScene').onclick = showScene;
by('closeScene').onclick = () => { clearScene(); panel = 'flow'; show(); };
by('prepareScene').onclick = async () => {
 if (!sceneReference || active === null) return;
 const stop = sceneReference;
 const actor = active;
 const action = by('prepareScene');
 action.disabled = true;
 by('scenePackage').hidden = true;
 const photos = Array.from(by('scenePeople').querySelectorAll(':checked'), input => state.family[Number(input.value)].photo);
 try {
   const backgroundField = by('sceneBackground').files[0];
   if (parent() && backgroundField) {
     const photo = await readPhoto(backgroundField,960);
     if (actor !== active || stop !== sceneReference) return;
     if (!persist({...state,background:{place:stop.place,photo}})) {
       by('sceneStatus').textContent = 'تعذر حفظ صورة الوجهة على هذا المتصفح.';
       return;
     }
   }
   const extra = by('extraPhoto').files[0];
   if (extra) photos.push(await readPhoto(extra));
   if (actor !== active || stop !== sceneReference) return;
   if (!photos.length) { by('sceneStatus').textContent = 'اختر شخصًا له صورة أو أضف صورة منفردة.'; return; }
   const destination = state.background?.place === stop.place ? state.background.photo : null;
   if (!destination) {
     by('sceneStatus').textContent = parent() ? 'أضف صورة للمكان أولًا.' : 'اطلب من بابا أو ماما إضافة صورة المكان.';
     return;
   }
   const [background,...people] = await Promise.all([destination ? loadImage(destination) : null,...photos.map(loadImage)]);
   if (actor !== active || stop !== sceneReference) return;
   const canvas = document.createElement('canvas');
   canvas.width = 960;
   canvas.height = 600;
   const ctx = canvas.getContext('2d');
   const cover = (img,x,y,w,h) => {
     const scale = Math.max(w/img.naturalWidth,h/img.naturalHeight);
     const width = img.naturalWidth * scale;
     const height = img.naturalHeight * scale;
     ctx.drawImage(img,x+(w-width)/2,y+(h-height)/2,width,height);
   };
   cover(background,0,0,canvas.width,canvas.height);
   const gradient = ctx.createLinearGradient(0,350,0,600);
   gradient.addColorStop(0,'transparent');
   gradient.addColorStop(1,'rgba(0,0,0,.82)');
   ctx.fillStyle = gradient;
   ctx.fillRect(0,350,960,250);
   const radius = Math.min(82,Math.floor(405 / people.length));
   people.forEach((img,i) => {
     const x = 960 * (i + .5) / people.length;
     const y = 470;
     ctx.save();
     ctx.beginPath();
     ctx.arc(x,y,radius,0,2*Math.PI);
     ctx.clip();
     cover(img,x-radius,y-radius,radius*2,radius*2);
     ctx.restore();
     ctx.strokeStyle = 'white';
     ctx.lineWidth = 4;
     ctx.stroke();
   });
   const data = canvas.toDataURL('image/jpeg',.9);
   by('scenePreview').src = data;
   by('sceneDownload').href = data;
   by('sceneStatus').textContent = 'صورة الرحلة جاهزة للتنزيل.';
   by('scenePackage').hidden = false;
 } catch { if (actor === active && stop === sceneReference) by('sceneStatus').textContent = 'تعذرت قراءة الصورة. جرّب صورة JPG أو PNG أصغر.'; }
 finally { if (stop === sceneReference) action.disabled = false; }
};
const fmt = new Intl.NumberFormat('ar-SA',{maximumFractionDigits:2});
const money = n => fmt.format(n) + ' ريال';
const time = n => {
 const minute = ((n % 1440) + 1440) % 1440;
 const hour = Math.floor(minute / 60);
 return fmt.format(hour % 12 || 12) + ':' + new Intl.NumberFormat('ar-SA',{minimumIntegerDigits:2}).format(minute % 60) + (hour < 12 ? ' ص' : ' م') + (n >= 1440 ? ' (اليوم التالي)' : '');
};
const minutes = value => {const [h,m] = value.split(':').map(Number); return h * 60 + m;};
function line(parent, value) {
 const p = document.createElement('p');
 p.textContent = value;
 parent.append(p);
 return p;
}
for (const [icon,name] of activities) {
 const label = document.createElement('label');
 label.className = 'card';
 label.innerHTML = '<span class="icon">' + icon + '</span><input type="checkbox" name="aiType"> ' + name;
 label.querySelector('input').value=name;
 by('choices').append(label);
 const fields = document.createElement('fieldset');
 fields.innerHTML = '<legend>' + name + '</legend><label class="field">اسم المكان والمدينة أو رابط خرائط Google <input required maxlength="600" placeholder="مثال: واجهة جدة البحرية، جدة"></label><a class="action" target="_blank" rel="noopener noreferrer" hidden>شاهد المكان في خرائط Google</a><details><summary>إحداثيات الوجهة (اختياري)</summary><label class="field">خط العرض وخط الطول <input dir="ltr" placeholder="21.5433, 39.1728"></label></details><label class="field">دقائق الطريق <input required type="number" min="0" max="720"></label><label class="field">دقائق النشاط <input required type="number" min="0" max="720"></label><div class="activity-share"><span>المبلغ المخصص تلقائيًا</span><strong><output>0</output> ريال</strong><small class="share-percent"></small></div>';
 by('destinations').append(fields);
 const [place,coords,travel,duration] = fields.querySelectorAll('input');
 const cost=fields.querySelector('output');const share=fields.querySelector('.share-percent');
 const map = fields.querySelector('a');
 const updateMap = () => {
   const value = place.value.trim();
   map.hidden = !value;
   if (value) map.href = mapsUrl(value);
 };
 place.addEventListener('input',updateMap);
 const check=label.querySelector('input');check.addEventListener('change',()=>refreshBudget(true));
 rows.push({name,check,fields,place,coords,travel,duration,cost,share,updateMap});
}
function refreshBudget(save=false) {
 const amount=Number(by('aiBudget').value);by('budget').value=String(Number.isFinite(amount)?amount:0);
 const selected=rows.filter(row=>row.check.checked).map(row=>row.name);
 let allocations=[];try{allocations=window.HayaBudget.allocateBudget(Number.isFinite(amount)&&amount>=0?amount:0,selected);}catch{}
 for(const row of rows){const item=allocations.find(item=>item.type===row.name);row.cost.value=String(item?.amount??0);row.share.textContent=item?fmt.format(item.percentage)+'٪ من ميزانية اليوم':'';}
 for(const id of ['allocationPreview','budgetSummary']){
  const box=by(id);box.replaceChildren();const title=document.createElement('strong');title.textContent='ميزانية اليوم: '+money(Number.isFinite(amount)?amount:0);box.append(title);
  if(!allocations.length){line(box,'اختر الأنشطة ليظهر توزيع الميزانية.');continue;}
  for(const item of allocations){const entry=document.createElement('div');entry.className='allocation-row';const label=document.createElement('span');label.textContent=item.type;const value=document.createElement('strong');value.textContent=money(item.amount)+' · '+fmt.format(item.percentage)+'٪';entry.append(label,value);box.append(entry);}
 }
 if(save&&parent())persist({...state,setup:{budget:by('aiBudget').value,types:selected}});
 if(save)window.dispatchEvent(new CustomEvent('haya-setup-change'));
 return allocations;
}
by('aiBudget').addEventListener('input',()=>refreshBudget(true));
by('manualPlan').onclick=()=>{
 if(!parent())return;
 if(!rows.some(row=>row.check.checked)){by('aiStatus').textContent='اختر نشاطًا واحدًا على الأقل.';return;}
 if(!by('aiBudget').reportValidity())return;
 refreshBudget(true);
 const durations={'طلعة':90,'صدقة':30,'زيارة قريب':60,'زيارة مريض':30};
 rows.forEach(row=>{if(row.check.checked&&!row.duration.value)row.duration.value=durations[row.name];});
 step=1;show();by('plan').scrollIntoView({behavior:'smooth'});
 window.dispatchEvent(new CustomEvent('haya-manual-plan'));
};
window.addEventListener('haya-child-suggestions',()=>{
 if(parent()||active===null)return;
 const selected=rows.filter(row=>row.check.checked).map(row=>row.name);
 if(!selected.length){by('aiStatus').textContent='اختر نشاطًا واحدًا على الأقل.';return;}
 by('aiStatus').textContent=persist({...state,suggestions:selected})?'حُفظ اقتراحك. اختر بابا أو ماما لمراجعته معًا.':'تعذر حفظ الاقتراح. حاول مرة أخرى.';
});
function coordinates(value) {
 const parts = value.trim().split(',').map(part => part.trim());
 if (parts.length !== 2 || parts.some(part => !/^[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/.test(part))) return null;
 const [lat, lon] = parts.map(Number);
 return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
}
function estimateMinutes(from, to) {
 const rad = degrees => degrees * Math.PI / 180;
 const arc = Math.sin(rad(to[0] - from[0]) / 2) ** 2 +
   Math.cos(rad(from[0])) * Math.cos(rad(to[0])) * Math.sin(rad(to[1] - from[1]) / 2) ** 2;
 const directKm = 12742 * Math.asin(Math.sqrt(Math.min(1, arc)));
 const roadKm = directKm * 1.35;
 return Math.ceil(roadKm / 30 * 60);
}
by('estimate').onclick = () => {
 const selected = rows.filter(row => row.check.checked);
 const points = [coordinates(by('origin').value), ...selected.map(row => coordinates(row.coords.value))];
 const missing = points.indexOf(null);
 const status = by('estimateStatus');
 if (missing !== -1) {
   status.textContent = 'أدخل إحداثيات صحيحة لـ' + (missing === 0 ? 'نقطة الانطلاق.' : selected[missing - 1].name + '.');
   (missing === 0 ? by('origin') : selected[missing - 1].coords).focus();
   return;
 }
 const estimates = selected.map((row, index) => estimateMinutes(points[index], points[index + 1]));
 if (estimates.some(value => value > 720)) {
   status.textContent = 'إحدى المسافات طويلة. راجع الإحداثيات أو أدخل مدة الطريق يدويًا.';
   return;
 }
 selected.forEach((row, index) => {row.travel.value = estimates[index];});
 status.textContent = 'تم تعبئة الدقائق لكل وجهة. إجمالي التنقّل التقديري ' + fmt.format(estimates.reduce((sum, value) => sum + value, 0)) + ' دقيقة.';
};
by('route').onclick = () => {
 const selected = rows.filter(row => row.check.checked);
 if (selected.length === 1 && selected[0].place.value.trim().startsWith('https://')) {
   launch(mapsUrl(selected[0].place.value.trim()));
   return;
 }
 const stops = selected.map(row => coordinates(row.coords.value)?.join(',') ||
   (row.place.value.trim().includes('://') ? '' : row.place.value.trim()));
 if (!stops.length || stops.some(stop => !stop)) {
   by('estimateStatus').textContent = 'أدخل أسماء الوجهات أو إحداثياتها لفتح المسار الكامل.';
   return;
 }
 const params = new URLSearchParams({api:'1', travelmode:'driving', destination:stops.at(-1)});
 const origin = coordinates(by('origin').value);
 if (origin) params.set('origin', origin.join(','));
 if (stops.length > 1) params.set('waypoints', stops.slice(0,-1).join('|'));
 window.open('https://www.google.com/maps/dir/?' + params, '_blank', 'noopener,noreferrer');
};
by('plan').addEventListener('input', () => {by('estimateStatus').textContent = '';});
function show() {
 document.body.classList.toggle('app-active',active!==null);
 const journey=by('journey');
 journey.hidden=!parent();
 journey.querySelectorAll('li').forEach((item,index)=>{item.classList.toggle('is-current',index===step);item.classList.toggle('is-done',index<step);if(index===step)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');});
 rows.forEach(row => row.updateMap());
 by('home').hidden = active !== null;
 by('profileNav').hidden = active === null;
 by('profiles').hidden = !parent();
 by('profilePanel').hidden = panel !== 'profiles';
 by('scene').hidden = panel !== 'scene';
 by('flow').hidden = active === null || panel !== 'flow' || step===0;
 const childSchedule = by('childSchedule');
 by('childPlan').hidden = by('flow').hidden || parent() || !state.plan;
 childSchedule.replaceChildren();
 if (!by('childPlan').hidden) {
   let cursor = minutes(state.plan.start);
   for (const stop of state.plan.stops) {
     cursor += Number(stop.travel);
     line(childSchedule, stop.name + ' · ' + stop.place + ' · الوصول ' + time(cursor));
     cursor += Number(stop.duration);
   }
   line(childSchedule, 'نهاية اليوم ' + time(cursor));
   if (state.plan.outcome) for (const entry of state.plan.outcome) line(childSchedule, entry);
 }
 pages.forEach((id,i) => {
   by(id).hidden = i !== step;
   by(id).querySelectorAll('input').forEach(input => input.disabled = i !== step);
 });
 rows.forEach(row => {
   row.check.disabled=step!==0;
   row.fields.hidden = !row.check.checked;
   row.fields.querySelectorAll('input').forEach(input => input.disabled = step !== 1 || !row.check.checked);
 });
 by('next').textContent = !parent() ? 'أرسل اقتراحي للعائلة' : buttons[step];
 by('back').hidden = step === 0 || step === 4;
 by('back').textContent=step===1?'تعديل الأنشطة والميزانية':'رجوع';
 by('error').textContent = '';
 const context={active:active!==null,name:active!==null?state.family[active].name:'',parent:parent(),panel,step};
 window.hayaContext=context;
 window.dispatchEvent(new CustomEvent('haya-context',{detail:context}));
}
by('back').onclick = () => {step--; show();};
by('flow').onsubmit = event => {
 event.preventDefault();
 if (active === null) return;
 const selected = rows.filter(row => row.check.checked);
 if (step === 0 && !selected.length) {
   by('error').textContent = 'اختر نشاطًا واحدًا على الأقل.';
   return;
 }
 if (!parent()) {
   if (persist({...state,suggestions:selected.map(row => row.name)})) by('error').textContent = 'حُفظ اقتراحك. اختر بابا أو ماما لمراجعته معًا.';
   else by('error').textContent = 'تعذر حفظ اقتراحك. حاول مرة أخرى.';
   return;
 }
 if (step === 1) {
   finish = minutes(by('start').value);
   const first = finish;
   let total = 0;
   by('schedule').replaceChildren();
   line(by('schedule'),'بداية اليوم ' + time(first));
   const travelTotal = selected.reduce((sum,row) => sum + Number(row.travel.value), 0);
   line(by('schedule'),'إجمالي التنقّل ' + fmt.format(travelTotal) + ' دقيقة.');
   for (const row of selected) {
     const place = row.place.value.trim();
     if (!place) {by('error').textContent = 'اكتب اسم الوجهة أو رابطها.'; row.place.focus(); return;}
     const arrival = finish + Number(row.travel.value);
     finish = arrival + Number(row.duration.value);
     if (finish - first >= 1440) {by('error').textContent = 'اجعل مدة خطة اليوم أقل من ٢٤ ساعة.'; return;}
     total += Math.round(Number(row.cost.value) * 100);
     line(by('schedule'),row.name + ' — ' + place + ' | الوصول ' + time(arrival) + ' | الانتهاء ' + time(finish));
   }
   const balance = Math.round(Number(by('budget').value) * 100) - total;
   line(by('schedule'),'المبلغ المخطط ' + money(total / 100));
   by('practice').textContent = balance >= 0 ? 'يتبقى ' + money(balance / 100) + ' من الميزانية. ناقش مع عائلتك كيف تستخدم المتبقي.' : 'الخطة تتجاوز الميزانية بـ' + money(-balance / 100) + '. ارجع وعدّل المبالغ قبل الاعتماد.';
   if (balance < 0) {by('error').textContent = by('practice').textContent; return;}
   by('approve').checked = false;
   by('actual').value = String(Math.floor(finish % 1440 / 60)).padStart(2,'0') + ':' + String(finish % 60).padStart(2,'0');
 }
 if (step === 2) {
   const plan = {
     start:by('start').value, budget:by('budget').value, origin:by('origin').value,
     stops:selected.map(row => ({name:row.name, ...Object.fromEntries(['place','coords','travel','duration','cost'].map(key => [key,row[key].value.trim()]))}))
   };
   if (!persist({...state,plan,suggestions:[]})) { by('error').textContent = 'تعذر حفظ الخطة على هذا المتصفح.'; return; }
 }
 if (step === 3) {
   const remaining = (Math.round(Number(by('budget').value) * 100) - Math.round(Number(by('spent').value) * 100) - Math.round(Number(by('given').value) * 100)) / 100;
   let actual = minutes(by('actual').value);
   if (actual < minutes(by('start').value)) actual += 1440;
   const delta = actual - finish;
   by('summary').replaceChildren();
   line(by('summary'),'صرفت ' + money(Number(by('spent').value)));
   line(by('summary'),'قدّمت صدقة ' + money(Number(by('given').value)));
   line(by('summary'),remaining < 0 ? 'تجاوزت الميزانية بـ' + money(-remaining) : 'وفّرت ' + money(remaining));
   line(by('summary'),'أنهيت الأنشطة ' + time(actual) + '، والموعد المخطط ' + time(finish) + '.');
   line(by('summary'),delta === 0 ? 'أنهيت الأنشطة في الموعد.' : 'الفارق ' + fmt.format(Math.abs(delta)) + ' دقيقة ' + (delta > 0 ? 'بعد الموعد.' : 'قبل الموعد.'));
 }
 if (step === 3) {
   const outcome = Array.from(by('summary').children, entry => entry.textContent);
   if (state.plan && !persist({...state,plan:{...state.plan,outcome}})) {
     by('error').textContent = 'تعذر حفظ النتيجة على هذا المتصفح.';
     return;
   }
 }
 if (step === 4) {
   by('flow').reset();
   by('aiForm').reset();
   rows.forEach(row=>row.check.checked=false);
   refreshBudget();
   window.dispatchEvent(new CustomEvent('haya-new-plan'));
   by('approve').checked = false;
   by('estimateStatus').textContent = '';
 }
 step = (step + 1) % pages.length;
 show();
 window.scrollTo(0,0);
};
renderHome();
show();
by('startupStatus').hidden = true;

window.addEventListener('haya-ai-plan',event=>{
 const plan=event.detail;if(!parent())return;
 rows.forEach(row=>{const item=plan.activities.find(item=>item.type===row.name);row.check.checked=!!item;if(item)row.duration.value=String(item.minutes);});
 by('aiBudget').value=String(plan.budget);refreshBudget(true);
 step=1;panel='flow';show();
 by('aiStatus').textContent='حدد الوجهات ومدة الطريق فقط. المبالغ موزّعة تلقائيًا.';
 if(!persist({...state,aiGuide:plan}))by('aiStatus').textContent+=' تعذر الحفظ؛ احتفظ بالصفحة مفتوحة.';
 by('plan').scrollIntoView({behavior:'smooth'});
});
