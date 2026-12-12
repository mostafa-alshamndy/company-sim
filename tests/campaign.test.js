import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as C from '../campaign.js';
import * as E from '../engine.js';
const company=(cash=63000000)=>Object.assign(E.newGame({name:'شركة اختبار',sector:'contracting',seed:177}),{week:432,cash,rep:100});
function play(policy,initialCash=63000000){const s=company(initialCash),before=s.cash;assert.equal(E.bidCampaign(s,1,'phased'),null);
 for(let i=0;i<22&&C.active(s);i++){if(s.event)E.resolveEvent(s,E.eventOptions(s.event).length-1);if(s.event)throw Error('unexpected core event');const opts=C.choices(s.campaign);const id=policy==='skip'?'keep':policy==='buy'?(opts.find(x=>x.id==='rent'||x.id==='crew')?.id??'keep'):(i<2?'build':'keep');assert.equal(E.advance(s,id),undefined);}
 const c=s.campaign;assert.equal(c.status,'closed');assert.equal(c.held,0);assert.equal(c.claims.length,0);return {cash:before,result:c.result,finished:c.finished,cost:c.cost,paid:c.received};}
test('opt-in only; losing bids have no cost or save mutation',()=>{const s=company(), initial=JSON.stringify(s);assert.ok(E.bidCampaign(s,2,'shared'));assert.equal(JSON.stringify(s),initial);assert.equal(C.active(s),false);});
test('award posts guarantee/deposit once; active gameplay and offline cannot skip a plan',()=>{const s=company(),before=s.cash;assert.equal(E.bidCampaign(s,1,'phased'),null);assert.equal(s.cash,before+2240000);const initial=JSON.stringify(s);assert.ok(E.bidCampaign(s,1,'phased'));assert.ok(E.advance(s));assert.ok(E.advance(s,'bad'));assert.equal(E.catchUp(s,Date.now()+86400000),null);assert.equal(JSON.stringify(s),initial);});
test('same week 432/100 rep/63M: sequence wins, auto misses deadline, buying every fix misses margin',()=>{const auto=play('skip'),spend=play('buy'),smart=play('sequence');console.log({auto,spend,smart});assert.equal(auto.result.onTime,false);assert.equal(spend.result.onTime,true);assert.ok(spend.result.margin<.08);assert.equal(smart.result.won,true);});
test('liquidity changes outcome with the same plan and can block guarantee before debit',()=>{const s=company(2000000);assert.ok(E.bidCampaign(s,1,'phased'));assert.equal(s.cash,2000000);const c=C.newCampaign(C.tender(1,'phased'),432);C.step(c,'build',4000000,350000);assert.ok(c.low<C.DEAL.buffer);});
