// تحديث التطبيق من داخل اللعبة: يفحص آخر نسخة على GitHub، يحمّل الـAPK،
// يتأكد من الحجم والبصمة (SHA-256)، ثم يفتح مثبّت أندرويد. تقدم اللعبة محفوظ.
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { FileOpener } from '@capacitor-community/file-opener';
import { BUILD_SHA } from './engine.js';

const API='https://api.github.com/repos/mostafa-alshamndy/company-sim';
const APK='app-debug.apk', LOCAL='update.apk';

export function isNativeApp(){try{return !!Capacitor.isNativePlatform();}catch(e){return false;}}

export function phaseMsg(ph,d){
  if(ph==='checking')return 'بيفحص عن نسخة جديدة...';
  if(ph==='uptodate')return 'أنت على آخر نسخة ✅';
  if(ph==='available')return 'في نسخة جديدة جاهزة'+(d&&d.builtAt?' (اتنشرت '+fmtTime(d.builtAt)+')':'')+'. اضغط «حمّل وثبّت».';
  if(ph==='downloading')return 'بيحمّل النسخة الجديدة... '+(d&&d.pct!=null?d.pct+'%':'');
  if(ph==='verifying')return 'بيراجع سلامة الملف (الحجم والبصمة)...';
  if(ph==='installing')return 'بيجهّز المثبّت...';
  if(ph==='done')return 'اتفتح المثبّت. اضغط «تثبيت» — تقدمك في اللعبة محفوظ ✅';
  return ph;
}

async function ghJson(path){
  const r=await CapacitorHttp.get({url:API+path,headers:{Accept:'application/vnd.github+json'}});
  if(r.status!==200)throw new Error('GitHub ردّ '+r.status);
  return typeof r.data==='string'?JSON.parse(r.data):r.data;
}

function b64ToBytes(b64){const bin=atob(b64);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u;}

async function sha256Hex(b64){
  const digest=await crypto.subtle.digest('SHA-256',b64ToBytes(b64).buffer);
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

function fmtTime(iso){try{const d=new Date(iso);if(isNaN(d))return iso;const p=n=>String(n).padStart(2,'0');return d.getDate()+'/'+(d.getMonth()+1)+' '+p(d.getHours())+':'+p(d.getMinutes());}catch(e){return iso;}}

// يرجع معلومات التحديث لو في نسخة أحدث، أو null لو أنت على آخر نسخة.
// المقارنة ضد build.json المنشور مع الـAPK نفسه (اللي هيتثبت فعلًا)، مش ضد آخر كوميت —
// لأن بناء الـAPK بياخد دقائق بعد أي تعديل، وآخر كوميت ممكن يكون أحدث من النسخة المنشورة.
export async function checkForUpdate(onStatus){
  onStatus('checking');
  const rel=await ghJson('/releases/latest');
  const apk=(rel.assets||[]).find(a=>a.name===APK);
  if(!apk)throw new Error('ملف التثبيت مش موجود في الإصدار');
  let latest=null,builtAt=null,versionName=null;
  const bj=(rel.assets||[]).find(a=>a.name==='build.json');
  if(bj){
    try{
      const r=await CapacitorHttp.get({url:bj.browser_download_url,headers:{Accept:'application/octet-stream'}});
      if(r.status===200){const info=typeof r.data==='string'?JSON.parse(r.data):r.data;
        latest=info.sha||null;builtAt=info.built_at||null;versionName=info.version_name||null;}
    }catch(e){/* نكمّل بالفحص القديم */}
  }
  if(!latest){const commit=await ghJson('/commits/main');latest=commit.sha;}
  if(BUILD_SHA!=='dev'&&latest===BUILD_SHA){onStatus('uptodate');return null;}
  const sumAsset=(rel.assets||[]).find(a=>a.name===APK+'.sha256');
  let sum=null;
  if(sumAsset){
    await Filesystem.downloadFile({url:sumAsset.browser_download_url,path:'update.sha256',directory:Directory.Cache});
    const f=await Filesystem.readFile({path:'update.sha256',directory:Directory.Cache});
    sum=atob(f.data).trim().split(/\s+/)[0];
  }
  onStatus('available',{builtAt,versionName});
  return {url:apk.browser_download_url,size:apk.size,sha256:sum,latest,builtAt,versionName};
}

// يحمّل، يتحقق، ويفتح المثبّت. onStatus يستقبل مراحل: downloading/verifying/installing/done
export async function downloadAndInstall(info,onStatus){
  onStatus('downloading',{pct:0});
  const ls=await Filesystem.addListener('progress',p=>{
    if(p&&p.contentLength>0)onStatus('downloading',{pct:Math.round(100*p.bytes/p.contentLength)});
  });
  try{await Filesystem.downloadFile({url:info.url,path:LOCAL,directory:Directory.Cache,progress:true});}
  finally{ls.remove();}
  onStatus('verifying');
  const stat=await Filesystem.stat({path:LOCAL,directory:Directory.Cache});
  if(info.size&&stat.size!==info.size)throw new Error('الحجم غير مطابق ('+stat.size+' بدل '+info.size+')');
  if(info.sha256){
    const f=await Filesystem.readFile({path:LOCAL,directory:Directory.Cache});
    const hex=await sha256Hex(f.data);
    if(hex.toLowerCase()!==info.sha256.toLowerCase())throw new Error('بصمة الملف غير مطابقة — التحميل اتلف');
  }
  onStatus('installing');
  const uri=await Filesystem.getUri({path:LOCAL,directory:Directory.Cache});
  await FileOpener.open({filePath:uri.uri,contentType:'application/vnd.android.package-archive',openWithDefault:true});
  onStatus('done');
}
