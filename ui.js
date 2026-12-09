import * as E from './engine.js';
import { SECTORS } from './packs.js';
import PRICES from './prices.json' with {type:'json'};
import { createScene } from './scene3d.js';
import * as UP from './updater.js';
const $=s=>document.querySelector(s);const fmt=E.fmt;
const KEY='companySimSave1';let S=null,tab='home',sel=null,scene=null,sceneKey='',wiz={sector:'contracting',cap:1,staff:null,name:''};
let upd={phase:'idle',msg:'',info:null};
const esc=t=>String(t).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function save(){if(S){S.lastSeen=Date.now();localStorage.setItem(KEY,JSON.stringify(S));}}
function load(){try{return JSON.parse(localStorage.getItem(KEY));}catch(e){return null;}}
window.__sim={get S(){return S;},E,go:t=>{tab=t;draw();},act:a=>actions[a.k](...(a.a||[])),draw,save};
const actions={
 setSector(id){wiz.sector=id;wiz.staff=null;draw();},setCap(i){wiz.cap=i;draw();},
 staffDelta(r,d){const P=SECTORS[wiz.sector];wiz.staff=wiz.staff||{...P.startStaff};wiz.staff[r]=Math.max(0,(wiz.staff[r]||0)+d);draw();},
 found(){wiz.name=$('#cname').value.trim()||'شركتي';S=E.newGame({sector:wiz.sector,name:wiz.name,capitalIdx:wiz.cap,staff:wiz.staff});tab='home';save();draw();toast('تم تأسيس '+S.name);},
 tab(t){tab=t;sel=null;draw();},
 next(){if(S.event)return toast('في حدث محتاج قرارك الأول');E.advance(S);if(S.pendingNews){S.news=S.pendingNews;S.pendingNews='';}const R=S.weekRep;if(R&&R.cele&&S.cele&&S.cele[0])toast('🎉 '+S.cele[0].name+': اتحصّل '+fmt(S.cele[0].amt));else if(R&&R.rev>0)toast('💰 اتحصّل هذا الأسبوع: '+fmt(R.rev));save();draw();},
 urgent(pid){const e=E.urgentInvoice(S,pid);toast(e||'اتقدم مستخلص عاجل، يُصرف الأسبوع الجاي');save();draw();},
 loan(){toast(E.takeLoan(S)||'تم القرض');save();draw();},repay(){toast(E.repayLoan(S)||'تم السداد');save();draw();},
 awayok(){S.away=null;save();draw();},celeok(){S.cele=[];save();draw();},
 ev(i){const m=E.resolveEvent(S,i);save();toast(m);draw();},
 bid(id){const v=Number($('#b'+id).value.replace(/[^0-9]/g,''));const e=E.bid(S,id,v);if(e)toast(e);else toast('اتقدم العرض، يتحسم نهاية الأسبوع');save();draw();},
 buy(m){const q=Number($('#q'+m).value);const e=E.buy(S,m,q);toast(e||'تم الشراء');save();draw();},
 buyShort(pid){const p=S.projects.find(x=>x.id===pid);if(!p)return;const sh=E.stageShortage(S,p);let bought=[],err=null;
  for(const m of Object.keys(sh)){const e=E.buy(S,m,sh[m]);if(e){err=e;break;}bought.push(PRICES.items[m].label+' '+sh[m]);}
  toast(err?('اشترى جزئيًا ثم توقف: '+err):(bought.length?('اشتريت: '+bought.join('، ')):'لا يوجد نواقص'));save();draw();},
 hire(r){toast(E.hire(S,r)||'تم التعيين');save();draw();},fire(r){toast(E.fire(S,r)||'تم التسريح (تعويض أسبوعين)');save();draw();},
 equip(id){toast(E.buyEquip(S,id)||'تم الشراء');save();draw();},
 proj(id){sel=id;tab='work';selEl=null;draw();},
 gate(k){const p=S.projects.find(x=>x.id===sel)||S.projects[0];const m=E.openGate(S,p,k);toast(m||'تم اعتماد الصب، الطاقم بدأ');save();draw();},
 speed(k){const p=S.projects.find(x=>x.id===sel)||S.projects[0];const m=E.speedUp(S,p,k);toast(m||'تم التسريع: الطاقم شغّل ساعات إضافية');save();draw();},
 selel(k){selEl=k;draw();},
 tutok(){S.tut=1;save();draw();},
 restart(){if(confirm('تبدأ شركة جديدة؟ بيانات الشركة الحالية هتتمسح.')){localStorage.removeItem(KEY);S=null;draw();}},
 async upd(){upd={phase:'checking',msg:UP.phaseMsg('checking'),info:null};draw();
  try{const info=await UP.checkForUpdate((ph,d)=>{upd.phase=ph;upd.msg=UP.phaseMsg(ph,d);draw();});upd.info=info;if(!info){upd.phase='uptodate';upd.msg=UP.phaseMsg('uptodate');}}
  catch(e){upd.phase='error';upd.msg='تعذر الفحص: '+((e&&e.message)||e);}draw();},
 async updGo(){if(!upd.info)return;
  try{await UP.downloadAndInstall(upd.info,(ph,d)=>{upd.phase=ph;upd.msg=UP.phaseMsg(ph,d);draw();});}
  catch(e){upd.phase='error';upd.msg='فشل التحديث: '+((e&&e.message)||e);}draw();}
};
window.A=(k,...a)=>actions[k](...a);
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>e.classList.remove('on'),2600);}
function wizard(){const P=SECTORS[wiz.sector];const st=wiz.staff||{...P.startStaff};let wage=0,n=0;for(const r in P.roles){wage+=(st[r]||0)*P.roles[r].wage/4.33;n+=st[r]||0;}
 const cap=P.capital[wiz.cap];const need=8*0.6;let cc=0;for(const r of P.needRoles)cc+=(st[r]||0)*P.roles[r].skill;
 let warn=n<3?'⚠️ الطاقم صغير جدًا ومش هتقدر تنفذ شغل.':(wage*8>cap*0.25?'⚠️ الأجور كبيرة: '+fmt(wage)+' أسبوعيًا هتضغط على الكاش.':(cc<4?'⚠️ طاقة التنفيذ ضعيفة.':'✅ الطاقم مناسب.'));
 return `<div class=card><h2>تأسيس شركة من الصفر</h2><label>اسم الشركة</label><input id=cname value="${esc(wiz.name)}" placeholder="مثال: الشمندي جروب">
 <label>المجال</label><div class=row>${Object.values(SECTORS).map(x=>`<button class="chip ${x.id===wiz.sector?'on':''}" onclick="A('setSector','${x.id}')">${x.icon} ${x.name}</button>`).join('')}</div>
 <label>رأس المال</label><div class=row>${P.capital.map((c,i)=>`<button class="chip ${i===wiz.cap?'on':''}" onclick="A('setCap',${i})">${fmt(c)} ج</button>`).join('')}</div>
 <label>الموظفين (الأجر الشهري)</label>${Object.entries(P.roles).map(([r,x])=>`<div class=line><span>${x.name} <small>${fmt(x.wage)} ج</small></span><span class=ctr><button onclick="A('staffDelta','${r}',-1)">−</button><b>${st[r]||0}</b><button onclick="A('staffDelta','${r}',1)">+</button></span></div>`).join('')}
 <div class=sum><div>الموظفين: ${n}</div><div>الأجور الأسبوعية: ${fmt(wage)} ج</div><div>المصاريف الثابتة (إيجار وخلافه): ${fmt(P.overhead)} ج/شهر</div><div>رأس المال بعد التأسيس: ${fmt(cap)} ج</div><div class=warn>${warn}</div></div>
 <button class=big onclick="A('found')">أسس الشركة</button></div>`;}
