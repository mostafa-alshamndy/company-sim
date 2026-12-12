import * as C from './campaign.js';
import * as E from './engine.js';
import {liveAssistant} from './groq-assistant.js';
import { SECTORS } from './packs.js';
import PRICES from './prices.json' with {type:'json'};
import { createScene } from './scene3d.js';
import * as UP from './updater.js';
import {encodeStoredSave,parseStoredSave,writePrimary,refreshRollingBackup} from './save-storage.js';
import {shareGameSave} from './save-export.js';
import {char_advisor,char_player,char_rich,char_rival,char_corrupt} from './art/art-chars.js';
const EV_CHAR={price:char_rich,sick:char_advisor,latepay:char_rich,viral:char_advisor,weather:char_advisor,inspect:char_corrupt,poach:char_rival,concrete:char_rich,equip:char_advisor,consult:char_advisor,subcon:char_rival,foodsafe:char_corrupt,supplier:char_rich,hygiene:char_advisor,season:char_rich,delivery:char_advisor,kitchen:char_advisor};
import {hq_1,hq_2,hq_3,hq_4,hq_5,hq_6} from './art/art-hq.js';
import * as IC from './art/art-icons.js';
import {map_egypt} from './art/art-map.js';
const $=s=>document.querySelector(s);const fmt=E.fmt;
const KEY='companySimSave1';let S=null,tab='home',drawer=null,goTop=false,navFocus='',sel=null,scene=null,wiz={sector:'contracting',cap:1,staff:null,name:''},cardConfirm=null,shortConfirm=null,docView=null;
let assistantTalk=[],accountPid=null,chatRequest=null,chatProposal=null,chatError='';
const clearAssistant=()=>{chatRequest?.abort();chatRequest=null;chatProposal=null;assistantTalk=[];chatError='';};
const chatConsent=()=>localStorage.getItem('groqChatConsent')==='1';
const chatKey=()=>localStorage.getItem('groqChatFreeKey')||'';
const scrollChat=()=>{const box=$('#assistant-chat');if(box)box.scrollTop=box.scrollHeight;};
function assistantTool(s,name,args){
 // No player/company/client names, signatures, save data, or raw logs sent in tools.
 const planFacts=p=>({id:p.pid,type:p.name,part:p.kind,floor:p.fl==null?null:p.fl+1,ready:!p.reason,reason:p.reason});
 const noArgs=Object.keys(args).length===0;
 if(name==='company_status'&&noArgs)return {week:s.week,cash:Math.round(s.cash),weeklyWage:Math.round(E.wageWeek(s)),projects:E.accountProjects(s).slice(0,35).map(p=>({id:p.id,type:E.typeOf(s,p.type)?.name,status:p.withdrawn?'withdrawn':p.finished?'finished':'active'}))};
 if(name==='project_statement'&&Object.keys(args).length===1&&Number.isSafeInteger(args.id)){
  const p=E.accountProjects(s).find(p=>p.id===args.id);if(!p)return {error:'not_found'};
  const {price,paid,netPaid,due,direct,margin,status,trackedFrom}=E.projectAccount(s,p);
  return {price,paid,netPaid,due,direct,margin,status,incompleteHistoricalCosts:trackedFrom==null};
 }
 if(name==='pour_status'&&noArgs)return {plans:E.readyPourPlans(s).slice(0,30).map(planFacts)};
 if(name==='prepare_pour_approval'&&((args.scope==='all'&&Object.keys(args).length===1)||(args.scope==='project'&&Object.keys(args).length===2&&Number.isSafeInteger(args.id)))){
  const pid=args.scope==='project'?args.id:null;
  if(pid!=null&&!s.projects.some(p=>p.id===pid))return {error:'not_found'};
  const plans=E.readyPourPlans(s,pid),ready=plans.filter(p=>!p.reason);
  return {plans:plans.slice(0,30).map(planFacts),executed:false,confirmationRequired:ready.length>0,
   proposal:ready.length?{pid,plans,week:s.week,keys:ready.map(p=>[p.pid,p.key])}:null};
 }
 return {error:'invalid_arguments'};
}
const emptyWiz=()=>({sector:'contracting',cap:1,staff:null,name:''});
let eventError=null,campaignPrice=1,campaignMethod='phased',campaignNote='';
let compareUpgrade=['hq:house','hq:wh'];
let emergPreview=false;
let upd={phase:'idle',msg:'',info:null};
const updateBusy=()=>['checking','downloading','verifying','installing'].includes(upd.phase);
const updateStatus=(ph,d)=>{upd.phase=ph;upd.msg=UP.phaseMsg(ph,d);draw();};
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BK0='companySimBackup0',BK1='companySimBackup1';
const SAVE_WARNING='آخر تقدم مش محفوظ. جرّب الحفظ تاني أو اعمل نسخة قبل ما تقفل.';
let saveFailed=false,saveWarningHidden=false,exportBusy=false;
function save(forceBackup=false){if(!S)return false;let raw;const lastSeen=S.lastSeen;S.lastSeen=Date.now();
 try{raw=encodeStoredSave(S);writePrimary(localStorage,KEY,raw,[BK0,BK1]);saveFailed=false;saveWarningHidden=false;}
 catch(e){S.lastSeen=lastSeen;if(!saveFailed)saveWarningHidden=false;saveFailed=true;renderSaveWarning();return false;}
 try{refreshRollingBackup(localStorage,{primaryKey:KEY,backupKeys:[BK0,BK1],raw,state:S,priorLastSeen:lastSeen,force:forceBackup});}catch(e){}
 renderSaveWarning();return true;}
function load(){try{return parseStoredSave(localStorage.getItem(KEY));}catch(e){return null;}}
function bkList(){const out=[];for(const k of [BK0,BK1]){const b=bkRestore(k);if(b)out.push({key:k,week:b.week,name:b.name,cash:b.cash,rep:b.rep,ts:b.lastSeen||0});}return out.sort((a,b)=>b.week-a.week||b.ts-a.ts);}
const ARCH='companySimArchive:';
function archiveList(){const out=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k?.startsWith(ARCH)||!/^companySimArchive:[0-9a-z-]+$/.test(k))continue;const b=bkRestore(k);if(b)out.push({key:k,name:b.name,week:b.week,ts:b.lastSeen||0});}return out.sort((a,b)=>b.ts-a.ts);}
function keepCompany(){if(!S)return;const raw=encodeStoredSave(S);if(archiveList().some(x=>localStorage.getItem(x.key)===raw))return;const key=ARCH+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);localStorage.setItem(key,raw);if(localStorage.getItem(key)!==raw)throw Error('archive write');}
function switchCompany(target){try{keepCompany();target.lastSeen=Date.now();const raw=encodeStoredSave(target);writePrimary(localStorage,KEY,raw,[BK0,BK1]);}catch(e){toast('مقدرناش نحفظ الشركتين. شركتك الحالية لسه زي ما هي. نزّل نسخة حفظ وحاول تاني.');return false;}
 S=target;clearAssistant();accountPid=null;sel=null;selEl=null;tab='home';drawer=null;bkOffer=null;try{save(true);}catch(e){}draw();return true;}
const rememberName=()=>{const e=$('#cname');if(e)wiz.name=e.value;};
function bkRestore(k){try{const b=parseStoredSave(localStorage.getItem(k));if(!b||typeof b.week!=='number'||typeof b.cash!=='number'||typeof b.name!=='string'||!b.sector||!SECTORS[b.sector])return null;return b;}catch(e){return null;}}
window.__sim={get S(){return S;},E,go:t=>actions.tab(t),act:a=>actions[a.k](...(a.a||[])),draw,save};
const actions={
 setSector(id){rememberName();wiz.sector=id;wiz.staff=null;draw();},setCap(i){rememberName();wiz.cap=i;draw();},
 staffDelta(r,d){rememberName();const P=SECTORS[wiz.sector];wiz.staff=wiz.staff||{...P.startStaff};wiz.staff[r]=Math.max(0,(wiz.staff[r]||0)+d);draw();},
 async wizLogo(kind){const inp=$(kind===1?'#wizlogofile':'#wizemblemfile');const f=inp&&inp.files&&inp.files[0];if(!f)return;rememberName();
  try{const img=await createImageBitmap(f);const cv=document.createElement('canvas');const sc=Math.min(1,640/Math.max(img.width,img.height));cv.width=Math.max(1,Math.round(img.width*sc));cv.height=Math.max(1,Math.round(img.height*sc));cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
   if(kind===1){wiz.logo=cv.toDataURL('image/png');if(!wiz.emblem){const eh=Math.max(1,Math.round(cv.height*0.55));const ec=document.createElement('canvas');ec.width=cv.width;ec.height=eh;ec.getContext('2d').drawImage(cv,0,0,cv.width,eh,0,0,cv.width,eh);wiz.emblem=ec.toDataURL('image/png');wiz.emblemCustom=false;}}
   else{wiz.emblem=cv.toDataURL('image/png');wiz.emblemCustom=true;}
   draw();}catch(e){toast('تعذرت قراءة الصورة');}},
 found(){rememberName();const name=wiz.name.trim()||'شركتي';const fresh=E.newGame({sector:wiz.sector,name,capitalIdx:wiz.cap,staff:wiz.staff});if(wiz.logo)fresh.logo=wiz.logo;if(wiz.emblem){fresh.emblem=wiz.emblem;fresh.emblemCustom=!!wiz.emblemCustom;}if(wiz.refSign)fresh.refSign=wiz.refSign;if(switchCompany(fresh))toast('تم تأسيس '+name);},
 tab(t){const dest=({ai:'week',dash:'week',comp:'offers',co:'hq'})[t]||t;
  if(Object.hasOwn(DRAWERS,dest)){drawer=dest;draw();return;}
  const had=drawer;drawer=null;cardConfirm=null;const next=Object.hasOwn(PANEL_AREA,dest)?dest:'home';
  if(next!==tab){tab=next;goTop=true;navFocus=next;}
  else if(had){draw();return;}
  draw();},
 upgradePick(slot,key){if(slot===0||slot===1){compareUpgrade[slot]=key;draw();}},
 assistantConnect(){
  const k=$('#assistant-key')?.value?.trim()||'';
  if(!$('#assistant-consent')?.checked||!/^gsk_[A-Za-z0-9_-]{10,}$/.test(k)){chatError='حط مفتاح Groq من حساب على الخطة المجانية ووافق على الاتصال.';const e=$('#chat-error');if(e)e.textContent=chatError;return;}
  localStorage.setItem('groqChatFreeKey',k);localStorage.setItem('groqChatConsent','1');clearAssistant();draw();
 },
 assistantDisconnect(){localStorage.removeItem('groqChatFreeKey');localStorage.removeItem('groqChatConsent');clearAssistant();draw();},
 async assistant(){
  if(drawer!=='assistant'||!S||chatRequest||!chatConsent()||!chatKey())return;
  const input=$('#assistant-input')?.value?.trim()||'';if(!input||input.length>750)return;
  const controller=new AbortController(),company=S;chatRequest=controller;chatProposal=null;chatError='';
  assistantTalk=[...assistantTalk,{role:'user',text:input}].slice(-20);draw();scrollChat();
  const timer=setTimeout(()=>controller.abort(),25000);
  try {
   const reply=await liveAssistant({key:chatKey(),history:assistantTalk,signal:controller.signal,readTool:(name,args)=>{
    if(S!==company||controller.signal.aborted||drawer!=='assistant')return {error:'cancelled'};
    return assistantTool(company,name,args);
   }});
   if(chatRequest!==controller||S!==company||controller.signal.aborted)return;
   assistantTalk=[...assistantTalk,{role:'assistant',text:reply.text}].slice(-20);chatProposal=reply.proposal;
  }catch(e){if(chatRequest===controller){const code=e?.message;chatError=code==='http429'?'وصلت لحد Groq المجاني. استنى شوية وجرّب تاني.':code==='http401'||code==='http403'?'Groq رفض المفتاح أو الموديل. افصل الاتصال وراجع المفتاح والخطة.':'المساعد مردّش دلوقتي. اللعبة نفسها شغالة، ومفيش قرار اتنفّذ.';}}
  finally{clearTimeout(timer);if(chatRequest===controller){chatRequest=null;draw();scrollChat();}}
 },
 assistantCancelProposal(){chatProposal=null;draw();scrollChat();},
 assistantApproveProposal(){
  if(drawer!=='assistant'||!chatProposal||chatRequest)return;
  const {pid,week,keys}=chatProposal;chatProposal=null;
  const result=S.week===week?E.approveReadyPours(S,pid,keys):null;
  const n=result?.filter(p=>!p.reason).length||0;if(n)save();
  assistantTalk=[...assistantTalk,{role:'assistant',text:n?'اللعبة أكدت اعتماد '+n+' خطة صب. مفيش شراء أو توقيع.':'حالة الصب اتغيّرت من وقت المراجعة. اطلب عرض الخطط تاني.'}].slice(-20);
  draw();scrollChat();
 },
 account(id){accountPid=id??null;actions.tab('accounts');},
 accountPick(){const raw=$('#account-picker')?.value;if(raw!=null&&raw!==''){accountPid=Number(raw);draw();$('#account-picker')?.focus({preventScroll:true});}},
 closeDrawer(){if(!drawer)return;if(drawer==='assistant'){chatRequest?.abort();chatRequest=null;chatProposal=null;}drawer=null;draw();},
 chooseel(k){selEl=k;actions.tab('work');},
 res(id){const e=E.buyResearch(S,id);toast(e||'✅ اكتمل البحث: '+E.RES_B[id].name+' مستوى '+E.resLvl(S,id));save();draw();},
 campaignPick(which,v){if(which==='price')campaignPrice=Number(v);else campaignMethod=v;draw();},
 campaignBid(){if(!save())return toast('الحفظ مش متاح. جرّب الحفظ تاني قبل ما تدخل المناقصة.');const e=E.bidCampaign(S,campaignPrice,campaignMethod);campaignNote=e||'اترسى العقد. راجع أول قرار.';save();draw();toast(campaignNote);},
 campaignGo(id){if(!C.active(S))return;if(!save())return toast('احفظ تقدمك قبل ما تقدّم أسبوع التحدي.');if(S.event)return toast('حلّ الحدث المفتوح الأول.');const q=C.indicators(S.campaign,S.cash,id,E.campaignCosts(S));if(!q)return;const shortage=E.weekMaterialPlan(S).some(x=>x.missing>1e-7);const text='تنفذ الخطة بتكلفة '+fmt(q.cost)+' ج.م وتقدّم أسبوع؟ '+(q.overdue.length?'في موعد هيفوت لو نفذت الخطة. ':'')+(shortage?'خامات مشاريعك العادية مش كفاية، وممكن شغلها يتأخر.':'');if(!confirm(text))return;actions.advanceConfirmed(id);},
 next(){if(S.event)return toast('في حدث محتاج قرارك الأول — دوس هنا لفتحه',openEvent);if(C.active(S)){drawer='campaign';draw();return;}if(E.weekMaterialPlan(S).some(x=>x.missing>1e-7)){drawer='materialCheck';draw();return;}actions.advanceConfirmed();},
 advanceConfirmed(campaignChoice){if(drawer==='materialCheck')drawer=null;if(S.event)return toast('في حدث محتاج قرارك الأول — دوس هنا لفتحه',openEvent);if(C.active(S)&&!campaignChoice){drawer='campaign';draw();return;}const err=E.advance(S,campaignChoice);if(err)return toast(err);if(campaignChoice&&S.event)drawer='event';if(S.event&&!drawer)drawer='event';if(S.pendingNews){S.news=S.pendingNews;S.pendingNews='';}const R=S.weekRep;if(R&&R.cele&&S.cele&&S.cele[0])toast('🎉 '+S.cele[0].name+': اتحصّل '+fmt(S.cele[0].amt));else if(R&&R.rev>0)toast('💰 اتحصّل هذا الأسبوع: '+fmt(R.rev));save();draw();groqTopup();},
 emergShow(){emergPreview=true;draw();},emergHide(){emergPreview=false;draw();},
 emergGo(){emergPreview=false;const e=E.emergencyFinance(S);toast(e||'✅ وصلك التمويل الطارئ — الكاش في حسابك');save();draw();},
 emergRepay(){toast(E.repayEmergency(S)||'تم سداد التمويل الطارئ');save();draw();},
 // decision cards: cost-first confirmation, then the engine action. Cards persist until their condition clears.
 cardAsk(k){const c=E.decisionCards(S).find(x=>x.k===k);if(!c||!c.act)return;
  if(c.act.kind==='goEmerg'){emergPreview=true;actions.tab('fin');return;}
  // Supply approvals go straight to a purchase order: one explicit sign-and-approve, no inline confirm.
  if(c.act.kind==='buy'||c.act.kind==='buyNow'){openCardPo(c);return;}
  cardConfirm=k;draw();},
 cardGo(k){const c=E.decisionCards(S).find(x=>x.k===k);cardConfirm=null;if(!c||!c.act)return;
  const a=c.act;let e=null,done='تم';
  if(a.kind==='buy'){e=E.buy(S,a.mat,a.qty);done='تم عقد التوريد — التسليم في ميعاده المتفق عليه';}
  else if(a.kind==='buyNow'){e=E.buyNow(S,a.mat,a.qty);done='وصلت الخامة فورًا';if(!e)(S.orders||[]).forEach(o=>{if(o.mat===a.mat&&o.late)o.covered=1;});}
  else if(a.kind==='payBill'){e=E.payBill(S,a.i);done='تم سداد الفاتورة';}
  else return;
  toast(e||done);save();draw();},
 cardCancel(){cardConfirm=null;draw();},
 cardWait(){cardConfirm=null;toast('تمام — الكارت هيفضل ظاهر لحد ما المشكلة تتحل');draw();},
 discClaim(pid,ci){toast(E.discountClaim(S,pid,ci)||'✅ اتقبض المستخلص فورًا');save();draw();},
 urgent(pid){const e=E.urgentInvoice(S,pid);toast(e||'اتقدم مستخلص عاجل، يُصرف الأسبوع الجاي');save();draw();},
 loan(){toast(E.takeLoan(S)||'تم القرض');save();draw();},repay(){toast(E.repayLoan(S)||'تم السداد');save();draw();},payDebt(){toast(E.payDebt(S)||'تم السداد من المديونية');save();draw();},
 awayok(){S.away=null;save();draw();},celeok(){S.cele=[];save();draw();},
 ev(i){if(!S?.event)return;const m=E.resolveEvent(S,i);if(!m)return;
  if(S.event){eventError=S.event;save();draw();toast(m);return;}
  eventError=null;if(drawer==='event')drawer=null;save();draw();toast(m);groqTopup();},
 evSkip(){if(!S?.event)return;const opts=E.eventOptions(S.event);if(opts.length&&eventError!==S.event)return;
  eventError=null;S.event=null;if(drawer==='event')drawer=null;save();draw();toast('اتخطّى الحدث من غير تنفيذ القرار.');},
 groqKeySave(){const el=$('#groqKey');const v=((el&&el.value)||'').replace(/\s+/g,'');
  if(!v)return toast('الصق المفتاح الأول في الخانة');
  if(!v.startsWith('gsk_'))return toast('اللي اتلصق مش مفتاح Groq — المفتاح الصح بيبدأ بـ gsk_ (انسخه من console.groq.com ← API Keys)');
  localStorage.setItem('groqKey',v);localStorage.removeItem('groqBad');toast('اتحفظ المفتاح على جهازك ✅ التوليد اللايف شغال');draw();},
 groqKeyDel(){localStorage.removeItem('groqKey');toast('اتمسح المفتاح — اللعبة هترجع لبنك السيناريوهات المحلي');draw();},
 groqKeyShow(){const el=$('#groqKey');if(!el)return;el.type=el.type==='password'?'text':'password';toast(el.type==='text'?'المفتاح ظاهر دلوقتي — تأكد إن مفيش حد شايف شاشتك':'اتخفى تاني ✅');}, // toggle only: no draw(), or the typed key would be lost on re-render
 async mgrAsk(){if(mgrBusy)return;const key=localStorage.getItem('groqKey');if(!key)return toast('ضيف مفتاح جروك الأول');mgrBusy=true;draw();
  try{const R=E.managerReport(S);const facts=JSON.stringify({facts:R.facts,mistakes:R.mistakes.map(m=>m.text),wins:R.wins,suggest:R.suggest.map(p=>p.text)});
   const prompt='أنت مدير شركة مقاولات خبير بتكلم صاحب الشركة بالعامية المصرية بشكل ودود ومباشر. لخّص له في 4 جمل بالكتير أهم نصيحة ونبهه للأخطاء المتكررة. استخدم الحقائق اللي في الـJSON دي بس، ممنوع تضيف أو تخترع أي رقم أو معلومة مش موجودة فيها. من غير إيموجي زيادة ومن غير روابط. الحقائق: '+facts;
   const resp=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},body:JSON.stringify({model:'llama-3.3-70b-versatile',temperature:0.5,max_tokens:400,messages:[{role:'user',content:prompt}]})});
   if(!resp.ok){if(resp.status===401)localStorage.setItem('groqBad','1');toast('جروك مردش دلوقتي — النصايح المحلية شغالة');}
   else{const j=await resp.json();const t=(((j.choices||[])[0]||{}).message||{}).content||'';const allowed=new Set((facts.match(/\d+/g)||[]));const nums=(t.match(/\d+/g)||[]);if(!t||nums.some(n=>!allowed.has(n)&&n.length>1))toast('رد جروك فيه أرقام مش من المحرك — اتجاهل، استخدم النصايح اللي فوق');else mgrTxt=t.trim();}
  }catch(e){toast('تعذر الاتصال بجروك — النصايح المحلية شغالة');}
  mgrBusy=false;draw();},
 async groqNow(){toast('بيولّد...');await groqTopup(true);},
 bid(id){const v=Number($('#b'+id).value.replace(/[^0-9]/g,''));const e=E.bid(S,id,v);if(e)toast(e);else toast('اتقدم العرض، يتحسم نهاية الأسبوع');save();draw();},
 marketReview:reviewMarketOrder,marketConfirm:confirmMarketOrder,
 buy(m){const q=Number($('#q'+m).value);const e=E.buy(S,m,q);toast(e||'تم الشراء');save();draw();},
 buyDef(m){const q=Number($('#q'+m).value);const e=E.buyDeferred(S,m,q);toast(e||'تم الشراء بالأجل — السداد بعد أسبوعين (+5%)');save();draw();},
 buyNow(m){const q=Number($('#q'+m).value);const e=E.buyNow(S,m,q);toast(e||'شراء فوري وصل دلوقتي (+5%)');save();draw();},
 buyExp(m){const q=Number($('#q'+m).value);const e=E.buyExpedited(S,m,q);toast(e||'توريد مستعجل اتعقد (+3%)');save();draw();},
 cancelOrd(i){const e=E.cancelOrder(S,i);toast(e||'اتلغى الطلب واترد المبلغ');save();draw();},
 conc(){const e=E.produceConc(S);toast(e||'اتصنعت خلطة 10 م³ خرسانة جاهزة');save();draw();},
 payBill(i){const e=E.payBill(S,i);toast(e||'تم السداد المبكر');save();draw();},
 buyShort(pid){shortConfirm=pid;draw();},
 buyShortGo(pid){shortConfirm=null;const p=S.projects.find(x=>x.id===pid);if(!p)return;const r=E.buyWeeklyShort(S,p);
  toast(r.error||(r.count?'اشتريت نواقص الأسبوع بـ'+fmt(r.price):'المخزون والتوريدات المستحقة كفاية الأسبوع ده'));save();draw();},
 buyShortCancel(){shortConfirm=null;draw();},
 async docGo(){const v=docView;if(!v||v._go)return;v._go=1;const ab0=$('#doc-approve');if(ab0)ab0.disabled=true;const pad=$('#sigpad');
  if(pad){if(!pad._drawn){v._go=0;if(ab0)ab0.disabled=false;docErr('امضِ الأول فوق مربع التوقيع');return;}
   const fresh=pad.toDataURL('image/png');
   if(S.refSign){const sc=await sigScore(fresh,S.refSign);if(sc.mean<SIG_MIN||sc.min<SIG_FLOOR){v._go=0;pad._drawn=0;pad.getContext('2d').clearRect(0,0,pad.width,pad.height);const ab=$('#doc-approve');if(ab){ab.disabled=true;ab.textContent='اعتمد بعد التوقيع';}docErr('العلامة مش شبه علامة الإمضا المحفوظة — ارسم نفس الشكل تاني (الحجم والمكان على المربع مش محسوبين)');return;}v.doc.sign=fresh;}
   else{v._go=0;const ab=$('#doc-approve');if(ab){ab.disabled=true;ab.textContent='اعتمد بعد التوقيع';}docErr('عيّن علامة الإمضا الأول من زر «ارسم علامة الإمضا» تحت');return;}}
  if(v.exec){const {m,mode,q}=v.exec;const e=(mode==='rush'?E.buyNow:mode==='later'?E.buyDeferred:mode==='expdef'?E.buyExpeditedDeferred:mode==='exp'?E.buyExpedited:E.buy)(S,m,q);
   if(e){v._go=0;if(ab0)ab0.disabled=false;docErr(e);return;}
   if(mode==='rush')(S.orders||[]).forEach(o=>{if(o.mat===m&&o.late)o.covered=1;});
   (S.docs=S.docs||[]).unshift(v.doc);}
  docView=null;const dlg=$('#doc-view');dlg&&dlg.close();save();draw();
  toast(v.exec?'اتوقّع أمر الشراء واتنفّذ':'اتوقّع المستند واتحفظ في الأرشيف');},
 docCancel(){docView=null;const dlg=$('#doc-view');dlg&&dlg.close();draw();},
 docOpen(id){const d=(S.docs||[]).find(x=>x.id===id);if(d)openDoc(d,null);},
 poOpen(key){const[m,nw]=key.split(':');const sug=E.officerScan(S).find(x=>x.mat===m&&String(x.needWk)===nw);if(!sug)return toast('الاقتراح اتغيّر — راجع السوق');
  const q=sug.qty,mode=sug.mode,lead=E.MAT_LEAD[m]||0;
  const disc=E.buyDisc(S,m),unit=Math.round(E.itemPrice(S,m)*(1-disc)),sub=unit*q,price=sug.price;
  const arrive=mode==='rush'||!lead?S.week:(mode==='exp'||mode==='expdef')?S.week+Math.ceil(lead/2):S.week+lead;
  const sp=E.storagePreview(S,m,q,arrive);
  const notes=`تقرير مهندس الموقع: الاحتياج أسبوع ${sug.needWk}. `+(sp?sp.fee?`المخزن عند الاستلام المتوقع ${sp.load}/${sp.cap} — مناولة مقدّرة ~${fmt(sp.fee)} ج.م/أسبوع (بتتحسب وقتها، مش ضمن الإجمالي).`:`المخزن عند الاستلام المتوقع ${sp.load}/${sp.cap} — بدون مناولة.`:'بدون تخزين.')+` سعر الوحدة وفق السعر المنشور ${PRICES.asOf}.`;
  const emp=(S.emps||[]).find(e=>e.role==='proc');
  const doc={id:'dp'+Date.now(),kind:'po',serial:docSeq('po'),week:S.week,mat:m,qty:q,mode,price,unit,sub,fee:price-sub,arrive,notes,officer:true,officerName:emp&&emp.name,sign:null};
  openDoc(doc,{m,mode,q});},
 poSkip(key){(S.poPrepOff=S.poPrepOff||[]).push(key);save();draw();toast('اتأجّل — هيظهر تاني لو الموقف اتغيّر');},
 padClear(which){const sel=which==='doc'?'#doc-view #sigpad':which==='ref'?'#refsigpad':'#wizsig';const pad=$(sel);if(!pad)return;pad.getContext('2d').clearRect(0,0,pad.width,pad.height);pad._drawn=0;docErr('');
  if(which==='wiz')wiz.refSign=null;
  if(which==='doc'){const ab=$('#doc-approve');if(ab){ab.disabled=true;ab.textContent='اعتمد بعد التوقيع';}}
  toast('اتمسحت — ارسم من جديد');},
 refSign(){let dlg=$('#sign-ref');if(!dlg){dlg=document.createElement('dialog');dlg.id='sign-ref';document.body.appendChild(dlg);}
  dlg.innerHTML=`<div class="market-kicker">علامة الإمضا التخيّلية</div><h2>اخترع علامة إمضا للعبة</h2><p class=mut>ارسم علامة تخيّلية خاصة باللعبة — <b>مش توقيعك الحقيقي</b>. اللعبة هتقارن اللي بترسمه على كل مستند بالعلامة دي، ولو مش شبهها هتجرّب تاني. الحجم والمكان على المربع مش محسوبين — المهم نفس شكل العلامة. اللعبة ما بتمضيش مكانك أبدًا، والعلامة ملهاش أي قيمة قانونية.</p><canvas id=refsigpad width=320 height=110></canvas><div style="text-align:center;margin:6px 0 2px"><button class=back style="padding:4px 12px;font-size:12px;min-height:34px" onclick="A('padClear','ref')">امسح وارسم من جديد</button></div><div class="market-review-actions"><button onclick="A('refSignCancel')">رجوع</button><button class="market-main" onclick="A('refSignSave')">احفظ العلامة</button></div>`;
  dlg.showModal();bindPad('#refsigpad');},
 refSignSave(){const pad=$('#refsigpad'),dlg=$('#sign-ref');if(!pad||!pad._drawn)return toast('ارسم العلامة الأول');S.refSign=pad.toDataURL('image/png');dlg&&dlg.close();save();draw();if(docView)openDoc(docView.doc,docView.exec);toast('اتحفظت علامة الإمضا — كمّل المستند');},
 refSignCancel(){const dlg=$('#sign-ref');dlg&&dlg.close();draw();},
 async logoPick(){const inp=$('#logofile');const f=inp&&inp.files&&inp.files[0];if(!f)return;
  try{const img=await createImageBitmap(f);const cv=document.createElement('canvas');const sc=Math.min(1,640/Math.max(img.width,img.height));cv.width=Math.max(1,Math.round(img.width*sc));cv.height=Math.max(1,Math.round(img.height*sc));cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);S.logo=cv.toDataURL('image/png');
   if(!S.emblemCustom){const eh=Math.max(1,Math.round(cv.height*0.55));const ec=document.createElement('canvas');ec.width=cv.width;ec.height=eh;ec.getContext('2d').drawImage(cv,0,0,cv.width,eh,0,0,cv.width,eh);S.emblem=ec.toDataURL('image/png');}
   save();draw();toast('اتحفظ لوجو الشركة');}catch(e){toast('تعذرت قراءة الصورة');}},
 async emblemPick(){const inp=$('#emblemfile');const f=inp&&inp.files&&inp.files[0];if(!f)return;
  try{const img=await createImageBitmap(f);const cv=document.createElement('canvas');const sc=Math.min(1,640/Math.max(img.width,img.height));cv.width=Math.max(1,Math.round(img.width*sc));cv.height=Math.max(1,Math.round(img.height*sc));cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);S.emblem=cv.toDataURL('image/png');S.emblemCustom=true;save();draw();toast('اتحفظ اللوجو المختصر');}catch(e){toast('تعذرت قراءة الصورة');}},
 async docPng(id){const d=(S.docs||[]).find(x=>x.id===id);if(!d)return;
  try{const cv=await docCanvas(d);const blob=await new Promise(r=>cv.toBlob(r,'image/png'));if(!blob)throw 0;
   const file=new File([blob],d.serial+'.png',{type:'image/png'});
   if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:docTitle(d)+' '+d.serial});}
   else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=d.serial+'.png';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast('اتنزّلت صورة المستند');}}catch(e){toast('تعذر تجهيز الصورة');}},
 docPrint(){const v=docView;if(!v)return;let ps=$('#print-sheet');if(!ps){ps=document.createElement('div');ps.id='print-sheet';document.body.appendChild(ps);}
  ps.innerHTML=paperHtml(v.doc,false);window.print();},
 hire(r){toast(E.hire(S,r)||'تم التعيين');save();draw();},fire(r){toast(E.fire(S,r)||'تم التسريح (تعويض أسبوعين)');save();draw();},
 train(id){toast(E.trainEmp(S,id)||'✅ تم التدريب');save();draw();},fireEmp(id){toast(E.fireEmp(S,id)||'تم الفصل');save();draw();},
 raise(){toast(E.raiseWages(S)||'علاوة 5% اتطبقت');save();draw();},
 poach(ci){toast(E.poach(S,ci)||'تم الاستقطاب');save();draw();},
 equip(id){toast(E.buyEquip(S,id)||'تم الشراء');save();draw();},
 proj(id){sel=id;selEl=null;actions.tab('work');},
 gate(k){const p=S.projects.find(x=>x.id===sel)||S.projects[0];const m=E.manualProjectGate(S,p,k);toast(m||'تم اعتماد الصب، الطاقم بدأ');save();draw();},
 speed(k){const p=S.projects.find(x=>x.id===sel)||S.projects[0];const m=E.speedUp(S,p,k);toast(m||'تم التسريع: الطاقم شغّل ساعات إضافية');save();draw();},
 expedite(ci){const p=S.projects.find(x=>x.id===sel)||S.projects[0];const m=E.expedite(S,p,ci);toast(m||'تم تعجيل المستخلص أسبوع');save();draw();},
 buildTable(){toast(E.buildTable(S)||'بدأ تركيب الطاولة، هتجهز الأسبوع الجاي');save();draw();},
 deliveryTgl(){toast(E.toggleDelivery(S));save();draw();},
 buyWeek(m){toast(E.buyWeekStock(S,m)||'تم الشراء');save();draw();},
 selel(k){selEl=k;draw();},
 focus(id){const p=S.projects.find(x=>x.id===sel)||S.projects[0];const was=p.focus;const m=E.setWbsFocus(S,p.id,id);toast(m||(was===id?'ألغيت التركيز عن الحزمة':'⭐ الطاقم بيركّز على الحزمة دي (أولوية +25%)'));save();draw();},
 tutok(){S.tut=1;save();draw();},
 restart(){wiz=emptyWiz();if(S){drawer='new';draw();}else draw();},
 archive(k){if(!k.startsWith(ARCH))return;const b=bkRestore(k);if(!b)return toast('الشركة المحفوظة مش متاحة');if(confirm('تفتح شركة '+b.name+'؟ شركتك الحالية هتتحفظ في الشركات المحفوظة.'))switchCompany(b);},
 retrySave(){const ok=save();draw();toast(ok?'تم حفظ تقدمك على الجهاز.':'الحفظ لسه مش متاح. اعمل نسخة قبل ما تقفل.');},
 dismissSaveWarning(){saveWarningHidden=true;renderSaveWarning();},
 async exportSave(){if(!S||exportBusy)return;exportBusy=true;
  try{save();const raw=JSON.stringify(S),week=S.week;
   if(UP.isNativeApp()){await shareGameSave(raw,week);return;}
   const blob=new Blob([raw],{type:'application/json'});const a=document.createElement('a');
   a.href=URL.createObjectURL(blob);a.download='company-sim-save-week-'+week+'.json';document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast('اتطلب تنزيل ملف الحفظ. راجع تنزيلات المتصفح.');
  }catch(e){if(!/share canceled/i.test(String(e?.message||e)))toast('مقدرناش نجهّز أو نشارك ملف الحفظ. لو المساحة قليلة فضّي مكان بعيد عن ملفات اللعبة وجرّب تاني.');}
  finally{exportBusy=false;}},
 hqUp(id){const e=E.startUpgrade(S,id);toast(e||(E.hqActive(S).some(j=>j.id===id)?'بدأت ترقية ':'اتحجزت ترقية ')+E.HQ_B[id].name);save();draw();},
 hqSpeed(id){const e=E.speedUpgrade(S,id);toast(e||'تم التسريع. النتيجة بتظهر مع تقديم الأسبوع.');save();draw();},
 async importSave(){const inp=$('#impfile');const f=inp&&inp.files&&inp.files[0];if(!f)return;
  try{const d=JSON.parse(await f.text());
  if(!d||typeof d!=='object'||typeof d.week!=='number'||typeof d.cash!=='number'||typeof d.name!=='string'||!d.sector||!SECTORS[d.sector]||!Array.isArray(d.projects)||!d.bids||typeof d.bids!=='object'){toast('ملف الحفظ غير صالح');inp.value='';return;}
  if(switchCompany(d))toast('تم استرجاع التقدم: '+S.name+' · الأسبوع '+S.week);}catch(e){toast('تعذر قراءة الملف');}},
 restoreBk(k){const b=bkRestore(k);if(!b)return toast('النسخة الاحتياطية دي مش متاحة');if(confirm('ترجع للنسخة الاحتياطية؟ شركتك الحالية هتتحفظ قبل التبديل.')&&switchCompany(b))toast('اترجعت النسخة الاحتياطية: '+S.name+' · الأسبوع '+S.week);},
 async upd(){if(updateBusy())return;
  upd={phase:'checking',msg:UP.phaseMsg('checking'),info:null};draw();
  try{upd.info=await UP.checkForUpdate(updateStatus);}
  catch(e){upd.phase='error';upd.msg='تعذر الفحص: '+((e&&e.message)||e);}draw();},
 async updGo(){if(!upd.info||updateBusy())return;
  if(!save()&&!window.confirm('آخر تقدم مش محفوظ على الجهاز. تثبيت التحديث دلوقتي ممكن يضيعه. كمّل بس لو عملت نسخة من تقدمك. تثبّت؟'))return;
  try{upd.info=await UP.checkForUpdate(updateStatus);if(upd.info)await UP.downloadAndInstall(upd.info,updateStatus);}
  catch(e){upd.phase='error';upd.msg='فشل التحديث: '+((e&&e.message)||e);}draw();}
};
// Groq live scenario top-up (optional, free tier, user-supplied key stored only on this device).
// The AI writes flavor text ONLY — mechanics, amounts and effects always come from the deterministic engine.
async function groqTopup(force){try{
 const key=localStorage.getItem('groqKey');if(!key)return;
 const last=+localStorage.getItem('groqLast')||0;if(!force&&Date.now()-last<3600000)return;
 const ids=Object.keys(E.SCN_OPTS).filter(id=>{const ev=E.EVENTS[id];return ev&&(!ev.sectors||ev.sectors.includes(S.sector))&&(!ev.when||ev.when(S)||id==='poach');});
 if(!ids.length)return;
 let neediest=null,min=1e9;for(const id of ids){const r=E.scnRemaining(S,id);if(r<min){min=r;neediest=id;}}
 if(!force&&min>=2)return; // decks still healthy
 localStorage.setItem('groqLast',String(Date.now()));
 const n=E.SCN_OPTS[neediest];
 const prompt='أنت كاتب سيناريوهات للعبة محاكاة شركة مقاولات/مطاعم مصرية. اكتب 3 صياغات مختلفة وجديدة تمامًا لموقف من نوع "'+neediest+'" بالعامية المصرية الواقعية (أسلوب مهني واقعي مش مكرر). '+
  'أعِد JSON فقط بالشكل: {"variants":[{"t":"عنوان قصير","x":"نص الموقف","tip":"نصيحة المستشار تبدأ بـ نصيحة المستشار:","o":["...","..."'+(n===3?',"...}':'')+']}]} — '+
  'عدد الاختيارات لازم يكون بالظبط '+n+' وبنفس ترتيب المعنى (الأول = الدفع أو القبول المكلف، الأخير = البديل المجاني أو الرفض). '+
  'مسموح تستخدم المتغيرات دي بين أقواس معقوفة: {company} {project} {client} {amount} {fine} {name} {role} {skill} {wage} {mat} {comp} {stage} — ممنوع أي متغير تاني أو روابط أو إيموجي زيادة. كل نص أقل من 400 حرف.';
 const resp=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},
  body:JSON.stringify({model:'llama-3.3-70b-versatile',temperature:0.9,max_tokens:1800,response_format:{type:'json_object'},messages:[{role:'user',content:prompt}]})});
 if(!resp.ok){if(resp.status===401){localStorage.setItem('groqBad','1');}return;}
 const data=await resp.json();const txt=data&&data.choices&&data.choices[0]&&data.choices[0].message&&data.choices[0].message.content;
 const parsed=JSON.parse(txt);const vs=(parsed&&parsed.variants)||[];
 S.scnCustom=S.scnCustom||{};let added=0;
 for(const v of vs){if(E.validateScn(neediest,v)){(S.scnCustom[neediest]=S.scnCustom[neediest]||[]).push(v);added++;}}
 if(added){save();toast('✨ الذكاء الاصطناعي ضاف '+added+' سيناريوهات جديدة للعبة');}
}catch(e){/* offline or bad response: local bank keeps covering silently */}}
window.A=(k,...a)=>actions[k](...a);
function buildStamp(){const sha=String(E.BUILD_SHA||'dev');if(sha==='dev')return 'نسخة تطوير (dev)';
 let tm='';try{const d=new Date(E.BUILD_TIME||'');if(!isNaN(d)){const p=n=>String(n).padStart(2,'0');tm=d.getDate()+'/'+(d.getMonth()+1)+' '+p(d.getHours())+':'+p(d.getMinutes());}}catch(e){}
 return 'النسخة '+sha.slice(0,7)+(tm?' · '+tm:'');}
