import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../engine.js';
const company=(office=0)=>{const s=E.newGame({sector:'contracting',name:'شركة اختبار',seed:778});s.hq={b:{office},active:[],q:[]};s.cash=9e6;s.week=20;return s;};
const job=(id,target,cost,weeks,due)=>({id,target,cost,weeks,due});
const step=(s,w)=>{s.week=w;const report={notes:[]};E.tickHQ(s,report);return report.notes;};
test('HQ limits depend on completed office levels; parallel cap and paid reservation',()=>{
 for(const [level,cap] of [[0,1],[4,1],[5,2],[9,2],[10,3],[30,3]]){
  const s=company(level), ids=['wh','plant','yard','wksh','house'];assert.equal(E.hqUpgradeLimit(s),cap);
  const cash=s.cash, accepted=ids.slice(0,cap+1);const total=accepted.reduce((v,id)=>v+E.hqCost(s,id),0);
  for(const id of accepted)assert.equal(E.startUpgrade(s,id),null);
  assert.equal(E.hqActive(s).length,cap);assert.equal(E.hqQueued(s).length,1);
  assert.ok(E.startUpgrade(s,ids[cap+1]));for(const id of accepted)assert.ok(E.startUpgrade(s,id));
  assert.equal(s.cash,cash-total);
 }
});
test('legacy paid jobs retain active due date and queued position even at tier 3',()=>{
 const s=company(10);s.hq={b:{office:10},up:job('wh',1,45000,1,22),q:[job('plant',1,120000,1,0)]};const cash=s.cash;
 step(s,21);assert.deepEqual(E.hqActive(s).map(x=>[x.id,x.due]),[['wh',22]]);assert.equal(E.hqQueued(s)[0].id,'plant');
 step(s,22);assert.deepEqual(E.hqActive(s).map(x=>[x.id,x.due]),[['plant',23]]);assert.equal(E.hqLvl(s,'wh'),1);assert.equal(s.cash,cash);
 step(s,23);assert.equal(E.hqLvl(s,'plant'),1);assert.equal(E.hqActive(s).length,0);
});
test('office completion at levels 5 and 10 opens next slot; paid waiting job starts once',()=>{
 for(const [previous,extra] of [[4,0],[9,1]]){
  const s=company(previous);assert.equal(E.startUpgrade(s,'office'),null);
  if(extra)assert.equal(E.startUpgrade(s,'wh'),null);
  assert.equal(E.startUpgrade(s,'plant'),null);const cash=s.cash, due=E.hqActive(s).find(j=>j.id==='office').due;
  step(s,due);assert.equal(E.hqUpgradeLimit(s),2+extra);assert.equal(E.hqActive(s).find(j=>j.id==='plant').due,due+1);assert.equal(s.cash,cash);
 }
});
test('per-building acceleration bills once and leaves other timers alone',()=>{
 const s=company(10);for(const id of ['office','plant','wh'])assert.equal(E.startUpgrade(s,id),null);
 const due=E.hqActive(s).find(j=>j.id==='office').due, cash=s.cash, fee=E.hqSpeedCost(s,'plant');
 assert.equal(E.speedUpgrade(s,'plant'),null);assert.ok(E.speedUpgrade(s,'plant'));assert.equal(s.cash,cash-fee);
 assert.equal(E.hqActive(s).find(j=>j.id==='office').due,due);assert.equal(E.hqActive(s).find(j=>j.id==='plant').due,s.week);
 const report=step(s,s.week+1);assert.equal(report.length,2);assert.equal(E.hqLvl(s,'plant'),1);assert.equal(E.hqLvl(s,'wh'),1);assert.equal(E.hqActive(s).length,1);
});
test('online advancement and offline catch-up both complete parallel HQ jobs',()=>{
 for(const offline of [false,true]){
  const s=company(10);for(const id of ['plant','wh','yard','wksh'])assert.equal(E.startUpgrade(s,id),null);const now=Date.now();s.lastSeen=now-3600000;
  if(offline)E.catchUp(s,now);else E.advance(s);
  assert.equal(s.week,21);for(const id of ['plant','wh','yard'])assert.equal(E.hqLvl(s,id),1);
  assert.deepEqual(E.hqActive(s).map(j=>[j.id,j.due]),[['wksh',22]]);assert.equal(E.hqQueued(s).length,0);
 }
});
test('compare preview calls a free slot immediate and blocks only full plus queued',()=>{
 const s=company(5);E.startUpgrade(s,'wh');assert.equal(E.upgradePreview(s,'hq','plant').wait,0);E.startUpgrade(s,'plant');assert.ok(E.upgradePreview(s,'hq','yard').wait>0);E.startUpgrade(s,'yard');assert.match(E.upgradePreview(s,'hq','house').blocked,/الانتظار/);
});