function top(){const w=E.wageWeek(S);return `<div class=top><div><small>${S.name} · ${SECTORS[S.sector].levelNames[E.level(S)]}</small><b>الأسبوع ${S.week}</b></div><div><small>الكاش</small><b class="${S.cash<0?'neg':''}">${fmt(S.cash)}</b></div><div><small>السمعة</small><b>${Math.round(S.rep)}</b></div><div><small>مصروف/أسبوع</small><b>${fmt(w)}</b></div></div>`;}
const nav=()=>`<div class=nav>${[['home','الرئيسية'],['offers','العقود'],['work','الشغل'],['market','السوق'],['staff','الموظفون'],['fin','المالية'],['comp','المنافسون'],['ai','المدير'],['rep','التقارير']].map(([k,n])=>`<button class="${tab===k?'on':''}" onclick="A('tab','${k}')">${n}</button>`).join('')}</div>`;
function home(){const R=S.weekRep;return `${S.tut?'':`<div class="card ev"><h3>إزاي تلعب</h3><p>١) افتح «العقود» وقدّم سعر.<br>٢) من «السوق» اشتري الخامات المطلوبة.<br>٣) من «الموظفون» ظبط الطاقم.<br>٤) اضغط «قدّم أسبوع» وتابع «الشغل» و«المالية».<br>السعر المنخفض بيكسب لكن ممكن يخسّرك.</p><button class=big onclick="A('tutok')">فهمت</button></div>`}${S.event?`<div class="card ev"><h3>⚡ ${esc(S.event.t)}</h3><p>${esc(S.event.x)}</p>${S.event.tip?`<p class=mut>${esc(S.event.tip)}</p>`:''}${S.event.o.map((o,i)=>`<button class=big onclick="A('ev',${i})">${esc(o)}</button>`).join('')}</div>`:''}
 ${S.news?`<div class=card><h3>📰 نشرة السوق</h3><p>${esc(S.news)}</p></div>`:''}
 <div class=card><h3>مشاريع شغالة: ${S.projects.length}</h3>${S.projects.map(p=>`<div class=line onclick="A('proj',${p.id})"><span>${E.typeOf(S,p.type).name} · ${esc(p.client)}</span><b>${Math.round(E.stageProgress(S,p)*100)}%</b></div>`).join('')||'<p class=mut>لا يوجد شغل. قدّم عروض في صفحة العقود.</p>'}</div>
${S.away?`<div class="card ev"><h3>🌙 وانت بره اللعبة</h3><p>عدّى ${S.away.weeks} أسبوع (من ${S.away.from} إلى ${S.away.to}). الكاش من ${fmt(S.away.startCash)} إلى ${fmt(S.away.endCash)}.</p>${S.away.paid>0?`<p class=ok>💰 اتحصّل ${fmt(S.away.paid)}${S.away.walk?` (منها زبائن الصالة ${S.away.walk})`:''}</p>`:''}<p class=mut>أجور اتدفعت: ${fmt(S.away.wages)}${S.away.tax?' · ضرايب وتأمينات: '+fmt(S.away.tax):''}</p>${S.away.stages.length?`<p>🏗️ خلص: ${S.away.stages.slice(0,6).join('، ')}</p>`:''}${S.away.milestones.length?`<p>📋 مستخلصات اتقدمت: ${S.away.milestones.slice(0,6).join('، ')}</p>`:''}${S.away.done.length?`<p class=ok>🏁 اتسلّم: ${S.away.done.join('، ')}</p>`:''}${S.away.stop?`<p class=neg>⏸ ${S.away.stop}</p>`:''}<small class=mut>${S.away.safeNote}</small><button class=big onclick="A('awayok')">تمام، كمّل</button></div>`:''}
${(S.cele&&S.cele.length)?`<div class="card"><h3>🎉 آخر الإنجازات ${E.badges(S).length?'· '+E.badges(S).join(' '):''}</h3>${S.cele.slice(0,3).map(c=>`<p>🎊 أسبوع ${c.week}: ${esc(c.name)} — ${esc(c.type)} (${esc(c.client)}) · اتحصّل <b class=ok>${fmt(c.amt)}</b>${c.rep?` · سمعة +${c.rep}`:''}</p>`).join('')}<button onclick="A('celeok')">تمام</button></div>`:''}
${(()=>{const L=E.liquidity(S);if(!L.low&&!(S.loan&&S.loan.bal>0))return '';return `<div class="card ev"><h3>${L.low?'🚨 تحذير سيولة':'💳 قرض قائم'}</h3>${L.low?`<p>الكاش يكفي ${Math.max(0,L.runway).toFixed(1)} أسبوع مصاريف. مستحقاتك عند العملاء: ${fmt(L.rc)}.</p>`:''}${S.loan&&S.loan.bal>0?`<p class=mut>رصيد القرض ${fmt(S.loan.bal)} · فائدة ${(S.loan.rate*100).toFixed(1)}% أسبوعيًا</p><button onclick="A('repay')">سدّد من القرض</button>`:`<button onclick="A('loan')">💳 قرض قصير الأجل (${fmt(Math.round(S.start*0.25/1000)*1000)}) · رسوم 2% + فائدة 0.6%/أسبوع</button>`}${S.projects.map(q=>`<button onclick="A('urgent',${q.id})">⚡ مستخلص عاجل: ${E.typeOf(S,q.type).name} (متاح ~${fmt(Math.round(E.executedUnclaimed(S,q)*0.6))})</button>`).join('')}</div>`;})()}
 <div class=card><h3>المستشار</h3>${E.advisor(S).map(t=>`<p>• ${esc(t)}</p>`).join('')}</div>
 ${R?`<div class=card><h3>آخر أسبوع (${R.week})</h3>${R.notes.map(n=>`<p>• ${esc(n)}</p>`).join('')}</div>`:''}
 ${UP.isNativeApp()?`<div class=card><h3>🔄 تحديث التطبيق</h3><p class="${upd.phase==='error'?'neg':'mut'}">${esc(upd.msg||'اتأكد إنك على آخر نسخة بضغطة واحدة. تقدمك محفوظ بعد أي تحديث.')}</p>${upd.phase==='available'?'<button class=big onclick="A(\'updGo\')">⬇️ حمّل وثبّت النسخة الجديدة</button>':`<button onclick="A('upd')">🔍 فحص التحديثات</button>`}</div>`:''}
 <button class=big onclick="A('next')">⏭ قدّم أسبوع</button>`;}
