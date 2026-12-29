import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const sandbox={};vm.runInNewContext(await readFile(new URL('../public/budget.js',import.meta.url),'utf8'),sandbox);
const allocate=sandbox.allocateBudget;
const types=['طلعة','صدقة','زيارة قريب','زيارة مريض'];
test('four activities receive 50/25/15/10 with the entire budget assigned',()=>{
 const result=allocate(200,types);assert.deepEqual(Array.from(result,item=>item.amount),[100,50,30,20]);assert.deepEqual(Array.from(result,item=>item.percentage),[50,25,15,10]);
});
test('every activity subset preserves all halalas and percentages including tiny and zero budgets',()=>{
 for(let mask=1;mask<16;mask++)for(const budget of [0,0.01,0.02,1,9.99,50,99.99,1000]){
  const selected=types.filter((type,index)=>mask&(1<<index));const result=allocate(budget,selected);
  assert.equal(result.reduce((sum,item)=>sum+Math.round(item.amount*100),0),Math.round(budget*100));assert.equal(result.reduce((sum,item)=>sum+Math.round(item.percentage*100),0),10000);
  assert.ok(result.every(item=>selected.includes(item.type)&&item.amount>=0));
 }
});
test('single activity gets the whole amount, and deselected activities receive no allocation',()=>{
 const result=allocate(37.53,['صدقة']);assert.equal(result[0].amount,37.53);assert.equal(result[0].percentage,100);assert.equal(allocate(50,[]).length,0);
});