function renderSaveWarning(){const banner=$('#save-warning'), status=$('#save-retry');
 if(banner)banner.hidden=!saveFailed||saveWarningHidden;if(status)status.hidden=!saveFailed;}
function saveWarning(){return `<aside class=save-warning id=save-warning aria-label="تنبيه الحفظ" hidden><p role=status>${SAVE_WARNING}</p><button onclick="A('tab','save')">الحفظ والإعدادات</button><button onclick="A('dismissSaveWarning')" aria-label="إخفاء تنبيه الحفظ">إخفاء</button></aside>`;}
function displayToast(){const global=$('#toast'),local=$('#dialog-status');
 const text=toast.text||((drawer==='event'&&eventError===S?.event)?'آخر محاولة ما اتنفّذتش. جرّب تاني أو تخطّى الحدث.':'');
 global.classList.toggle('on',!!text&&!local);if(local)local.textContent=text;global.textContent=text;
 global.style.pointerEvents=toast.act?'auto':'none';global.style.cursor=toast.act?'pointer':'';global.onclick=toast.act||null;}
function toast(t,act){toast.text=t;toast.act=act||null;displayToast();clearTimeout(toast.h);toast.h=setTimeout(()=>{toast.text='';toast.act=null;displayToast();},act?6000:2600);}
const openEvent=()=>{if(S&&S.event)actions.tab('event');};
function bkCard(){if(!bkOffer)return '';return `<div class=card><h3>🛟 استرجاع نسخة احتياطية</h3><p class=warn>مفيش حفظ أساسي سليم — لكن لقينا نسخة احتياطية تلقائية: <b>${esc(bkOffer.name)}</b> · الأسبوع ${bkOffer.week}.</p><button class=big onclick="A('restoreBk','${bkOffer.key}')">استرجاع النسخة الاحتياطية</button><small class=mut>أو ابدأ شركة جديدة من تحت.</small></div>`;}
function wizard(inPanel=false){const P=SECTORS[wiz.sector];const st=wiz.staff||{...P.startStaff};let wage=0,n=0;for(const r in P.roles){wage+=(st[r]||0)*P.roles[r].wage/4.33;n+=st[r]||0;}
 const cap=P.capital[wiz.cap];const need=8*0.6;let cc=0;for(const r of P.needRoles)cc+=(st[r]||0)*P.roles[r].skill;
 let warn=n<3?'⚠️ الطاقم صغير جدًا ومش هتقدر تنفذ شغل.':(wage*8>cap*0.25?'⚠️ الأجور كبيرة: '+fmt(wage)+' أسبوعيًا هتضغط على الكاش.':(cc<4?'⚠️ طاقة التنفيذ ضعيفة.':'✅ الطاقم مناسب.'));
 return (inPanel?'':bkCard())+`<div class=card><h2>تأسيس شركة من الصفر</h2>${inPanel?'<p class=mut>شركتك الحالية هتتحفظ على الجهاز باسمها، وتقدر ترجع لها من «الحفظ والإعدادات». لسه مفيش تغيير لحد ما تضغط «أسس الشركة».</p>':''}<label>اسم الشركة</label><input id=cname value="${esc(wiz.name)}" placeholder="مثال: الشمندي جروب">
 <label>المجال</label><div class=row>${Object.values(SECTORS).map(x=>`<button class="chip ${x.id===wiz.sector?'on':''}" onclick="A('setSector','${x.id}')">${x.icon} ${x.name}</button>`).join('')}</div>
 <label>رأس المال</label><div class=row>${P.capital.map((c,i)=>`<button class="chip ${i===wiz.cap?'on':''}" onclick="A('setCap',${i})">${fmt(c)} ج</button>`).join('')}</div>
 <label>الموظفين (الأجر الشهري)</label>${Object.entries(P.roles).map(([r,x])=>`<div class=line><span>${x.name} <small>${fmt(x.wage)} ج</small></span><span class=ctr><button onclick="A('staffDelta','${r}',-1)">−</button><b>${st[r]||0}</b><button onclick="A('staffDelta','${r}',1)">+</button></span></div>`).join('')}
 <div class=sum><div>الموظفين: ${n}</div><div>الأجور الأسبوعية: ${fmt(wage)} ج</div><div>المصاريف الثابتة (إيجار وخلافه): ${fmt(P.overhead)} ج/شهر</div><div>رأس المال بعد التأسيس: ${fmt(cap)} ج</div><div class=warn>${warn}</div></div>
 <label>هوية الشركة (اختياري)</label><div class=row><button onclick="document.getElementById('wizlogofile').click()">${wiz.logo?'✓ اللوجو الكامل — غيّره':'اللوجو الكامل'}</button><input type=file id=wizlogofile accept="image/*" style="display:none" onchange="A('wizLogo',1)"><button onclick="document.getElementById('wizemblemfile').click()">${wiz.emblem?'✓ اللوجو المختصر — غيّره':'اللوجو المختصر (اختياري)'}</button><input type=file id=wizemblemfile accept="image/*" style="display:none" onchange="A('wizLogo',2)"></div><p class=mut>الكامل يظهر في المقر، والمختصر على أوامر الشراء والشيكات. لو اخترت الكامل بس، هيستخدم في المكانين.</p>
 <label>علامة الإمضا التخيّلية</label><canvas id=wizsig width=320 height=110 style="background:#fbfcfe;border:1.5px dashed #8a99ad;border-radius:8px;touch-action:none;width:100%;height:110px"></canvas><div style="text-align:center;margin:4px 0"><button class=back style="padding:4px 12px;font-size:12px;min-height:34px" onclick="A('padClear','wiz')">امسح وارسم من جديد</button></div><p class=mut>اخترع علامة خاصة باللعبة — <b>مش توقيعك الحقيقي</b>. اللعبة هتقارن بيها على كل مستند، وما بتمضيش مكانك أبدًا.</p>
 <button class=big onclick="A('found')">أسس الشركة</button></div>`;}
function top(){const w=E.wageWeek(S);return `<div class=top><div><small>${S.name} · ${SECTORS[S.sector].levelNames[E.level(S)]}</small><b>الأسبوع ${S.week}</b></div><div><small>الكاش</small><b class="${S.cash<0?'neg':''}">${fmt(S.cash)}</b></div><div><small>السمعة</small><b>${Math.round(S.rep)}</b></div><div><small>مصروف/أسبوع</small><b>${fmt(w)}</b></div></div>`;}
const fold=(id,label,html)=>`<details class=card data-fold="${id}"><summary style="cursor:pointer;padding:8px 0"><b>${label}</b></summary>${html}</details>`;
function eventPanel(){const evBody=S.event?(S.event.x??S.event.d??''):'';const optLabel=o=>typeof o==='string'?o:String(o&&o.t!=null?o.t:'');return `${S.event?`<div class="card ev"><div class=row style="align-items:flex-start"><img src="${EV_CHAR[S.event.id]||char_advisor}" style="width:56px;height:56px;border-radius:12px;background:#1a2436;flex:none"><div><h3>⚡ ${esc(S.event.t)}</h3><p>${esc(evBody)}</p></div></div>${S.event.tip?`<p class=mut>${esc(S.event.tip)}</p>`:''}${(()=>{const opts=E.eventOptions(S.event);return opts.map((o,i)=>`<button class=big onclick="A('ev',${i})">${esc(optLabel(o))}</button>`).join('')+(!opts.length||eventError===S.event?`<button class=big onclick="A('evSkip')">تخطّي الحدث وكمّل لعب</button>`:'');})()}</div>`:''}`;}
function weekPanel(){return `${S.tut?'':`<div class="card ev"><h3>إزاي تلعب</h3><p>١) افتح «العقود» وقدّم سعر.<br>٢) من «السوق» اشتري الخامات المطلوبة.<br>٣) من «الطاقم» ظبط الموظفين.<br>٤) اضغط «قدّم أسبوع» وتابع «الموقع» و«المالية» من نفس الشاشة.<br>السعر المنخفض بيكسب لكن ممكن يخسّرك.</p><button class=big onclick="A('tutok')">فهمت</button></div>`}

 ${S.news?`<div class=card><h3>📰 نشرة السوق</h3><p>${esc(S.news)}</p></div>`:''}
 <div class=card><h3>مشاريع شغالة: ${S.projects.length}</h3>${S.projects.map(p=>`<div class=line onclick="A('proj',${p.id})"><span>${E.typeOf(S,p.type).name} · ${esc(p.client)}</span><b>${p.stuck||p.hold>0?'🔴 ':''}${Math.round(E.stageProgress(S,p)*100)}%</b></div>`).join('')||'<p class=mut>لا يوجد شغل. قدّم عروض في صفحة العقود.</p>'}</div>
 ${(()=>{const pr=E.priorities(S);return pr.length?`<div class=card><h3>🎯 أولويات المدير</h3>${pr.slice(0,3).map(p=>`<div class=line><span>${p.icon} ${esc(p.text)}</span><button onclick="A('tab','${p.tab}')">افتح</button></div>`).join('')}</div>`:'';})()}
${S.away?`<div class="card ev"><h3>🌙 وانت بره اللعبة</h3><p>عدّى ${S.away.weeks} أسبوع (من ${S.away.from} إلى ${S.away.to}). الكاش من ${fmt(S.away.startCash)} إلى ${fmt(S.away.endCash)}.</p>${S.away.paid>0?`<p class=ok>💰 اتحصّل ${fmt(S.away.paid)}${S.away.walk?` (منها زبائن الصالة ${S.away.walk})`:''}</p>`:''}<p class=mut>أجور اتدفعت: ${fmt(S.away.wages)}${S.away.log?` · نقل ولوجستيات: ${fmt(S.away.log)}`:``}${S.away.tax?' · ضرايب وتأمينات: '+fmt(S.away.tax):''}</p>${S.away.stages.length?`<p>🏗️ خلص: ${S.away.stages.slice(0,6).join('، ')}</p>`:''}${S.away.milestones.length?`<p>📋 مستخلصات اتقدمت: ${S.away.milestones.slice(0,6).join('، ')}</p>`:''}${S.away.done.length?`<p class=ok>🏁 اتسلّم: ${S.away.done.join('، ')}</p>`:''}${S.away.stop?`<p class=neg>⏸ ${S.away.stop}</p>`:''}${S.away.debt?`<p class=neg>⛓️ تراكمت مديونية وانت بره: ${fmt(S.away.debt)} — 30% من التحصيلات بتسددها تلقائيًا.</p>`:''}${S.away.debtPay?`<p class=ok>💸 اتحوّل ${fmt(S.away.debtPay)} من تحصيلاتك للمديونية تلقائيًا.</p>`:''}${S.away.bills?`<p>🧾 فواتير موردين آجلة اتسددت: ${fmt(S.away.bills)}</p>`:''}${S.away.billsLeft?`<p class=neg>🧾 في ${S.away.billsLeft} فاتورة آجلة متأخرة محتاجة سداد — هتتحصّل أول أسبوع شغل.</p>`:''}<small class=mut>${S.away.safeNote}</small><button class=big onclick="A('awayok')">تمام، كمّل</button></div>`:''}
${(S.cele&&S.cele.length)?`<div class="card"><h3>🎉 آخر الإنجازات ${E.badges(S).length?'· '+E.badges(S).join(' '):''}</h3>${S.cele.slice(0,3).map(c=>`<p>🎊 أسبوع ${c.week}: ${esc(c.name)} — ${esc(c.type)} (${esc(c.client)}) · اتحصّل <b class=ok>${fmt(c.amt)}</b>${c.rep?` · سمعة +${c.rep}`:''}</p>`).join('')}<button onclick="A('celeok')">تمام</button></div>`:''}
${(()=>{const L=E.liquidity(S);if(!L.low&&!(S.loan&&S.loan.bal>0))return '';return `<div class="card ev"><h3>${L.low?'🚨 تحذير سيولة':'💳 قرض قائم'}</h3>${L.low?`<p>الكاش يكفي ${Math.max(0,L.runway).toFixed(1)} أسبوع مصاريف. مستحقاتك عند العملاء: ${fmt(L.rc)}.</p>`:''}${S.loan&&S.loan.bal>0?`<p class=mut>رصيد القرض ${fmt(S.loan.bal)} · فائدة ${(S.loan.rate*100).toFixed(1)}% أسبوعيًا</p><button onclick="A('repay')">سدّد من القرض</button>`:`<button onclick="A('loan')">💳 قرض قصير الأجل (${fmt(Math.round(S.start*0.25/1000)*1000)}) · رسوم 2% + فائدة 0.6%/أسبوع</button>`}${S.projects.map(q=>`<button onclick="A('urgent',${q.id})">⚡ مستخلص عاجل: ${E.typeOf(S,q.type).name} (متاح ~${fmt(Math.round(E.executedUnclaimed(S,q)*0.6))})</button>`).join('')}</div>`;})()}
 ${(()=>{const db=S.debt;if(!db||db.bal<=0)return '';return `<div class="card ev"><h3>⛓️ مديونية قائمة: ${fmt(Math.round(db.bal))}</h3><p>الشركة شغالة — مفيش إفلاس وقفل. الفائدة 1% أسبوعيًا (~${fmt(Math.round(db.bal*0.01))})، و30% من أي تحصيل جاي بيتحوّل للسداد تلقائيًا.</p>${S.debtWeeks>0&&S.projects.length?`<p class=neg>⚠️ تعثر ${S.debtWeeks} أسبوع متتالي — لو وصل 3، العميل هيسحب أكبر مشروع ويطبّق شرط جزائي 10% من الباقي.</p>`:''}<button class=big onclick="A('payDebt')">💸 سداد من المديونية (باحتياطي أجور أسبوعين)</button><small class=mut>طريق التعافي: خد عقد جديد بسعر عادل، ووجّه جزء من كل تحصيل (مثلًا 100 ألف) لسداد القديم. ممنوع مؤقتًا لحد السداد: قرض جديد وشراء آجل.</small></div>`;})()}
 <div class=card><h3>المستشار</h3><div class=row style="align-items:flex-start"><img src="${char_advisor}" style="width:64px;height:64px;border-radius:12px;background:#1a2436;flex:none"><div>${E.advisor(S).map(t=>`<p>• ${esc(t)}</p>`).join('')}</div></div></div>
 ${(()=>{const d=E.weekDigest(S);return `<div class=card><h3>📊 ملخص الأسبوع</h3>${d?`<div class=line><span>الأسبوع ${d.week}</span><b>${d.off?'إجازة':''}</b></div><div class=line><span>الإيراد</span><b class=ok>+${fmt(d.rev)}</b></div><div class=line><span>أجور</span><b class=bad>-${fmt(d.wages)}</b></div><div class=line><span>خامات</span><b class=bad>-${fmt(d.mats)}</b></div>${d.over?`<div class=line><span>مصاريف أخرى (نقل/غرامات/فواتير)</span><b class=bad>-${fmt(d.over)}</b></div>`:''}<div class=line><span>صافي الأسبوع</span><b class="${d.net>=0?'ok':'bad'}">${d.net>=0?'+':''}${fmt(d.net)}</b></div><div class=line><span>الكاش</span><b>${fmt(d.cash)} (${d.delta>=0?'+':''}${fmt(d.delta)})</b></div>${d.notes.length?`<p class=mut>${d.notes.map(esc).join('<br>')}</p>`:''}<p>التركيز المقترح: ${d.focus.icon} ${esc(d.focus.text)}</p>`:'<p class=mut>قدّم أسبوعًا عشان يبدأ الملخص.</p>'}</div>`;})()}
 ${fold('manager','تفاصيل المدير',mgrCard())}
 ${fold('dash','لوحة القيادة',dash())}
 `;}