function offers(){const P=E.pack(S);return `<div class=card><h3>عقود وطلبات متاحة</h3><p class=mut>اكتب سعرك. التكلفة التقديرية محسوبة بأسعار السوق الحالية وتشمل أجور الطاقم طوال مدة التنفيذ. الهامش المقترح 15-30% يغطي المخاطر والتمويل؛ في الركود المنافسون بيخفضوا أسعارهم وفي الانتعاش بيزيدوها.</p></div>`+(S.offers.map(o=>{const t=E.typeOf(S,o.type);const b=S.bids[o.id];return `<div class=card><b>${t.name}</b> <small>${esc(o.client)}</small><div class=line><span>ميزانية العميل</span><b>${fmt(o.budget)}</b></div><div class=line><span>التكلفة التقديرية</span><b>${fmt(o.fair)}</b></div><div class=line><span>مواد / أجور ومصاريف</span><small>${fmt(E.fairBreakdown(S,t).mats)} / ${fmt(E.fairBreakdown(S,t).labor)}</small></div><div class=line><span>السعر المقترح (هامش 15-30%)</span><b>${fmt(Math.round(o.fair*1.15/1000)*1000)} - ${fmt(Math.round(o.fair*1.3/1000)*1000)}</b></div><div class=line><span>المدة المطلوبة</span><b>${o.deadline} أسبوع</b></div><div class=line><span>مراحل</span><small>${t.stages.map(s=>s[0]).join(' ← ')}</small></div>${b?`<p class=ok>عرضك: ${fmt(b)}</p>`:''}<div class=row><input id="b${o.id}" inputmode=numeric value="${b||Math.round(o.fair*1.12/1000)*1000}"><button onclick="A('bid',${o.id})">قدّم</button></div></div>`;}).join('')||'<div class=card><p class=mut>مفيش عروض دلوقتي. قدّم أسبوع.</p></div>');}
let selEl=null;
const EL_N={found:'الأساسات',col:'أعمدة الدور',slab:'سقف الدور'};
const ST_N={notstarted:'لسه ما بدأش (الطاقم هيبدأه بالدور)',preparing:'🔧 تجهيز حديد وشدة',ready:'✅ جاهز للصب - محتاج اعتمادك',pouring:'🏗 جاري الصب',curing:'💧 معالجة وتصلّب',done:'✔ تم'};
const elName=e=>EL_N[e.kind]+(e.fl!=null?' '+(e.fl+1):'');
function elPanel(p){const els=E.elements(S,p).filter(e=>e.si===p.stage||e.state!=='done'&&e.state!=='notstarted');if(!els.length)return '';const cur=els.filter(e=>e.si===p.stage);
 const q=cur.filter(e=>e.state!=='done').slice(0,4);const bar=q.length?`<div class=row style="gap:4px;flex-wrap:wrap">${q.map((e,i)=>`<button class="chip ${i===0?'on':''}" onclick="A('selel','${e.key}')">${i===0?'▶ ':'⏳ '}${elName(e)}${e.state==='ready'?' ✅':''}</button>`).join('')}</div>`:'';
 const e=selEl&&E.elements(S,p).find(x=>x.key===selEl);let card='<small class=mut>اضغط على عنصر في المجسم (الأساسات، أعمدة، سقف) عشان تتحكم فيه.</small>';
 if(e){const ms=Object.entries(e.mats).map(([m,q])=>{const have=S.inv[m]||0;return `${PRICES.items[m].label} ${Math.round(q*10)/10} ${PRICES.items[m].unit} <small class="${have>=q*.5?'':'neg'}">(متاح ${Math.round(have)})</small>`;}).join('، ')||'عمالة فقط';
  card=`<div class=card style="margin:6px 0"><h4>${elName(e)}</h4><div class=line><span>الحالة</span><b>${ST_N[e.state]}</b></div><div class=line><span>الوقت المتبقي</span><b>${e.state==='done'?'-':e.left.toFixed(1)+' أسبوع'}</b></div><div class=line><span>خامات العنصر</span><small>${ms}</small></div>
  ${e.state==='ready'?`<button class=big onclick="A('gate','${e.key}')">✅ اعتمد الصب الآن</button><small class=mut>لو سبته للأسبوع الجاي المهندس هيعتمد تلقائي بس بتخسر نص أسبوع (انتظار اعتماد).</small>`:''}
  ${e.cur&&e.state!=='ready'&&e.state!=='done'&&!(p.sp&&p.sp[e.key])?`<button class=big onclick="A('speed','${e.key}')">⚡ تسريع (ساعات إضافية) ${fmt(E.speedCost(S,e))}</button>`:''}</div>`;}
 return bar+card;}
