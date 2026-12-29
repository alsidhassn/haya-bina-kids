// Shared by the browser and server; all calculations use whole halalas.
function allocateBudget(total,selected){
 const weights={'طلعة':50,'صدقة':25,'زيارة قريب':15,'زيارة مريض':10};
 const types=[...new Set(selected)].filter(type=>Object.hasOwn(weights,type));
 const amount=Number(total);
 if(!Number.isFinite(amount)||amount<0||amount>1000000)throw new RangeError('Invalid budget');
 if(!types.length)return [];
 const cents=Math.round((amount+Number.EPSILON)*100),weight=types.reduce((sum,type)=>sum+weights[type],0);
 const parts=types.map((type,index)=>({type,index,cents:Math.floor(cents*weights[type]/weight),remainder:(cents*weights[type])%weight,percentage:weights[type]/weight*100}));
 let remaining=cents-parts.reduce((sum,item)=>sum+item.cents,0);
 for(const item of [...parts].sort((a,b)=>b.remainder-a.remainder||a.index-b.index)){if(remaining--<=0)break;item.cents++;}
 const percentages=types.map((type,index)=>({index,units:Math.floor(10000*weights[type]/weight),remainder:(10000*weights[type])%weight}));
 let missing=10000-percentages.reduce((sum,item)=>sum+item.units,0);
 for(const item of [...percentages].sort((a,b)=>b.remainder-a.remainder||a.index-b.index)){if(missing--<=0)break;item.units++;}
 return parts.map((item,index)=>({type:item.type,amount:item.cents/100,percentage:percentages[index].units/100}));
}
if(typeof window!=='undefined')window.HayaBudget={allocateBudget};