function campaignPanel(){const c=S.campaign, D=C.DEAL;
 if(!c){const offer=C.tender(campaignPrice,campaignMethod)||C.tender(1,'phased');return `<section class=card data-tender><h3>${D.title}</h3><p>عقد واحد بثلاث حزم مترابطة. الاختبارات والتسليم بعد المباني والمرافق. له طواقم وموارد متعاقد عليها منفصلة عن مخزون المشاريع العادية، والتكاليف والتحصيلات تدخل في كاش الشركة.</p><ul>${C.LOTS.map(l=>`<li><b>${l.name}</b>: ${l.units} وحدات عمل للتخطيط · ${fmt(l.unitCost)} ج.م للوحدة · الموعد: أسبوع ${l.due}<br><small>${l.scope}. الكميات التقديرية: ${l.boq}.</small></li>`).join('')}</ul><small>٢٠٪ مقدم. الباقي مستخلصات حسب الحزمة بعد أسبوعين. ضمان نقدي ١٠٪ يرجع بعد آخر مستخلص. التأخير يقلل مستخلص الحزمة.</small></section>
 <section class=card><h3>جهّز العرض</h3><label>سعر العقد <select aria-label="سعر العقد" onchange="A('campaignPick','price',this.value)">${D.tiers.map((v,i)=>`<option value="${i}" ${campaignPrice===i?'selected':''}>${fmt(v)} ج.م</option>`).join('')}</select></label><label>خطة التنفيذ <select aria-label="خطة التنفيذ" onchange="A('campaignPick','method',this.value)">${C.methods.map(([id,name])=>`<option value="${id}" ${campaignMethod===id?'selected':''}>${name}</option>`).join('')}</select></label>
 <p>التقييم من ١٠٠: السعر ٥٠، خطة التسليم ٢٥، وتغطية العمالة والمعدات ٢٥. التعادل لصالح المنافس.</p>${C.rivals.map(r=>`<div class=line><span>${r.name}<br><small>${r.desc}</small></span><b>${r.score}</b></div>`).join('')}
 <p>عرضك: <b>${offer.score}</b> نقطة (${offer.pricePoints} سعر + ${offer.planPoints} خطة + ${offer.capacityPoints} موارد).</p><p>هامش تقديري بالخطة الأساسية قبل التأخير أو تكلفة أي دعم إضافي: ${((1-C.baselineCost(offer)/offer.price)*100).toFixed(1)}٪.</p><p>لو العرض كسب: ${fmt(offer.guarantee)} ج.م ضمان متجمّد${offer.setup?' + '+fmt(offer.setup)+' ج.م حجز معدات':''}، ومقدم ${fmt(Math.round(offer.price*.2))} ج.م. لو خسر: مفيش خصم.</p><button class=big onclick="A('campaignBid')">قدّم العرض واعتمد شروطه</button>${campaignNote?`<p role=status>${esc(campaignNote)}</p>`:''}</section>`;}
 const res=c.result;
 return `<section class=card data-campaign-score><h3>${D.title}</h3><p>${res?(res.won?'حققت أهداف التحدّي':'التحدّي اتقفل؛ راجع الأهداف اللي ما اتحققتش'):'أسبوع التحدّي '+c.period+' · اللعبة بتستنى قرارك ومبتقدمش تلقائي وانت برّه'}</p>
 ${C.LOTS.map((l,i)=>`<div class=line><span>${l.name}<br><small>${c.finished[i]?'اتسلّمت في أسبوع '+c.finished[i]:'الموعد: أسبوع '+l.due}</small></span><b><bdi>${c.progress[i]} / ${l.units}</bdi></b></div>`).join('')}
 <p>المتحصّل ${fmt(c.received)} ج.م · تكلفة التحدّي ${fmt(c.cost)} ج.م<br>الضمان المحجوز ${fmt(c.held)} ج.م</p>
 ${res?`<p>المواعيد: ${res.onTime?'اتحققت':'فات موعد'} · هامش التحدي ${(100*res.margin).toFixed(1)}٪ (المطلوب ${D.goal}٪) · السيولة ${res.liquid?'كفت':'نزلت تحت الاحتياطي'}</p>`:`<p>هدف العقد: تسليم في المواعيد، هامش ${D.goal}٪، واحتياطي ${fmt(D.buffer)} ج.م بعد تغطية الالتزامات القريبة.</p>`}</section>
 ${res?'':`<section class=card><h3>قرار الأسبوع</h3>${[...C.choices(c),...(!c.finished.every(Boolean)&&C.choices(c).every(x=>C.indicators(c,S.cash,x.id,0).reserve<0)?[{id:'pause'}]:[])].map(x=>{const q=C.indicators(c,S.cash,x.id,E.campaignCosts(S));return `<div class=campaign-option><b>${q.name}</b><p>${q.desc}</p><small>تكلفة الأسبوع: ${fmt(q.cost)} ج.م · مستخلصات متوقعة: ${fmt(q.incoming)} ج.م</small><small>السيولة بعد الالتزامات القريبة: ${fmt(q.reserve)} ج.م · هامش تقريبي: ${(q.estimatedMargin*100).toFixed(1)}٪ قبل أي غرامة أو تكلفة إضافية</small>${q.overdue.length?`<p class=warn>موعد هيفوت: ${q.overdue.join('، ')}</p>`:''}<button onclick="A('campaignGo','${q.id}')" ${S.event||q.reserve+E.campaignCosts(S)<0?'disabled':''}>اختار الخطة وقدّم أسبوع</button></div>`;}).join('')}</section>`}`;}
function savePanel(){return `
 ${fold('groq','سيناريوهات الذكاء الاصطناعي (اختياري)',groqCard())}
 ${UP.isNativeApp()?`<div class=card><h3>🔄 تحديث التطبيق</h3><small class=mut>المثبت عندك دلوقتي: ${buildStamp()}</small><p class="${upd.phase==='error'?'neg':'mut'}">${esc(upd.msg||'التحديث بينقلك لآخر نسخة متاحة مباشرة، من غير تنزيل النسخ اللي فاتتك. تقدمك محفوظ.')}</p>${upd.phase==='available'?'<button class=big onclick="A(\'updGo\')">⬇️ حمّل وثبّت النسخة الجديدة</button>':`<button onclick="A('upd')" ${updateBusy()?'disabled':''}>🔍 فحص التحديثات</button>`}</div>`:''}
 <div class=card><h3>الشركات المحفوظة</h3>${archiveList().map(b=>`<div class=line><span><b>${esc(b.name)}</b><br><small>الأسبوع ${b.week}</small></span><button onclick="A('archive','${b.key}')">افتح</button></div>`).join('')||'<p class=mut>لما تبدأ شركة تانية، الشركة الحالية بتتحفظ هنا.</p>'}</div>
 <aside class="card save-warning" id=save-retry ${saveFailed?'':'hidden'}><p role=status>${SAVE_WARNING}</p><button onclick="A('retrySave')">جرّب الحفظ تاني</button></aside>
 <div class=card><h3>💾 حفظ واسترجاع التقدم</h3><p class=mut>نزّل نسخة من تقدمك كملف على موبايلك، واسترجعه في أي وقت أو على جهاز تاني. الملف بيضم علامة الإمضا التخيّلية والمستندات الموقّعة واللوجو.</p><div class=row><button onclick="A('exportSave')">${UP.isNativeApp()?'مشاركة ملف الحفظ':'⬇️ تنزيل ملف الحفظ'}</button><button onclick="document.getElementById('impfile').click()">⬆️ استرجاع من ملف</button></div><input type=file id=impfile accept="application/json,.json" style="display:none" onchange="A('importSave')">
 <h4>النسخ الاحتياطي التلقائي</h4><p class=mut>اللعبة بتحدّث الحفظ تلقائيًا، وبتحتفظ بنسخة استرجاع واحدة بعد ما تتأكد إن الحفظ نجح. لو الحفظ فشل، النسخ الموجودة بتفضل زي ما هي.</p>${bkList().map(b=>`<div class=line><span>${esc(b.name)} <small>الأسبوع ${b.week} · الكاش ${fmt(b.cash)}${Number.isFinite(b.rep)?' · السمعة '+Math.round(b.rep):''}</small></span><button onclick="A('restoreBk','${b.key}')">استرجاع</button></div>`).join('')||'<p class=mut>لسه مفيش نسخ — هتتعمل تلقائيًا مع أول أسبوع جديد.</p>'}</div>
 <p class=mut style="text-align:center;font-size:12px;margin:10px 0 0">${buildStamp()}</p>`;}
function govChip(g,price){const G=E.GOVS[g||'giza'];if(!G)return '';const lg=E.logWeekFor({gov:g,price:price||0});return `📍 ${G.name}${G.tier?` · نقل ~${fmt(lg)}/أسبوع · تجهيز ${Math.round(G.mob*100)}% مرة واحدة · ميزانية +${Math.round((G.bud-1)*100)}%`:' · بدون نقل إضافي'}`;}
function mapCard(){if(S.sector!=='contracting')return '';const og={},pg={};for(const o of S.offers){const g=o.gov||'giza';og[g]=(og[g]||0)+1;}for(const p of S.projects){const g=p.gov||'giza';pg[g]=(pg[g]||0)+1;}
 const ks=Object.keys(E.GOVS).filter(g=>og[g]||pg[g]);
 return `<div class=card><h3>🗺 خريطة الشغل</h3><div style="text-align:center"><img src="${map_egypt}" style="width:min(70vw,240px);border-radius:12px;background:#1a2436"></div>
 <div class=row style="gap:4px;flex-wrap:wrap;margin-top:6px">${ks.length?ks.map(g=>`<span class="chip ${pg[g]?'on':''}">${E.GOVS[g].name}${pg[g]?' 🏗'+pg[g]:''}${og[g]?' 📄'+og[g]:''}</span>`).join(''):'<small class=mut>مفيش عروض أو مشاريع حالية.</small>'}</div>
 <small class=mut>الشركة في 6 أكتوبر/الشيخ زايد. المواقع البعيدة ميزانيتها أعلى لكن عليها تكلفة نقل أسبوعية؛ 📄 عروض متاحة · 🏗 مشاريع شغالة.</small></div>`;}
function offers(){const P=E.pack(S);return mapCard()+`<div class=card><h3>عقود وطلبات متاحة</h3><p class=mut>أقصى مشاريع متزامنة في مستواك: ${E.maxProjects(S)} · شغال/متقدم لها الآن: ${S.projects.length+Object.keys(S.bids).length}</p><p class=mut>اكتب سعرك. التكلفة التقديرية محسوبة بأسعار السوق الحالية وتشمل أجور الطاقم طوال مدة التنفيذ. الهامش المقترح 15-30% يغطي المخاطر والتمويل؛ في الركود المنافسون بيخفضوا أسعارهم وفي الانتعاش بيزيدوها.</p></div>`+(S.offers.map(o=>{const t=E.typeOf(S,o.type);const b=S.bids[o.id];return `<div class=card><b>${t.name}</b> <small>${esc(o.client)}</small><div class=line><span>الموقع</span><small>${govChip(o.gov,o.fair)}</small></div><div class=line><span>ميزانية العميل</span><b>${fmt(o.budget)}</b></div><div class=line><span>التكلفة التقديرية</span><b>${fmt(o.fair)}</b></div><div class=line><span>مواد / أجور ومصاريف</span><small>${fmt(E.fairBreakdown(S,t).mats)} / ${fmt(E.fairBreakdown(S,t).labor)}</small></div><div class=line><span>السعر المقترح (هامش 15-30%)</span><b>${fmt(Math.round(o.fair*1.15/1000)*1000)} - ${fmt(Math.round(o.fair*1.3/1000)*1000)}</b></div><div class=line><span>المدة المطلوبة</span><b>${o.deadline} أسبوع</b></div><div class=line><span>مراحل</span><small>${t.stages.map(s=>s[0]).join(' ← ')}</small></div>${b?`<p class=ok>عرضك: ${fmt(b)}</p>`:''}<div class=row><input id="b${o.id}" inputmode=numeric value="${b||Math.round(o.fair*1.12/1000)*1000}"><button onclick="A('bid',${o.id})">قدّم</button></div></div>`;}).join('')||'<div class=card><p class=mut>مفيش عروض دلوقتي. قدّم أسبوع.</p></div>')+comp();}
let selEl=null;
const EL_N={found:'الأساسات',col:'أعمدة الدور',slab:'سقف الدور',wall:'مباني الدور',plaster:'محارة وتشطيب الدور',facade:'الواجهات',handover:'الاستلام الابتدائي'};
const ST_G={notstarted:'لسه ما بدأش (الطاقم هيبدأه بالدور)',preparing:'🔧 تجهيز خامات وعمالة',ready:'✅ جاهز للتسليم - محتاج طلبك',pouring:'🏗 جاري التنفيذ',curing:'⏳ تجفيف وفحص',done:'✔ تم'};
const stTxt=e=>(e.kind==='found'||e.kind==='col'||e.kind==='slab'?ST_N:ST_G)[e.state];
const ST_N={notstarted:'لسه ما بدأش (الطاقم هيبدأه بالدور)',preparing:'🔧 تجهيز حديد وشدة',ready:'✅ جاهز للصب - محتاج اعتمادك',pouring:'🏗 جاري الصب',curing:'💧 معالجة وتصلّب',done:'✔ تم'};
const elName=e=>EL_N[e.kind]+(e.fl!=null?' '+(e.fl+1):'');
function restPanel(){const P=E.pack(S);const w=P.walkin||{seats:0,turns:1,avgCheck:0};const k=selEl;
 const hint='<small class=mut>اضغط على الطاولات، الفرن، التلاجة، الكاشير، الطاقم، المخزن أو الواجهة في المجسم.</small>';if(!k)return hint;
 const eqc=id=>{const q=P.equipment.find(x=>x.id===id);const own=S.equip.includes(id);return `<div class=card style="margin:6px 0"><h4>${q.name}</h4><div class=line><span>الفايدة</span><b>+${Math.round(q.boost*100)}% طاقة خدمة</b></div><div class=line><span>الصيانة</span><b>${fmt(q.upkeep)}/شهر</b></div>${own?(S.eqDown&&S.eqDown.id===id&&S.week<S.eqDown.until?`<b style="color:#e8797a">⛔ متعطلة لحد أسبوع ${S.eqDown.until}</b>`:'<b class=ok>مملوكة وشغالة ✔</b>'):`<button class=big onclick="A('equip','${id}')">اشتري ${fmt(q.cost)}</button>`}</div>`;};
 if(k==='oven'||k==='fridge'||k==='pos')return eqc(k);
 if(k==='tbl'){const xt=S.xt||0,pend=(S.builds||[]).length;const dem=Math.min(.95,Math.max(.3,.3+S.rep/160));const gain=Math.round(2*w.turns*7*dem);return `<div class=card style="margin:6px 0"><h4>🪑 الطاولات</h4><div class=line><span>الطاولات الحالية</span><b>${(w.seats/2)+xt} (${E.seatsOf(S)} مقعد)</b></div>${pend?`<div class=line><span>تحت الإنشاء</span><b>${pend} · جاهزة الأسبوع الجاي</b></div>`:''}<div class=line><span>طاولة إضافية</span><small>+2 مقعد ≈ +${gain} زبون/أسبوع بالطلب الحالي، بس بتزود احتياج الطاقم والخامات</small></div>${(xt+pend)<E.TABLE_MAX?`<button class=big onclick="A('buildTable')">أضف طاولة ${fmt(E.TABLE_COST)}</button>`:'<small class=mut>وصلت للحد الأقصى للتوسعة.</small>'}</div>`;}
 if(k==='staff')return `<div class=card style="margin:6px 0"><h4>👨‍🍳 الطاقم</h4>${Object.entries(P.roles).map(([r,x])=>`<div class=line><span>${x.name} <small>${fmt(x.wage)}/شهر</small></span><span class=ctr><button onclick="A('fire','${r}')">−</button><b>${S.staff[r]}</b><button onclick="A('hire','${r}')">+</button></span></div>`).join('')}<small class=mut>الطاقة: ${E.capacity(S).toFixed(1)}</small></div>`;
 if(k==='stock')return `<div class=card style="margin:6px 0"><h4>📦 المخزن</h4>${P.materials.map(m=>{const need=E.needPerWeek(S,m);const have=S.inv[m]||0;return `<div class=line><span>${PRICES.items[m].label}</span><small>متاح ${Math.round(have)} · احتياج أسبوع ${Math.round(need)} ${PRICES.items[m].unit}</small>${have<need?`<button onclick="A('buyWeek','${m}')">اشتري أسبوع</button>`:'<b class=ok>✔</b>'}</div>`;}).join('')}</div>`;
 if(k==='door'){const w0=S.weekRep&&S.weekRep.walk;return `<div class=card style="margin:6px 0"><h4>🏪 الواجهة والسمعة</h4><div class=line><span>السمعة</span><b>${Math.round(S.rep)} (مستوى ${E.level(S)})</b></div><div class=line><span>متوسط الفاتورة</span><b>${w.avgCheck} ج</b></div>${w0!=null?`<div class=line><span>زبائن آخر أسبوع</span><b>${w0}</b></div>`:''}<div class=line><span>الدليفري</span><b>${S.delivery?'شغال: طلبات +25% بعمولة 15%':'متوقف'}</b></div><button onclick="A('deliveryTgl')">${S.delivery?'وقف الدليفري':'فعّل الدليفري'}</button><small class=mut>السمعة العالية بتزود الطلب. الخدمة السريعة والخامات المتاحة بتحافظ عليها.</small></div>`;}
 return hint;}
function specPanel(p,k){const P=E.pack(S);const t=E.typeOf(S,p.type);
 if(k==='eq')return `<div class=card style="margin:6px 0"><h4>🛠 المعدات</h4>${P.equipment.map(q=>{const own=S.equip.includes(q.id);return `<div class=line><span>${q.name} <small>+${Math.round(q.boost*100)}% سرعة · صيانة ${fmt(q.upkeep)}/شهر</small></span>${own?'<b class=ok>مملوكة ✔</b>':`<button onclick="A('equip','${q.id}')">اشتري ${fmt(q.cost)}</button>`}</div>`;}).join('')}<small class=mut>الشراء بيتم بس لما تضغط. المعدة اللي تمتلكها بتظهر في الموقع.</small></div>`;
 if(k==='stock'){const st=t.stages[p.stage];const {sh,price,prem}=E.weeklySupplyQuote(S,p);const ks=Object.keys(sh);return `<div class=card style="margin:6px 0"><h4>📦 المخزن</h4>${Object.entries(st?st[2]:{}).map(([m,q])=>`<div class=line><span>${PRICES.items[m].label}</span><small>متاح ${Math.round(S.inv[m]||0)} ${PRICES.items[m].unit} · مطلوب للمرحلة ${q}</small></div>`).join('')||'<small class=mut>المرحلة دي عمالة بس.</small>'}${ks.length?(shortConfirm===p.id?`<div class=dcard-confirm><p>هتشتري الفجوة بس بعد خصم المخزون والتوريدات المتعاقد عليها اللي بتوصل في ميعادها: ${ks.map(m=>PRICES.items[m].label+' '+sh[m]+' '+PRICES.items[m].unit).join('، ')} — الإجمالي <bdi>${fmt(price)}</bdi> ج.م${prem>0?` (منها علاوة الفورية +5% ≈ ${fmt(prem)})`:''}. هيُخصم من الكاش دلوقتي.</p><div class=row><button class=big onclick="A('buyShortGo',${p.id})">أوافق</button><button class="big back" onclick="A('buyShortCancel')">رجوع</button></div></div>`:`<button class=big onclick="A('buyShort',${p.id})">⚡ غطّي نواقص الأسبوع (${fmt(price)} ج.م)</button>${prem>0?`<small class=mut>بيغطّي الفجوة بعد خصم المخزون والتوريدات المتعاقد عليها · منها علاوة الفورية +5% ≈ ${fmt(prem)} على خامات التوريد — اطلبها بدري بالتوريد العادي من غير زيادة.</small>`:''}`):'<small class=ok>المخزون والتوريدات تكفي للأسبوع ✔</small>'}</div>`;}
 if(k==='pay'){const cl=p.claims||[];return `<div class=card style="margin:6px 0"><h4>💰 المستخلصات</h4>${cl.length?cl.map((c,ci)=>`<div class=line><span>${c.name}<br><small>${fmt(c.amt)}</small></span>${c.paid?`<b class=ok>اتحصّل أسبوع ${c.paidWeek} ✔</b>`:`<span><small>متوقع أسبوع ${c.due}</small>${(!c.exp&&c.due>S.week+1)?` <button onclick="A('expedite',${ci})">عجّل (${fmt(E.expediteFee(c))})</button>`:''}</span>`}</div>`).join(''):'<small class=mut>لسه مفيش مستخلصات. كل بند بيخلص بيطلع له مستخلص بيتصرف بعد اعتماد الاستشاري.</small>'}<small class=mut>التعجيل بيقدّم الصرف أسبوع مقابل رسوم 2%، مرة لكل مستخلص.</small></div>`;}
 return '';}
function elPanel(p){if(S.sector!=='contracting')return restPanel();const els=E.elements(S,p).filter(e=>e.si===p.stage||e.state!=='done'&&e.state!=='notstarted');const cur=els.filter(e=>e.si===p.stage);
 const q=cur.filter(e=>e.state!=='done').slice(0,4);const bar=q.length?`<div class=row style="gap:4px;flex-wrap:wrap">${q.map((e,i)=>`<button class="chip ${i===0?'on':''}" onclick="A('selel','${e.key}')">${i===0?'▶ ':'⏳ '}${elName(e)}${e.state==='ready'?' ✅':''}</button>`).join('')}</div>`:'';
 if(['eq','stock','pay'].includes(selEl))return bar;const e=selEl&&E.elements(S,p).find(x=>x.key===selEl);let card='<small class=mut>اضغط على عنصر في المجسم (الأساسات، أعمدة، سقف، مباني، محارة)، أو على المعدات والمخزن والمستخلصات.</small>';
 if(e){const ms=Object.entries(e.mats).map(([m,q])=>{const have=S.inv[m]||0;return `${PRICES.items[m].label} ${Math.round(q*10)/10} ${PRICES.items[m].unit} <small class="${have>=q*.5?'':'neg'}">(متاح ${Math.round(have)})</small>`;}).join('، ')||'عمالة فقط';
  card=`<div class=card style="margin:6px 0"><h4>${elName(e)}</h4><div class=line><span>الحالة</span><b>${stTxt(e)}</b></div><div class=bar><i style="width:${Math.round((1-Math.min(1,e.left/(e.weeks||1)))*100)}%"></i></div><div class=line><span>الوقت المتبقي</span><b>${e.state==='done'?'-':e.left.toFixed(1)+' أسبوع'}</b></div><div class=line><span>خامات العنصر</span><small>${ms}</small></div>
  ${e.state==='ready'?`<button class=big onclick="A('gate','${e.key}')">${e.kind==='handover'?'✅ اطلب الاستلام الابتدائي':'✅ اعتمد الصب الآن'}</button><small class=mut>أو اضغط على العنصر الأصفر في المجسم تاني للاعتماد فورًا. لو سبته للأسبوع الجاي المهندس هيعتمد تلقائي بس بتخسر نص أسبوع (انتظار اعتماد).</small>`:''}
  ${e.cur&&e.state!=='ready'&&e.state!=='done'&&!(p.sp&&p.sp[e.key])?`<button class=big onclick="A('speed','${e.key}')">⚡ تسريع (ساعات إضافية) ${fmt(E.speedCost(S,e))}</button>`:''}</div>`;}
 return bar+card;}
function controlCard(p){const d=E.projectControl(S,p),pct=v=>Math.round(v*100)+'%', qty=v=>Math.round(v*10)/10;
 const gap=d.actual+.005<d.planned, danger=d.hold||d.stuck||d.gate||d.delayed.length||gap||(d.eta!=null&&d.eta>d.due);
 const rows=[['المخطط حتى اليوم',pct(d.planned)],['المنفّذ الفعلي',pct(d.actual)],['متوسط إنتاج آخر أسابيع مسجلة',d.pace==null?'لا إنتاج مقاس':qty(d.pace)+' وحدة أسبوعية لكل أسبوع'],['طاقة الطاقم المخصصة / المطلوبة',qty(d.allocated)+' / '+qty(d.need)],['موعد العقد','أسبوع '+d.due],['الانتهاء المتوقع',d.eta==null?'غير قابل للتقدير بالوضع الحالي':'أسبوع '+d.eta],['الهامش المحصّل حتى الآن',d.profit?fmt(d.profit.margin)+' ج.م':'غير متاح']];
 return `<section class=card data-project-control><h3>لوحة تحكم المشروع</h3><div class="${danger?'warn':'ok'}">${danger?'⚠ يحتاج متابعة':'✅ على المسار حسب البيانات الحالية'}${d.hold?' · توقف '+d.hold+' أسبوع':''}${d.stuck?' · '+esc(d.stuck):''}${d.gate?' · اعتماد مطلوب':''}</div>${rows.map(([k,v])=>`<div class=line><span>${k}</span><b>${v}</b></div>`).join('')}<small class=mut>المخطط توزيع خطي حسب مدة العقد؛ المتوقع مش وعد، وبيفترض استمرار معدل التنفيذ والموارد.</small>
 ${d.delayed.length?`<div class=warn>أنشطة تجاوزت تاريخها المخطط: ${d.delayed.map(x=>esc(x.name)+' (أسبوع '+x.plannedAt+')').join('، ')}</div>`:''}
 <details data-fold="control-mats-${p.id}"><summary>الخامات والمعدات المتاحة</summary>${d.requirements.map(x=>`<div class=line><span>${PRICES.items[x.id].label}</span><small>باقي ${qty(x.remaining)} ${PRICES.items[x.id].unit} · موجود ${qty(x.have)} · قادم ${qty(x.incoming)}</small></div>`).join('')||'<small>مفيش احتياج خامات في المرحلة.</small>'}${d.equip.map(x=>`<div class=line><span>${esc(x.name)}</span><small>${({active:'متاحة',down:'متعطلة',notOwned:'غير مملوكة'})[x.status]}</small></div>`).join('')}</details>
 <div class=row><button onclick="A('selel','stock')">التوريد والمخزون</button><button onclick="A('selel','pay')">المستخلصات</button><button onclick="A('selel','eq')">المعدات</button></div>${['eq','stock','pay'].includes(selEl)?specPanel(p,selEl):''}</section>`;}