function work(){if(!S.projects.length&&!E.pack(S).walkin)return '<div class=card><p>مفيش مشروع.</p></div>';
 const p=S.projects.find(x=>x.id===sel)||S.projects[0];let h='';
 if(p){const t=E.typeOf(S,p.type);const pr=E.stageProgress(S,p);h+=`<div class=card><h3>شكل الشغل وتطور المشروع</h3><canvas id=cv></canvas><p class=mut>اسحب للتدوير، اقرص للتقريب، واضغط على العنصر عشان تتحكم فيه</p>${elPanel(p)}
 <div class=bar><i style="width:${pr*100}%"></i></div><b>${t.name} · ${Math.round(pr*100)}%</b>
 <div class=tl>${t.stages.map((s,i)=>`<div class="st ${i<p.stage?'d':i===p.stage?'c':''}"><b>${s[0]}</b><small>${s[1]} أسبوع</small></div>`).join('')}</div>
 ${p.stage<t.stages.length?`<div class=line><span>المرحلة الحالية</span><b>${t.stages[p.stage][0]}</b></div>`:''}
 <div class=line><span>احتياج المرحلة (للأسبوع)</span><small>${Object.entries(t.stages[p.stage]?.[2]||{}).map(([m,q])=>PRICES.items[m].label+' '+(Math.round(q/t.stages[p.stage][1]*10)/10)+' '+PRICES.items[m].unit+' (الإجمالي '+q+'، متاح '+Math.round(S.inv[m])+')').join('، ')||'لا خامات — شغل عمالة فقط'}</small></div>
 ${(()=>{const sh=E.stageShortage(S,p);const ks=Object.keys(sh);return ks.length?`<div class=line><span>ناقصك لإكمال المرحلة</span><b class=neg>${ks.map(m=>PRICES.items[m].label+' '+sh[m]+' '+PRICES.items[m].unit).join('، ')}</b></div><button class=big onclick="A('buyShort',${p.id})">🛒 اشتري نواقص المرحلة</button>`:`<div class=line><span>مخزون المرحلة</span><b class=ok>يكفي لإكمال المرحلة ✅</b></div>`;})()}
 <div class=line><span>الميزانية</span><b>${fmt(p.price)}</b></div><div class=line><span>اتحصّل لحد الآن</span><b class=ok>${fmt(p.paid)} (${Math.round(p.paid/p.price*100)}%)</b></div><div class=line><span>محتجز ضمان (عند الاستلام)</span><b>${fmt(p.ret)}</b></div>${(()=>{const sch=t.pay||[];let firstOpen=true;const rows=sch.map((it,ci)=>{const[si,frac,nm,pct]=it;const cl=(p.claims||[]).find(c=>c.name===nm);const amt=cl?cl.amt:(ci===sch.length-1?Math.round(p.price-p.advance-p.ret-sch.slice(0,-1).reduce((a,x)=>a+x[3]/100*p.price,0)):Math.round(pct/100*p.price));
 let cls='',st='قادم';
 if(cl&&cl.paid){cls='d';st='✅ اتحصّل أسبوع '+cl.paidWeek;}
 else if(cl){cls='c';st='⏳ بانتظار اعتماد الاستشاري — متوقع أسبوع '+cl.due;}
 else if(firstOpen){firstOpen=false;st='⬅ البند الجاي — مستخلصه بيتحدد عند إتمامه';}
 return `<div class="st ${cls}" style="width:100%;min-width:0;text-align:right"><b>${nm}</b><small>${fmt(amt)} (${Math.round(amt/p.price*100)}%) · ${st}</small></div>`;}).join('');
 const retC=(p.claims||[]).find(c=>c.name==='الإفراج عن المحتجز');const pending=(p.claims||[]).filter(c=>!c.paid);
 return `<div class=line><span>نظام الدفع</span><small>دفعة مقدمة ${fmt(p.advance)} عند التعاقد + مستخلص عند إتمام كل بند، يُصرف بعد اعتماد الاستشاري (2-4 أسابيع). المحتجز ${fmt(p.ret)} يُفرج بعد الاستلام. الشغل واقف = البند مش بيخلص = مفيش مستخلص.</small></div><h4>جدول الدفعات</h4><div style="display:flex;flex-direction:column;gap:4px"><div class="st d" style="width:100%;min-width:0;text-align:right"><b>دفعة مقدمة</b><small>${fmt(p.advance)} · ✅ عند التعاقد</small></div>${rows}${p.ret>0?`<div class="st ${retC?(retC.paid?'d':'c'):''}" style="width:100%;min-width:0;text-align:right"><b>الإفراج عن المحتجز</b><small>${fmt(p.ret)} · ${retC?(retC.paid?'✅ اتحصّل أسبوع '+retC.paidWeek:'⏳ بعد الاستلام الابتدائي — متوقع أسبوع '+retC.due):'بعد الاستلام النهائي'}</small></div>`:''}</div>${pending.length?`<div class=line><span>مستحق الصرف (بانتظار الاعتماد)</span><b class=ok>${fmt(pending.reduce((a,c)=>a+c.amt,0))} — أقربها أسبوع ${Math.min(...pending.map(c=>c.due))}</b></div>`:`<div class=line><span>ليه مفيش دفعة دلوقتي؟</span><small>مفيش مستخلص بانتظار الاعتماد — الدفعة الجاية مربوطة بإتمام البند التالي في الجدول.</small></div>`}`;})()}<div class=line><span>آخر الدفعات</span><small>${(p.pays||[]).slice(-4).reverse().map(x=>'أسبوع '+x.week+': +'+fmt(x.amt)+(x.kind?' '+x.kind:'')).join(' · ')||'لسه'}</small></div><div class=line><span>بدأ / مهلة</span><b>أسبوع ${p.started} / ${p.deadline} أسبوع</b></div>
 <div class=line><span>المخاطر</span><b>${p.stuck?'🔴 نقص '+p.stuck:'🟢 ماشي'}</b></div>
 <h4>لقطات التطور</h4>${p.snap.map(x=>`<small>أسبوع ${x.week}: ${x.pct}%</small>`).join(' · ')||'<small>لسه</small>'}</div>
 <div class=row>${S.projects.map(q=>`<button class="chip ${q.id===p.id?'on':''}" onclick="A('proj',${q.id})">${E.typeOf(S,q.type).name}</button>`).join('')}</div>`;}
 else h+=`<div class=card><h3>شكل الشغل</h3><canvas id=cv></canvas></div>`;return h;}
