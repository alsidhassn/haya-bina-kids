import {createHmac} from 'node:crypto';
const serviceOrigin='https://haya-bina-demo.idarousone.chatgpt.site';
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers});
export default async function(request,context){
 const url=new URL(request.url),path=url.pathname;
 const isStatus=path==='/api/ai/status'&&request.method==='GET';
 const isPlan=path==='/api/ai/plan'&&request.method==='POST';
 if(!isStatus&&!isPlan)return reply({error:'المسار غير متاح.'},404);
 if(isPlan&&(request.headers.get('Origin')!==url.origin||!request.headers.get('Content-Type')?.startsWith('application/json')))return reply({error:'افتح الخطة من صفحة المنصة نفسها.'},403);
 let payload;
 if(isPlan){
  const reader=request.body?.getReader();if(!reader)return reply({error:'اختر بيانات الخطة أولًا.'},400);
  const chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>5000){await reader.cancel();return reply({error:'الطلب أكبر من الحد المسموح.'},413);}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}payload=bytes;
 }
 const secret=Netlify.env.get('HAYA_PROXY_KEY');
 if(!secret)return reply({error:'الاتصال قيد التجهيز. جرّب لاحقًا.'},503);
 const date=new Date(Date.now()+10800000).toISOString().slice(0,10);
 const visitor=createHmac('sha256',secret).update(date+':'+(context.ip||'shared')).digest('hex');
 try{
  const response=await fetch(serviceOrigin+path,{method:request.method,headers:{'Content-Type':'application/json',Origin:serviceOrigin,'X-Haya-Proxy-Key':secret,'X-Haya-Visitor':visitor},...(payload?{body:payload}:{}),redirect:'error',signal:AbortSignal.timeout(55000)});
  const data=await response.json();
  if(isStatus&&response.ok)return reply({configured:data.configured===true,owner:false});
  return reply(data,response.status);
 }catch{return reply({error:'تعذر الاتصال الآن. حاول لاحقًا.'},502);}
}
export const config={path:['/api/ai/status','/api/ai/plan']};