function work(){if(!S.projects.length&&!E.pack(S).walkin)return '<div class=card><p>مفيش مشروع.</p></div>';
 const p=S.projects.find(x=>x.id===sel)||S.projects[0];
 let h=S.projects.length>1?`<div class="row" style="flex-wrap:nowrap;overflow-x:auto">${S.projects.map(q=>`<button class="chip ${p&&q.id===p.id?'on':''}" onclick="A('proj',${q.id})">${E.typeOf(S,q.type).name} · ${Math.round(E.stageProgress(S,q)*100)}%</button>`).join('')}</div>`:'';
 if(p){const t=E.typeOf(S,p.type);const pr=E.stageProgress(S,p);h+=`<div class=row><button class=chip onclick="A('account',${p.id})">كشف حساب المشروع</button></div>`+(S.sector==='contracting'?controlCard(p):'')+`<div class=card><h3>تطور المشروع</h3>${elPanel(p)}
 <div class=bar><i style="width:${pr*100}%"></i></div><b>${t.name} · ${Math.round(pr*100)}%</b>
 <div class=tl>${t.stages.map((s,i)=>`<div class="st ${i<p.stage?'d':i===p.stage?'c':''}"><b>${s[0]}</b><small>${s[1]} أسبوع</small></div>`).join('')}</div>
 ${p.stage<t.stages.length?`<div class=line><span>المرحلة الحالية</span><b>${t.stages[p.stage][0]}</b></div><div class=line><span>الموقع</span><small>${govChip(p.gov,p.price)}</small></div>`:''}
 ${p.stage<t.stages.length?(()=>{const pk=E.wbsStage(S,p,p.stage);const tw=t.stages[p.stage][1];return `<details data-fold="wbs-${p.id}-${p.stage}" style="margin:8px 0"><summary style="cursor:pointer;padding:8px 0"><b>تفاصيل حزم الشغل</b></summary><div style="display:flex;flex-direction:column;gap:4px">${pk.map(x=>{const tot=x.share*tw;const pc=Math.min(100,Math.round(x.acc/Math.max(tot,1e-9)*100));const blocked=!x.done&&!x.deps.every(d=>pk[d].done);const foc=p.focus===x.id;
 return `<div class="st ${x.done?'d':blocked?'':'c'}" style="width:100%;min-width:0;text-align:right;${foc?'outline:1px solid #fbbf24':''}"><b>${foc?'⭐ ':''}${x.name}</b><small>${x.done?'✅ خلصت':blocked?'🔒 مستنية: '+x.deps.map(d=>pk[d].name).join('، '):'▶ شغالة · '+pc+'%'}</small><div class=bar style="margin-top:3px"><i style="width:${pc}%"></i></div>${!x.done?`<button class=chip style="margin-top:3px" onclick="A('focus',${x.id})">${foc?'إلغاء التركيز':'⭐ ركّز الطاقم هنا'}</button>`:''}</div>`;}).join('')}</div><small class=mut>الطاقم بيتوزع على الحزم الجاهزة، والحزمة المرتبطة بغيرها بتستناه. التركيز بيدي الحزمة +25% من طاقة الطاقم.</small></details>`;})():''}
 <div class=line><span>احتياج المرحلة (للأسبوع)</span><small>${Object.entries(t.stages[p.stage]?.[2]||{}).map(([m,q])=>PRICES.items[m].label+' '+(Math.round(q/t.stages[p.stage][1]*10)/10)+' '+PRICES.items[m].unit+' (الإجمالي '+q+'، متاح '+Math.round(S.inv[m])+')').join('، ')||'لا خامات — شغل عمالة فقط'}</small></div>
 ${(()=>{const {sh,price,prem}=E.weeklySupplyQuote(S,p);const ks=Object.keys(sh);return ks.length?`<div class=line><span>ناقصك للأسبوع ده</span><b class=neg>${ks.map(m=>PRICES.items[m].label+' '+sh[m]+' '+PRICES.items[m].unit).join('، ')}</b></div>${shortConfirm===p.id?`<div class=dcard-confirm><p>هتشتري الفجوة بس بعد خصم المخزون والتوريدات المتعاقد عليها اللي بتوصل في ميعادها — الإجمالي <bdi>${fmt(price)}</bdi> ج.م${prem>0?` (منها علاوة الفورية +5% ≈ ${fmt(prem)})`:''}. هيُخصم من الكاش دلوقتي.</p><div class=row><button class=big onclick="A('buyShortGo',${p.id})">أوافق</button><button class="big back" onclick="A('buyShortCancel')">رجوع</button></div></div>`:`<button class=big onclick="A('buyShort',${p.id})">⚡ غطّي نواقص الأسبوع (${fmt(price)} ج.م)</button>${prem>0?`<small class=mut>بيغطّي الفجوة بعد خصم المخزون والتوريدات المتعاقد عليها · منها علاوة الفورية +5% ≈ ${fmt(prem)} على خامات التوريد</small>`:''}`}`:`<div class=line><span>مخزون وتوريدات الأسبوع</span><b class=ok>تكفي للأسبوع ده ✅</b></div>`;})()}
 <div class=line><span>الميزانية</span><b>${fmt(p.price)}</b></div><div class=line><span>اتحصّل لحد الآن</span><b class=ok>${fmt(p.paid)} (${Math.round(p.paid/p.price*100)}%)</b></div><div class=line><span>محتجز ضمان (عند الاستلام)</span><b>${fmt(p.ret)}</b></div>${(()=>{const sch=t.pay||[];let firstOpen=true;const rows=sch.map((it,ci)=>{const[si,frac,nm,pct]=it;const cl=(p.claims||[]).find(c=>c.name===nm);const amt=cl?cl.amt:(p.payAmt?.[ci]??(ci===sch.length-1?Math.round(p.price-p.advance-p.ret-sch.slice(0,-1).reduce((a,x)=>a+x[3]/100*p.price,0)):Math.round(pct/100*p.price)));
 let cls='',st='قادم';
 if(cl&&cl.paid){cls='d';st='✅ اتحصّل أسبوع '+cl.paidWeek;}
 else if(cl){cls='c';st='⏳ بانتظار اعتماد الاستشاري — متوقع أسبوع '+cl.due;}
 else if(firstOpen){firstOpen=false;st='⬅ البند الجاي — مستخلصه بيتحدد عند إتمامه';}
 return `<div class="st ${cls}" style="width:100%;min-width:0;text-align:right"><b>${nm}</b><small>${fmt(amt)} (${Math.round(amt/p.price*100)}%) · ${st}</small></div>`;}).join('');
 const retC=(p.claims||[]).find(c=>c.name==='الإفراج عن المحتجز');const pending=(p.claims||[]).filter(c=>!c.paid);
 return `<div class=line><span>نظام الدفع</span><small>دفعة مقدمة ${fmt(p.advance)} عند التعاقد + مستخلص عند إتمام كل بند، يُصرف بعد اعتماد الاستشاري (2-4 أسابيع). المحتجز ${fmt(p.ret)} يُفرج بعد الاستلام. الشغل واقف = البند مش بيخلص = مفيش مستخلص.</small></div><h4>جدول الدفعات</h4><div style="display:flex;flex-direction:column;gap:4px"><div class="st d" style="width:100%;min-width:0;text-align:right"><b>دفعة مقدمة</b><small>${fmt(p.advance)} · ✅ عند التعاقد</small></div>${rows}${p.ret>0?`<div class="st ${retC?(retC.paid?'d':'c'):''}" style="width:100%;min-width:0;text-align:right"><b>الإفراج عن المحتجز</b><small>${fmt(p.ret)} · ${retC?(retC.paid?'✅ اتحصّل أسبوع '+retC.paidWeek:'⏳ بعد الاستلام الابتدائي — متوقع أسبوع '+retC.due):'بعد الاستلام النهائي'}</small></div>`:''}</div>${pending.length?`<div class=line><span>مستحق الصرف (بانتظار الاعتماد)</span><b class=ok>${fmt(pending.reduce((a,c)=>a+c.amt,0))} — أقربها أسبوع ${Math.min(...pending.map(c=>c.due))}</b></div>`:`<div class=line><span>ليه مفيش دفعة دلوقتي؟</span><small>مفيش مستخلص بانتظار الاعتماد — الدفعة الجاية مربوطة بإتمام البند التالي في الجدول.</small></div>`}`;})()}<div class=line><span>آخر الدفعات</span><small>${(p.pays||[]).slice(-4).reverse().map(x=>'أسبوع '+x.week+': +'+fmt(x.amt)+(x.kind?' '+x.kind:'')).join(' · ')||'لسه'}</small></div><div class=line><span>بدأ / مهلة</span><b>أسبوع ${p.started} / ${p.deadline} أسبوع</b></div>
 <div class=line><span>المخاطر</span><b>${p.hold>0?'🟠 وقف '+p.hold+' أسبوع (حدث موقع)':p.stuck?'🔴 نقص '+p.stuck:'🟢 ماشي'}</b></div>
 <details style="margin-top:6px"><summary class=mut style="cursor:pointer">لقطات التطور — تفاصيل</summary>${p.snap.map(x=>`<small>أسبوع ${x.week}: ${x.pct}%</small>`).join(' · ')||'<small>لسه</small>'}</details></div>
 <div class=row>${S.projects.map(q=>`<button class="chip ${q.id===p.id?'on':''}" onclick="A('proj',${q.id})">${E.typeOf(S,q.type).name}</button>`).join('')}</div>`;}
 else h+=`<div class=card><h3>تشغيل المطعم</h3><div class=row>${[['tbl','الطاولات'],['oven','الفرن'],['fridge','التلاجة'],['pos','الكاشير'],['staff','الطاقم'],['stock','المخزن'],['door','الواجهة']].map(([k,n])=>`<button onclick="A('selel','${k}')">${n}</button>`).join('')}</div>${elPanel(null)}</div>`;return h;}
const MAT_IC={steel:IC.ic_rebar,cement:IC.ic_cement,bricks:IC.ic_bricks,sand:IC.ic_sand,finish:IC.ic_paint,agg:IC.ic_blocks};
const MATERIAL_COLORS={steel:'#90c8ff',cement:'#72e1b9',agg:'#c7b4ff',sand:'#ffd078',form:'#ffad84',bricks:'#ff9ba8',finish:'#f4afe3'};
const marketKind=(mode,lead)=>mode==='later'?'آجل':mode==='exp'?'مستعجل':mode==='rush'||!lead?'فوري':'توريد';
function marketRow(m,it,lead,notes,trend,low,rp){
 const btn=(mode,label,extra='')=>`<button type=button class="${mode==='regular'?'market-main':''}" data-mode="${mode}" aria-haspopup="dialog" aria-label="${label}: ${esc(it.label)}" onclick="A('marketReview','${m}','${mode}')">${label}${extra?` <bdi>${extra}</bdi>`:''}</button>`;
 return `<section class="market-row" data-material="${m}" aria-labelledby="mat-${m}" style="--mat:${MATERIAL_COLORS[m]}">
 <div class="market-head"><h4 id="mat-${m}">${MAT_IC[m]?`<img src="${MAT_IC[m]}" alt="">`:''}${esc(it.label)}</h4><div><bdi>${fmt(E.itemPrice(S,m))}</bdi> <small>ج.م. / ${esc(it.unit)}</small></div></div>
 <div class="market-meta"><b>المخزون: <bdi>${fmt(S.inv[m]||0)}</bdi> ${esc(it.unit)}</b>${trend}</div>
 <small class="market-notes">${notes}</small>${low?`<small class="market-low">⚠️ المخزون تحت حد إعادة الطلب (${rp})</small>`:''}
 <div class="market-controls"><label for="q${m}">الكمية <small>(${esc(it.unit)})</small></label><input id="q${m}" inputmode=decimal dir=ltr value="5" autocomplete=off oninput="this.setCustomValidity('')"><div class="market-buttons">${btn('regular',lead?'اطلب':'اشتري')}${lead>=2?btn('exp','مستعجل','+3%'):''}${btn('later','آجل','+5%')}${lead?btn('rush','فوري','+5%'):''}</div></div></section>`;
}
let activeMarketOrder=null;
function reviewMarketOrder(m,mode){
 if(tab!=='market'||S.sector!=='contracting'||!Object.hasOwn(MATERIAL_COLORS,m)||!['regular','exp','later','rush'].includes(mode))return;
 const input=$('#q'+m),d=$('#market-review');if(!input||!d||d.open)return;
 const raw=input.value.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16)).replace('٫','.');
 const q=/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)?Number(raw):NaN;
 const lead=E.MAT_LEAD[m]||0,it=PRICES.items[m],disc=E.buyDisc(S,m),base=E.itemPrice(S,m)*q*(1-disc);
 const multOf=x=>x==='rush'?1.05:x==='later'?1.05:x==='exp'?1.03:1;
 const arriveOf=x=>x==='rush'||!lead?S.week:x==='exp'?S.week+Math.ceil(lead/2):S.week+lead;
 const cost=Math.round(base*multOf(mode));
 if(!Number.isFinite(q)||q<=0||!Number.isSafeInteger(cost)){
   input.setCustomValidity('اكتب كمية صحيحة أكبر من صفر');input.reportValidity();input.focus();return;
 }
 const kind=marketKind(mode,lead);
 const payDue=x=>x==='later'?S.week+2:null;
 const arrTxt=x=>x==='rush'||!lead?'دلوقتي':x==='later'?`يوصل أسبوع ${arriveOf(x)} · السداد أسبوع ${payDue(x)}`:'أسبوع '+arriveOf(x);
 const storeTxt=x=>{const sp=E.storagePreview(S,m,q,arriveOf(x));if(!sp)return 'بدون تخزين';
  if(!sp.fee)return `المخزن هيبقى ${sp.load}/${sp.cap} — بدون مناولة`;
  const base=sp.baseFee>0?`المناولة المتوقعة من غير الطلب ~${fmt(sp.baseFee)}/أسبوع، `:'';
  return `المخزن هيبقى ${sp.load}/${sp.cap} — ${base}والطلب ده بيزوّدها ~${fmt(sp.inc)}/أسبوع (الإجمالي ~${fmt(sp.fee)}/أسبوع)`;};
 const paths=(!lead?['regular','later']:lead>=2?['regular','exp','later','rush']:['regular','later','rush']);
 const cmp=paths.map(x=>{const sp=E.storagePreview(S,m,q,arriveOf(x));return `<div style="padding:5px 0;border-top:1px dashed #26314a;font-size:13px;${x===mode?'font-weight:700;color:#7dd3a7':''}"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:nowrap"><span>${marketKind(x,lead)}${multOf(x)>1?' +'+Math.round((multOf(x)-1)*100)+'%':''}</span><span style="text-align:center">${arrTxt(x)}</span><bdi style="white-space:nowrap">${fmt(Math.round(base*multOf(x)))}</bdi></div>${sp&&sp.inc>0?`<small class=neg style="display:block;margin-top:2px">الطلب ده بيزوّد المناولة ~${fmt(sp.inc)}/أسبوع عند الاستلام (مش ضمن سعر الطلب)</small>`:''}</div>`;}).join('');
 d.style.setProperty('--mat',MATERIAL_COLORS[m]);
 d.querySelector('h2').textContent=it.label;
 d.querySelector('[data-summary]').innerHTML=`<div><span>الكمية</span><b><bdi>${q.toLocaleString('en-US',{maximumFractionDigits:20})}</bdi> ${esc(it.unit)}</b></div><div><span>طريقة الشراء</span><b>${kind}${multOf(mode)>1?' (+'+Math.round((multOf(mode)-1)*100)+'%)':''}</b></div><div><span>الاستلام</span><b>${mode==='rush'||!lead?'دلوقتي':'متفق عليه: أسبوع '+arriveOf(mode)}</b></div>${mode==='later'?`<div><span>السداد</span><b>فاتورة تُسدد أسبوع ${payDue(mode)}</b></div>`:''}<div><span>${mode==='later'?'قيمة الفاتورة':'الإجمالي المدفوع دلوقتي'}</span><b><bdi>${fmt(cost)}</bdi> ج.م.</b></div><div><span>التخزين عند الاستلام</span><b>${storeTxt(mode)}</b></div><div style="display:block;margin-top:8px;border-top:1px solid #26314a;padding-top:6px"><small class=mut>نفس الكمية بكل الطرق:</small>${cmp}<small class=mut>المناولة تقدير قبل استهلاك الشغل: 1% أسبوعيًا من قيمة الزيادة عن سعة المخزن، بحد أقصى أسبوع أجور، وبتتحسب وقتها — مش جزء من مبلغ الطلب.</small></div>`;
 activeMarketOrder={m,mode,q};d.showModal();
}
function confirmMarketOrder(){
 const d=$('#market-review');if(!d?.open||!activeMarketOrder)return;
 const {m,mode,q}=activeMarketOrder;
 activeMarketOrder=null;d.close();
 const lead=E.MAT_LEAD[m]||0;
 const disc=E.buyDisc(S,m),unit=Math.round(E.itemPrice(S,m)*(1-disc)),sub=unit*q;
 const price=Math.round(E.itemPrice(S,m)*q*(1-disc)*(mode==='rush'?1.05:mode==='later'?1.05:mode==='exp'?1.03:1));
 const arrive=mode==='rush'||!lead?S.week:mode==='exp'?S.week+Math.ceil(lead/2):S.week+lead;
 const sp=E.storagePreview(S,m,q,arrive);
 const notes=(sp?sp.fee?`المخزن عند الاستلام المتوقع ${sp.load}/${sp.cap} — مناولة مقدّرة ~${fmt(sp.fee)} ج.م/أسبوع (بتتحسب وقتها، مش ضمن الإجمالي).`:`المخزن عند الاستلام المتوقع ${sp.load}/${sp.cap} — بدون مناولة.`:'بدون تخزين.')+` سعر الوحدة وفق السعر المنشور ${PRICES.asOf}.`;
 const doc={id:'dp'+Date.now(),kind:'po',serial:docSeq('po'),week:S.week,mat:m,qty:q,mode,price,unit,sub,fee:price-sub,arrive,notes,sign:null};
 openDoc(doc,{m,mode,q});
}
// A leadership (dashboard) supply card becomes a purchase order to sign: the card button opens the
// PO directly, and «اعتمد» in the document is the single approval that executes it once.
function openCardPo(c){
 const a=c.act,m=a.mat,q=a.qty,mode=a.kind==='buyNow'?'rush':'regular';
 const lead=E.MAT_LEAD[m]||0;
 const disc=E.buyDisc(S,m),unit=Math.round(E.itemPrice(S,m)*(1-disc)),sub=unit*q;
 const price=Math.round(E.itemPrice(S,m)*q*(1-disc)*(mode==='rush'?1.05:1));
 const arrive=mode==='rush'||!lead?S.week:S.week+lead;
 const sp=E.storagePreview(S,m,q,arrive);
 const notes=`سبب الطلب — تنبيه لوحة القيادة: ${c.line}. التسليم${mode==='rush'?' فوري':' المتفق عليه أسبوع '+arrive}. `+(sp?sp.fee?`المخزن عند الاستلام المتوقع ${sp.load}/${sp.cap} — مناولة مقدّرة ~${fmt(sp.fee)} ج.م/أسبوع (بتتحسب وقتها، مش ضمن الإجمالي).`:`المخزن عند الاستلام المتوقع ${sp.load}/${sp.cap} — بدون مناولة.`:'بدون تخزين.')+` سعر الوحدة وفق السعر المنشور ${PRICES.asOf}.`;
 const doc={id:'dp'+Date.now(),kind:'po',serial:docSeq('po'),week:S.week,mat:m,qty:q,mode,price,unit,sub,fee:price-sub,arrive,notes,sign:null};
 openDoc(doc,{m,mode,q});
}
function marketReviewDialog(){return `<dialog id="market-review" aria-labelledby="market-review-label"><div class="market-kicker">راجع طلبك</div><h2 id="market-review-label"></h2><div class="market-summary" data-summary></div><form method="dialog" class="market-review-actions"><button autofocus value="cancel">رجوع</button><button class="market-main" type=button onclick="A('marketConfirm')">تأكيد الطلب</button></form></dialog>`;}
// ===== أرشيف الشركة: مستندات موقّعة باليد (معاينة) =====
function docSeq(k){S.docSeq=(S.docSeq||0)+1;return (k==='po'?'أش-':'مـ-')+S.week+'-'+S.docSeq;}
const docTitle=d=>d.kind==='po'?'أمر شراء':'مستخلص اعتماد';
function docRows(d){return d.kind==='po'?[['الخامة',PRICES.items[d.mat].label],['الكمية',d.qty+' '+PRICES.items[d.mat].unit],['طريقة الشراء',marketKind(d.mode,E.MAT_LEAD[d.mat]||0)],['الإجمالي',fmt(d.price)+' ج.م'],['الاستلام',d.mode==='rush'||!E.MAT_LEAD[d.mat]?'فوري':'أسبوع '+d.arrive]]:[['المشروع',d.project],['العميل',d.client],['البند',d.item],['القيمة',fmt(d.amt)+' ج.م'],['التحصيل','أسبوع '+d.paidWeek]];}
const chkBox=on=>`<span class=chk>${on?'✓':''}</span>`;
function paperHtml(d,forSign){const isPO=d.kind==='po',lead=isPO?(E.MAT_LEAD[d.mat]||0):0;
 const sub=d.sub!=null?d.sub:d.price,fee=d.fee!=null?d.fee:0,unit=d.unit!=null?d.unit:(d.qty?Math.round(sub/d.qty):sub);
 const feeLabel=d.mode==='later'?'مصاريف الدفع الآجل (+5%)':d.mode==='expdef'?'مصاريف التوريد العاجل والدفع الآجل (+3% +5%)':d.mode==='exp'?'مصاريف التوريد العاجل (+3%)':d.mode==='rush'?'مصاريف التوريد الفوري (+5%)':'';
 const sig=d.sign?`<img src="${d.sign}" class=paper-signimg alt="التوقيع"><small>وقّعها المدير العام بإيده · أسبوع ${d.week}</small>`:forSign?(S.refSign?'<canvas id="sigpad" width="300" height="92"></canvas><div style="display:flex;gap:8px;align-items:center;justify-content:center;margin-top:2px"><small style="color:#8a99ad">ارسم نفس علامتك فوق المربع — الحجم والمكان مش محسوبين</small><button class=back style="padding:3px 10px;font-size:11.5px;min-height:30px" onclick="A(\'padClear\',\'doc\')">امسح وارسم من جديد</button></div>':'<small class=neg>عيّن علامة الإمضا التخيّلية الأول — اللعبة هتقارن بيها على كل مستند.</small><br><button onclick="A(\'refSign\')" style="margin-top:6px">ارسم علامة الإمضا</button>'):'<small class=neg>غير موقّع بعد</small>';
 const logoImg=(S.emblem||S.logo)?`<img src="${S.emblem||S.logo}" alt="">`:'';
 let body='';
 if(isPO){const it=PRICES.items[d.mat];
  // The selected delivery term must show the order's actual arrival week (d.arrive), the same
  // value the execution creates; unchecked alternatives keep their nominal weeks.
  const regOn=!d.mode||d.mode==='regular'||d.mode==='later',expOn=d.mode==='exp'||d.mode==='expdef';
  const del=[`<div>${chkBox(regOn)} عادي${lead?' — يوصل أسبوع '+(regOn?d.arrive:d.week+lead):' — توريد فوري'}</div>`];
  if(lead>=2)del.push(`<div>${chkBox(expOn)} عاجل (+3%) — يوصل أسبوع ${expOn?d.arrive:d.week+Math.ceil(lead/2)}</div>`);
  if(lead)del.push(`<div>${chkBox(d.mode==='rush')} فوري (+5%) — تسليم فوري</div>`);
  body=`<div class=paper-supp>إلى السادة / <b>مورد مواد البناء المعتمد</b> — برجاء توريد الأصناف التالية طبقًا للشروط أدناه</div>
  <table class=paper-tbl><tr><th>م</th><th>البيان</th><th>الوحدة</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr>
  <tr><td>1</td><td class=desc>${esc(it.label)}</td><td>${esc(it.unit)}</td><td>${fmt(d.qty)}</td><td>${fmt(unit)}</td><td>${fmt(sub)}</td></tr>
  ${fee>0?`<tr class=fee><td colspan="5">${feeLabel}</td><td>${fmt(fee)}</td></tr>`:''}
  <tr class=total><td colspan="5">الإجمالي المستحق (ج.م)</td><td>${fmt(d.price)}</td></tr></table>
  <div class=paper-terms><div><b>شروط الدفع</b><div>${chkBox(d.mode!=='later'&&d.mode!=='expdef')} فوري عند الاستلام</div><div>${chkBox(d.mode==='later'||d.mode==='expdef')} آجل — فاتورة تُسدد أسبوع ${d.week+2}</div></div><div><b>شروط التوريد</b>${del.join('')}</div></div>
  ${d.notes?`<div class=paper-note>ملاحظات: ${esc(d.notes)}</div>`:''}`;
 }else{
  body=`<table class=paper-tbl>${docRows(d).map(r=>`<tr><td class=desc>${esc(r[0])}</td><td colspan="5">${esc(String(r[1]))}</td></tr>`).join('')}</table>`;
 }
 return `<div class=paper><div class=paper-brandbar></div><div class=paper-lh>${logoImg}<div class=co><b>${esc(S.name)}</b><small>${S.sector==='contracting'?'للمقاولات والتوريدات العمومية':'للخدمات والتوريدات'}</small></div></div>
 <div class=paper-title><b>${docTitle(d)}</b><span>رقم: <b>${d.serial}</b> · التاريخ: أسبوع ${d.week} · الصفحة 1/1</span></div>
 ${body}
 <div class=paper-sig><div class=officer>إعداد: ${d.officer?'مسؤول المشتريات':isPO?'إدارة المشتريات':'الإدارة المالية'}<br><span>${d.officer?(d.officerName||'مسؤول المشتريات')+' — على تقرير مهندس الموقع':isPO?'مسؤول المشتريات':'مسؤول الحسابات'}</span></div><div class=who>اعتماد المدير العام — التوقيع<br>${sig}</div></div>
 <small class=paper-foot>${esc(S.name)} — مستند داخلي في لعبة Contractor Empire: Egypt · اعتماد تخيّلي جوّه اللعبة، ليس مستندًا قانونيًا</small></div>`;}
function syncClaimDocs(){const docs=S.docs=S.docs||[];for(const p of [...S.projects,...(S.done||[])])for(const c of (p.claims||[])){if(c.paid&&!c.docId){let pn='مشروع';try{pn=E.typeOf(S,p.type).name;}catch(e){}const d={id:'dc'+docs.length+'-'+(c.paidWeek||S.week),kind:'claim',serial:docSeq('claim'),week:c.paidWeek||S.week,project:pn,client:p.client||'',item:c.name,amt:c.amt,paidWeek:c.paidWeek,sign:null};docs.unshift(d);c.docId=d.id;}}}
// Game-mark comparison for the fictional signature (this is not identity verification): each
// drawing is cropped to its own ink and re-fitted into the grid centered, keeping its proportions,
// so the same mark redrawn bigger, smaller or in another corner of the pad still matches, while a
// clearly different shape does not. The redraw is then compared over small rotations and shifts
// with a wide stroke tolerance, so the same mark redrawn by hand with natural wobble passes
// (about 70%+ shape match) while a clearly different shape is still refused. Size and placement
// on the pad are never penalized.
const SIG_MIN=0.72,SIG_FLOOR=0.55;
function sigScore(a,b){return Promise.all([a,b].map(src=>new Promise(res=>{const img=new Image();img.onload=()=>res(img);img.onerror=()=>res(null);img.src=src;}))).then(([ia,ib])=>{
 if(!ia||!ib)return {min:0,mean:0};const W=96,H=36;
 const norm=img=>{
  const cw=img.naturalWidth||img.width,ch=img.naturalHeight||img.height;if(!cw||!ch)return null;
  const cv=document.createElement('canvas');cv.width=cw;cv.height=ch;const x=cv.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,cw,ch);x.drawImage(img,0,0);
  const d=x.getImageData(0,0,cw,ch).data;let x0=cw,y0=ch,x1=-1,y1=-1;
  for(let y=0;y<ch;y++)for(let xx=0;xx<cw;xx++){const i=(y*cw+xx)*4;if(d[i]+d[i+1]+d[i+2]<600){if(xx<x0)x0=xx;if(xx>x1)x1=xx;if(y<y0)y0=y;if(y>y1)y1=y;}}
  if(x1<0)return null;
  const bw=x1-x0+1,bh=y1-y0+1,margin=3;
  const sc=Math.min((W-2*margin)/bw,(H-2*margin)/bh);
  const dw=Math.max(1,Math.round(bw*sc)),dh=Math.max(1,Math.round(bh*sc));
  const cv2=document.createElement('canvas');cv2.width=W;cv2.height=H;const x2=cv2.getContext('2d');
  x2.fillStyle='#fff';x2.fillRect(0,0,W,H);
  x2.drawImage(cv,x0,y0,bw,bh,Math.round((W-dw)/2),Math.round((H-dh)/2),dw,dh);
  const dd=x2.getImageData(0,0,W,H).data;const m=new Uint8Array(W*H);
  for(let i=0;i<W*H;i++)m[i]=(dd[i*4]+dd[i*4+1]+dd[i*4+2])<600?1:0;return m;};
 const dil=(m,rad)=>{const o=new Uint8Array(m);for(let y=0;y<H;y++)for(let xx=0;xx<W;xx++){if(!m[y*W+xx])continue;for(let dy=-rad;dy<=rad;dy++)for(let dx=-rad;dx<=rad;dx++){const ny=y+dy,nx=xx+dx;if(ny>=0&&ny<H&&nx>=0&&nx<W)o[ny*W+nx]=1;}}return o;};
 const shf=(m,dx,dy)=>{const o=new Uint8Array(W*H);for(let y=0;y<H;y++)for(let xx=0;xx<W;xx++){const sx=xx-dx,sy=y-dy;if(sx>=0&&sy>=0&&sx<W&&sy<H)o[y*W+xx]=m[sy*W+sx];}return o;};
 const rot=(m,deg)=>{const r=deg*Math.PI/180,c=Math.cos(r),s=Math.sin(r),o=new Uint8Array(W*H),cx=W/2,cy=H/2;for(let y=0;y<H;y++)for(let xx=0;xx<W;xx++){const px=xx-cx,py=y-cy,sx=Math.round(cx+px*c+py*s),sy=Math.round(cy-px*s+py*c);if(sx>=0&&sy>=0&&sx<W&&sy<H&&m[sy*W+sx])o[y*W+xx]=1;}return o;};
 const cov=(A,B2)=>{let c=0,m=0;for(let i=0;i<W*H;i++)if(A[i]){c++;if(B2[i])m++;}return c?m/c:0;};
 const A=norm(ia),B=norm(ib);if(!A||!B)return {min:0,mean:0};
 const RAD=3,SH=3,ROTS=[-15,-10,-5,0,5,10,15],A2=dil(A,RAD);let best={min:-1,mean:0};
 for(const rd of ROTS){const Br=rd?rot(B,rd):B,B2r=dil(Br,RAD);
  for(let dy=-SH;dy<=SH;dy++)for(let dx=-SH;dx<=SH;dx++){
   const Bs=(dx||dy)?shf(Br,dx,dy):Br,B2=(dx||dy)?shf(B2r,dx,dy):B2r;
   const a=cov(A,B2),bb=cov(Bs,A2),mn=Math.min(a,bb);
   if(mn>best.min)best={min:mn,mean:(a+bb)/2};}}
 return best;});}
