import {cp,mkdir,rm,readFile,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url),out=new URL('netlify-public/',root);
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
for(const name of ['index.html','haya-app-v5.js','ai.js','budget.js','design.css','brand-logo-approved.png','family-hero.png','fonts'])await cp(new URL('public/'+name,root),new URL(name,out),{recursive:true});
const index=new URL('index.html',out);let html=await readFile(index,'utf8');
html=html.replace(/<details id="ownerTools"[\s\S]*?<\/details>/,'<details id="ownerTools" hidden><summary>إعدادات المنصة</summary></details>');
await writeFile(index,html);
console.log('Built the family site for its public Netlify address.');
