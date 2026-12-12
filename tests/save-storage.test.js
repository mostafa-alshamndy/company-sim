import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {encodeStoredSave,parseStoredSave,writePrimary,refreshRollingBackup} from '../save-storage.js';
import {shareGameSave} from '../save-export.js';
const data=(week)=>({week,sector:'contracting',name:'شركة اختبار 🏗️',cash:2765,log:Array.from({length:10000},(_,i)=>`سطر من سجل المشروع ${i}`),docs:[{sign:'data:image/png;base64,test'}]});
function storage(entries,quota){
 const map=new Map(Object.entries(entries));
 return {getItem:k=>map.get(k)??null,removeItem:k=>map.delete(k),setItem(k,v){const next=new Map(map).set(k,v);if([...next.values()].reduce((sum,x)=>sum+x.length,0)>quota)throw new DOMException('quota','QuotaExceededError');map.set(k,v);}};
}
test('legacy and compressed saves round-trip every field, including Arabic and signatures',()=>{
 const original=data(71),plain=JSON.stringify(original),encoded=encodeStoredSave(original);
 assert.ok(encoded.length<plain.length/3);assert.deepEqual(parseStoredSave(plain),original);assert.deepEqual(parseStoredSave(encoded),original);
});
test('compacts backups without losing data to make a full-origin write succeed',()=>{
 const primary=data(71),a=data(70),b=data(69); const raw=[primary,a,b].map(x=>JSON.stringify(x)); const quota=raw.reduce((n,v)=>n+v.length,0);
 const s=storage({main:raw[0],a:raw[1],b:raw[2]},quota);
 const expanded={...primary,week:72,logo:randomBytes(450000).toString('base64')};
 const updated=encodeStoredSave(expanded);
 assert.ok(updated.length>raw[0].length);
 assert.throws(()=>s.setItem('main',updated),{name:'QuotaExceededError'});
 writePrimary(s,'main',updated,['a','b']);
 assert.deepEqual(parseStoredSave(s.getItem('main')),expanded);
 assert.equal(parseStoredSave(s.getItem('main')).week,72);assert.deepEqual(parseStoredSave(s.getItem('a')),a);assert.deepEqual(parseStoredSave(s.getItem('b')),b);
});
test('unrecoverable quota does not delete an existing value',()=>{
 const raw=JSON.stringify(data(71));const s=storage({main:raw,a:raw,b:raw,other:'abcd'},3);
 assert.throws(()=>writePrimary(s,'main',encodeStoredSave(data(72)),['a','b']),{name:'QuotaExceededError'});
 assert.equal(s.getItem('main'),raw);assert.equal(s.getItem('a'),raw);assert.equal(s.getItem('b'),raw);
});
test('uses a verified native cache file and opens the chooser without selecting any recipient',async()=>{
 const raw=JSON.stringify(data(71));let called;let written;
 const fs={async writeFile(opts){written=opts;return {uri:'file:///cache/company-sim-save-week-71.json'};},async stat(){return {size:new TextEncoder().encode(raw).length};}};
 const share={async canShare(){return {value:true};},async share(o){called=o;}};
 await shareGameSave(raw,71,fs,share);assert.equal(written.data,raw);assert.equal(written.directory,'CACHE');assert.deepEqual(called.files,['file:///cache/company-sim-save-week-71.json']);assert.equal(called.url,undefined);
 fs.stat=async()=>({size:2});called=null;await assert.rejects(()=>shareGameSave(raw,71,fs,share));assert.equal(called,null);
});

test('verified primary permits migrating two legacy backups to a single rolling copy',()=>{
 const state=data(71),a={...data(69),lastSeen:2},b={...data(70),lastSeen:3},raw=encodeStoredSave(state);
 const s=storage({main:raw,a:JSON.stringify(a),b:JSON.stringify(b),arch:'manual archive'},Infinity);
 assert.equal(refreshRollingBackup(s,{primaryKey:'main',backupKeys:['a','b'],raw,state}),true);
 assert.equal(s.getItem('a'),null);assert.deepEqual(parseStoredSave(s.getItem('b')),state);assert.equal(s.getItem('arch'),'manual archive');
 const next=data(72),nextRaw=encodeStoredSave(next);s.setItem('main',nextRaw);
 assert.equal(refreshRollingBackup(s,{primaryKey:'main',backupKeys:['a','b'],raw:nextRaw,state:next}),true);
 assert.deepEqual(parseStoredSave(s.getItem('b')),next);assert.equal(s.getItem('a'),null);
});
test('unverified primary never drops either backup',()=>{
 const state=data(72),raw=encodeStoredSave(state),a=JSON.stringify(data(70)),b=JSON.stringify(data(71));
 const s=storage({main:b,a,b},Infinity);
 assert.equal(refreshRollingBackup(s,{primaryKey:'main',backupKeys:['a','b'],raw,state}),false);
 assert.equal(s.getItem('a'),a);assert.equal(s.getItem('b'),b);
});

test('migration never overwrites a higher-week legacy backup when primary is valid but older',()=>{
 const state={...data(51),lastSeen:80},raw=encodeStoredSave(state),newer=JSON.stringify({...data(71),lastSeen:70}),older=JSON.stringify(data(50));
 const s=storage({main:raw,a:older,b:newer},Infinity);
 assert.equal(refreshRollingBackup(s,{primaryKey:'main',backupKeys:['a','b'],raw,state,priorLastSeen:40}),false);
 assert.equal(s.getItem('a'),older);assert.equal(s.getItem('b'),newer);
});
test('same-week newer legacy backup and independent company are protected',()=>{
 const state={...data(71),lastSeen:200},raw=encodeStoredSave(state);
 for(const value of [{...state,lastSeen:100}, {...state,week:2,name:'شركتي التانية'}]){
  const other=JSON.stringify(value),s=storage({main:raw,a:other},Infinity);
  assert.equal(refreshRollingBackup(s,{primaryKey:'main',backupKeys:['a','b'],raw,state,priorLastSeen:50}),false);
  assert.equal(s.getItem('a'),other);
 }
});