// Inline error line inside the document dialog: toasts render behind the modal, so every refusal
// reason is shown where the player is looking, and cleared as soon as they start drawing again.
function docErr(t){const el=$('#doc-err');if(el){el.textContent=t||'';el.className=t?'neg':'';}}
function bindPad(sel){const c=$(sel||'#sigpad');if(!c)return;const x=c.getContext('2d');x.strokeStyle='#132033';x.lineWidth=2.4;x.lineCap='round';let on=false;
 const pos=e=>{const r=c.getBoundingClientRect();return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height];};
 c.addEventListener('pointerdown',e=>{on=true;c._drawn=1;docErr('');const ab=$('#doc-approve');if(ab){ab.disabled=false;ab.textContent='اعتمد';}try{c.setPointerCapture(e.pointerId);}catch(_){}const[a,b]=pos(e);x.beginPath();x.moveTo(a,b);e.preventDefault();});
 c.addEventListener('pointermove',e=>{if(!on)return;const[a,b]=pos(e);x.lineTo(a,b);x.stroke();e.preventDefault();});
 c.addEventListener('pointerup',()=>{on=false;if(c.id==='wizsig')wiz.refSign=c.toDataURL('image/png');});}
function openDoc(doc,exec){docView={doc,exec};let dlg=$('#doc-view');
 if(!dlg){dlg=document.createElement('dialog');dlg.id='doc-view';document.body.appendChild(dlg);}
 dlg.innerHTML=`<div class="market-kicker">${exec?'راجع المستند وامضِه قبل التنفيذ':'مستند من الأرشيف'}</div><h2>${docTitle(doc)} ${doc.serial}</h2>${paperHtml(doc,!doc.sign)}${doc.sign?'':'<div id="doc-err" role="alert" style="min-height:20px;font-size:13px;text-align:center;margin:4px 2px 0"></div>'}<div class="market-review-actions" ${doc.sign?'style="grid-template-columns:1fr 1fr 1fr"':''}><button onclick="A('docCancel')">رجوع</button>${doc.sign?`<button onclick="A('docPng','${doc.id}')">صورة PNG</button><button class="market-main" onclick="A('docPrint')">طباعة / PDF</button>`:`<button class="market-main" id="doc-approve" disabled onclick="A('docGo')">اعتمد بعد التوقيع</button>`}</div>`;
 if(!dlg.open)dlg.showModal();bindPad();}
async function docCanvas(d){const cv=document.createElement('canvas');cv.width=800;cv.height=1240;const x=cv.getContext('2d');
 x.fillStyle='#fff';x.fillRect(0,0,800,1240);x.direction='rtl';
 const NV='#22303a',TL='#0e8f8f',GD='#c9a227',MUT='#56708c',LN='#c9d4e2';
 const grd=x.createLinearGradient(0,0,800,0);grd.addColorStop(0,TL);grd.addColorStop(1,NV);x.fillStyle=grd;x.fillRect(0,0,800,10);
 const loadImg=src=>new Promise(res=>{const img=new Image();img.onload=()=>res(img);img.onerror=()=>res(null);img.src=src;});
 x.textAlign='left';x.fillStyle=NV;x.font='bold 30px system-ui';x.fillText(S.name,36,70);
 x.font='16px system-ui';x.fillStyle=MUT;x.fillText(S.sector==='contracting'?'للمقاولات والتوريدات العمومية':'للخدمات والتوريدات',36,96);
 const emblem=S.emblem||S.logo;
 if(emblem){const img=await loadImg(emblem);if(img){const h=84,w=Math.min(210,img.width/img.height*h);x.drawImage(img,764-w,26,w,h);}}
 x.fillStyle='#f0f6f6';x.fillRect(0,138,800,44);x.strokeStyle=NV;x.lineWidth=2;
 x.beginPath();x.moveTo(0,139);x.lineTo(800,139);x.moveTo(0,181);x.lineTo(800,181);x.stroke();
 x.textAlign='right';x.fillStyle=NV;x.font='bold 24px system-ui';x.fillText(docTitle(d),764,168);
 x.textAlign='left';x.font='15px system-ui';x.fillStyle=MUT;x.fillText('رقم: '+d.serial+' · التاريخ: أسبوع '+d.week+' · الصفحة 1/1',36,168);
 let y=206;
 const wrap=(t,font,maxW)=>{x.font=font;const words=String(t).split(/\s+/),lines=[];let cur='';for(const w of words){const try_=cur?cur+' '+w:w;if(x.measureText(try_).width>maxW&&cur){lines.push(cur);cur=w;}else cur=try_;}if(cur)lines.push(cur);return lines;};
 const isPO=d.kind==='po';
 if(isPO){const it=PRICES.items[d.mat],lead=E.MAT_LEAD[d.mat]||0;
  const sub=d.sub!=null?d.sub:d.price,fee=d.fee!=null?d.fee:0,unit=d.unit!=null?d.unit:Math.round(sub/d.qty);
  x.textAlign='right';x.font='16px system-ui';x.fillStyle=MUT;
  const sup=wrap('إلى السادة / مورد مواد البناء المعتمد — برجاء توريد الأصناف التالية طبقًا للشروط أدناه','16px system-ui',720);
  for(const ln of sup){x.fillText(ln,764,y);y+=22;}
  y+=8;
  const cols=[[36,'م',c=>c],[296,'البيان',null],[64,'الوحدة',null],[76,'الكمية',null],[108,'سعر الوحدة',null],[140,'الإجمالي',null]];
  let cx=760;const XR=[];for(const[w]of cols){XR.push(cx);cx-=w;}XR.push(cx);
  const rowH=32,headH=30;
  const cell=(ri,ci,txt,align,font,fill)=>{const xr=XR[ci],xl=XR[ci+1];const ty=headH+ri*rowH+y;x.font=font;x.fillStyle=fill;x.textAlign=align==='r'?'right':align==='l'?'left':'center';const px=align==='r'?xr-7:align==='l'?xl+7:(xr+xl)/2;x.fillText(String(txt),px,ty+rowH/2+5);};
  const grid=(rows)=>{const hh=headH+rows*rowH;x.strokeStyle=LN;x.lineWidth=1;x.strokeRect(40,y,720,hh);for(let i=1;i<cols.length;i++){x.beginPath();x.moveTo(XR[i],y);x.lineTo(XR[i],y+hh);x.stroke();}for(let r=0;r<=rows;r++){x.beginPath();x.moveTo(40,y+headH+(r-1)*rowH+ (r===0?0:0));if(r===0){x.moveTo(40,y+headH);x.lineTo(760,y+headH);}else{x.moveTo(40,y+headH+(r-1)*rowH);x.lineTo(760,y+headH+(r-1)*rowH);}x.stroke();}};
  const rowsN=fee>0?3:2;
  x.fillStyle=NV;x.fillRect(40,y,720,headH);
  cols.forEach((c,i)=>{const xr=XR[i],xl=XR[i+1];x.font='bold 15px system-ui';x.fillStyle='#fff';x.textAlign='center';x.fillText(c[1],(xr+xl)/2,y+headH/2+5);});
  grid(rowsN);
  cell(0,0,'1','c','15px system-ui',NV);cell(0,1,it.label,'r','15px system-ui',NV);cell(0,2,it.unit,'c','15px system-ui',NV);cell(0,3,fmt(d.qty),'c','15px system-ui',NV);cell(0,4,fmt(unit),'c','15px system-ui',NV);cell(0,5,fmt(sub),'c','15px system-ui',NV);
  let ri=1;
  if(fee>0){x.fillStyle='#f6f9f9';x.fillRect(41,y+headH+ri*rowH+1,718,rowH-2);
   const feeLabel=d.mode==='later'?'مصاريف الدفع الآجل (+5%)':d.mode==='expdef'?'مصاريف التوريد العاجل والدفع الآجل (+3% +5%)':d.mode==='exp'?'مصاريف التوريد العاجل (+3%)':'مصاريف التوريد الفوري (+5%)';
   x.font='15px system-ui';x.fillStyle=MUT;x.textAlign='left';x.fillText(feeLabel,187,y+headH+ri*rowH+rowH/2+5);
   x.fillStyle=NV;x.textAlign='center';x.fillText(fmt(fee),(XR[5]+XR[6])/2,y+headH+ri*rowH+rowH/2+5);ri++;}
  x.fillStyle='#eaf3f3';x.fillRect(41,y+headH+ri*rowH+1,718,rowH-2);
  x.font='bold 16px system-ui';x.fillStyle=NV;x.textAlign='left';x.fillText('الإجمالي المستحق (ج.م)',187,y+headH+ri*rowH+rowH/2+5);
  x.textAlign='center';x.fillText(fmt(d.price),(XR[5]+XR[6])/2,y+headH+ri*rowH+rowH/2+5);
  y+=headH+rowsN*rowH+18;
  // terms boxes
  const boxH=lead>=2?104:82;
  const box=(xl,xr,title,lines)=>{x.strokeStyle=LN;x.lineWidth=1.2;x.beginPath();x.roundRect(xl,y,xr-xl,boxH,6);x.stroke();
   x.textAlign='right';x.font='bold 15px system-ui';x.fillStyle=NV;x.fillText(title,xr-10,y+22);
   x.font='14px system-ui';lines.forEach((ln,i)=>{const ly=y+46+i*22;const on=ln[0];x.strokeStyle=NV;x.lineWidth=1.4;x.strokeRect(xr-24,ly-10,11,11);if(on){x.fillStyle=TL;x.font='bold 12px system-ui';x.textAlign='center';x.fillText('✓',xr-18.5,ly);x.font='14px system-ui';}x.fillStyle=NV;x.textAlign='right';x.fillText(ln[1],xr-32,ly);});};
  box(404,764,'شروط الدفع',[[d.mode!=='later'&&d.mode!=='expdef','فوري عند الاستلام'],[d.mode==='later'||d.mode==='expdef','آجل — فاتورة تُسدد أسبوع '+(d.week+2)]]);
  const regOn=!d.mode||d.mode==='regular'||d.mode==='later',expOn=d.mode==='exp'||d.mode==='expdef';
  const del=[[regOn,'عادي'+(lead?' — يوصل أسبوع '+(regOn?d.arrive:d.week+lead):' — توريد فوري')]];
  if(lead>=2)del.push([expOn,'عاجل (+3%) — يوصل أسبوع '+(expOn?d.arrive:d.week+Math.ceil(lead/2))]);
  if(lead)del.push([d.mode==='rush','فوري (+5%) — تسليم فوري']);
  box(40,388,'شروط التوريد',del);
  y+=boxH+16;
  if(d.notes){x.textAlign='right';x.font='14px system-ui';x.fillStyle=MUT;for(const ln of wrap('ملاحظات: '+d.notes,'14px system-ui',720).slice(0,3)){x.fillText(ln,764,y);y+=20;}y+=6;}
 }else{
  x.font='17px system-ui';
  for(const [k,v] of docRows(d)){x.textAlign='right';x.fillStyle=MUT;x.fillText(k,764,y);x.fillStyle=NV;x.fillText(String(v),520,y);y+=40;}
  y+=10;
 }
 // signature area
 x.strokeStyle='#dbe3ee';x.lineWidth=1;x.beginPath();x.moveTo(40,y);x.lineTo(760,y);x.stroke();y+=26;
 x.textAlign='center';x.font='14px system-ui';x.fillStyle=MUT;
 x.fillText(d.officer?'إعداد: مسؤول المشتريات':isPO?'إعداد: إدارة المشتريات':'إعداد: الإدارة المالية',582,y);
 x.strokeStyle='#8a99ad';x.setLineDash([2,3]);x.beginPath();x.moveTo(502,y+34);x.lineTo(662,y+34);x.stroke();x.setLineDash([]);
 x.fillStyle=MUT;x.fillText(d.officer?(d.officerName||'مسؤول المشتريات'):isPO?'مسؤول المشتريات':'مسؤول الحسابات',582,y+52);
 x.fillText('اعتماد المدير العام — التوقيع',220,y);
 if(d.sign){const img=await loadImg(d.sign);x.strokeStyle=LN;x.lineWidth=1;x.strokeRect(90,y+14,260,92);if(img)x.drawImage(img,94,y+18,252,84);
  x.fillStyle=MUT;x.fillText('وقّعها المدير العام بإيده · أسبوع '+d.week,220,y+126);}
 y=1204;
 x.strokeStyle=GD;x.lineWidth=3;x.beginPath();x.moveTo(0,y);x.lineTo(800,y);x.stroke();
 x.fillStyle='#f6f9f9';x.fillRect(0,y+2,800,1240-y-2);
 x.textAlign='center';x.font='13px system-ui';x.fillStyle='#8a99ad';
 x.fillText(S.name+' — مستند داخلي في لعبة Contractor Empire: Egypt · اعتماد تخيّلي جوّه اللعبة، ليس مستندًا قانونيًا',400,y+24);
 return cv;}
function archiveCard(){syncClaimDocs();const docs=S.docs||[];return `<div class=card><h3>📁 أرشيف الشركة</h3>${S.logo?`<div class=line><span>لوجو الشركة</span><img src="${S.logo}" style="width:44px;height:44px;border-radius:8px;background:#fff;object-fit:contain"></div>`:''}<div class=row><button onclick="document.getElementById('logofile').click()">${S.logo?'غيّر اللوجو الكامل':'أضف اللوجو الكامل'}</button><input type=file id=logofile accept="image/*" style="display:none" onchange="A('logoPick')"><button onclick="document.getElementById('emblemfile').click()">${S.emblemCustom?'غيّر اللوجو المختصر':'لوجو مختصر (اختياري)'}</button><input type=file id=emblemfile accept="image/*" style="display:none" onchange="A('emblemPick')"></div><div class=line><span>علامة الإمضا التخيّلية</span>${S.refSign?`<img src="${S.refSign}" style="width:72px;height:27px;border-radius:6px;background:#fff;object-fit:contain">`:''}<button onclick="A('refSign')">${S.refSign?'غيّر علامة الإمضا':'ارسم علامة الإمضا'}</button></div>${docs.length?docs.slice(0,20).map(d=>`<div class=line><span>${d.kind==='po'?'أمر شراء':'مستخلص'} <small>${d.serial} · أسبوع ${d.week}</small><br><small>${d.kind==='po'?PRICES.items[d.mat].label+' ×'+d.qty:esc(d.item)}</small></span><b>${fmt(d.kind==='po'?d.price:d.amt)}</b><small>${d.sign?'<b class=ok>موقّع</b>':'<b class=warn>يحتاج توقيع</b>'}</small><button onclick="A('docOpen','${d.id}')">افتح</button></div>`).join(''):'<p class=mut>أول أمر شراء أو مستخلص هيظهر هنا. راجع المستند، امضِه بإصبعك، وبعد «اعتمد» بيتحفظ موقّع في الأرشيف.</p>'}<small class=mut>التوقيع اعتماد جوّه اللعبة بس — مش توقيع قانوني، والمستندات واللوجو بيفضلوا على جهازك جوّه ملف الحفظ.</small></div>`;}
function forecastCard(){const F=E.materialForecast(S,3);if(!F)return '';
 const wkList=ps=>ps.map(p=>'أسبوع '+p.week).join(' و');
 const late=[],order=[];
 for(const r of F.rows){const shorts=r.per.filter(p=>p.short>1e-7);if(!shorts.length)continue;
  const tooLate=shorts.filter(p=>p.week<S.week+r.lead),onTime=shorts.filter(p=>p.week>=S.week+r.lead);
  if(tooLate.length)late.push({r,qty:tooLate.reduce((a,p)=>a+p.short,0),weeks:wkList(tooLate)});
  if(onTime.length&&r.lead)order.push({r,qty:onTime.reduce((a,p)=>a+p.short,0),weeks:wkList(onTime),arrive:S.week+r.lead});}
 const item=x=>{const it=PRICES.items[x.r.id];return `${esc(it.label)} ×<bdi>${planQty(x.qty,true)}</bdi> ${esc(it.unit)} <small>(${x.weeks})</small>`;};
 const guidance=(late.length||order.length)?`${order.length?`<p style="color:#7dd3a7">⚡ اطلب دلوقتي بالتوريد العادي عشان يلحق في ميعاده: ${order.map(x=>item(x)+` <small>(يوصل أسبوع ${x.arrive})</small>`).join(' · ')}</p>`:''}${late.length?`<p style="color:#f08e83">⛔ مش هيلحق بالتوريد العادي: ${late.map(item).join(' · ')} — التغطية بالشراء الفوري +5% وإلا الشغل ممكن يقف.</p>`:''}`:`<p class=ok>✓ المخزون والتوريدات المتعاقد عليها بتغطي الـ٣ أسابيع الجاية.</p>`;
 const wkHtml=F.weeks.map((w,i)=>{
  const rows=F.rows.filter(r=>r.per[i].need>1e-7||r.per[i].inc>1e-7);
  if(!rows.length)return `<div class=material-title><b>أسبوع ${w}${i===0?' · الحالي':''}</b><strong class=ok>مفيش احتياج مقرر</strong></div>`;
  return `<div class=material-title><b>أسبوع ${w}${i===0?' · الحالي':''}</b></div><div class=material-list>${rows.map(r=>{
   const p=r.per[i];const {label,unit}=PRICES.items[r.id];const short=p.short>1e-7;const col=MATERIAL_COLORS[r.id]||'#90c8ff';
   const stock=i===0?`بالمخزن: <bdi>${planQty(p.open)}</bdi>`:`رصيد متوقع أوله: <bdi>${planQty(p.open)}</bdi>`;
   return `<div class=material-row style="border-inline-start:4px solid ${col};padding-inline-start:7px"><b style="color:${col}">${esc(label)} <small>(${esc(unit)})</small></b><div><small>${stock} · مطلوب: <bdi>${planQty(p.need,true)}</bdi>${p.inc>1e-7?` · توريد متوقع: <bdi>${planQty(p.inc)}</bdi>`:''}</small><strong style="color:${short?'#f87171':'#4ade80'}">${short?`⚠ عجز <bdi>${planQty(p.short,true)}</bdi>`:'✓ كفاية'}</strong></div></div>`;}).join('')}</div>`;}).join('');
 return `<div class=card data-forecast><h3>📋 خطة الخامات — ٣ أسابيع قدام</h3>${guidance}${wkHtml}<small class=mut>تقدير للشغل المقرر في المواقع الحالية بطاقمك الحالي، وبيفترض اعتماد الصب في وقته ووصول التوريدات في ميعادها المتعاقد عليه. الطلب العادي بيتحسب في شغل أسبوع الوصول نفسه (أسبوع لمعظم الخامات، أسبوعين للحديد) — لو المورد اتأخر، الشغل ممكن يقف ومواعيد الاحتياج تتغير. مبيحسبش مشاريع جديدة ممكن تكسبها ولا أحداث مفاجئة — راجع الخطة كل أسبوع. الشراء بيفضل بإيدك من تحت.</small></div>`;}
function officerCard(){
 if(S.sector!=='contracting')return '';
 if(!(S.staff&&S.staff.proc>0))return `<div class=card><h3>📋 مسؤول المشتريات</h3><p class=mut>عيّن مسؤول مشتريات من «الطاقم» — وهو هيراجع تقارير الموقع والمخزون ويجهّزلك أوامر الشراء جاهزة للإمضة. القرار دايمًا ليك.</p></div>`;
 const hid=S.poPrepOff||[];
 const sug=E.officerScan(S).filter(x=>!hid.includes(x.mat+':'+x.needWk));
 if(!sug.length)return '';
 return `<div class="card" style="border-color:#0e8f8f"><h3>📋 مسؤول المشتريات: ${sug.length===1?'أمر شراء جاهز للتوقيع':sug.length+' أوامر شراء جاهزة للتوقيع'}</h3>${sug.map(x=>{const it=PRICES.items[x.mat];const lead=E.MAT_LEAD[x.mat]||0;
  const kind=marketKind(x.mode==='expdef'?'exp':x.mode,lead);
  const payTxt=(x.mode==='later'||x.mode==='expdef')?'دفع آجل — فاتورة تُسدد أسبوع '+(S.week+2):'دفع فوري عند الاستلام';
  return `<div class=line><span><b>${esc(it.label)} ×${x.qty} ${esc(it.unit)}</b><br><small>تقرير مهندس الموقع: الموقع هيحتاجها أسبوع ${x.needWk} والمخزون والتوريدات الحالية مش هتغطيها (ناقص ${x.short} ${esc(it.unit)}).</small><br><small>اختار: ${kind} · ${payTxt} · <bdi>${fmt(x.price)}</bdi> ج.م</small></span><span style="display:grid;gap:4px;align-content:center"><button onclick="A('poOpen','${x.mat}:${x.needWk}')">راجع ووقّع</button><button class=back onclick="A('poSkip','${x.mat}:${x.needWk}')">أجّله</button></span></div>`;}).join('')}<small class=mut>مسؤول المشتريات بيقترح من تقارير الموقع والمخزون والتوريدات — القرار ليك: راجع ووقّع أو أجّل.</small></div>`;}
function market(){const ph=E.phases[S.market.phase];const P=E.pack(S);return `<div class=card><h3>حالة السوق: ${ph.name}</h3><p>${ph.why}</p><small>باقي حوالي ${S.market.left} أسبوع</small><br><small class=mut>الأسعار بتتحرك أسبوعيًا مع العرض والطلب والموسم (مواد البناء بترفع في مواسم التشيد، والخامات الغذائية في الصيف) — الشراء وقت الهبوط بيوفّر.</small></div>${officerCard()}${S.sector==='contracting'?forecastCard():''}<div class=card><h3>الأسعار والشراء</h3>${(Date.now()-new Date(PRICES.asOf).getTime())>13*864e5?'<p class=neg>⚠️ الأسعار أقدم من أسبوعين — تحتاج تحديث.</p>':''}<p class=mut>أسعار بتاريخ ${PRICES.asOf}. الأسعار الأساسية من مصادر منشورة (الضغط على التاريخ يفتح المصدر)، والمعلَّم بـ«تقدير» لسه ملوش مصدر.</p>${S.sector==='contracting'?marketReviewDialog():''}${P.materials.map(m=>{const it=PRICES.items[m];const lead=E.MAT_LEAD[m]||0;const inc=(S.orders||[]).filter(o=>o.mat===m);const incTxt=inc.length?inc.map(o=>'واصلة '+o.qty+(o.late?' ⚠️ متأخرة عن المتفق عليه':' — تسليم متعاقد عليه أسبوع '+(o.due||o.arrive))).join(' · '):'';const rp=lead?E.reorderPoint(S,m):0;const low=lead&&rp>0&&(S.inv[m]||0)+inc.reduce((a,o)=>a+o.qty,0)<rp;
 const trend=(()=>{const mi=E.mktInfo(S,m);if(!mi.pct&&!mi.dir)return '';const col=mi.pct>0?'#e0a75a':'#58c77a';return `<small style="color:${col}">${mi.dir>0?'▲':mi.dir<0?'▼':'▬'} ${mi.pct>0?'+':''}${mi.pct}% عن الأساسي</small>`;})();
 const notes=`${it.est?'تقدير':'مصدر: <a style="color:#fbbf24" href="'+it.source+'" target=_blank>'+it.date+'</a>'}${lead?' · توريد متعاقد عليه '+lead+' أسبوع بشرط جزائي':' · توريد فوري'}${lead&&E.supRel(S,m)!==50?' · علاقة المورد '+(E.supRel(S,m)>=65?'قوية 🤝':E.supRel(S,m)<=35?'متوترة':'عادية'):''}${incTxt?' · 📦 '+incTxt:''}`;
 if(S.sector==='contracting')return marketRow(m,it,lead,notes,trend,low,rp);
 return `<div class=line><span>${MAT_IC[m]?`<img src="${MAT_IC[m]}" style="width:30px;height:30px;border-radius:8px;background:#1a2436;vertical-align:middle;margin-left:6px">`:''}${it.label} <small>/${it.unit}</small></span><b>${fmt(E.itemPrice(S,m))}</b>${trend}<small>مخزون ${Math.round(S.inv[m])}</small></div><small class=mut>${notes}</small>${low?`<small class=warn>⚠️ تحت حد إعادة الطلب (${rp}) — اطلب دلوقتي عشان توصل قبل الاحتياج</small>`:''}<div class=row><input id="q${m}" inputmode=numeric value=5><button onclick="A('buy','${m}')" title="${lead?'طلب توريد عادي — يوصل بعد '+lead+' أسبوع':'شراء فوري'}">${lead?'اطلب ('+lead+' أسبوع)':'اشتري'}</button><button onclick="A('buyDef','${m}')" title="${lead?'طلب توريد + فاتورة بزيادة 5% (السداد مش قبل الاستلام)':'استلم الخامة الآن وادفع بعد أسبوعين بزيادة 5%'}">آجل +5%</button>${lead>=2?`<button onclick="A('buyExp','${m}')" title="توريد مستعجل — يوصل في نصف مدة التوريد بعلاوة 3%">مستعجل +3%</button>`:''}${lead?`<button onclick="A('buyNow','${m}')" title="تستلم فورًا من السوق المحلي بعلاوة 5%">فوري +5%</button>`:''}</div>`;}).join('')}</div><div class=card><h3>📦 عقود التوريد</h3>${(S.orders&&S.orders.length)?S.orders.map((o,i)=>`<div class=line><span>${PRICES.items[o.mat].label} ×${o.qty}</span><small>${o.late?`<b class=neg>متأخر ${o.late} أسبوع عن المتفق عليه (${o.due||o.arrive})</b><br>التسليم أسبوع ${o.arrive} · تعويض ${fmt(o.pen||0)} لصالحك`:'تسليم متفق عليه أسبوع '+(o.due||o.arrive)}</small>${o.placed===S.week?`<button onclick="A('cancelOrd',${i})" title="إلغاء بكامل المبلغ (متاح نفس أسبوع الطلب بس)">إلغاء</button>`:'<small class=mut>اتأكد عند المورد</small>'}</div>`).join(''):'<p class=mut>مفيش عقود توريد حالية. الطلب العادي بيتعقد بميعاد تسليم وشرط جزائي: المورد بيتأخر؟ الغرامة بتتخصم من حسابه لصالحك، وعلاقتك بيه بتتحسن مع كل تسليم في الميعاد فبيلتزم أكتر.</p>'}<small class=mut>الشرط الجزائي: لو المورد فوّت ميعاده، بيتخصم 4% من قيمة العقد وبيتسلّم الطلب الأسبوع اللي بعده. الدفع النقدي له أولوية أعلى من الآجل. التوريد الفوري +5% لو محتاجها النهارده.</small></div>${S.sector==='contracting'?`<div class=card><h3>🏭 إنتاج الخرسانة الجاهزة</h3>${E.hqLvl(S,'plant')>=1?`<p class=mut>كل خلطة = 10 م³ خرسانة من 3.5 طن أسمنت + 7 م³ زلط + 3.5 م³ رمل من مخزونك. طاقة المحطة: ${E.hqLvl(S,'plant')} خلطة/أسبوع (اتصنعت ${S.concWk===S.week?(S.concN||0):0}). الخرسانة الجاهزة بتتصب تلقائيًا في مراحل الهيكل بدل الخامات المنفصلة وبتسرّع الصب 3%.</p><div class=line><span>مخزون الخرسانة</span><b>${Math.round(S.inv.conc||0)} م³</b><button onclick="A('conc')">أنتج خلطة</button></div>`:`<p class=mut>رقّي «محطة الخرسانة» من المقر عشان تصنّع خرسانتك بنفسك من الخامات وتوفّر فرق السوق وتسرّع الصب.</p>`}</div>`:''}<div class=card><h3>🧾 البيع بالأجل</h3>${(S.bills&&S.bills.length)?S.bills.map((b,i)=>`<div class=line><span>${PRICES.items[b.mat].label} ×${b.qty}</span><b>${fmt(b.amt)}</b><small>تُسدد أسبوع ${b.due}</small><button onclick="A('payBill',${i})">سدد الآن</button></div>`).join(''):'<p class=mut>مفيش فواتير آجلة. «آجل +5%»: السداد بعد أسبوعين على الأقل، ومش قبل تسليم شحنة العقد لو اتأخرت.</p>'}<small class=mut>حد البيع بالأجل ${fmt(E.deferCap(S))} · القائم ${fmt(E.billsOut(S))}${S.deferBlock&&S.week<S.deferBlock?' · <b class=neg>موقوف لحد أسبوع '+S.deferBlock+'</b>':''}. التأخير في السداد بيوقف البيع بالأجل 8 أسابيع ويخصم سمعة.</small></div>${fold('outlook','تفاصيل توقع الأسعار والتخزين',stockCard())}<details class=card><summary style="cursor:pointer"><b>الأجور المرجعية (شهري)</b> <small class=mut>— اضغط للاطلاع</small></summary><p class=mut>الحد الأدنى للأجر في القطاع الخاص ${fmt(PRICES.min_wage.monthly)} ج/شهر من مارس 2025 (<a style="color:#fbbf24" href="${PRICES.min_wage.source}" target=_blank>مصدر</a>)، ويصبح 8500 من يناير 2027.</p>${Object.keys(PRICES.wages).map(k=>{const w=PRICES.wages[k];return `<div class=line><span>${w.label}</span><b>${fmt(w.monthly)}</b><small class=mut>${w.est?'تقدير':'مصدر '+w.date}</small></div>`;}).join('')}</details>`;}
