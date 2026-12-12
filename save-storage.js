import {compressSync,decompressSync,strToU8,strFromU8} from 'fflate';

const FORMAT='company-save:gzip-v1:';
function compact(raw){
 const bytes=compressSync(strToU8(raw),{level:3,mtime:0});
 let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
 const smaller=FORMAT+btoa(binary);
 return smaller.length<raw.length?smaller:raw;
}
export function parseStoredSave(raw){
 if(raw?.startsWith(FORMAT))raw=strFromU8(decompressSync(Uint8Array.from(atob(raw.slice(FORMAT.length)),c=>c.charCodeAt(0))));
 return JSON.parse(raw);
}
export const encodeStoredSave=state=>compact(JSON.stringify(state));

// Storage.setItem replaces a value atomically. Compact a valid legacy backup only
// after proving the replacement decodes to exactly the same data. Never remove one.
export function writePrimary(storage,key,raw,backupKeys=[]){
 try{storage.setItem(key,raw);return;}
 catch(err){if(err?.name!=='QuotaExceededError')throw err;}
 for(const k of backupKeys){
  try{const old=storage.getItem(k);if(!old||old.startsWith(FORMAT))continue;
   const state=parseStoredSave(old);if(!state||!Number.isFinite(state.week)||!state.sector)continue;
   const smaller=compact(old);if(smaller===old||JSON.stringify(parseStoredSave(smaller))!==JSON.stringify(state))continue;
   storage.setItem(k,smaller);
  }catch(e){/* The existing backup stays intact if replacement isn't possible. */}
 }
 storage.setItem(key,raw);
}

// Keep only one automatic recovery copy after a verified primary write. Reuse
// the freshest valid legacy slot until a new weekly snapshot can be written.
// Explicit company archives and exported files are not part of this rotation.
export function refreshRollingBackup(storage,{primaryKey,backupKeys,raw,state,priorLastSeen=state.lastSeen,force=false}){
 if(storage.getItem(primaryKey)!==raw)return false;
 const valid=[];
 for(const key of backupKeys){
  try{const s=parseStoredSave(storage.getItem(key));if(s&&s.v===state.v&&Number.isFinite(s.week)&&Number.isFinite(s.cash)&&typeof s.name==='string'&&s.sector)valid.push({key,s});}catch(e){}
 }
 // A persisted current game can be older than an independent recovery copy.
 // Preserve both slots when either holds a more advanced or different company.
 if(valid.some(({s})=>s.name!==state.name||s.sector!==state.sector||s.week>state.week||
  (s.week===state.week&&Number.isFinite(priorLastSeen)&&(s.lastSeen||0)>priorLastSeen)))return false;
 valid.sort((a,b)=>(b.s.lastSeen||0)-(a.s.lastSeen||0)||b.s.week-a.s.week);
 let keep=valid[0];
 const key=keep?.key??backupKeys[0];
 if(force||!keep||keep.s.name!==state.name||keep.s.sector!==state.sector||keep.s.week!==state.week){
  try{storage.setItem(key,raw);if(storage.getItem(key)!==raw)return false;keep={key,s:state};}catch(e){return false;}
 }else{
  // Reduce space immediately even if the current week already has a backup.
  try{const old=storage.getItem(key);if(old&&!old.startsWith(FORMAT)){const smaller=compact(old);if(smaller.length<old.length)storage.setItem(key,smaller);}}catch(e){}
 }
 if(!keep)return false;
 for(const k of backupKeys)if(k!==keep.key)storage.removeItem(k);
 return true;
}