function market(){const ph=E.phases[S.market.phase];const P=E.pack(S);return `<div class=card><h3>حالة السوق: ${ph.name}</h3><p>${ph.why}</p><small>باقي حوالي ${S.market.left} أسبوع</small></div><div class=card><h3>الأسعار والشراء</h3>${(Date.now()-new Date(PRICES.asOf).getTime())>13*864e5?'<p class=neg>⚠️ الأسعار أقدم من أسبوعين — تحتاج تحديث.</p>':''}<p class=mut>أسعار بتاريخ ${PRICES.asOf}. الأسعار الأساسية من مصادر منشورة (الضغط على التاريخ يفتح المصدر)، والمعلَّم بـ«تقدير» لسه ملوش مصدر.</p>${P.materials.map(m=>{const it=PRICES.items[m];return `<div class=line><span>${it.label} <small>/${it.unit}</small></span><b>${fmt(E.itemPrice(S,m))}</b><small>مخزون ${Math.round(S.inv[m])}</small></div><small class=mut>${it.est?'تقدير':'مصدر: <a style="color:#fbbf24" href="'+it.source+'" target=_blank>'+it.date+'</a>'}</small><div class=row><input id="q${m}" inputmode=numeric value=5><button onclick="A('buy','${m}')">اشتري</button></div>`;}).join('')}</div><div class=card><h3>الأجور المرجعية (شهري)</h3><p class=mut>الحد الأدنى للأجر في القطاع الخاص ${fmt(PRICES.min_wage.monthly)} ج/شهر من مارس 2025 (<a style="color:#fbbf24" href="${PRICES.min_wage.source}" target=_blank>مصدر</a>)، ويصبح 8500 من يناير 2027.</p>${Object.keys(PRICES.wages).map(k=>{const w=PRICES.wages[k];return `<div class=line><span>${w.label}</span><b>${fmt(w.monthly)}</b><small class=mut>${w.est?'تقدير':'مصدر '+w.date}</small></div>`;}).join('')}</div>`;}
function staff(){const P=E.pack(S);return `<div class=card><h3>الموظفون</h3>${Object.entries(P.roles).map(([r,x])=>`<div class=line><span>${x.name} <small>${fmt(x.wage)}/شهر</small></span><span class=ctr><button onclick="A('fire','${r}')">−</button><b>${S.staff[r]}</b><button onclick="A('hire','${r}')">+</button></span></div>`).join('')}<p class=mut>الطاقة: ${E.capacity(S).toFixed(1)}</p></div><div class=card><h3>معدات</h3>${P.equipment.map(e=>`<div class=line><span>${e.name} <small>+${e.boost*100}% طاقة، صيانة ${fmt(e.upkeep)}/شهر</small></span>${S.equip.includes(e.id)?'<b>✔</b>':`<button onclick="A('equip','${e.id}')">${fmt(e.cost)}</button>`}</div>`).join('')}</div>`;}
function fin(){const R=S.history.slice(0,6);return `<div class=card><h3>المالية</h3><div class=line><span>الكاش</span><b>${fmt(S.cash)}</b></div><div class=line><span>رأس المال الابتدائي</span><b>${fmt(S.start)}</b></div><div class=line><span>الربح/الخسارة منذ البداية</span><b>${fmt(S.cash-S.start)}</b></div>${S.cash<0?`<p class=neg>⚠️ الكاش سالب. أسبوعين كده = إفلاس.</p>`:''}</div><div class=card><h3>آخر الأسابيع</h3>${R.map(r=>`<div class=line><span>أسبوع ${r.week}</span><small>دخل ${fmt(r.rev)} · أجور ${fmt(r.wages)}</small><b>${fmt(r.cash)}</b></div>`).join('')||'<p class=mut>لسه</p>'}</div>`;}
function comp(){return `<div class=card><h3>المنافسون</h3>${S.comp.map(c=>`<div class=line><span><b>${c.n}</b> <small>${c.kind==='aggr'?'بيخفض الأسعار':c.kind==='prem'?'سعر مميز':'متوازن'}</small></span><small>فوز ${c.w} · خسارة ${c.l}</small></div>`).join('')}</div>`;}
function ai(){return `<div class=card><h3>مدير الذكاء الاصطناعي</h3>${E.directorNote(S).map(n=>`<p>• ${esc(n)}</p>`).join('')}<small>عروض بسعر منخفض: ${S.dir.low} · قرارات: ${S.dir.decisions} · تأخيرات: ${S.dir.late}</small></div><div class=card><h3>المستشار</h3>${E.advisor(S).map(t=>`<p>• ${esc(t)}</p>`).join('')}</div>`;}
function rep(){return `<div class=card><h3>السجل</h3>${S.log.slice(0,25).map(l=>`<p>• ${esc(l)}</p>`).join('')||'<p class=mut>لسه</p>'}</div><button class=big onclick="A('restart')">ابدأ شركة جديدة</button>`;}
const V={home,offers,work,market,staff,fin,comp,ai,rep};
function draw(){const root=$('#app');if(!S){root.innerHTML=wizard();return;}
 if(S.over){root.innerHTML=top()+`<div class="card ev"><h2>💥 إفلاس</h2><p>الكاش خلص ومقدرتش تسدد الالتزامات بعد ${S.week-1} أسبوع.</p><button class=big onclick="A('restart')">ابدأ شركة جديدة</button></div>`;return;}
 root.innerHTML=top()+nav()+'<div id=body>'+V[tab]()+'</div>';
 if(tab==='work'){const cv=$('#cv');if(cv){if(!scene||scene.cv!==cv){scene=createScene(cv);scene.cv=cv;}
  const p=S.projects.find(x=>x.id===sel)||S.projects[0];
  if(S.sector==='contracting'){const ph={};let fl=3;if(p){const t=E.typeOf(S,p.type);fl=p.type==='building'?3:p.type==='shop'?1:2;const c01=x=>Math.max(0,Math.min(1,x));t.stages.forEach((st,i)=>{const sp=i<p.stage?1:i===p.stage?c01((p.acc||0)/st[1]):0;const n=st[0];if(/الأساس/.test(n)&&/الهيكل/.test(n)){ph.found=c01(sp*2);ph.struct=c01(sp*2-1);}else if(/الحفر|تجهيز/.test(n))ph.exc=sp;else if(/الأساس/.test(n))ph.found=sp;else if(/الهيكل|الأدوار/.test(n))ph.struct=sp;else if(/المباني/.test(n))ph.brick=sp;else if(/المحارة|التشطيب/.test(n))ph.fin=sp;else if(/الواجهات/.test(n))ph.facade=sp;else if(/الاستلام/.test(n))ph.handover=sp;});}
   scene.site(ph,fl,S.equip.includes('crane'),p?p.stage:0,{els:p?E.elements(S,p):[],sel:selEl,lv:E.level(S),equip:S.equip,staff:Object.values(S.staff).reduce((a,b)=>a+b,0)});}
  else{const staffN=Object.values(S.staff).reduce((a,b)=>a+b,0);scene.resto(Math.min(1,.12+S.week/9),Math.min(1,.3+S.rep/150),staffN,S.rep,{lv:E.level(S),equip:S.equip,staff:staffN});}
  scene.onPick(k=>{selEl=k;draw();});scene.start();}}else if(scene){scene.stop();scene=null;}
}
S=load();if(S&&S.v!==E.VERSION)S=null;if(S){E.catchUp(S,Date.now());if(S.lastSeen&&!S.away)S.lastSeen=Date.now();save();}draw();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&S&&!S.over){if(E.catchUp(S,Date.now())){save();draw();}}else if(S&&document.visibilityState==='hidden'){save();}});
//phase2
//p3