function staff(){const P=E.pack(S);const m=E.morale(S);const mCol=m<35?'#e05a5a':m<60?'#e0a75a':'#58c77a';
 const sp=E.staffPlan(S);const pct=sp.need>0?Math.round(sp.cap/sp.need*100):null;
 const capCard=`<div class=card><h3>⚡ تغطية الطاقة</h3>${pct!=null?`<div class=bar><i style="width:${Math.min(100,pct)}%;${pct<100?'background:#e0a75a':''}"></i></div><div class=line><span>المطلوب للشغل الحالي ${sp.need.toFixed(1)} طاقة · المتاح ${sp.cap.toFixed(1)}</span><b style="color:${pct<80?'#e05a5a':pct<100?'#e0a75a':'#58c77a'}">${pct}% مغطاة</b></div><small class=mut>زوّد أو قلل الطاقم من تحت وشوف النسبة بتتغير فورًا. التوصية التفصيلية في كرت «توصية الطاقم» تحت في نفس الصفحة.</small>`:`<p class=mut>مفيش عبء شغل حالي — الطاقة ${sp.cap.toFixed(1)} جاهزة لعقد جديد.</p>`}</div>`;
 const moraleCard=`<div class=card><h3>😊 المعنويات</h3><div style="background:#0d1626;border-radius:8px;height:14px;overflow:hidden;margin:6px 0"><div style="width:${m}%;height:100%;background:${mCol}"></div></div><div class=line><span><b style="color:${mCol}">${m}/100</b> <small>${m<35?'واطية: إنتاجية أقل 15% وممكن حد يسيب الشغل':m>80?'ممتازة: إنتاجية +5%':'مستقرة'}</small></span><button onclick="A('raise')" ${E.wageBoost(S)>=0.25?'disabled':''}>علاوة 5%</button></div><small class=mut>العلاوات الحالية: +${Math.round(E.wageBoost(S)*100)}% أجور · سكن العمال مستوى ${E.hqLvl(S,'house')} · الشغل الثابت والعلاوات وسكن العمال بيرفعوا المعنويات، والتسريح والبطالة بتنزّلها.</small></div>`;
 const crewCard=`<div class=card><h3>الموظفون</h3>${Object.entries(P.roles).map(([r,x])=>{const lv=E.expLvl(S,r);const stars='★'.repeat(lv)+'☆'.repeat(5-lv);return `<div class=line><span>${x.name} <small>${fmt(x.wage)}/شهر</small><br><small style="color:#e0a75a">${stars} ${E.expName(S,r)}</small></span><span class=ctr><button onclick="A('fire','${r}')">−</button><b>${S.staff[r]}</b><button onclick="A('hire','${r}')">+</button></span></div>`;}).join('')}<p class=mut>الطاقة: ${E.capacity(S).toFixed(1)} (تشمل الخبرة والمعنويات ومزايا المقر)</p></div>`;
 const rosterCard=(()=>{E.ensureRoster(S);const rows=S.emps.map(e=>{const w=Math.round(P.roles[e.role].wage/4.33*(e.wMul||1));const cd=S.week<(e.trCd||0);const maxed=e.skill>=1.2;const cost=Math.round(2*P.roles[e.role].wage/4.33/100)*100;
  return `<div class=line><span><b>${esc(e.name)}</b> <small>${P.roles[e.role].name}</small><br><small style="color:#e0a75a">${'★'.repeat(e.lvl)}${'☆'.repeat(5-e.lvl)} ${E.EXP_NAMES[e.lvl]} · مهارة ${Math.round(e.skill*100)}% · ${fmt(w)}/أسبوع</small></span><span class=ctr><button onclick="A('train',${e.id})" ${cd||maxed?'disabled':''}>${maxed?'ماكس ✔':'تدريب '+fmt(cost)}</button><button onclick="A('fireEmp',${e.id})">−</button></span></div>`;}).join('');
  return `<div class=card><h3>👷 فريق العمل (${S.emps.length})</h3>${rows||'<p class=mut>مفيش موظفين</p>'}<small class=mut>متوسط مهارة الطاقم ×${E.crewSkillMul(S).toFixed(3)} — التدريب بيرفع مهارة الفرد 2% (سقف 120%) كل 4 أسابيع، والنجوم بتوصل بالاستقطاب. مطالبات العلاوة الفردية بتظهر كأحداث.</small></div>`;})();
 const poachCard=`<div class=card><h3>🎯 استقطاب من منافس</h3><p class=mut>تدفع مكافأة توقيع (~8 أسابيع أجر) فتكسب فني خبرة يرفع مستوى طاقمك فورًا. متاح كل ${E.POACH_CD} أسابيع.</p>${S.comp.map((c,ci)=>`<div class=line><span>${esc(c.n)}</span><button onclick="A('poach',${ci})" ${S.week<(S.poachCd||0)?'disabled':''}>استقطاب</button></div>`).join('')}${S.week<(S.poachCd||0)?`<small class=mut>متاح تاني أسبوع ${S.poachCd}.</small>`:''}</div>`;
 return capCard+moraleCard+crewCard+rosterCard+poachCard+`<div class=card><h3>معدات</h3>${P.equipment.map(e=>`<div class=line><span>${e.name} <small>+${e.boost*100}% طاقة، صيانة ${fmt(e.upkeep)}/شهر</small></span>${S.equip.includes(e.id)?'<b>✔</b>':`<button onclick="A('equip','${e.id}')">${fmt(e.cost)}</button>`}</div>`).join('')}</div>`+staffCard();}
function assistantPanel(){
 const intro=`<div class=assist-intro><img alt="" src="${char_advisor}"><div><b>مساعد الموقع</b><small>تشات لايف بالعربي · Groq</small></div></div>`;
 if(!chatConsent()||!chatKey())return `${intro}<p>عشان تتكلم مع المساعد، حط مفتاح من حساب Groq على الخطة المجانية. متفعّلش الدفع. المفتاح بيتحفظ على جهازك، مش في ملف الحفظ.</p><label for=assistant-key>مفتاح Groq المجاني</label><input id=assistant-key type=password autocomplete=off spellcheck=false dir=ltr placeholder="gsk_…"><label class=assist-consent><input id=assistant-consent type=checkbox> أوافق إن رسائلي والأرقام المطلوبة من اللعبة تتبعت لـ Groq. التوقيع وملف الحفظ مش بيتبعتوا.</label><button type=button onclick="A('assistantConnect')">وصّل المساعد</button><p id=chat-error role=alert class=warn>${esc(chatError)}</p>`;
 const messages=assistantTalk.map(({role,text})=>`<div class="${role==='user'?'assist-user':'assist-reply'}">${esc(text)}</div>`).join('');
 const review=chatProposal?`<div class=assist-review><b>راجع اعتماد الصب</b><p>هيتعتمد الجاهز بس. مفيش شراء أو توقيع.</p><ul>${chatProposal.plans.map(p=>`<li>${esc(p.name)} · ${esc(p.client||'')} · ${esc(elName(p))}${p.reason?` <small class=warn>${esc(p.reason)}</small>`:''}</li>`).join('')}</ul><div class=row><button type=button onclick="A('assistantApproveProposal')">أكد اعتماد ${chatProposal.keys.length} خطة</button><button type=button onclick="A('assistantCancelProposal')">إلغاء</button></div></div>`:'';
 return `${intro}<div class=assist-chat id=assistant-chat role=log aria-label="المحادثة">${messages||'<div class=assist-reply>أنا معاك. احكيلي عن المشروع اللي عايز تراجعه، أو اسألني إيه اللي جاهز للصب.</div>'}${review}${chatRequest?'<div class=assist-reply>المساعد بيراجع بيانات اللعبة…</div>':''}</div>
 <p ${chatError?'':'hidden'} id=chat-error role=alert class=warn>${esc(chatError)}</p>
 <form class=assist-form onsubmit="event.preventDefault();A('assistant')"><input id=assistant-input aria-label="اكتب طلبك" placeholder="اكتب طلبك…" maxlength=750 autocomplete=off enterkeyhint=send ${chatRequest?'disabled':''}><button type=submit ${chatRequest?'disabled':''}>ابعت</button></form>
 <details class=assist-settings><summary>الاتصال والخصوصية</summary><small>المساعد مبيشتريش ومبيوقّعش. المحادثة الحالية مش جزء من الحفظ.</small><button class=chip type=button onclick="A('assistantDisconnect')">افصل وامسح المفتاح</button></details>`;
}
function accounts(){
 const ps=E.accountProjects(S),p=ps.find(x=>x.id===accountPid)||ps[0];
 if(!p)return '<section class=card><h3>كشف المشاريع</h3><p class=mut>لسه مفيش مشاريع في الشركة. أول عقد يترسّى هيظهر هنا.</p></section>';
 const a=E.projectAccount(S,p),money=v=>fmt(v)+' ج.م.',
  row=(l,v)=>`<div class=line><span>${l}</span><b>${money(v)}</b></div>`,
  label=['الخامات المستهلكة (تقييم بسعر السوق)','الأجور المحمّلة','تجهيز الموقع','الغرامات','تكاليف الموقع الأخرى بعد التعويض','رسوم خصم المستخلصات'];
 const items=a.decisions.map(d=>`<div class=acct-decision><small>الأسبوع ${d.week}${d.tone==='good'?' · <span class=ok>قرار مفيد</span>':d.tone==='warn'?' · <span class=warn>راجع القرار</span>':''}</small><b>${esc(d.title)}${d.element?' · '+esc(elName({kind:d.element,fl:d.floor})):''}</b>${d.choice?`<p>اختيارك: ${esc(d.choice)}</p>`:''}<p>${esc(d.result)}</p>${d.outcomes?.map(x=>`<p>متابعة أسبوع ${x.week}: ${esc(x.text)}</p>`).join('')||''}${d.better?`<p class=acct-tip><b>بديل ممكن</b> ${esc(d.better)}${d.saving?` (وفر محتمل: ${money(d.saving)})`:''}</p>`:''}</div>`).join('');
 return `<section class=card data-project-account>
 <label for=account-picker>اختار مشروع</label><select id=account-picker onchange="A('accountPick')">${ps.map(x=>`<option value="${Number(x.id)}" ${x===p?'selected':''}>${esc(E.typeOf(S,x.type)?.name||'مشروع')} · ${esc(x.client||'')} · #${Number(x.id)}</option>`).join('')}</select>
 <div class=acct-title><h3>${esc(a.name)}</h3><small>${esc(a.client||'')} · ${a.status}</small></div>
 <div class=acct-grid><div><small>قيمة العقد</small><b>${money(a.price)}</b></div><div><small>التكلفة المسجّلة</small><b>${money(a.direct)}</b></div><div><small>اللي دخل من العقد بعد الخصم</small><b>${money(a.netPaid)}</b></div><div><small>${a.margin!=null?'ربح مباشر بعد التحصيل':a.withdrawn?'النتيجة المسجّلة':'فرق المحصّل والتكلفة (مش الربح النهائي)'}</small><b class="${(a.margin??a.gap)<0?'neg':'ok'}">${money(a.margin??a.gap)}</b></div></div>
 <small class=mut>${a.margin!=null?'الربح هنا شامل المستخلصات المعلقة لو اتحصّلت بالكامل. ':''}التكلفة من بيانات المشروع المسجّلة، من غير مصاريف الشركة العامة أو التمويل المشترك.</small>
 ${a.trackedFrom==null?'<p class=warn>حفظ قديم: بعض التكاليف والقرارات السابقة ما كانتش بتتسجل للمشروع، فالكشف مش كامل بأثر رجعي.</p>':''}
 <details data-fold="acc-cost"><summary>تفصيل التكاليف</summary>${a.costs.map((v,i)=>row(label[i],v)).join('')}</details>
 <details data-fold="acc-claims"><summary>المستخلصات والتحصيل · معلّق ${money(a.due)}</summary>${row('قيمة الدفعات المحصّلة قبل الخصم',a.paid)}${!a.withdrawn?row('من العقد، لسه ما اتعملش بيه مستخلص',a.remain):''}${a.claims.map(c=>`<div class=line><span>${esc(c.name)} <small>أسبوع ${c.due}</small></span><b>${money(c.amt)}</b></div>`).join('')}</details>
 <details data-fold="acc-timeline"><summary>سجل الدفعات ومواعيد التنفيذ</summary>${a.payments.map(r=>`<div class=line><span>${esc(r.kind)} <small>أسبوع ${r.week}</small></span><b>${money(r.amt)}</b></div>`).join('')}${a.stages.map(r=>`<div class=line><span>${esc(r.name)}</span><small>خلصت أسبوع ${r.week}</small></div>`).join('')||'<small>مفيش مراحل مكتملة مسجلة.</small>'}</details></section>
 <section class=card data-project-review><h3>القرارات والبدائل</h3>${items||'<p class=mut>لسه مفيش قرارات مسجّلة للمشروع ده.</p>'}</section>`;
}
function fin(){const FS=E.finSummary(S),rk=E.riskLevel(S),ledger=E.ledgerSummary(S,8),FC=E.forecast(S,4),PP=E.projectPL(S),RC=E.receivablesList(S),PB=E.payables(S);
 const rc=rk.level==='danger'?'#e05a5a':rk.level==='warn'?'#e0a75a':'#58c77a';
 const bar=(v,mx,col)=>`<div class=fin-track><i style="width:${Math.min(100,Math.abs(v)/mx*100)}%;background:${col}"></i></div>`;
 const row=(l,v,c)=>`<div class=line><span>${l}</span><b ${c?`style="color:${c}"`:''}>${fmt(v)}</b></div>`;
 const c1=`<div class=card><h3>المركز النقدي</h3>${row('الكاش',FS.cash)}${row('ذمم ليك (مستخلصات مستحقة)',FS.recv,'#58c77a')}${row('مستحقات عليك (فواتير + قرض + تمويل طارئ + أجور)',FS.pay,'#e05a5a')}${row('صافي المركز',FS.net,FS.net<0?'#e05a5a':'#58c77a')}<div class=line><small style="color:${rc}">${rk.why}</small></div></div>`;
 const chart=(title,a,b,la,lb)=>{const max=Math.max(1,...ledger.rows.map(r=>Math.max(Math.abs(r[a]),Math.abs(r[b]))));return `<section class=card data-ledger-chart="${a}"><h3>${title}</h3>${ledger.rows.map(r=>`<div class=fin-graph><b>أسبوع ${r.week}</b><small>${la} ${fmt(r[a])} · ${lb} ${fmt(r[b])}${a==='inflow'?' · إقفال '+fmt(r.cash):''}</small>${bar(r[a],max,'#65cd99')}${bar(r[b],max,'#f08e83')}</div>`).join('')||'<p class=mut>أول حركة نقدية بعد التحديث هتبدأ السجل؛ الحركات القديمة مش متاحة هنا.</p>'}${ledger.from!=null?`<small class=mut>حركات مسجلة من أسبوع ${ledger.from}. ${a==='revenue'?'مقياس نقدي، مش قائمة أرباح محاسبية؛ أصل القروض منفصل.':'يشمل التمويل والشراء والتحصيل الفعلي.'}</small>`:''}</section>`;};
 const c2=chart('التدفق النقدي','inflow','out','داخل','خارج');
 const c3=chart('إيرادات التشغيل والمصروفات النقدية','revenue','expenses','إيراد','صافي مصروف')+(Math.abs(ledger.difference)>.01?`<div class=card warn>فرق غير مصنّف في الرصيد ${fmt(ledger.difference)} ج.م.</div>`:'');
 let c4;
 if(S.sector==='restaurants'){const rp=E.restPL(S);const revTot=S.history.reduce((a,r)=>a+(r.rev||0),0);
  c4=`<div class=card><h3>ربحية الصالة</h3>${row('إيراد مدوّن (آخر 60 أسبوع)',revTot)}${row('خامات مستهلكة (مقيّمة بأسعار السوق)',rp.mat)}${row('تلف خامات',rp.spoil,'#e0a75a')}<small class=mut>القيم دي من سجل التشغيل القديم؛ فترة الإيراد قد تختلف عن فترة تقييم الخامات. مش صافي ربح.</small></div>`;}
 else{c4=`<div class=card><h3>ربحية المشاريع</h3>${PP.map(p=>`<div class=line><span>${p.active?'🚧':'✅'} ${esc(p.name)} <small>${esc(p.client||'')}</small><br><small>عقد ${fmt(p.price)} · محصّل ${fmt(p.paid)} · باقي ${fmt(p.remain)}</small><br><small class=mut>خامات ${fmt(p.mat)} · أجور ${fmt(p.wage)}${p.mob?` · نقل ${fmt(p.mob)}`:''}${p.pen?` · غرامات ${fmt(p.pen)}`:''}</small></span><b style="color:${p.margin<0?'#e05a5a':'#58c77a'}">${fmt(p.margin)}</b></div>`).join('')||'<p class=mut>مفيش مشاريع لسه</p>'}<small class=mut>الهامش = المحصّل ناقص التكاليف المباشرة (خامات مقيّمة بسعر وقت الاستهلاك + نصيب الأجور + نقل + غرامات). التتبع بدأ مع المركز المالي، فالمشاريع الأقدم يظهر منها ما اتسجّل فقط.</small></div>`;}
 const c5=`<div class=card><h3>الذمم والمستحقات</h3><h4>ليك عند العملاء</h4>${RC.list.map(r=>`<div class=line><span>${esc(r.name)} <small>${esc(r.client)}</small></span><small>${r.late?'متأخر!':'أسبوع '+r.due}</small><b style="color:${r.late?'#e05a5a':'#58c77a'}">${fmt(r.amt)}</b></div>`).join('')||'<p class=mut>مفيش مستحقات معلقة</p>'}<h4>عليك</h4>${S.debt&&S.debt.bal>0?`<div class=line><span>⛓️ مديونية قائمة <small>فائدة 1%/أسبوع · 30% من كل تحصيل بتتحسم تلقائيًا</small></span><b style="color:#e05a5a">${fmt(Math.round(S.debt.bal))}</b><button onclick="A('payDebt')">سداد</button></div>`:''}${PB.bills.map(b=>`<div class=line><span>فاتورة مورد — ${PRICES.items[b.mat]?PRICES.items[b.mat].label:b.mat}</span><small>${b.late?'مستحقة!':'أسبوع '+b.due}</small><b style="color:#e05a5a">${fmt(b.amt)}</b></div>`).join('')}${PB.loan?`<div class=line><span>قرض قصير الأجل</span><small>فائدة ${fmt(PB.loan.weekly)}/أسبوع</small><b style="color:#e05a5a">${fmt(PB.loan.bal)}</b></div>`:''}${PB.emerg?`<div class=line><span>تمويل طارئ قائم</span><small>فائدة ${fmt(PB.emerg.weekly)}/أسبوع بتتراكم على الرصيد</small><b style="color:#e05a5a">${fmt(PB.emerg.bal)}</b></div>`:''}<div class=line><span>أجور الأسبوع الجاي</span><b style="color:#e05a5a">${fmt(PB.wages)}</b></div><div class=line><span>ضرائب وتأمينات (أسبوع ${PB.taxDueWeek})</span><b style="color:#e05a5a">~${fmt(PB.taxEst)}</b></div></div>`;
 const mn=FC.rows.reduce((a,r)=>Math.min(a,r.cash),Infinity);
 const cEmerg=(()=>{if(S.sector!=='contracting')return '';
  const info=E.emergencyInfo(S),claims=E.discountableClaims(S);
  let h=`<div class=card data-emergency><h3>⚡ تمويل فوري جوّه الأسبوع</h3><p class=mut>كاش يوصلك دلوقتي من غير ما تستنى «قدّم أسبوع» — بسعر أعلى من التمويل العادي. التكلفة ظاهرة قبل ما توافق.</p>`;
  if(info.active)h+=`<div class=line><span>تمويل طارئ قائم <small>فائدة 2% أسبوعيًا بتتراكم على الرصيد لحد السداد</small></span><b class=neg>${fmt(info.active)}</b><button onclick="A('emergRepay')" title="يسدد أقصى مبلغ مع إبقاء احتياطي أجور أسبوعين">سداد</button></div>`;
  else if(emergPreview)h+=`<div class=sum><p>هتستلم <b>${fmt(info.amt)}</b> في كاش دلوقتي، بضمان مستخلصاتك المعلقة.<br>الرسوم <b class=neg>${fmt(info.fee)}</b> (5%) بتتضاف للرصيد، وفائدة <b class=neg>2% أسبوعيًا</b> بتتراكم على الرصيد لحد ما تسدد.<br>الرصيد المستحق من أول يوم: <b>${fmt(info.bal)}</b> — تقدر تسدده في أي وقت من نفس الكارت.</p><div class=row><button class=big onclick="A('emergGo')">أوافق — هات الكاش دلوقتي</button><button class="big back" onclick="A('emergHide')">رجوع</button></div></div>`;
  else h+=`<div class=line><span>تمويل طارئ بضمان المستخلصات <small>سقفه نص مستحقاتك المعلقة (حد أدنى ${fmt(50000)})</small></span><button onclick="A('emergShow')">اعرف التكلفة قبل ما توافق — ${fmt(info.amt)}</button></div>`;
  h+=claims.length?`<h4>خصم مستخلص — قبض فوري بتكلفة 8%</h4>`+(info.active?`<p class=mut>المستخلصات مرهونة دلوقتي كضمان للتمويل الطارئ القائم — سدّده الأول وبعدها تقدر تخصم أي مستخلص.</p>`:'')+claims.slice(0,5).map(c=>`<div class=line><span>${esc(c.name)} <small>${esc(c.client)}</small><br><small>مستحق أسبوع ${c.due} · قيمته ${fmt(c.amt)} · تكلفة الخصم ${fmt(c.fee)}</small></span><button ${info.active?'class=lock aria-disabled=true':''} onclick="A('discClaim',${c.pid},${c.ci})" title="${info.active?'مرهون كضمان للتمويل الطارئ القائم — سدّده الأول وبعدها تقدر تخصم':'تستلم '+fmt(c.net)+' دلوقتي بدل '+fmt(c.amt)+' أسبوع '+c.due}">اقبض ${fmt(c.net)} دلوقتي</button></div>`).join('')
   :(!info.active&&!emergPreview?`<p class=mut>مفيش مستخلصات معلقة تقدر تخصمها دلوقتي.</p>`:'');
  return h+'</div>';})();
 const c6=`<div class=card><h3>التوقع النقدي — ٤ أسابيع تشغيل</h3>${FC.rows.map(r=>`<div class=line><span>أسبوع ${r.week}</span><small>داخل ${fmt(r.inflow)} · خارج ${fmt(r.out)}<br>فواتير ${fmt(r.bills)} · أجور ${fmt(r.wages)}${r.tax?' · ضرائب '+fmt(r.tax):''}${r.debtPay?' · حسم مديونية '+fmt(r.debtPay):''}</small><b style="color:${r.cash<0?'#e05a5a':r.cash===mn?'#e0a75a':''}">${fmt(r.cash)}</b></div>`).join('')}<small class=mut>أقل نقطة متوقعة: ${fmt(FC.minCash)} (أسبوع ${FC.minWeek}). الافتراضات: يشمل الأسبوع الجاري عند تنفيذه. يفترض تحصيل المستخلصات المعروفة وتسديد الفواتير القائمة، بدون مبيعات أو شراء جديد غير مؤكد.</small></div>`;
 return c1+cEmerg+c2+c3+c4+c5+c6;}
function comp(){return `<div class=card><h3>المنافسون</h3>${S.comp.map(c=>`<div class=line><span><b>${c.n}</b> <small>${c.kind==='aggr'?'بيخفض الأسعار':c.kind==='prem'?'سعر مميز':'متوازن'}</small></span><small>فوز ${c.w} · خسارة ${c.l}</small></div>`).join('')}</div>`;}
let mgrTxt='',mgrBusy=false;
function mgrCard(){const R=E.managerReport(S);const hasKey=!!localStorage.getItem('groqKey')&&!localStorage.getItem('groqBad');
 const mk=R.mistakes.map(m=>`<div class=line><span>${m.sev>1?'🔴':'🟡'} ${esc(m.text)}</span><button onclick="A('tab','${m.tab}')">افتح</button></div>`).join('');
 const wn=R.wins.map(w=>`<p class=ok>✅ ${esc(w)}</p>`).join('');
 const sg=R.suggest.map(p=>`<div class=line><span>${p.icon} ${esc(p.text)}</span><button onclick="A('tab','${p.tab}')">نفّذ</button></div>`).join('');
 return `<div class=card><h3>🧠 المدير: قرارات مقترحة</h3>${sg||'<p class=mut>مفيش حاجة عاجلة دلوقتي.</p>'}</div>
 <div class=card><h3>🧠 المدير: أخطاء اتكررت منك</h3>${mk||'<p class=mut>لسه مفيش نمط خطأ متكرر — المدير بيراقب قراراتك.</p>'}${wn}<small class=mut>المدير بيتعلم من قراراتك الفعلية (تسعير، شراء فوري، فواتير، كاش، مخزن). كل الأرقام من محرك اللعبة وبتشتغل من غير نت.</small></div>
 <div class=card><h3>💬 كلام المدير (اختياري بجروك)</h3>${mgrTxt?`<p>${esc(mgrTxt)}</p>`:`<p class=mut>${hasKey?'اضغط عشان المدير يلخصلك الوضع بكلامه.':'ضيف مفتاح جروك المجاني (من «الحفظ والإعدادات» ← «سيناريوهات الذكاء الاصطناعي») عشان المدير يكتبلك النصيحة بصياغة شخصية. من غيره النصايح اللي فوق شغالة كاملة.'}</p>`}${hasKey?`<button onclick="A('mgrAsk')" ${mgrBusy?'disabled':''}>${mgrBusy?'بيكتب...':'اسأل المدير'}</button>`:''}<small class=mut>جروك بيكتب الصياغة بس من الحقائق اللي المحرك حسبها، ومبيضيفش أرقام من عنده.</small></div>`;}
function staffCard(){const sp=E.staffPlan(S);
 const used=sp.items.map(i=>`${i.what} ${i.n}`).join(' · ');
 let verdict;
 if(sp.need<=0)verdict=`<p>مفيش عبء شغل حالي — الطاقة الحالية ${sp.cap.toFixed(1)} جاهزة لأي عقد جديد من غير تعيينات.</p>`;
 else if(sp.gap<=0){const util=sp.cap>0?sp.need/sp.cap:1;verdict=`<p class=ok>✅ الطاقم بيغطي الشغل الحالي: المطلوب ${sp.need.toFixed(1)} طاقة والمتاح ${sp.cap.toFixed(1)}.</p>${util<0.6?`<p class=mut>في فائض ≈${(sp.cap-sp.need).toFixed(1)} طاقة — إما تاخد عقد أكبر/أكتر، أو تقلل العدد وتوفر أجور.</p>`:''}`;}
 else{const hires=Object.entries(sp.hires).map(([rid,n])=>{const rr=sp.roles.find(x=>x.r===rid);return '+'+n+' '+(rr?rr.name:rid);}).join('، ');
  verdict=`<p class=neg>⚠️ نقص عمالة: المطلوب ${sp.need.toFixed(1)} طاقة والمتاح ${sp.cap.toFixed(1)} — الفجوة ≈${sp.gap.toFixed(1)}.</p><p>أرخص تغطية: <b>${hires}</b> (زيادة أجور ~${fmt(sp.addWage)}/أسبوع). أي مزيج تاني يدّي نفس الطاقة يشتغل — قارن من مساهمة كل دور تحت.</p>`;}
 return `<div class=card><h3>👷 توصية الطاقم</h3><p class=mut>الاحتياج الحالي: ${used||'لا شيء'} (كل ${8} طاقة = مشروع قياسي شغال بكامل سرعته). نصيحة من أرقام المحرك — القرار ليك.</p>${verdict}<h4>الطاقم الحالي ومساهمة كل دور</h4>${sp.roles.map(r=>`<div class=line><span>${r.name} <small class=mut>≈${r.perHead.toFixed(1)} طاقة/فرد · ${fmt(Math.round(r.wkWage))}/أسبوع</small></span><b>${r.cur}</b></div>`).join('')}<small class=mut>الأدوار غير التنفيذية (محاسب/كاشير/سائق) مش بتدخل في طاقة الشغل في النموذج الحالي. إجمالي الأجور الحالية ${fmt(sp.wages)}/أسبوع شاملة المصاريف الثابتة.</small></div>`;}
function stockCard(){const o=E.priceOutlook(S);
 const rows=o.items.map(x=>{const up=x.pct>=2,dn=x.pct<=-2;const col=up?'#e0a75a':dn?'#58c77a':'#94a3b8';const arrow=up?'▲':dn?'▼':'▬';
  let act='<small class=mut>مفيش احتياج حالي</small>';
  if(x.need>0.05)act=x.buy>0?`<small class=warn>اطلب ~${x.buy} ${x.unit} (~${fmt(x.cost)})${x.spoil?' — بيتلف، أسبوعين كحد أقصى':''}</small>`:(dn?'<small class=mut>السعر نازل — اشتري عند الاحتياج بس</small>':'<small class=mut>متابعة عادية</small>');
  return `<div class=line><span>${x.label} <small class=mut>احتياج ${x.need}/أسبوع${x.lead?' · توريد '+x.lead+' أسبوع':''}</small></span><b style="color:${col}">${arrow} ${x.pct>0?'+':''}${x.pct}%</b>${act}</div>`;}).join('');
 return `<div class=card><h3>📦 توقع الأسعار والتخزين (${o.weeks} أسابيع)</h3><p class=mut>تقدير مبني على حالة السوق الحالية (${o.phase} — ممكن تتغير بعد ${o.phaseLeft} أسبوع) والموسم، من غير تقلبات الحظ الأسبوعية — يعني تقدير مش ضمان. مساحة المخزن الفاضلة: ${o.free} من ${o.whCap}.</p>${rows}</div>`;}
function roiCard(){const r=E.roi(S).slice(0,8);
 return `<div class=card><h3>💹 الاستثمارات المقترحة</h3><p class=mut>الاسترداد = التكلفة ÷ وفر نفس التشغيل الحالي. التوقع لا يحسب أرباح العقود غير المضمونة.</p>${r.map(x=>`<div class=line><span>${esc(x.name)}<br><small class=mut>${esc(x.note)}</small></span><b>${x.payback?x.payback+' أسبوع':(x.kind==='res'?'نقاط بحث':'—')}</b></div>`).join('')||'<p class=mut>لا اقتراحات حالياً.</p>'}</div>`;}
function groqCard(){return `<div class=card><h3>✨ سيناريوهات الذكاء الاصطناعي</h3><p class=mut>اللعبة شغالة كاملة ببنك سيناريوهات محلي ضخم بيتجدد بالتناوب من غير تكرار، والذكاء الاصطناعي ده إضافة اختيارية مش شرط.</p><p class=mut>لو حابب سيناريوهات لايف (مجانًا عبر Groq): اعمل حساب مجاني على console.groq.com ← API Keys ← اعمل مفتاح وانسخه هنا.</p><p class=warn>⚠️ مهم: ده مفتاحك الشخصي المجاني من Groq — مش مفتاح مدفوع ومش مشترك مع حد. بيتخزن على جهازك بس (مش بيتحط في ملفات اللعبة ولا النسخة)، والطلبات بتروح من متصفحك لـ Groq مباشرة من غير أي وسيط. تقدر تمسحه من هنا أو تلغيه نهائيًا من console.groq.com في أي وقت. الذكاء الاصطناعي بيكتب نصوص المواقف فقط — الأرقام والميكانيكا دايمًا من المحرك المحلي.</p>
 ${localStorage.getItem('groqKey')?`<div class=line><span class=ok>✅ التوليد اللايف شغال${localStorage.getItem('groqBad')?' <b class=neg>(المفتاح مترفوض — جدده)</b>':''}</span><span><button onclick="A('groqNow')">ولّد دلوقتي</button> <button onclick="A('groqKeyDel')">امسح المفتاح</button></span></div>`:`<div class=row><input id=groqKey type=password dir=ltr placeholder="gsk_..." autocomplete=off spellcheck=false style="font-family:monospace;letter-spacing:.5px"><button onclick="A('groqKeyShow')" title="إظهار/إخفاء">👁</button><button onclick="A('groqKeySave')">احفظ المفتاح</button></div>`}</div>`;}
function rep(){const ds=S.decisionLog||[];const delta=(v,u)=>v?`${v>0?'+':'−'}${fmt(Math.abs(v))} ${u}`:'';return `<section class=card data-decisions><h3>القرارات ونتائجها</h3>${ds.slice(0,30).map(d=>`<details data-fold="decision-${d.id}"><summary><b>أسبوع ${d.week}: ${esc(d.title)}</b>${d.pending?` <small class=warn>متابعة ${d.pending}</small>`:''}</summary><p>اختيارك: ${esc(d.choice)}</p><p>${esc(d.result)}</p><small class=mut>${[delta(d.cash,'ج.م.'),delta(d.rep,'سمعة'),delta(d.morale,'معنويات')].filter(Boolean).join(' · ')||'مافيش أثر فوري مسجّل على الكاش أو السمعة أو المعنويات.'}</small>${d.outcomes.map(x=>`<div class=line><small>أسبوع ${x.week}</small><span>${esc(x.text)}</span></div>`).join('')}</details>`).join('')||'<p class=mut>القرارات الجديدة بتظهر هنا بعد الاختيار؛ سجل اللعب القديم تحت.</p>'}</section><div class=card><h3>سجل اللعب</h3>${S.log.slice(0,25).map(l=>`<p>• ${esc(l)}</p>`).join('')||'<p class=mut>لسه</p>'}</div><button class=big onclick="A('restart')">ابدأ شركة جديدة</button>`;}
function res(){const R=E.resOf(S);return `<div class=card><h3>🔬 البحث والتطوير</h3><div class=line><span>نقاط البحث المتاحة</span><b>${R.pts}</b></div><p class=mut>بتكسب نقاط بحث مع كل تسليم مشروع (على قد حجمه) ومع كل ترقية لمستوى الشركة. اصرفها على تحسينات دائمة لشركتك.</p></div>`+Object.entries(E.RES_B).map(([id,B])=>{const lvl=E.resLvl(S,id);const cost=lvl<E.RES_MAX?E.RES_COST[lvl]:null;
 return `<div class=card><div class=line><span>${B.icon} <b>${B.name}</b></span><b style="color:#f59e0b">${'●'.repeat(lvl)}${'○'.repeat(E.RES_MAX-lvl)}</b></div><p class=mut>${B.desc}</p>${cost?`<button class=big onclick="A('res','${id}')" ${R.pts<cost?'disabled':''}>بحث مستوى ${lvl+1} — ${cost} نقاط</button>`:'<p class=ok>اكتمل البحث ✅</p>'}</div>`;}).join('');}
function upgradeRead(x){if(!x)return '';const q=v=>Number(v.toFixed(2));return `<div class=upgrade-read><div class=line><span>${x.kind==='train'?'مهارة الموظف %':'المستوى'}</span><b><bdi>${x.level} → ${x.next}</bdi></b></div>${x.stats.map(m=>`<div class=line><span>${esc(m.name)}</span><b><bdi>${q(m.before)} → ${q(m.after)}${m.unit}</bdi></b></div>`).join('')}
 <div class=line><span>التكلفة · وقت التنفيذ</span><b>${x.points?x.points+' نقاط بحث':fmt(x.cost)+' ج.م'} · ${x.weeks?x.weeks+' أسبوع'+(x.wait?' بعد '+x.wait+' انتظار':''):'فوري'}</b></div>
 <div class=line><span>تغير طاقة الإنتاج النظرية</span><b>${x.productivity==null?'لا قاعدة قياس':q(x.productivity)+'%'}</b></div>
 <div class=line><span>فرق التكلفة الثابتة أسبوعياً</span><b>${fmt(x.fixed)} ج.م</b></div><div class=line><span>وفر المشتريات حسب احتياج التشغيل الحالي</span><b>${fmt(x.materials)} ج.م</b></div>
 <div class=line><span>صافي وفر مقدّر: أسبوع / شهر</span><b><bdi>${fmt(x.weekly)} / ${fmt(x.monthly)}</bdi> ج.م</b></div><div class=line><span>استرداد بعد التشغيل</span><b>${x.payback==null?'غير مثبت بالبيانات الحالية':x.payback+' أسبوع'}</b></div>
 <p class=mut>${esc(x.benefit)}${x.blocked?' · '+esc(x.blocked):''}</p></div>`;}
function upgradeCompare(){const opts=E.upgradeOptions(S),distinct=new Set();return `<section class=card data-upgrade-compare><h3>قارن ترقيتين قبل الشراء</h3><p class=mut>الفرق على نفس حجم الشغل واحتياجاته الحالية، مش إيراد متوقع من عقود أو زبائن جدد. الشهر 4.33 أسابيع. العرض لا يخصم فلوس أو نقاط.</p>${[0,1].map(i=>{const x=opts.find(o=>o.kind+':'+o.id===compareUpgrade[i]&&!distinct.has(compareUpgrade[i]))||opts.find(o=>!distinct.has(o.kind+':'+o.id));if(!x)return '';distinct.add(x.kind+':'+x.id);return `<label>الاختيار ${i+1}<select data-upgrade="${i}" onchange="A('upgradePick',${i},this.value)">${opts.map(o=>`<option value="${o.kind}:${o.id}" ${o.id===x.id&&o.kind===x.kind?'selected':''}>${esc(o.name)}</option>`).join('')}</select></label>${upgradeRead(x)}`;}).join('')||'<p class=mut>مفيش ترقيات إضافية.</p>'}</section>`;}
function hq(){const H=E.HQ_B;const lvl=E.hqLvl(S,'office');const tier=Math.min(6,Math.max(1,Math.ceil(Math.max(1,lvl)/5)));const HQIMG=[hq_1,hq_2,hq_3,hq_4,hq_5,hq_6];
 const active=E.hqActive(S),q=E.hqQueued(S),cap=E.hqUpgradeLimit(S),unlock=lvl<5?5:lvl<10?10:null;
 const brandCard=`<div class=card style="text-align:center"><h3>هوية الشركة</h3>${(S.logo||S.emblem)?`<img src="${S.logo||S.emblem}" style="width:min(78vw,320px);background:#fff;border-radius:14px;padding:10px;box-sizing:border-box" alt="لوجو ${esc(S.name)}">`:'<p class=mut>ضيف لوجو شركتك من أرشيف الشركة تحت — بيظهر هنا وعلى كل مستنداتك.</p>'}</div>`;
 return brandCard+`<div class=card style="text-align:center"><h3>مقر الشركة</h3><img src="${HQIMG[tier-1]}" style="width:min(78vw,300px);border-radius:14px;background:#1a2436">
 <p class=mut>${lvl===0?'مكتب مستأجر بسيط — رقّي مباني المقر عشان تفتح مزايا أقوى، والمقر نفسه بيكبر مع مستوى المكتب الإداري':'المكتب الإداري مستوى '+lvl+' من '+E.HQ_MAX}</p>
 <section class=card data-hq-jobs><h3>ترقيات المقر</h3><p><b>الترقيات الشغّالة: <bdi>${active.length} / ${cap}</bdi></b></p><p class=mut>${unlock?'المكتب الإداري مستوى '+unlock+' يفتح '+(cap===1?'ترقيتين متزامنتين.':'٣ ترقيات متزامنة.'):'وصلت لأقصى عدد من الترقيات المتزامنة.'}</p>
 ${active.map(j=>`<div class="card ev" data-hq-job="${j.id}" style="margin:8px 0"><h4>${H[j.id].name} ← مستوى ${j.target}</h4><p>بتخلص في الأسبوع ${j.due}</p>${j.due>S.week?`<button onclick="A('hqSpeed','${j.id}')">تسريع (${fmt(E.hqSpeedCost(S,j.id))} ج.م)</button>`:'<p class=ok>جاهزة للإكمال مع تقديم الأسبوع</p>'}</div>`).join('')||'<p class=mut>مفيش ترقية شغّالة حالياً.</p>'}
 ${q.map(j=>`<p class=mut data-hq-queue>في الانتظار (مدفوعة): ${H[j.id].name} ← مستوى ${j.target}</p>`).join('')||'<p class=mut>ممكن تحجز ترقية واحدة لو كل الأماكن مشغولة.</p>'}</section></div>
 <div class=card><h3>المباني</h3>${Object.entries(H).map(([id,B])=>{const l=E.hqLvl(S,id);const maxed=l>=E.HQ_MAX;const busy=active.some(j=>j.id===id);const queued=q.some(x=>x.id===id);
 return `<div class=line><span>${B.icon} ${B.name} <small>مستوى ${l}</small><br><small class=mut>${B.desc}</small></span>${maxed?'<b class=ok>ماكس ✔</b>':busy?'<b>🚧 بيترقّى</b>':queued?'<b class=mut>في الانتظار</b>':`<button onclick="A('hqUp','${id}')">${fmt(E.hqCost(S,id))} · ${E.hqWeeks(S,id)} أسبوع</button>`}</div>`;}).join('')}</div>
 <div class=card><h3>أثر المقر الحالي</h3><p class=mut>طاقة التنفيذ ×${E.yardMul(S).toFixed(2)} · خصم الخامات ${Math.round(E.buyDisc(S,'sand')*100)}% (خرسانة/حديد ${Math.round(E.buyDisc(S,'conc')*100)}%) · الأجور ×${E.wageMul(S).toFixed(2)} · الصيانة ×${E.upkeepMul(S).toFixed(2)} · أقصى مشاريع متزامنة ${E.maxProjects(S)}</p></div>`+upgradeCompare()+archiveCard();}
function dash(){const FS=E.finSummary(S),L=E.liquidity(S),CF=E.ledgerSummary(S,12).rows,FC=E.forecast(S,4),PP=E.projectPL(S).filter(x=>x.active);
 const last=CF.length?CF[CF.length-1]:null;const runTxt=L.runway>90?'∞':L.runway.toFixed(1);for(const r of CF)if(typeof r.cash!=='number')r.cash=0;
 const kpis=[[FS.cash,'الكاش',S.cash<0?'neg':''],[runTxt+' أسبوع','تغطية الكاش (رنواي)',L.low?'neg':''],[fmt(last?last.net:0),'صافي آخر أسبوع',last&&last.net<0?'neg':'ok'],[Math.round(S.rep),'السمعة','']];
 // cash/net chart: weekly net bars + cash line, pure SVG
 let chart='<p class=mut>التدفق النقدي محتاج حركة مسجّلة عشان يظهر.</p>';
 if(CF.length>1){const W=340,H=120,PAD=6;const n=CF.length;
  const mxN=Math.max(1,...CF.map(r=>Math.abs(r.net)));const mnC=Math.min(...CF.map(r=>r.cash)),mxC=Math.max(...CF.map(r=>r.cash));const rngC=Math.max(1,mxC-mnC);
  const bw=(W-2*PAD)/n;const zeroY=H/2;
  const bars=CF.map((r,i)=>{const x=PAD+i*bw;const h=Math.min(H/2-4,Math.abs(r.net)/mxN*(H/2-4));const y=r.net>=0?zeroY-h:zeroY;
   return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw*0.7).toFixed(1)}" height="${Math.max(1,h).toFixed(1)}" rx="1.5" fill="${r.net>=0?'#22c55e':'#ef4444'}"/>`;}).join('');
  const pts=CF.map((r,i)=>`${(PAD+i*bw+bw*0.35).toFixed(1)},${(H-4-(r.cash-mnC)/rngC*(H-12)).toFixed(1)}`).join(' ');
  chart=`<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;background:#0d1626;border-radius:10px"><line x1="${PAD}" y1="${zeroY}" x2="${W-PAD}" y2="${zeroY}" stroke="#334155" stroke-width="0.6"/>${bars}<polyline points="${pts}" fill="none" stroke="#f59e0b" stroke-width="1.6"/></svg>
  <small class=mut>أعمدة: صافي حركة النقد (أخضر داخل أكثر / أحمر خارج أكثر) · الخط البرتقالي: مستوى الكاش — آخر ${n} أسبوع.</small>`;}
 // money outlook next 4 weeks
 const fRows=FC.rows.map(r=>`<div class=line><span>أسبوع ${r.week}</span><b class="${r.cash<0?'neg':''}">${fmt(Math.round(r.cash))}</b></div>`).join('');
 const minNote=FC.minCash<S.cash*0.5&&FC.minCash<S.cash?`<p class=warn>⚠️ أقل نقطة كاش متوقعة: ${fmt(Math.round(FC.minCash))} أسبوع ${FC.minWeek} — خطط للفجوة بدري.</p>`:'';
 // project health
 const proj=PP.length?PP.map(p=>{const pct=p.price>0?Math.min(100,Math.round(p.paid/p.price*100)):0;const mcol=p.margin<0?'neg':'ok';
  return `<div class=line><span>${esc(p.name)} <small>${esc(p.client)}</small><br><small class=mut>محصّل ${pct}% من العقد${p.pen?' · غرامات '+fmt(p.pen):''}</small></span><span style="text-align:left"><b class="${mcol}">${fmt(p.margin)}</b><br><small class=mut>هامش حتى الآن</small></span></div>`;}).join(''):'<p class=mut>مفيش مشاريع شغالة — قدّم على عقود من تاب العقود.</p>';
 return `<div class=card><h3>📊 مؤشرات الشركة</h3><div class=row style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px">${kpis.map(([v,l,c])=>`<div class=sum style="text-align:center;margin:0"><div class="${c||''}" style="font-size:18px;font-weight:700;direction:ltr">${typeof v==='number'?fmt(v):v}</div><small>${l}</small></div>`).join('')}</div></div>
 <div class=card><h3>📈 الكاش والأداء الأسبوعي</h3>${chart}</div>
 <div class=card><h3>🏗️ صحة المشاريع الشغالة</h3>${proj}</div>
 <div class=card><h3>💸 توقع الكاش ٤ أسابيع جايين</h3>${minNote}${fRows||'<p class=mut>لا بيانات.</p>'}<small class=mut>يشمل المستخلصات المتوقعة والفواتير والأجور والقرض. التفاصيل الكاملة في «المالية» ← «الحسابات».</small></div>`;}
const AREAS=[
 ['home','مركز القيادة','القيادة','site',['home','week']],
 ['hq','الشركة والمقر','الشركة','hq',['hq','res']],
 ['work','المشاريع والتشغيل','المشاريع','contract',['work','offers']],
 ['market','الموارد والموظفون','الموارد','people',['market','staff']],
 ['fin','المالية والأعمال','المالية','cash',['fin','accounts','rep']]
];
const PANEL_AREA=Object.fromEntries(AREAS.flatMap(x=>x[4].map(k=>[k,x[0]])));
const ICON={contract:'M6 3h9l4 4v14H6z M9 11h7 M9 15h7',basket:'M3 10h18l-2 10H5z M7 10l3-6 M17 10l-3-6 M9 14v3 M15 14v3',site:'M3 21h18 M5 21V9l7-5 7 5v12 M9 21v-7h6v7',people:'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',cash:'M3 6h18v12H3z M3 10h18 M7 15h4',hq:'M5 21V4h14v17 M2 21h20 M9 8h2 M14 8h1 M9 12h2 M14 12h1 M10 21v-5h4v5',lab:'M9 3h6 M10 3v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3 M8 15h8',log:'M6 4h14v16H6a2 2 0 0 1 0-4h14 M6 4a2 2 0 0 0-2 2v12 M8 8h8 M8 12h8',save:'M4 4h14l2 2v14H4z M8 4v5h8V4 M8 20v-6h8v6'};
const icon=k=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
const PANELS={offers,market,work,staff,fin,accounts,hq,res,rep,week:weekPanel};
const DRAWERS={campaign:campaignPanel,assistant:assistantPanel,event:eventPanel,save:savePanel,new:()=>wizard(true),materialCheck:materialCheckPanel};
const PANEL_TITLES={campaign:'تحدّي المقاول العام',home:'نظرة عامة',week:'ملخص الأسبوع',hq:'المقر والترقيات',res:'الأبحاث',work:'الموقع',offers:'العقود والمنافسون',market:'السوق والتوريد',staff:'الطاقم',fin:'الحسابات',accounts:'كشف المشاريع',assistant:'مساعد الموقع',rep:'سجل الأعمال',event:'قرار الأسبوع',materialCheck:'في خامات ناقصة',save:'الحفظ والإعدادات',new:'بدء شركة جديدة'};
const WS_STYLE=`<style>
.campaign-option{padding:9px;margin:8px 0;background:#17273b;border:1px solid #456486;border-radius:9px}.campaign-option p{margin:4px 0}.campaign-option small{display:block;margin:4px 0}.campaign-option button{width:100%;margin-top:5px}
.assist-entry{margin:0 0 8px}.assist-entry button{width:100%;background:#216052;color:#f3fffa;font-weight:700;display:flex;align-items:center;justify-content:center;gap:7px}
.assist-intro{display:flex;gap:10px;align-items:center;margin:0 0 12px}.assist-intro img{width:46px;height:46px;object-fit:cover;object-position:top;border-radius:12px;background:#27445a}.assist-intro small{display:block}
.assist-chat{max-height:min(36dvh,285px);overflow:auto;display:grid;gap:7px;padding:4px 0 8px;line-height:1.48;font-size:14px;overflow-wrap:anywhere}.assist-chat ul{padding-inline-start:18px;margin:6px 0 0}.assist-chat li+li{margin-top:5px}.assist-user,.assist-reply{border-radius:10px;padding:8px 10px}.assist-user{justify-self:end;background:#294563}.assist-reply{background:#13372f}.assist-form{display:flex;gap:6px;margin-top:8px}.assist-form input{min-width:0}.assist-form button{background:#247460}.assist-review{border:1px solid #e2b765;border-radius:10px;padding:9px;background:#26353d}.assist-review p{margin:4px 0}.assist-review button:first-child{background:#e2b765;color:#171c24}.assist-consent{display:flex;align-items:start;gap:8px;margin:12px 0}.assist-consent input{width:20px;min-width:20px;flex:0}.assist-settings{padding-top:8px}.assist-settings small{display:block}.assist-settings button{margin-top:5px}
#account-picker{width:100%;min-height:44px;background:#102238;color:#fff;border:1px solid #486480;padding:6px;border-radius:9px;font:inherit}.acct-title{margin:12px 0}.acct-title h3{margin:0 0 2px}.acct-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:10px 0}.acct-grid div{background:#102238;border-radius:10px;padding:8px;display:flex;flex-direction:column;justify-content:space-between}.acct-grid b{font-size:16px;margin-top:7px}.acct-decision{border-top:1px solid #3e5267;padding:9px 0}.acct-decision>b{display:block}.acct-decision p{margin:3px 0}.acct-tip{background:#13263c;border-radius:7px;padding:6px}.acct-tip b{color:#f5ca79}.acct-decision small{display:block;margin-bottom:4px}[data-project-account] summary{padding:10px 0;cursor:pointer}
#print-sheet{display:none}
@media print{body>*{display:none!important}#print-sheet{display:block!important}dialog{display:none!important}}
#doc-view,#sign-ref{width:min(calc(100% - 24px),430px);margin:auto;padding:14px}
.paper{background:#fff;color:#132033;border-radius:6px;overflow:hidden;font-size:12px;box-shadow:0 2px 14px #0006;padding:0}
.paper-brandbar{height:5px;background:linear-gradient(90deg,#22303a,#0e8f8f)}
.paper-lh{display:flex;align-items:center;gap:10px;padding:8px 12px 6px}
.paper-lh img{height:42px;max-width:120px;object-fit:contain}
.paper-lh .co{margin-inline-start:auto;text-align:left}
.paper-lh .co b{font-size:16px;color:#22303a;display:block}
.paper-lh .co small{font-size:9.5px;color:#56708c;line-height:1.6}
.paper-title{display:flex;align-items:center;justify-content:space-between;gap:6px;background:#f0f6f6;border-top:1.5px solid #22303a;border-bottom:1.5px solid #22303a;padding:5px 12px}
.paper-title>b{font-size:15px;color:#22303a}
.paper-title span{font-size:10.5px;color:#56708c}
.paper-supp{padding:4px 12px;font-size:11px;color:#56708c;border-bottom:1px solid #dbe3ee}
.paper-tbl{width:100%;border-collapse:collapse;font-size:11px;margin-top:4px}
.paper-tbl th{background:#22303a;color:#fff;padding:4px 3px;border:1px solid #22303a;font-weight:700}
.paper-tbl td{padding:4px 3px;border:1px solid #c9d4e2;text-align:center}
.paper-tbl td.desc{text-align:right}
.paper-tbl tr.fee td{background:#f6f9f9;color:#56708c;text-align:left;padding:4px 6px}
.paper-tbl tr.fee td:last-child{color:#132033;text-align:center;padding:4px 3px}
.paper-tbl tr.total td{background:#eaf3f3;font-weight:700;text-align:left;padding:5px 6px}
.paper-tbl tr.total td:last-child{text-align:center;padding:5px 3px}
.paper-terms{display:flex;gap:8px;padding:8px 12px;font-size:11px}
.paper-terms>div{flex:1;border:1px solid #c9d4e2;border-radius:5px;padding:5px 7px;line-height:1.9}
.paper-terms b{color:#22303a}
.paper-note{padding:0 12px 6px;font-size:10.5px;color:#56708c;line-height:1.7}
.paper-sig{display:flex;gap:10px;padding:8px 12px 10px;border-top:1px solid #dbe3ee}
.paper-sig>div{flex:1;text-align:center;font-size:10.5px;color:#56708c}
.paper-sig .who{flex:1.3}
.paper-sig .officer span{display:inline-block;margin-top:14px;border-top:1px dotted #8a99ad;padding-top:2px}
#sigpad,#refsigpad{background:#fbfcfe;border:1.5px dashed #8a99ad;border-radius:6px;touch-action:none;width:100%;height:92px}
.paper-signimg{width:100%;height:92px;background:#fbfcfe;border:1px solid #dbe3ee;border-radius:6px;object-fit:contain}
.paper-foot{display:block;background:#f6f9f9;border-top:2px solid #c9a227;padding:5px 12px;font-size:9.5px;color:#8a99ad;text-align:center;margin-top:0}
.chk{display:inline-block;width:11px;height:11px;border:1.4px solid #22303a;border-radius:2.5px;text-align:center;line-height:10px;font-size:9px;color:#0e8f8f;vertical-align:-1px;margin-inline-end:3px}
#doc-approve:disabled{opacity:.5}
.play{--gold:#f7c366;--pale:#b5c4d7;display:grid;gap:10px;color:#f1f5fa}.play small{color:var(--pale)}
.play-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.play-brand{min-width:0;overflow-wrap:anywhere}.play-brand b{font-size:20px;line-height:1.18;display:block}.play-brand small{font-size:12px}.play-head>div:last-child{display:flex;gap:4px;flex:none}.play-head button{font-size:12px;padding:5px 9px;background:#1f334a;display:flex;align-items:center;gap:4px}.play-head button.new-company{border:1px solid #746446;color:#f7d59b}.play-head button svg{width:18px}
.play-stats{display:grid;grid-template-columns:1.3fr 1fr .8fr;gap:6px}.play-stats>div{min-width:0;background:#1a2a3e;border:1px solid #30445c;border-radius:12px;padding:5px 9px}.play-stats b{display:block;direction:ltr;text-align:right;line-height:1.15;font-size:16px;overflow-wrap:anywhere}.play-stats small{font-size:11px}
.play-scene{position:relative;overflow:hidden;isolation:isolate;border:1px solid #526884;border-radius:16px;background:#bed8ec}.play-scene canvas{height:clamp(132px,28dvh,300px);border-radius:0}.play-scene canvas[hidden]{display:none}.scene-fallback{min-height:150px;color:#172436;padding:52px 12px 30px}.play-caption{position:absolute;inset:0 0 auto;background:linear-gradient(#102539e8,transparent);padding:8px 12px 19px;pointer-events:none}.play-caption b{display:block}.play-caption small{color:#e8edf4}.play-hint{position:absolute;inset:auto 8px 8px auto;padding:4px 8px;background:#102539d9;border-radius:6px;font-size:11px;pointer-events:none}.play-progress{height:4px;background:#30445c}.play-progress i{display:block;height:100%;background:#52c58a}.play-projects{display:flex;gap:5px;overflow:auto;margin:0}.play-projects button{white-space:nowrap;border:1px solid #425c74}
.weekly{background:#16263b;border:1px solid #30445c;padding:8px;border-radius:14px}.weekly header{display:flex;justify-content:space-between;gap:5px;margin:0 0 6px;font-size:14px}.weekly header small{font-size:11px}.weekly-actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}.weekly-actions button{min-height:49px;padding:6px;font-size:15px;font-weight:700;background:#30455e}.weekly-actions .advance{color:#1a2330;background:var(--gold)}.weekly-actions button:disabled{opacity:.52}button.lock{opacity:.55;border:1px dashed #7c8aa0}
.dcard-list{display:grid;gap:6px;margin:8px 0}.dcard{background:#1e2e44;border:1px solid #48627f;border-radius:12px;padding:8px 10px}.dcard.warn{border-color:#a07a3a}.dcard.bad{border-color:#985b4e}.dcard-main b{display:block;font-size:14px;line-height:1.4}.dcard-main small{color:#bccbdf;font-size:12px;line-height:1.5;display:block;margin-top:2px}.dcard-actions{display:flex;gap:6px;margin-top:7px;flex-wrap:wrap}.dcard-actions button{font-size:13px;padding:6px 12px;min-height:40px}.dcard-actions .dcard-more{background:#1a2a3e}.dcard-confirm p{margin:6px 0;font-size:13px;color:#e8edf4}button.back{background:#30455e;color:#eaf1fa}
.material-box{border:1px solid #42566b;border-radius:9px;padding:7px 9px;margin:7px 0;background:#112034}.material-alert{border-color:#985b4e}.material-title,.material-row>div{display:flex;align-items:baseline;justify-content:space-between;gap:6px}.material-title{font-size:14px}.material-title strong,.material-row strong{font-size:12px}.material-list{display:grid;gap:2px;margin:4px 0}.material-row{border-top:1px solid #3a4b61;padding:4px 0;font-size:13px}.material-row small{color:#bccbdf}.material-row>div strong{white-space:nowrap}.play-dialog .weekly-actions .advance{background:#f7c366}.play-dialog .card p{margin-top:0}
.upgrade-read{background:#18283e;border-radius:10px;padding:6px 9px;margin-bottom:12px}.upgrade-read b{text-align:left}.area-content select{font:inherit;width:100%;min-height:44px;margin:4px 0;background:#263c57;color:#edf3fa;border:1px solid #527294;border-radius:8px;padding:6px}.fin-graph{display:grid;gap:4px;padding:7px 0;border-bottom:1px solid #334155}.fin-track{height:7px;border-radius:7px;background:#111b2b;overflow:hidden}.fin-track i{height:100%;display:block}
.area-nav{position:fixed;z-index:7;bottom:0;left:50%;transform:translateX(-50%);width:min(100%,560px);display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;padding:5px 5px calc(5px + env(safe-area-inset-bottom));background:#0c1828;border-top:1px solid #46607b}
.area-nav button{min-width:0;min-height:52px;padding:3px 1px;display:grid;place-content:center;justify-items:center;gap:3px;background:#192b42;border:1px solid #304962;border-radius:10px;font-size:12px;color:#dce8f6;white-space:nowrap}.area-nav button.on,.area-tabs button.on{background:#f7c366;border-color:#ffd991;color:#172434;font-weight:800}.area-nav svg{width:19px;height:19px}.area-tabs{display:grid;grid-template-columns:1fr 1fr;gap:5px}.area-tabs button{background:#243a55;font-size:13px;padding:6px}.area-heading{display:flex;justify-content:space-between;align-items:center;gap:6px}.area-heading h2{font-size:18px;margin:0}.area-heading small{font-size:12px}.area-content{display:flow-root;min-width:0}.play{padding-bottom:calc(55px + env(safe-area-inset-bottom))}.play #toast{bottom:70px}.play-tools{display:flex;gap:5px;flex-wrap:wrap}.play-tools button{font-size:12px;background:#1a2a3e;padding:6px 10px}
body:has(.area-nav) #toast{bottom:calc(68px + env(safe-area-inset-bottom));}
.save-warning{border:1px solid #e9b45a;border-radius:9px;padding:8px;margin:8px 0;background:#48331d;color:#fff0d0}.save-warning p{margin:0 0 6px;font-size:14px}.save-warning button{margin-inline-end:4px}.save-warning[hidden]{display:none}.play-dialog{background:#142338;color:#eaf1fa;width:min(calc(100% - 16px),540px);max-height:72dvh;padding:0;border:1px solid #48627f;border-radius:18px 18px 10px 10px;margin:auto auto max(8px,env(safe-area-inset-bottom));box-shadow:0 -16px 50px #040b19a0;overflow:hidden}.play-dialog::backdrop{background:#06112287}.play-dialog header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 12px;background:#20354e}.play-dialog header h2{font-size:18px;margin:0}.play-dialog header button{font-size:13px}.play-body{overflow:auto;overscroll-behavior:contain;max-height:calc(72dvh - 58px);padding:2px 8px 10px}#dialog-status:not(:empty){background:#f7c366;color:#132032;border-radius:9px;padding:8px;margin-top:6px}.play-body .card{background:#1e2e44}.play :focus-visible,.play-dialog :focus-visible{outline:2px solid #f7c366;outline-offset:1px}

.market-row,#market-review{--mat:#90c8ff;color:#edf4ff;background:#25354a;background:color-mix(in srgb,var(--mat) 16%,#172438);border:1px solid var(--mat);border-inline-start-width:5px;border-radius:13px;padding:10px;min-width:0}
.market-row{margin:9px 0 0;display:grid;gap:5px}.market-head,.market-meta{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 10px}.market-head h4{display:flex;align-items:center;gap:6px;margin:0;color:var(--mat);font-size:17px}.market-head img{width:28px;height:28px;border-radius:7px}.market-head div{font-size:14px;font-weight:700}.market-row small{color:#d5e1ef}.market-meta{font-size:12px}.market-notes,.market-low{font-size:12px}.market-notes a{color:var(--mat)!important}.market-low{color:#ffe4a0!important}
.market-controls{display:grid;grid-template-columns:auto minmax(56px,1fr);align-items:center;gap:6px;border-top:1px solid #d5e1ef40;padding-top:6px}.market-controls label{color:var(--mat);margin:0;font-size:14px;font-weight:700}.market-controls input{min-width:0;min-height:44px;padding:4px 8px;font-weight:700;text-align:center}.market-controls input,.market-row button{background:#344459;background:color-mix(in srgb,var(--mat) 24%,#18253a);border:1px solid var(--mat);color:#fff}.market-buttons{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-column:1/-1;gap:6px}.market-buttons button{padding:4px 2px;font-size:14px;font-weight:700}.market-buttons bdi{display:inline-block}.market-row .market-main,#market-review .market-main{background:var(--mat);color:#101d2e;border:1px solid var(--mat);font-weight:800}
#market-review{width:min(calc(100% - 24px),400px);max-height:calc(100dvh - 24px);overscroll-behavior:contain;margin:auto;box-shadow:0 12px 50px #040a18a0;padding:16px}#market-review::backdrop{background:#080e1ecc}#market-review h2{color:var(--mat);font-size:23px;margin:2px 0 9px}.market-kicker{font-size:13px;color:#d5e1ef}.market-summary>div{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-top:1px solid #d5e1ef40;font-size:14px}.market-review-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}#market-review :focus-visible{outline:2px solid white;outline-offset:2px}
</style>`;
function popup(){if(!Object.hasOwn(DRAWERS,drawer))return '';
 const status='<div id=dialog-status role=status></div>';
 return `<dialog class=play-dialog data-panel="${drawer}" aria-labelledby=play-panel-title><header><h2 id=play-panel-title>${PANEL_TITLES[drawer]}</h2><button onclick="A('closeDrawer')" aria-label="اقفل النافذة" autofocus>إغلاق ×</button></header><div class=play-body>${status}${DRAWERS[drawer]()}</div></dialog>`;}
function showPopup(root){const d=root.querySelector('.play-dialog');if(!d)return;d.addEventListener('cancel',ev=>{ev.preventDefault();actions.closeDrawer();});d.addEventListener('click',ev=>{if(ev.target!==d)return;const r=d.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)actions.closeDrawer();});d.showModal();}
const materialNumber=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const planQty=(q,up=false)=>materialNumber.format(up?Math.ceil((q-1e-9)*100)/100:q);
function materialRows(plan){return plan.map(x=>{
 const {label,unit}=PRICES.items[x.id]; const shortage=x.missing>1e-7;
 return `<div class=material-row><b>${esc(label)} <small>(${esc(unit)})</small></b><div><small>مطلوب: <bdi>${planQty(x.need,true)}</bdi> · بالمخزن: <bdi>${planQty(x.have)}</bdi></small><strong class="${shortage?'neg':'ok'}">${shortage?`ناقص <bdi>${planQty(x.missing,true)}</bdi>`:'متوفر'}</strong></div>${shortage&&x.due>0?`<small>توريد متوقّع الأسبوع ده: <bdi>${planQty(x.due)}</bdi></small>`:''}</div>`;
 }).join('');}
function materialCheckPanel(){const rows=E.weekMaterialPlan(S).filter(x=>x.missing>1e-7);
 return `<div class=card><p>المخزون الحالي مش مكفّي. لو كمّلت، ممكن الشغل يتأخر والأجور هتتحسب.</p><div class=material-list>${materialRows(rows)}</div><div class=weekly-actions><button class=advance onclick="A('tab','market')">افتح السوق</button><button onclick="A('advanceConfirmed')">عدّي رغم النقص</button></div></div>`;}
function decisionStrip(){
 if(S.sector!=='contracting')return '';
 const cards=E.decisionCards(S);if(!cards.length)return '';
 return `<section class=dcard-list aria-label="محتاج قرارك">${cards.map(c=>`<div class="dcard ${c.tone}">
  <div class=dcard-main><b>${c.mat&&MAT_IC[c.mat]?`<img src="${MAT_IC[c.mat]}" style="width:22px;height:22px;border-radius:6px;background:#1a2436;vertical-align:middle;margin-left:5px">`:''}${esc(c.title)}</b><small>${esc(c.line)}</small></div>
  ${cardConfirm===c.k&&c.act?`<div class=dcard-confirm><p>${esc(c.act.confirm)}</p><div class=row><button class=big onclick="A('cardGo','${c.k}')">أوافق</button><button class="big back" onclick="A('cardCancel')">رجوع</button></div></div>`
   :`<div class=dcard-actions>${c.act?`<button onclick="A('cardAsk','${c.k}')">${esc(c.act.label)}${c.act.kind==='buy'||c.act.kind==='buyNow'?' ✍️':''}</button>`:''}${c.alt?c.alt.kind==='wait'?`<button class=dcard-more onclick="A('cardWait')">${esc(c.alt.label)}</button>`:`<button class=dcard-more onclick="A('tab','${c.alt.tab}')">${esc(c.alt.label)}</button>`:''}</div>`}
 </div>`).join('')}</section>`;}
function wdCard(){const W=E.withdrawalRisk(S);if(!W)return '';
 const when=W.weeksLeft<=1?'<b class=neg>لو الأسبوع ده قفل بالسالب، العميل هيسحب المشروع.</b>':'<b>لو الأسبوع ده واللي بعده قفلوا بالسالب، العميل هيسحب المشروع.</b>';
 return `<div class="card ev" data-withdrawal-risk style="border-color:#f87171"><h3>⚠️ إنذار سحب مشروع</h3><p>مشروع <b>${esc(W.name)}</b> (${esc(W.client)}) معرّض للسحب بسبب التعثر المالي. ${when}</p><small>الشغل الباقي ${fmt(W.remaining)} · غرامة السحب ≈ ${fmt(W.penalty)} (10%) · المديونية القائمة ${fmt(W.debt)}</small><p class=mut>لحق الموقف قبل ما تدوس «قدّم أسبوع»: دبّر كاش يغطي الأسبوع ده — تمويل طارئ أو خصم مستخلص، بيوصلك فورًا من «الحسابات».</p><button class=big onclick="A('tab','fin')">افتح الحلول التمويلية</button></div>`;}
function materialOverview(plan){if(!plan.length)return '';
 const short=plan.some(x=>x.missing>1e-7);
 return `<section class="material-box${short?' material-alert':''}" aria-label="خامات الأسبوع" data-week-materials><div class=material-title><b>خامات الأسبوع</b><strong class="${short?'neg':'ok'}">${short?'⚠️ في عجز بالمخزن':'المخزون كفاية'}</strong></div><small>تقدير للشغل المقرر في كل المواقع</small><div class=material-list>${materialRows(plan)}</div></section>`;}
function playScreen(){const p=S.projects.find(x=>x.id===sel)||S.projects[0], rest=S.sector==='restaurants',t=p&&E.typeOf(S,p.type), pct=p?Math.round(100*E.stageProgress(S,p)):0;
 const sceneTitle=rest?(t?t.name:'صالة المطعم'):(t?t.name:'موقع الشركة'), sceneNote=p?(t.stages[p.stage]?.[0]||'تم التنفيذ')+' · '+pct+'%':rest?'الطاولات والمطبخ والكاشير':'مفيش مشروع حالي، افتح العقود عشان تبدأ';
 const ready=p&&!rest?E.elements(S,p).find(e=>e.state==='ready'):null;
 const materialPlan=tab==='home'?E.weekMaterialPlan(S):[];
 const short=materialPlan.some(x=>x.missing>1e-7);
 const action=S.event?['event','راجع الحدث']:ready?['work',ready.kind==='handover'?'اطلب الاستلام':'راجع الصب']:short?['market','افتح السوق']:!p&&!rest?['offers','افتح العقود']:['week','ملخص الأسبوع'];
 const weeklyAction=ready&&!S.event?`A('chooseel','${ready.key}')`:`A('tab','${action[0]}')`;
 const group=AREAS.find(x=>x[0]===PANEL_AREA[tab])||AREAS[0];
 const areaTitle=(k)=>rest&&k==='work'?'المطعم':PANEL_TITLES[k];
 const menu=`<nav class=area-nav aria-label="أقسام اللعبة">${AREAS.map(([id,title,short,ic])=>`<button type=button data-area="${id}" class="${id===group[0]?'on':''}" ${id===group[0]?'aria-current="page"':''} onclick="A('tab','${id}')" aria-label="${title}">${icon(ic)}${short}</button>`).join('')}</nav>`;
 const sub=`<div class=area-heading><h2>${group[1]}</h2>${S.event&&tab!=='home'?`<button class=chip onclick="A('tab','event')">قرار مطلوب</button>`:''}</div><nav class=area-tabs aria-label="أقسام ${group[1]}">${group[4].map(k=>`<button type=button data-view="${k}" class="${tab===k?'on':''}" ${tab===k?'aria-current="page"':''} onclick="A('tab','${k}')">${areaTitle(k)}</button>`).join('')}</nav>`;
 return WS_STYLE+`<main class=play>${saveWarning()}<header class=play-head><div class=play-brand><b>${esc(S.name)}</b><small>${esc(SECTORS[S.sector].levelNames[E.level(S)])}</small></div><div><button class=new-company aria-haspopup="dialog" onclick="A('restart')">+ بدء شركة جديدة</button><button onclick="A('tab','save')" aria-label="الحفظ والإعدادات" aria-haspopup="dialog">${icon('save')}</button></div></header>
 <section class=play-stats aria-label="حالة الشركة"><div><small>الكاش (ج.م)</small><b class="${S.cash<0?'neg':''}">${fmt(S.cash)}</b></div><div><small>مصروف أسبوعي</small><b>${fmt(E.wageWeek(S))}</b></div><div><small>السمعة</small><b>${Math.round(S.rep)}</b></div></section>
 ${sub}${tab==='home'?`<div class=assist-entry><button class=chip aria-haspopup="dialog" onclick="A('tab','assistant')">${icon('log')} مساعد الموقع</button></div>`+((S.sector==='contracting'&&(S.rep>=70||S.campaign))?`<div class=assist-entry><button onclick="A('tab','campaign')">${C.active(S)?'قرار الأسبوع: المقاول العام':'تحدّي المقاول العام'}</button></div>`:'')+decisionStrip():''}<section class=play-scene ${['home','work'].includes(tab)?'':'hidden'} aria-label="${esc(sceneTitle)}"><canvas id=cv aria-label="المجسم التفاعلي"></canvas><div class=scene-fallback hidden>المجسم مش متاح على الجهاز ده. باقي التحكم شغال من الأزرار.</div><div class=play-caption><b>${sceneTitle}</b><small>${sceneNote}</small></div><div class=play-hint>المس المجسم للتحكم</div><div class=play-progress><i style="width:${pct}%"></i></div></section>
 ${tab==='home'?`<section class=weekly aria-label="قرارات الأسبوع"><header><b>الأسبوع ${S.week}</b><small>${S.event?'في قرار لازم تاخده الأول':S.away?'ملخص الغياب متاح':p?'تابع الشغل والكاش':'اختار خطوتك الجاية'}</small></header>${materialOverview(materialPlan)}<div class=weekly-actions><button class=advance onclick="A('next')" ${S.event?'disabled':''}>قدّم أسبوع ←</button><button onclick="${weeklyAction}">${action[1]}</button></div></section>
 ${p&&!rest&&(S.event||ready||p.hold>0||p.stuck&&p.stuck!=='خامات')?`<div class=card role=status data-project-alert><b>${S.event?'قرار مطلوب قبل الأسبوع الجاي':ready?(ready.kind==='handover'?'الاستلام جاهز للاعتماد':'الصب جاهز للاعتماد'):p.hold>0?'توقف مؤقت بسبب حدث في الموقع':p.stuck==='عمالة'?'التنفيذ وقف بسبب العمالة':'المشروع محتاج متابعة'}</b><p class=mut>${S.event?'افتح الحدث وراجع القرار المطلوب.':ready?'افتح الموقع عشان تعتمد المرحلة.':p.hold>0?'الموقع متوقف مؤقتًا.':'افتح المشروع وراجع المخاطر وطاقة الطاقم.'}</p></div>`:''}
 ${S.projects.length>1?`<div class=play-projects>${S.projects.map(q=>`<button onclick="A('proj',${q.id})">${E.typeOf(S,q.type).name} · ${Math.round(E.stageProgress(S,q)*100)}%</button>`).join('')}</div>`:''}
 <div class=play-tools><button onclick="A('tab','week')">${S.away?'تفاصيل غيابك ونصايح الأسبوع':'ملخص ونصايح الأسبوع'}</button></div>`:`<section class=area-content data-view-panel="${tab}" aria-label="${areaTitle(tab)}">${PANELS[tab]()}</section>`}${menu}</main>`;
}

function draw(){try{drawInner();}catch(e){(window.__errLog=window.__errLog||[]).unshift(String(e&&e.stack||e));if(window.__errLog.length>10)window.__errLog.pop();if(drawer){drawer=null;try{drawInner();toast('اتصلح خطأ عرض — كمّل لعب عادي');}catch(e2){}}}}
function drawInner(){setTimeout(()=>{const c=$('#wizsig');if(c){bindPad('#wizsig');if(wiz.refSign){const img=new Image();img.onload=()=>{const x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);};img.src=wiz.refSign;}}},0);const root=$('#app');if(!S){if(scene){scene.stop();scene=null;}root.innerHTML=wizard();return;}
 if(S.over){const bo=bkList().find(b=>b.week<S.week);if(scene){scene.stop();scene=null;}root.innerHTML=WS_STYLE+top()+(bo?`<div class=card><h3>🛟 فرصة تانية</h3><p>عندك نسخة احتياطية تلقائية من الأسبوع ${bo.week} — ارجع لها وجرّب قرارات مختلفة.</p><button class=big onclick="A('restoreBk','${bo.key}')">استرجاع نسخة الأسبوع ${bo.week}</button></div>`:'')+`<div class="card ev"><h2>${S.over==='insolvent'?'💥 إعسار كامل':'💥 إفلاس'}</h2><p>${S.over==='insolvent'?'المديونية تجاوزت 4 أضعاف رأس المال ومفيش شغل ولا مستحقات تغطيها — دي الحالة الوحيدة اللي بتقفل الشركة.':'الكاش خلص ومقدرتش تسدد الالتزامات بعد '+(S.week-1)+' أسبوع.'}</p><button class=big onclick="A('restart')">ابدأ شركة جديدة</button><button class=big onclick="A('tab','save')">الحفظ والإعدادات</button></div>`+popup();showPopup(root);displayToast();return;}
 const opened=new Set([...root.querySelectorAll('details[open][data-fold]')].map(x=>x.dataset.fold));
 const oldCanvas=scene?.cv;const oldPanel=root.querySelector('.play-body');const oldPanelKey=root.querySelector('.play-dialog')?.dataset.panel;const oldFocus=document.activeElement?.closest('button')?.getAttribute('onclick');const oldScroll=oldPanel?.scrollTop||0;
 root.innerHTML=playScreen()+popup();renderSaveWarning();
 if(oldCanvas&&$('#cv'))$('#cv').replaceWith(oldCanvas);
 showPopup(root);displayToast();
 if(goTop){goTop=false;window.scrollTo(0,0);}
 if(navFocus&&!drawer){root.querySelector(`[data-view="${navFocus}"]`)?.focus({preventScroll:true});navFocus='';}
 if(oldPanelKey&&!drawer){const targets=[...root.querySelectorAll('button')];(targets.find(x=>x.getAttribute('onclick')===`A('tab','${oldPanelKey}')`)||(oldPanelKey==='new'?$('.new-company'):oldPanelKey==='materialCheck'&&tab==='home'?$('.weekly .advance'):null))?.focus({preventScroll:true});}
 if(oldPanelKey===drawer&&$('.play-body'))$('.play-body').scrollTop=oldScroll;
 if(!drawer&&!oldPanelKey&&oldFocus&&document.activeElement===document.body){[...root.querySelectorAll('button')].find(x=>x.getAttribute('onclick')===oldFocus)?.focus({preventScroll:true});}
 for(const el of root.querySelectorAll('details[data-fold]'))el.open=opened.has(el.dataset.fold);
 {const cv=$('#cv');if(cv){if(!scene||scene.cv!==cv){try{scene=createScene(cv);scene.cv=cv;}catch(e){cv.hidden=true;$('.scene-fallback').hidden=false;return;}}
  const p=S.projects.find(x=>x.id===sel)||S.projects[0];
  const sceneState=JSON.stringify([S.sector,S.week,S.rep,S.staff,S.equip,S.xt,S.builds,S.hq,S.inv,S.orders,S.eqDown,S.delivery,S.weekRep?.walk,S.event?.id,p,selEl]);if(scene.state===sceneState){if(['home','work'].includes(tab)&&drawer!=='event')scene.start();else scene.stop();return;}scene.state=sceneState;
  const sceneData={lv:E.level(S),equip:S.equip,staff:Object.values(S.staff).reduce((a,b)=>a+b,0),roles:S.staff,facilities:S.hq?.b,facilityJob:E.hqActive(S)[0]?.id,inventory:S.inv,orders:S.orders?.length||0,delivery:S.delivery,down:S.eqDown?.until>S.week?S.eqDown.id:null,working:!!p&&!p.hold&&!p.stuck&&!S.event&&!S.stopWeek};
  if(S.sector==='contracting'){const ph={};let fl=3;if(p){const t=E.typeOf(S,p.type);fl=p.type==='building'?3:p.type==='shop'?1:2;const c01=x=>Math.max(0,Math.min(1,x));t.stages.forEach((st,i)=>{const sp=i<p.stage?1:i===p.stage?c01((p.acc||0)/st[1]):0;const n=st[0];if(/الأساس/.test(n)&&/الهيكل/.test(n)){ph.found=c01(sp*2);ph.struct=c01(sp*2-1);}else if(/الحفر|تجهيز/.test(n))ph.exc=sp;else if(/الأساس/.test(n))ph.found=sp;else if(/الهيكل|الأدوار/.test(n))ph.struct=sp;else if(/المباني/.test(n))ph.brick=sp;else if(/المحارة|التشطيب/.test(n))ph.fin=sp;else if(/الواجهات/.test(n))ph.facade=sp;else if(/الاستلام/.test(n))ph.handover=sp;});}
   scene.site(ph,fl,S.equip.includes('crane'),p?p.stage:0,{els:p?E.elements(S,p):[],sel:selEl,stage:p?p.stage:0,...sceneData});}
  else{const w=E.pack(S).walkin;const covers=S.weekRep?.walk??S.history.find(r=>r.walk!=null)?.walk??S.away?.walk??0;
   const fits=Math.min(1,.82+.06*E.hqLvl(S,'office')+.04*E.hqLvl(S,'wh')+.025*(S.xt||0));
   scene.resto(fits,Math.min(1,covers/Math.max(1,E.seatsOf(S)*w.turns*7)),sceneData.staff,S.rep,{...sceneData,sel:selEl,tables:E.seatsOf(S)/2,pend:(S.builds||[]).length});}
  scene.onPick(k=>{
   if(k&&k===selEl&&S.sector==='contracting'){const p=S.projects.find(x=>x.id===sel)||S.projects[0];
    if(p){const e=E.elements(S,p).find(x=>x.key===k);
     if(e&&e.state==='ready'){const m=E.manualProjectGate(S,p,k);toast(m||(e.kind==='handover'?'تم طلب الاستلام الابتدائي':'تم اعتماد الصب، الطاقم بدأ'));save();draw();return;}}}
   if(k&&(S.sector!=='contracting'||p)){selEl=k;actions.tab('work');}});if(['home','work'].includes(tab)&&drawer!=='event')scene.start();else scene.stop();}else if(scene){scene.stop();scene=null;}}
}
S=load();if(S&&S.v!==E.VERSION)S=null;
let bkOffer=null;if(!S){const bl=bkList();if(bl.length)bkOffer=bl[0];}if(S){E.catchUp(S,Date.now());save();}if(S&&S.event)drawer='event';draw();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&S&&!S.over){if(E.catchUp(S,Date.now())){save();draw();}}else if(S&&document.visibilityState==='hidden'){save();}});
window.__build={sha:E.BUILD_SHA,time:E.BUILD_TIME};
