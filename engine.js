import * as Campaign from './campaign.js';
import { CASES } from './casebook.js';
import { SECTORS } from './packs.js';
import PRICES from './prices.json' with {type:'json'};
import { SCN, SCN_OPTS } from './scenarios.js';
export { SCN_OPTS };
export const VERSION='0.1.0';
// Git commit SHA this build was made from; CI (both workflows) stamps the real SHA.
export const BUILD_SHA='dev';
// UTC build time, stamped by CI together with BUILD_SHA.
export const BUILD_TIME='dev';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rnd=s=>{ s.rng=(s.rng+0x6D2B79F5)|0; let t=Math.imul(s.rng^(s.rng>>>15),1|s.rng); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; };
const pick=(s,a)=>a[Math.floor(rnd(s)*a.length)];
// scenario bank: variant text only; mechanics always come from live state. Deck logic: no verbatim repeat until the bank is exhausted.
function sv(s,id,ctx){if(!SCN[id])return null;s.scnSeen=s.scnSeen||{};const custom=(s.scnCustom&&s.scnCustom[id])||[];const all=SCN[id].concat(custom);
 let seen=s.scnSeen[id]=s.scnSeen[id]||[];if(seen.length>=all.length)seen=s.scnSeen[id]=[];
 const idxs=[];for(let i=0;i<all.length;i++)if(seen.indexOf(i)<0)idxs.push(i);
 const idx=idxs[Math.floor(rnd(s)*idxs.length)];seen.push(idx);const v=all[idx];
 const fill=str=>typeof str==='string'?str.replace(/\{(\w+)\}/g,(m,k)=>ctx[k]!=null?String(ctx[k]):m):str;
 return {t:fill(v.t),x:fill(v.x),tip:v.tip?fill(v.tip):undefined,o:(v.o||[]).map(fill)};}
const ALLOWED_PH=['company','project','client','amount','fine','name','role','skill','wage','mat','comp','stage'];
export function validateScn(id,v){if(!v||typeof v!=='object')return false;const need=SCN_OPTS[id];if(!need)return false;
 if(typeof v.t!=='string'||typeof v.x!=='string')return false;if(!Array.isArray(v.o)||v.o.length!==need)return false;
 const clean=str=>typeof str==='string'&&str.length>0&&str.length<=600&&!/[<>]/.test(str)&&!/https?:\/\//.test(str)&&!/@/.test(str.replace(/\{\w+\}/g,''));
 if(!clean(v.t)||!v.t||v.t.length>120)return false;if(!clean(v.x))return false;
 if(v.tip!=null&&(typeof v.tip!=='string'||v.tip.length>400||/[<>]/.test(v.tip)))return false;
 for(const o of v.o){if(typeof o!=='string'||!o.length||o.length>120||/[<>]/.test(o))return false;}
 const ph=str=>{const m=String(str).match(/\{(\w+)\}/g)||[];return m.every(x=>ALLOWED_PH.includes(x.slice(1,-1)));};
 return ph(v.t)&&ph(v.x)&&ph(v.tip||'')&&v.o.every(ph);}
export const scnRemaining=(s,id)=>{const all=(SCN[id]||[]).concat((s.scnCustom&&s.scnCustom[id])||[]);const seen=(s.scnSeen&&s.scnSeen[id])||[];return all.length-seen.length;};
export const fmt=n=>Math.round(n).toLocaleString('en-US');
const PHASES={
 stable:{name:'مستقر',price:1,demand:1,aggr:0,why:'السوق هادي، الأسعار والطلب طبيعيين.'},
 boom:{name:'انتعاش',price:1.04,demand:1.3,aggr:-0.02,why:'الطلب عالي والعروض أكتر، والمنافسين مش محتاجين يخفضوا.'},
 recession:{name:'ركود',price:0.98,demand:0.7,aggr:0.05,why:'الطلب قل والمنافسين بيخفضوا أسعارهم عشان يلقوا شغل.'},
 supply:{name:'أزمة خامات',price:1.10,demand:0.9,aggr:0,why:'الخامات شحيحة وأسعارها طالعة.'},
 pricewar:{name:'حرب أسعار',price:1,demand:1,aggr:0.10,why:'المنافسين بيخفضوا الأسعار بقوة لخطف العقود.'}};
export const phases=PHASES;
// 2-G market drift: seasonal pull per material group (week-of-year 0..51).
// Construction demand peaks spring & autumn in Egypt (heat slows midsummer, year-end slows) -> prices rise into the season.
// Fresh food supply tightens in summer heat -> food materials rise mid-year. Amplitudes kept small; economy stays knife-edge safe.
const SEAS_F={
 con:w=>Math.sin((w-12)/52*2*Math.PI)*0.004,
 food:w=>Math.sin((w-26)/52*2*Math.PI)*0.003};
const SEAS_GRP={steel:'con',cement:'con',agg:'con',sand:'con',form:'con',bricks:'con',finish:'con',conc:'con',meat:'food',chicken:'food',veg:'food',fish:'food',rice:'food',oil:'food'};
export const mktInfo=(s,m)=>{const idx=(s.market&&s.market.idx[m])||1;const tr=(s.market&&s.market.tr&&s.market.tr[m])||idx;
 return {idx,pct:Math.round((idx-1)*100),dir:idx>tr*1.003?1:idx<tr*0.997?-1:0,hist:(s.market&&s.market.hist&&s.market.hist[m])||[]};};
export function newGame({sector,name,capitalIdx=1,staff,seed=Date.now()%100000}){
 const P=SECTORS[sector]; const s={v:VERSION,rng:seed|0,sector,name,week:1,cash:P.capital[capitalIdx],start:P.capital[capitalIdx],rep:10,
  staff:{},inv:{},equip:[],projects:[],offers:[],bids:{},done:[],debtWeeks:0,debt:{bal:0},over:null,log:[],history:[],event:null,pendingNews:'',
  market:{phase:'stable',left:6,idx:{}},prices:{asOf:PRICES.asOf},
  comp:[{n:'شركة الأمل',kind:'aggr',m:-0.03,w:0,l:0},{n:'مجموعة النخبة',kind:'prem',m:0.07,w:0,l:0},{n:'الشروق للمقاولات',kind:'bal',m:0,w:0,l:0}],
  dir:{risk:0,low:0,hoard:0,late:0,idle:0,bids:0,decisions:0,notes:[]},weekRep:null,nid:1,idleWeeks:0};
 if(sector==='restaurants'){s.comp=[{n:'مطعم الأمل',kind:'aggr',m:-0.03,w:0,l:0},{n:'كيتشن النخبة',kind:'prem',m:0.07,w:0,l:0},{n:'بيت الضيافة',kind:'bal',m:0,w:0,l:0}];}
 for(const r in P.roles) s.staff[r]=(staff&&staff[r]!=null)?staff[r]:(P.startStaff[r]||0);
 for(const m of P.materials){s.inv[m]=0;s.market.idx[m]=1;}
 ensureRoster(s);
 moveCash(s,-(startupCost(s)),'startup'); spawnOffers(s); return s;}
// Cash reconciliation starts at the first observed movement. Older saves keep their exact balance;
// summaries from before the ledger are not reconstructed as transactions.
const LEDGER_WEEKS=60;
function moveCash(s,amount,kind,projectId=null){
 if(!Number.isFinite(amount))throw Error('Invalid cash movement: '+kind);
 if(!amount)return;
 const next=s.cash+amount;
 const book=s.cashBook||(s.cashBook={opening:s.cash,from:s.week,weeks:[]});
 let row=book.weeks[book.weeks.length-1];
 if(!row||row.week!==s.week){row={week:s.week,opening:s.cash,closing:s.cash,items:[]};book.weeks.push(row);if(book.weeks.length>LEDGER_WEEKS){const gone=book.weeks.shift();book.opening=gone.closing;book.from=book.weeks[0].week;}}
 const side=amount<0?-1:1;
 const item=row.items.find(x=>x.kind===kind&&x.projectId===projectId&&x.side===side);
 if(item){item.amount+=amount;item.count++;}else row.items.push({kind,projectId,side,amount,count:1});
 s.cash=next;row.closing=next;
 if(projectId!=null&&['invoiceFee','overtime','event','maintenance','supplierReplacement','logistics','supplierRefund'].includes(kind)){
  const p=byId(s,projectId);if(p)p.accountExtras=(p.accountExtras||0)-amount;
 }
}
const FINANCE_KINDS=new Set(['shortfallFinance','loanPrincipalIn','loanPrincipal','debtPrincipal']);
export function ledgerSummary(s,n=8){
 const b=s.cashBook;
 if(!b?.weeks?.length)return {from:null,rows:[],trackedClosing:s.cash,difference:0};
 const rows=b.weeks.slice(-n).map(w=>{let inflow=0,out=0,revenue=0,expenses=0,financing=0;
  for(const x of w.items){if(x.side>0)inflow+=x.amount;else out-=x.amount;if(FINANCE_KINDS.has(x.kind))financing+=x.amount;
   else if(x.side>0&&['restaurant','contract'].includes(x.kind))revenue+=x.amount;else expenses-=x.amount;}
  return {week:w.week,opening:w.opening,cash:w.closing,inflow,out,revenue,expenses,financing,net:inflow-out,difference:w.closing-w.opening-inflow+out};});
 const trackedClosing=b.weeks[b.weeks.length-1].closing;
 return {from:b.from,rows,trackedClosing,difference:s.cash-trackedClosing};
}
export const pack=s=>SECTORS[s.sector];
export const startupCost=s=>0;
export const itemPrice=(s,m)=>Math.round(PRICES.items[m].price*(s.market.idx[m]||1));
export const wageWeek=s=>{const P=pack(s);let t=0;if(s.emps&&s.emps.length){for(const e of s.emps)t+=P.roles[e.role].wage/4.33*(e.wMul||1);}else for(const r in s.staff)t+=s.staff[r]*P.roles[r].wage/4.33;t*=wageMul(s);t*=1+wageBoost(s);for(const e of s.equip)t+=P.equipment.find(x=>x.id===e).upkeep/4.33*upkeepMul(s);return t+P.overhead/4.33;};
export function capacity(s){const P=pack(s);let c=0;for(const r of P.needRoles)c+=s.staff[r]*P.roles[r].skill*expMul(s,r);const b=s.equip.reduce((a,e)=>(s.eqDown&&s.eqDown.id===e&&s.week<s.eqDown.until)?a:a+P.equipment.find(x=>x.id===e).boost,0);return c*crewSkillMul(s)*(1+b)*yardMul(s)*moraleMul(s);}
const NOM=8;
export function fairBreakdown(s,t){ // تقدير عادل بأسعار النهاردة: خامات + أجور الطاقم كاملة طوال مدة التنفيذ، وعليهم 10% مصاريف إدارية ومخاطر — زي التسعير الحقيقي في السوق
 let mats=0;for(const st of t.stages)for(const m in st[2])mats+=st[2][m]*itemPrice(s,m);
 const wk=t.stages.reduce((a,x)=>a+x[1],0);const labor=wk*wageWeek(s);
 return {mats:Math.round(mats),labor:Math.round(labor),total:Math.round((mats+labor)*1.15)};}
export function fairCost(s,t){return fairBreakdown(s,t).total;}
// A weekly top-up is smaller than buying the whole stage, and counts deliveries due before work runs.
export function weekShortage(s,p){const st=stageNeed(s,p);if(!st)return {};const result={};
 for(const [m,q] of Object.entries(st[2])){const totalDue=(s.orders||[]).filter(o=>o.mat===m&&o.arrive<=s.week).reduce((n,o)=>n+o.qty,0);
  const left=Math.max(0,st[1]-(p.acc||0));const units=Math.min(left,1.06*(p.quality||1)*resSpeed(s))/Math.max((p.quality||1)*resSpeed(s),1e-9);
  const n=q/st[1]*units-(s.inv[m]||0)-totalDue;if(n>1e-7)result[m]=Math.ceil(n*10)/10;}
 return result;}
export function weeklySupplyQuote(s,p){const sh=weekShortage(s,p);const price=Object.entries(sh).reduce((sum,[m,q])=>sum+Math.round(itemPrice(s,m)*q*(1-buyDisc(s,m))*(MAT_LEAD[m]?1.05:1)),0);return {sh,price,prem:Object.entries(sh).reduce((s2,[m,q])=>s2+(MAT_LEAD[m]?Math.round(itemPrice(s,m)*q*(1-buyDisc(s,m))*0.05):0),0)};}
export function buyWeeklyShort(s,p){const {sh,price}=weeklySupplyQuote(s,p),entries=Object.entries(sh);
 if(price&&s.cash-price<wageWeek(s)*2)return {error:'الشراء ده هينزل بالكاش تحت أجور أسبوعين. قلّل الكمية أو راجع المستخلصات.',count:0,price};
 for(const [m,q] of entries)(MAT_LEAD[m]?buyNow:buy)(s,m,q);
 return {count:entries.length,price};}
export function stageShortage(s,p){ // what is missing to finish the current stage
 const t=typeOf(s,p.type);const st=t.stages[p.stage];if(!st)return {};
 const rem=Math.max(0,1-(p.acc||0)/st[1]);const o={};
 for(const m in st[2]){const need=st[2][m]*rem-(s.inv[m]||0);if(need>0.01)o[m]=Math.ceil(need);}return o;}
export function level(s){return s.rep>=70?3:s.rep>=40?2:s.rep>=20?1:0;}
export const GOVS={
 giza:{name:'الجيزة',tier:0,mob:0,log1m:0,bud:1},
 cairo:{name:'القاهرة',tier:0,mob:0,log1m:0,bud:1},
 qalyubia:{name:'القليوبية',tier:1,mob:0.01,log1m:300,bud:1.03},
 sharqia:{name:'الشرقية',tier:1,mob:0.01,log1m:300,bud:1.03},
 monufia:{name:'المنوفية',tier:1,mob:0.01,log1m:300,bud:1.03},
 fayoum:{name:'الفيوم',tier:1,mob:0.01,log1m:300,bud:1.03},
 alex:{name:'الإسكندرية',tier:1,mob:0.01,log1m:350,bud:1.04},
 minya:{name:'المنيا',tier:2,mob:0.02,log1m:700,bud:1.06},
 asyut:{name:'أسيوط',tier:2,mob:0.02,log1m:700,bud:1.07},
 hurghada:{name:'الغردقة',tier:2,mob:0.02,log1m:750,bud:1.12},
 luxor:{name:'الأقصر',tier:2,mob:0.02,log1m:750,bud:1.09},
 aswan:{name:'أسوان',tier:2,mob:0.02,log1m:800,bud:1.10}};
export function pickGov(s){const r=rnd(s);const tier=r<0.45?0:r<0.8?1:2;const ks=Object.keys(GOVS).filter(k=>GOVS[k].tier===tier);return ks[Math.floor(rnd(s)*ks.length)];}
export const govOf=p=>GOVS[(p&&p.gov)||'giza']||GOVS.giza;
export const logWeekFor=p=>Math.round(govOf(p).log1m*(p.price||0)/1e6);
export const mobCostFor=(s,gov,price)=>Math.round((GOVS[gov]?GOVS[gov].mob:0)*price);
function bookLogistics(s){for(const p of s.projects){const cost=logWeekFor(p);if(cost)moveCash(s,-cost,'logistics',p.id);}}
export const logisticsWeek=s=>s.projects.reduce((a,p)=>a+logWeekFor(p),0);
function tryDirectAward(s,R){
 if(s.over||s.event)return;
 if(s.week<(s.awdCd||0))return;
 const rep=Math.round(s.rep);if(rep<40)return;
 const chance=rep>=80?0.14:rep>=60?0.10:rep>=45?0.05:0;
 if(rnd(s)>=chance)return;
 const cap=capacity(s);const crew=Object.values(s.staff).reduce((a,b)=>a+b,0);if(crew<2||cap<=0)return; // no real crew, no award
 let need=0;for(const pr of s.projects){const t=typeOf(s,pr.type);if(pr.stage<t.stages.length&&!pr.hold)need+=t.stages[pr.stage][0];}
 if(s.sec==='restaurant'&&s.cafe)need+=Math.ceil(NOM*s.cafe.seatsOf/(s.cafe.base||1)*0.6);
 if(need>0&&cap<need*1.15)return; // only when he has real capacity headroom
 const P=pack(s);const pool=P.contractTypes.filter(x=>x.minRep<=rep);if(!pool.length)return;
 const t=pick(s,pool);const gov=s.sector==='contracting'?pickGov(s):null;
 const fair=Math.round(fairCost(s,t)*(gov?GOVS[gov].bud:1)*resBudMul(s)/1000)*1000;
 const margin=0.25+rnd(s)*0.10; // reputation premium: 25-35% over fair cost
 const price=Math.round(fair*(1+margin)/1000)*1000;
 const deadline=Math.round(t.stages.reduce((a,x)=>a+x[1],0)*(1.5+rnd(s)*0.3));
 const client=pick(s,P.clients);
 s.event={id:'award',t:'⭐ إسناد مباشر بفضل سمعتك',x:'العميل '+client+' كلمك مباشرة من غير مناقصة، عشان سمعتك ('+rep+') وشغلك اللي شافه. عارض عليك: '+t.name+' بسعر '+fmt(price)+' — هامش حوالي '+Math.round(margin*100)+'% فوق التكلفة العادلة، ومافيش منافسين. المدة '+deadline+' أسبوع. السمعة الحلوة بتجيب شغل.',o:['اقبل الإسناد المباشر','اعتذر بلباقة'],awd:{type:t.id,client,gov,price,deadline}};
 R.notes.push('⭐ إسناد مباشر: '+client+' عرض '+t.name+' بفضل السمعة ('+rep+').');
}
export function paySchedule(s,t,price){ // المستخلصات بوزن التكلفة: كل بند يتدفع بنصيبه من تكلفة الشغل الفعلية (خامات بأسعار النهاردة + أجور مدته)، فكل مستخلص يجي بنفس هامش ربح العقد كله
 const P=pack(s);const pool=price*(1-P.terms.advance-P.terms.retention);
 const lw=wageWeek(s);const prev={};const w=[];
 for(const[si,frac]of t.pay){const st=t.stages[si];const df=Math.max(0,frac-(prev[si]||0));prev[si]=frac;
  let mc=0;for(const m in st[2])mc+=st[2][m]*itemPrice(s,m);
  w.push(df*(mc+st[1]*lw));}
 const sum=w.reduce((a,x)=>a+x,0)||1;let acc=0;const out=w.map((x,i)=>{
  if(i===w.length-1)return Math.round(pool-acc);
  const a=Math.round(pool*x/sum/100)*100;acc+=a;return a;});
 return out;}
export function spawnOffers(s){
 const P=pack(s);const ph=PHASES[s.market.phase];const n=clamp(Math.round((1+rnd(s)*2)*ph.demand),0,4);
 for(let i=0;i<n&&s.offers.length<6;i++){const t=pick(s,P.contractTypes.filter(x=>x.minRep<=s.rep+10));
  const fc=fairCost(s,t);const client=pick(s,P.clients);
  const gov=s.sector==='contracting'?pickGov(s):null;const bm=gov?GOVS[gov].bud:1;
  const km=resBudMul(s);s.offers.push({id:s.nid++,type:t.id,client,gov,budget:Math.round(fc*bm*km*(1.2+rnd(s)*0.45)/1000)*1000,fair:Math.round(fc*bm*km/1000)*1000,deadline:Math.round(t.stages.reduce((a,x)=>a+x[1],0)*(1.5+rnd(s)*0.3)),ttl:2+Math.floor(rnd(s)*2),penalty:0.01+rnd(s)*0.01});}
}

// ---- restaurant tables: real seats, built with a delay, paid on tap
export const TABLE_COST=25000,TABLE_MAX=4;
export const seatsOf=s=>{const w=pack(s).walkin;return w?w.seats+2*(s.xt||0):0;};
export function buildTable(s){const w=pack(s).walkin;if(!w)return 'مفيش صالة';const pend=(s.builds||[]).length;if((s.xt||0)+pend>=TABLE_MAX)return 'وصلت لأقصى عدد طاولات إضافية ('+TABLE_MAX+')';
 if(s.cash<TABLE_COST+wageWeek(s)*2.5)return 'الكاش مش كفاية بأمان ('+fmt(TABLE_COST)+')';moveCash(s,-(TABLE_COST),'facility');(s.builds=s.builds||[]).push({kind:'table',due:s.week+1});return null;}
export function toggleDelivery(s){if(!pack(s).walkin)return 'مفيش صالة';s.delivery=!s.delivery;return s.delivery?'اتفعلت خدمة الدليفري: طلبات +25% بعمولة 15%.':'اتلغت خدمة الدليفري — الصالة بس من غير عمولة.';}
export function tickBuilds(s){if(!s.builds||!s.builds.length)return;const rest=[];for(const b of s.builds){if(b.due<=s.week){if(b.kind==='table')s.xt=(s.xt||0)+1;}else rest.push(b);}s.builds=rest;}
export function buyWeekStock(s,m){const w=pack(s).walkin;if(!w)return 'مفيش صالة';const need=Math.ceil(needPerWeek(s,m)-(s.inv[m]||0));if(need<=0)return 'المخزن يكفي أسبوع';return buy(s,m,need);}
export const typeOf=(s,id)=>pack(s).contractTypes.find(t=>t.id===id);
export function bid(s,offerId,price){const o=s.offers.find(x=>x.id===offerId);if(!o)return 'العرض مش موجود';
 if(!s.bids[offerId]&&s.projects.length+Object.keys(s.bids).length>=maxProjects(s))return 'وصلت للحد الأقصى من المشاريع في مستواك ('+maxProjects(s)+')'; if(price>o.budget)return 'السعر أعلى من ميزانية العميل ('+fmt(o.budget)+')'; s.bids[offerId]=Math.round(price); 
 s.dir.bids++;const m=(price-o.fair)/o.fair;s.dir.risk=s.dir.risk*0.7+(-m)*0.3;if(m<-0.1)s.dir.low++;return null;}
export function buy(s,m,q){if(q<=0)return 'الكمية غلط';if(m==='conc')return 'الخرسانة الجاهزة بتتصنّع في محطة الخرسانة (المقر) مش بتتشترى من السوق';const c=Math.round(itemPrice(s,m)*q*(1-buyDisc(s,m)));if(c>s.cash)return 'الكاش مش كفاية';
 const lead=MAT_LEAD[m]||0;moveCash(s,-(c),'materials');
 if(lead>0){(s.orders=s.orders||[]).push({mat:m,qty:q,cost:c,val:c,placed:s.week,arrive:s.week+lead,due:s.week+lead,tier:'cash'});
  s.log.unshift('عقد توريد: '+q+' '+PRICES.items[m].label+' بـ'+fmt(c)+' — التسليم المتفق عليه أسبوع '+(s.week+lead)+' بشرط جزائي عن كل أسبوع تأخير. محتاجها فورًا؟ الشراء الفوري متاح بعلاوة 5%.');}
 else s.inv[m]+=q;return null;}
export function buyNow(s,m,q){if(q<=0)return 'الكمية غلط';if(m==='conc')return 'الخرسانة الجاهزة بتتصنّع في محطة الخرسانة (المقر) مش بتتشترى من السوق';const c=Math.round(itemPrice(s,m)*q*(1-buyDisc(s,m))*1.05);if(c>s.cash)return 'الكاش مش كفاية (السعر الفوري +5%)';moveCash(s,-(c),'materials');s.inv[m]+=q;s.dir.rush=(s.dir.rush||0)+1;s.dir.rushPrem=(s.dir.rushPrem||0)+Math.round(c-c/1.05);
 if(MAT_LEAD[m])s.log.unshift('شراء فوري من السوق المحلي: '+q+' '+PRICES.items[m].label+' بـ'+fmt(c)+' (+5% علاوة الفورية).');return null;}
export function buyExpedited(s,m,q){if(q<=0)return 'الكمية غلط';const lead=MAT_LEAD[m]||0;if(lead<2)return 'التوريد المستعجل متاح بس للخامات اللي مدة توريدها أسبوعين أو أكتر';if(m==='conc')return 'الخرسانة الجاهزة بتتصنّع في محطة الخرسانة (المقر) مش بتتشترى من السوق';const c=Math.round(itemPrice(s,m)*q*(1-buyDisc(s,m))*1.03);if(c>s.cash)return 'الكاش مش كفاية (التوريد المستعجل +3%)';moveCash(s,-(c),'materials');
 const arrive=s.week+Math.ceil(lead/2);(s.orders=s.orders||[]).push({mat:m,qty:q,cost:c,val:c,placed:s.week,arrive,due:arrive,tier:'cash'});
 s.log.unshift('توريد مستعجل: '+q+' '+PRICES.items[m].label+' بـ'+fmt(c)+' (+3%) — التسليم أسبوع '+arrive+'.');return null;}
export function cancelOrder(s,i){const o=(s.orders||[])[i];if(!o)return 'الطلب مش موجود';if(o.placed!==s.week)return 'الطلب اتأكد عند المورد ومبقاش ينفع يلغى (الإلغاء متاح نفس أسبوع الطلب بس)';if(o.billId!=null){const b=(s.bills||[]).find(x=>x.orderId===o.billId);if(!b)return 'الفاتورة اتدفعت بالفعل، الإلغاء مش متاح';s.bills=s.bills.filter(x=>x!==b);}moveCash(s,o.cost,'supplierRefund');s.orders.splice(i,1);s.log.unshift('ألغيت طلب توريد '+o.qty+' '+PRICES.items[o.mat].label+' واترد كامل المبلغ.');return null;}
export function deferCap(s){return Math.round(Math.max(50000,s.start*0.15));}
export function billsOut(s){return (s.bills||[]).reduce((a,b)=>a+b.amt,0);}
export function buyDeferred(s,m,q){if(q<=0)return 'الكمية غلط';if(m==='conc')return 'الخرسانة الجاهزة بتتصنّع في محطة الخرسانة (المقر) مش بتتشترى من السوق';if(s.deferBlock&&s.week<s.deferBlock)return 'المورد موقف البيع بالأجل لحد أسبوع '+s.deferBlock+' (تأخر سداد سابق).';
if(s.debt&&s.debt.bal>0)return 'الموردين نقدي بس دلوقتي — سدّد المديونية الأول ('+fmt(s.debt.bal)+').';
 const c=Math.round(itemPrice(s,m)*q*(1-buyDisc(s,m))*1.05);
 if(billsOut(s)+c>deferCap(s))return 'وصلت حد البيع بالأجل ('+fmt(deferCap(s))+'). سدد الفواتير القائمة الأول.';
 const bill={due:s.week+2,amt:c,mat:m,qty:q};
 if(MAT_LEAD[m]){const due=s.week+MAT_LEAD[m],billId=s.supplyBillSeq=(s.supplyBillSeq||0)+1;bill.orderId=billId;
  (s.orders=s.orders||[]).push({mat:m,qty:q,cost:0,val:c,placed:s.week,arrive:due,due,tier:'deferred',billId});}else s.inv[m]+=q;
 (s.bills=s.bills||[]).push(bill);
 s.log.unshift('شراء بالأجل: '+q+' '+PRICES.items[m].label+' بـ'+fmt(c)+' (+5%) — السداد أسبوع '+(s.week+2));return null;}
export function buyExpeditedDeferred(s,m,q){if(q<=0)return 'الكمية غلط';const lead=MAT_LEAD[m]||0;if(lead<2)return 'التوريد المستعجل متاح بس للخامات اللي مدة توريدها أسبوعين أو أكتر';if(m==='conc')return 'الخرسانة الجاهزة بتتصنّع في محطة الخرسانة (المقر) مش بتتشترى من السوق';if(s.deferBlock&&s.week<s.deferBlock)return 'المورد موقف البيع بالأجل لحد أسبوع '+s.deferBlock+' (تأخر سداد سابق).';
if(s.debt&&s.debt.bal>0)return 'الموردين نقدي بس دلوقتي — سدّد المديونية الأول ('+fmt(s.debt.bal)+').';
 const c=Math.round(itemPrice(s,m)*q*(1-buyDisc(s,m))*1.03*1.05);
 if(billsOut(s)+c>deferCap(s))return 'وصلت حد البيع بالأجل ('+fmt(deferCap(s))+'). سدد الفواتير القائمة الأول.';
 const bill={due:s.week+2,amt:c,mat:m,qty:q};const due=s.week+Math.ceil(lead/2),billId=s.supplyBillSeq=(s.supplyBillSeq||0)+1;bill.orderId=billId;
 (s.orders=s.orders||[]).push({mat:m,qty:q,cost:0,val:c,placed:s.week,arrive:due,due,tier:'deferred',billId});
 (s.bills=s.bills||[]).push(bill);
 s.log.unshift('شراء مستعجل بالأجل: '+q+' '+PRICES.items[m].label+' بـ'+fmt(c)+' (+3% استعجال +5% أجل) — التسليم أسبوع '+due+' والسداد أسبوع '+(s.week+2));return null;}
// ===== مسؤول المشتريات: اقتراح أوامر شراء من توقع الاحتياج =====
export function officerScan(s){
 if(s.sector!=='contracting')return [];
 const F=materialForecast(s,4);if(!F)return [];
 const out=[];
 for(const r of F.rows){const m=r.id,lead=r.lead;
  const hit=r.per.find(p=>p.week>s.week&&p.short>1e-7);
  if(!hit)continue;
  const needWk=hit.week;
  if(needWk-s.week>Math.max(lead,1)+1)continue; // بره نافذة الطلب — بدري
  const qty=Math.max(1,Math.ceil(hit.short));
  let del='regular';
  if(lead&&s.week+lead>needWk)del=(lead>=2&&s.week+Math.ceil(lead/2)<=needWk)?'exp':'rush';
  const disc=buyDisc(s,m),base=itemPrice(s,m)*qty*(1-disc);
  const costNow=Math.round(base*(del==='rush'?1.05:del==='exp'?1.03:1));
  const canDefer=del!=='rush'&&!(s.debt&&s.debt.bal>0)&&!(s.deferBlock&&s.week<s.deferBlock);
  const costDef=Math.round(base*(del==='exp'?1.03*1.05:1.05));
  const room=deferCap(s)-billsOut(s);
  let pay='cash';
  if(canDefer&&costDef<=room&&s.cash<wageWeek(s)*2+costNow)pay='deferred';
  const mode=del==='rush'?'rush':pay==='deferred'?(del==='exp'?'expdef':'later'):del;
  out.push({mat:m,qty,mode,del,pay,needWk,price:pay==='deferred'?costDef:costNow,short:Math.round(hit.short*10)/10});
 }
 return out;}
export function payBill(s,i){const b=(s.bills||[])[i];if(!b)return 'الفاتورة مش موجودة';if(b.amt>s.cash)return 'الكاش مش كفاية';moveCash(s,-(b.amt),'supplierBill');s.bills.splice(i,1);s.log.unshift('سداد مبكر لفاتورة مورد: '+fmt(b.amt));return null;}
export function hire(s,r){const P=pack(s);const c=P.roles[r].wage/4.33;if(c>s.cash)return 'الكاش مش كفاية';moveCash(s,-(c),'recruit');s.staff[r]++;(s.expAcc=s.expAcc||{})[r]=0;ensureRoster(s);const ne=s.emps.filter(e=>e.role===r).slice(-1)[0];if(ne)ne.skill=1.0;s.log.unshift('عيّنت '+ne.name+' ('+P.roles[r].name+').');return null;}
export function fire(s,r){const P=pack(s);if(s.staff[r]<=0)return 'مفيش حد';ensureRoster(s);const es=s.emps.filter(e=>e.role===r).sort((a,b)=>a.skill-b.skill||a.id-b.id);if(es.length)return fireEmp(s,es[0].id);moveCash(s,-(2*P.roles[r].wage/4.33),'severance');s.staff[r]--;s.morale=Math.max(5,morale(s)-8);return null;}

// ===== staff depth (Phase 1): crew experience, morale, raises, poaching =====
export const EXP_NAMES=['مبتدئ','عادي','ماهر','محترف','خبير','أسطورة'];
export const expLvl=(s,r)=>(s.exp&&s.exp[r])||1;
export const expName=(s,r)=>EXP_NAMES[expLvl(s,r)];
export const expMul=(s,r)=>0.8+0.1*expLvl(s,r);
export const morale=s=>s.morale==null?70:s.morale;
export const moraleMul=s=>{const m=morale(s);return m<35?0.85:m>80?1.05:1;};
export const wageBoost=s=>s.wageBoost||0;
export function raiseWages(s){if(wageBoost(s)>=0.25)return 'وصلت أقصى علاوة (+25%)';
 s.wageBoost=wageBoost(s)+0.05;s.morale=Math.min(100,morale(s)+12);
 s.log.unshift('علاوة 5% للطاقم (إجمالي +'+Math.round(wageBoost(s)*100)+'%). المعنويات ارتفعت.');return null;}
export const POACH_CD=4;
export function poachCost(s,r){const P=pack(s);return Math.round(P.roles[r].wage/4.33*8/1000)*1000;}
export function poach(s,ci){const P=pack(s);const c=s.comp[ci];if(!c)return 'المنافس مش موجود';
 if(s.week<(s.poachCd||0))return 'الاستقطاب متاح تاني من أسبوع '+s.poachCd+'.';
 const rs=P.needRoles;let r=rs[0];for(const x of rs)if(expLvl(s,x)<expLvl(s,r))r=x;
 const cost=poachCost(s,r);if(s.cash<cost+wageWeek(s)*2)return 'الكاش مش كفاية للاستقطاب بأمان ('+fmt(cost)+')';
 moveCash(s,-(cost),'recruit');s.staff[r]++;s.exp=s.exp||{};if(expLvl(s,r)<5)s.exp[r]=expLvl(s,r)+1;(s.expAcc=s.expAcc||{})[r]=0;ensureRoster(s);{const se=s.emps.filter(e=>e.role===r);if(se.length){const st=se[se.length-1];st.skill=1.10;st.lvl=Math.max(st.lvl,3);}}
 s.poachCd=s.week+POACH_CD;c.m=clamp(c.m+0.01,-0.15,0.15);
 s.log.unshift('استقطبت فني خبرة من '+c.n+' لطاقم '+P.roles[r].name+' ('+fmt(cost)+').');return null;}
// ===== named employees (Phase 2-C): roster layer over the aggregate crew. s.staff[r] stays the count source of truth. =====
const NAMES=['أحمد','محمود','مصطفى','كريم','طارق','هشام','عمرو','سامح','وائل','حسام','شريف','خالد','ياسر','رامي','هاني','عصام','ماجد','نبيل','فاروق','سيد','رمضان','إبراهيم','عادل','صلاح','جمال','فتحي','ربيع','شعبان','زكي','منصور','قناوي','بخيت','حمادة','شيكو','دسوقي','غنيم','عرفة','سبع','بلية','عفيفي'];
export function mkEmp(s,role,skill,lvl){const id=s.nid++;return {id,name:NAMES[(id*7)%NAMES.length]+' '+NAMES[(id*13+5)%NAMES.length],role,skill:skill!=null?skill:0.95+((id*13)%5)*0.025,lvl:lvl||1,xp:0,wMul:1,ref:0,hiredWeek:s.week,trCd:0,raiseCd:0};}
export function ensureRoster(s){const P=pack(s);s.emps=s.emps||[];
 for(const r in P.roles){const want=s.staff[r]||0;let have=s.emps.filter(e=>e.role===r);
  if(have.length>want){have.sort((a,b)=>a.skill-b.skill||a.id-b.id);const drop=new Set(have.slice(0,have.length-want).map(e=>e.id));s.emps=s.emps.filter(e=>!drop.has(e.id));have=s.emps.filter(e=>e.role===r);}
  let added=false;while(have.length<want){const e=mkEmp(s,r);s.emps.push(e);have.push(e);added=true;}
  if(added&&have.length){const sum=have.reduce((a,e)=>a+e.skill,0);const fix=have.length-sum;const last=have[have.length-1];
   if(Math.abs(fix)>1e-9){last.skill=Math.round(Math.max(0.9,Math.min(1.1,last.skill+fix))*1000)/1000;}}}
 return s.emps;}
export const crewSkillMul=s=>{const P=pack(s);const es=(s.emps||[]).filter(e=>P.needRoles.includes(e.role));if(!es.length)return 1;return es.reduce((a,e)=>a+e.skill,0)/es.length;};
export function trainEmp(s,id){const P=pack(s);const e=(s.emps||[]).find(x=>x.id===id);if(!e)return 'الموظف مش موجود';
 if(s.week<(e.trCd||0))return 'لسه في تدريب — متاح تاني أسبوع '+e.trCd+'.';
 if(e.skill>=1.20)return 'وصل أقصى مهارة (120%)';
 const cost=Math.round(2*P.roles[e.role].wage/4.33/100)*100;
 if(s.cash<cost+wageWeek(s)*2)return 'الكاش مش كفاية للتدريب بأمان ('+fmt(cost)+')';
 moveCash(s,-(cost),'training');e.skill=Math.round(Math.min(1.20,e.skill+0.02)*1000)/1000;e.xp++;e.lvl=Math.min(5,1+Math.floor(e.xp/3));e.trCd=s.week+4;
 s.morale=Math.min(100,morale(s)+1);s.log.unshift('تدريب: '+e.name+' ('+P.roles[e.role].name+') مهارته بقت '+Math.round(e.skill*100)+'% ('+fmt(cost)+').');return null;}
export function fireEmp(s,id){const P=pack(s);const e=(s.emps||[]).find(x=>x.id===id);if(!e)return 'الموظف مش موجود';
 moveCash(s,-(2*P.roles[e.role].wage/4.33),'severance');s.staff[e.role]--;s.emps=s.emps.filter(x=>x.id!==id);
 s.morale=Math.max(5,morale(s)-8);s.log.unshift('فصلت '+e.name+' ('+P.roles[e.role].name+').');return null;}
export function buyEquip(s,id){const e=pack(s).equipment.find(x=>x.id===id);if(s.equip.includes(id))return 'عندك المعدة دي';if(e.cost>s.cash)return 'الكاش مش كفاية';moveCash(s,-(e.cost),'equipment');s.equip.push(id);return null;}
const pourStage=(s,p)=>{const st=stageNeed(s,p);return !!(st&&st[2].cement&&st[2].agg&&st[2].sand);};
export function stageNeed(s,p){const t=typeOf(s,p.type);return t.stages[p.stage];}

// ---- interactive elements: real work sequence inside foundation/structure stages
export const floorsOf=p=>p.type==='building'?3:p.type==='shop'?1:2;
export const PREP=.45,POUR=.65;
function chunkList(t,p,si){const n=t.stages[si][0];const F=floorsOf(p);let L=null;
 if(/الأساس/.test(n)&&/الهيكل/.test(n)){L=[{k:'f',kind:'found',w:.4,gate:1}];for(let i=0;i<F;i++){L.push({k:'c'+i,kind:'col',fl:i,w:.33/F});L.push({k:'s'+i,kind:'slab',fl:i,w:.27/F,gate:1});}}
 else if(/الأساس/.test(n))L=[{k:'f',kind:'found',w:1,gate:1}];
 else if(/الهيكل|الأدوار/.test(n)){L=[];for(let i=0;i<F;i++){L.push({k:'c'+i,kind:'col',fl:i,w:.55/F});L.push({k:'s'+i,kind:'slab',fl:i,w:.45/F,gate:1});}}
 else if(/المباني/.test(n)){L=[];for(let i=0;i<F;i++)L.push({k:'m'+i,kind:'wall',fl:i,w:1/F});}
 else if(/المحارة|التشطيب/.test(n)){L=[];for(let i=0;i<F;i++)L.push({k:'p'+i,kind:'plaster',fl:i,w:1/F});}
 else if(/الواجهات/.test(n))L=[{k:'fa',kind:'facade',w:1}];
 else if(/الاستلام/.test(n))L=[{k:'h',kind:'handover',w:1,gate:1}];
 if(!L)return null;const tot=L.reduce((a,x)=>a+x.w,0);let c=0;for(const x of L){x.w/=tot;x.c0=c;c+=x.w;x.c1=c;x.si=si;x.key=si+':'+x.k;}return L;}
export function elements(s,p){const t=typeOf(s,p.type);if(!t)return [];const out=[];
 t.stages.forEach((st,si)=>{const L=chunkList(t,p,si);if(!L)return;
  const pos=si<p.stage?1:si>p.stage?0:Math.min(1,(p.acc||0)/st[1]);
  for(const x of L){const loc=Math.max(0,Math.min(1,(pos-x.c0)/(x.c1-x.c0)));const e={...x,pos,loc,weeks:st[1]*x.w,mats:{}};
   for(const m in st[2])e.mats[m]=st[2][m]*x.w;
   const gpos=x.gate?x.c0+x.w*PREP:null;e.gateAcc=gpos==null?null:gpos*st[1];
   if(pos>=x.c1-1e-9)e.state='done';
   else if(pos<=x.c0+1e-9)e.state='notstarted';
   else if(x.gate&&Math.abs(pos-gpos)<1e-7&&!(p.open&&p.open[x.key]))e.state='ready';
   else if(loc<PREP-1e-9)e.state='preparing';else if(loc<POUR-1e-9)e.state='pouring';else e.state='curing';
   e.left=Math.max(0,(x.c1-pos)*st[1]);e.cur=si===p.stage&&pos>=x.c0-1e-9&&pos<x.c1-1e-9;out.push(e);}});
 // the first not-started element of the current stage is "next": the crew starts it when the previous one cures
 return out;}
export function produceConc(s){const lvl=hqLvl(s,'plant');if(lvl<1)return 'محتاج محطة خرسانة في المقر الأول (ترقية المقر ← المحطة).';
 if(s.concWk!==s.week){s.concWk=s.week;s.concN=0;}
 if((s.concN||0)>=lvl)return 'طاقة المحطة الأسبوعية خلصت ('+lvl+' خلطة/أسبوع في مستوى '+lvl+') — وسّعها من المقر.';
 const need={cement:3.5,agg:7,sand:3.5};for(const m in need)if((s.inv[m]||0)<need[m])return 'خامات الخلطة ناقصة: 3.5 طن أسمنت + 7 م³ زلط + 3.5 م³ رمل لكل 10 م³ خرسانة.';
 for(const m in need)s.inv[m]=Math.max(0,(s.inv[m]||0)-need[m]);s.inv.conc=(s.inv.conc||0)+10;s.concN++;
 s.log.unshift('إنتاج خرسانة: خلطة 10 م³ من محطتك (مخزون الخرسانة '+Math.round(s.inv.conc)+' م³).');return null;}
export function openGate(s,p,key){const e=elements(s,p).find(x=>x.key===key);if(!e)return 'العنصر مش موجود';if(e.state!=='ready')return 'العنصر لسه مش جاهز للصب';
 const lack=Object.keys(e.mats).filter(m=>(s.inv[m]||0)<e.mats[m]*.5);p.open=p.open||{};p.open[key]=1;
 return lack.length?'تم اعتماد الصب، بس الخامات ناقصة':null;}
const isPour=e=>['found','col','slab'].includes(e.kind);
const projectDecision=(p,d)=>(p.accountDecisions??=[]).unshift(d);
export function readyPourPlans(s,pid=null){
 if(s.sector!=='contracting'||s.over)return [];
 const stock={...s.inv};
 return s.projects.filter(p=>pid==null||p.id===pid).flatMap(p=>elements(s,p).filter(e=>e.cur&&isPour(e)&&e.state==='ready').map(e=>{
  // Check stock for the pour portion only, reserving it across the batch. No expected delivery counts as stock.
  const needed=Object.entries(e.mats).map(([m,n])=>[m,n*(POUR-PREP)/Math.max(resSpeed(s)*(p.quality||1),1e-9)]);
  const reason=s.event?'في قرار أسبوعي معلّق':s.stopWeek>0||p.hold>0?'الموقع موقوف':capacity(s)<=0?'مفيش طاقم متاح':needed.some(([m,n])=>(stock[m]||0)+1e-9<n)?'الخامات المتاحة مش كفاية':null;
  if(!reason)for(const [m,n] of needed)stock[m]-=n;
  return {pid:p.id,key:e.key,kind:e.kind,fl:e.fl,name:typeOf(s,p.type).name,client:p.client,reason};
 }));
}
export function approveReadyPours(s,pid=null,expected=null){
 const plans=readyPourPlans(s,pid);
 if(expected&&JSON.stringify(expected)!==JSON.stringify(plans.filter(p=>!p.reason).map(p=>[p.pid,p.key])))return null;
 for(const plan of plans){if(plan.reason)continue;const p=byId(s,plan.pid);
  openGate(s,p,plan.key);
  projectDecision(p,{week:s.week,title:'اعتماد خطة الصب',result:'المساعد اعتمد الخطة بأمرك من غير شراء أو توقيع. التنفيذ حسب الجدول.',tone:'good',element:plan.kind, floor:plan.fl});
 }
 return plans;
}
export function manualProjectGate(s,p,key){
 if(!p)return 'المشروع مش موجود';
 const e=elements(s,p).find(x=>x.key===key),msg=openGate(s,p,key);
 if(e?.state==='ready')projectDecision(p,{week:s.week,title:isPour(e)?'اعتماد خطة الصب':'طلب الاستلام',result:msg||'اعتمدت البند يدويًا.',tone:msg?'warn':'good',element:e.kind,floor:e.fl});
 return msg;
}
export const speedCost=(s,e)=>{const wg=wageWeek(s);return Math.round(wg*.35+e.weeks*wg*.08);};
export function expedite(s,p,ci){const c=(p.claims||[])[ci];if(!c||c.paid)return 'المستخلص مش متاح';if(c.exp)return 'طلبت التعجيل قبل كده';if(c.due<=s.week+1)return 'المستخلص هيتصرف الأسبوع الجاي أصلًا';
 const fee=Math.round(c.amt*.02);if(s.cash<fee+wageWeek(s)*1.5)return 'الكاش مش كفاية لرسوم التعجيل ('+fmt(fee)+')';moveCash(s,-(fee),'invoiceFee',p.id);c.due-=1;c.exp=1;projectDecision(p,{week:s.week,title:'تعجيل مستخلص',result:'دفعت '+fmt(fee)+' ج.م. لتقديم الموعد أسبوع.',better:'لو السيولة تغطي الأسبوع، الاستنى يوفر الرسوم.',saving:fee,tone:'warn'});return null;}
export const expediteFee=c=>Math.round(c.amt*.02);
export function speedUp(s,p,key){const e=elements(s,p).find(x=>x.key===key);if(!e||!e.cur||e.state==='ready'||e.state==='done')return 'مفيش حاجة تتسرّع دلوقتي';
 p.sp=p.sp||{};if(p.sp[key])return 'سرّعت العنصر ده قبل كده';const wg=wageWeek(s);const cost=speedCost(s,e);
 if(s.cash<cost+wg*2.5)return 'الكاش مش كفاية للتسريع بأمان ('+fmt(cost)+')';
 const t=typeOf(s,p.type),st=t.stages[p.stage];const gain=Math.min(.5,e.left)*1;const gateStop=e.gateAcc!=null&&p.acc<e.gateAcc-1e-9?e.gateAcc-p.acc:99;
 const add=Math.min(gain,gateStop,st[1]-p.acc);if(add<=1e-6)return 'مفيش حاجة تتسرّع دلوقتي';
 const need={};for(const m in st[2])need[m]=st[2][m]/st[1]*add;for(const m in need)if((s.inv[m]||0)<need[m])return 'الخامات ناقصة للتسريع';
 for(const m in need){s.inv[m]-=need[m];p.matCost=(p.matCost||0)+need[m]*itemPrice(s,m);}moveCash(s,-(cost),'overtime',p.id);p.acc+=add;p.sp[key]=1;return null;}
function pendingGates(t,p,st){
 const chunks=chunkList(t,p,p.stage)||[];
 return chunks.filter(x=>x.gate&&!p.open?.[x.key]).map(x=>({key:x.key,g:(x.c0+x.w*PREP)*st[1]}));
}
// fair crew split across concurrent projects: proportional to each project's crew need,
// capped at its need, surplus redistributed (water-filling). Identical to full speed when crew suffices.
export function allocCrew(s,cap){
 const needs=s.projects.map(p=>NOM*typeOf(s,p.type).size);
 const alloc=needs.map(()=>0);let open=needs.map((n,i)=>n>1e-9?i:-1).filter(i=>i>=0);let used=0;
 for(let it=0;it<8&&open.length&&cap-used>1e-9;it++){
  const rem=cap-used;const sum=open.reduce((a,i)=>a+needs[i]-alloc[i],0);if(sum<=1e-9)break;
  const still=[];for(const i of open){const give=Math.min(needs[i]-alloc[i],rem*(needs[i]-alloc[i])/sum);alloc[i]+=give;if(alloc[i]<needs[i]-1e-9)still.push(i);}
  used=alloc.reduce((a,b)=>a+b,0);open=still;}
 return alloc;}
// ===== Phase 2-A: WBS — each stage splits into work packages with deps; crew splits across ready packages =====
// Pacing is conserved: at full crew a stage takes exactly st[1] weeks, same as the legacy single bar.
// Focus (player-set) shifts crew share between fronts; research speed multiplies progress as before.
function wbsPkgs(w){
 if(w<=2)return [{n:'التنفيذ',share:1,deps:[]}];
 if(w<=4)return [{n:'التجهيز والإعداد',share:0.25,deps:[]},{n:'التنفيذ الرئيسي',share:0.45,deps:[0]},{n:'الإكمال',share:0.3,deps:[1]}];
 if(w<=7)return [{n:'التجهيز والإعداد',share:0.2,deps:[]},{n:'التنفيذ (أ)',share:0.3,deps:[0]},{n:'التنفيذ (ب)',share:0.3,deps:[0]},{n:'الإكمال والمراجعة',share:0.2,deps:[1,2]}];
 return [{n:'التجهيز والإعداد',share:0.15,deps:[]},{n:'التنفيذ (أ)',share:0.25,deps:[0]},{n:'التنفيذ (ب)',share:0.25,deps:[0]},{n:'التنفيذ (ج)',share:0.2,deps:[1,2]},{n:'الإكمال والمراجعة',share:0.15,deps:[3]}];}
export function wbsInit(s,p){const t=typeOf(s,p.type);
 p.wbs=[];for(let si=0;si<t.stages.length;si++){const tpl=wbsPkgs(t.stages[si][1]);
  tpl.forEach((x,li)=>{p.wbs.push({id:p.wbs.length+1,stage:si,li,name:x.n,share:x.share,deps:x.deps,acc:0,done:false});});}
 for(const x of p.wbs)if(x.stage<p.stage){x.acc=x.share*t.stages[x.stage][1];x.done=true;}
 let rem=Math.max(0,p.acc||0);
 for(const x of p.wbs.filter(y=>y.stage===p.stage)){const tot=x.share*t.stages[p.stage][1];const a=Math.min(tot,rem);x.acc=a;rem-=a;if(x.acc>=tot-1e-9)x.done=true;}
 return p.wbs;}
export const wbsStage=(s,p,si)=>{if(!p.wbs)wbsInit(s,p);return p.wbs.filter(x=>x.stage===si);};
export function setWbsFocus(s,pid,pkgId){const p=s.projects.find(x=>x.id===pid);if(!p)return 'المشروع مش موجود';
 if(!p.wbs)wbsInit(s,p);const pk=p.wbs.find(x=>x.id===pkgId);if(!pk||pk.done)return 'الحزمة غير موجودة أو خلصت';
 p.focus=(p.focus===pkgId)?null:pkgId;return null;}
function projectProgress(s,p,capLeft){
 if(p.hold>0){p._eff=0;p.hold--;p.stuck='حدث موقع';p.wait=true;return {used:0,eff:0};}
 const t=typeOf(s,p.type);const st=t.stages[p.stage];const need=NOM*t.size;p._eff=0;
 if(!p.wbs)wbsInit(s,p);
 const cur=p.wbs.filter(x=>x.stage===p.stage);
 const old0=p.acc||0;let gates=pendingGates(t,p,st);
 const held=gates.find(x=>Math.abs(old0-x.g)<1e-7);
 if(held){(p.open=p.open||{})[held.key]=1;gates=gates.filter(x=>x!==held);if(!s.offlineMode){p.gateLate=(p.gateLate||0)+1;projectDecision(p,{week:s.week,title:'اعتماد متأخر',result:'الاعتماد اتأجل للدورة التالية؛ طاقة الطاقم للبند اتخفضت للنص في الدورة دي.',better:'اعتمد البند الجاهز قبل تقديم الأسبوع لتجنب خصم الطاقة.',tone:'warn'});}}
 // Carry was already funded and worked in an earlier week. Apply it first, stopping at the next approval.
 const limit=gates.find(x=>x.g>old0+1e-9)?.g??st[1];
 const applyCarry=Math.min(p.carry||0,Math.max(0,limit-old0));
 if(applyCarry>0){let add=applyCarry;for(const x of cur){if(add<=1e-12)break;
   const tot=x.share*st[1],a=Math.min(Math.max(0,tot-x.acc),add);x.acc+=a;add-=a;if(x.acc>=tot-1e-9){x.acc=tot;x.done=true;}}
  p.carry=Math.max(0,p.carry-(applyCarry-add));}
 const ready=cur.filter(x=>!x.done&&x.deps.every(d=>cur[d].done));
 if(!ready.length&&cur.every(x=>x.done)){p.acc=st[1];p.carry=0;delete p.gateWait;p.stuck=null;p.wait=false;return {used:0,eff:0};}
 // A late online approval costs crew time, before stock is consumed. It does not erase paid work.
 const q=(p.quality||1)*resSpeed(s)*(p._concWk===s.week?1.03:1);
 const perUnit={};for(const m in st[2])perUnit[m]=st[2][m]/st[1];
 const crewLimit=Math.max(0,Math.min(1,capLeft/Math.max(need,1e-9)))*(held&&!s.offlineMode ? .5 : 1);
 let remaining=Math.min(crewLimit,Math.max(0,limit-cur.reduce((a,x)=>a+x.acc,0))/Math.max(q,1e-9)),effSum=0,matShort=false;
 for(let guard=0;guard<12&&remaining>1e-9;guard++){
  const readyNow=cur.filter(x=>!x.done&&x.deps.every(d=>cur[d].done)); // re-evaluated each pass: packages completed mid-week unlock their dependents
  if(!readyNow.length)break;
  const wsum=readyNow.reduce((a,x)=>a+(p.focus===x.id?1.25:1),0);let used=0;
  for(const x of readyNow){const tot=x.share*st[1];const remW=Math.max(0,tot-x.acc);
   let effX=Math.min(remaining*(p.focus===x.id?1.25:1)/wsum,remW/Math.max(q,1e-9));
   if(effX<=1e-12)continue;
   let matF=1;for(const m in perUnit){const dm=perUnit[m]*effX;if(dm>0)matF=Math.min(matF,s.inv[m]/dm);}
   if(matF<0.999)matShort=true;
   effX*=Math.min(1,matF);
   for(const m in perUnit){const dq=perUnit[m]*effX;s.inv[m]=Math.max(0,s.inv[m]-dq);p.matCost=(p.matCost||0)+dq*itemPrice(s,m);}
   x.acc+=effX*q;if(x.acc>=tot-1e-9){x.acc=tot;x.done=true;}
   used+=effX;}
  remaining-=used;effSum+=used;if(used<=1e-12)break;}
 p.acc=cur.reduce((a,x)=>a+x.acc,0);
 // No new work crosses an approval. Keep an explicit marker only for the gate reached this week.
 const atGate=gates.find(x=>Math.abs(p.acc-x.g)<1e-7);
 if(atGate)p.gateWait=atGate.key;else delete p.gateWait;
 const done=cur.every(x=>x.done);
 if(done)p.carry=0;
 p.stuck=done||atGate?null:capLeft<=1e-9?'عمالة':effSum<crewLimit*0.5&&matShort?'خامات':null;
 p.wait=!!p.stuck;p._eff=effSum;
 return {used:capLeft>0?Math.min(capLeft,need):0,eff:effSum};}
export const EVENTS={
 price:{sectors:null,tip:'نصيحة المستشار: لو عندك كاش، الشراء الآن قبل الزيادة يوفر 12% من تكلفة الخامة للأسابيع القادمة، وهو القرار الأفضل غالبًا.',make:s=>{const m=pick(s,pack(s).materials);const v=sv(s,'price',{mat:PRICES.items[m].label});return {...v,m};},
  apply:(s,e,i)=>{const m=e.m;const old=itemPrice(s,m);s.market.idx[m]*=1.12;if(i===0){const q=Math.max(1,Math.ceil(needPerWeek(s,m)*4));const c=old*q;if(c<=s.cash){moveCash(s,-(c),'materials');s.inv[m]+=q;s.dir.hoard++;return 'اشتريت '+q+' بالسعر القديم.';}return 'الكاش مش كفاية للشراء.';}return 'السعر زاد وانت استنيت.';}},
 sick:{when:s=>Object.values(s.staff).some(n=>n>0),tip:'نصيحة المستشار: دفع البدل أرخص غالبًا من أسبوعين إنتاجية ناقصة 30%، خصوصًا لو عندك مشاريع بمهل تسليم.',make:s=>{const crew=Object.values(s.staff).reduce((a,b)=>a+b,0);const c=Math.min(8000,Math.max(1200,Math.round((1000+350*crew)/100)*100));const v=sv(s,'sick',{amount:fmt(c),company:s.name});return {...v,c};},apply:(s,e,i)=>{if(i===0){if(s.cash<e.c){s.sickWeeks=2;return 'الكاش مش كفاية للبدل — الإنتاجية هتقل أسبوعين.';}moveCash(s,-(e.c),'event');return 'دفعت '+fmt(e.c)+'.';}s.sickWeeks=2;return 'الإنتاجية هتقل أسبوعين.';}},
 latepay:{when:s=>s.projects.length>0||receivables(s)>0,tip:'نصيحة المستشار: الموافقة تكسبك سمعة +1 والرفض يخصم 2. وازنها مع احتياجك الحالي للكاش؛ لو الكاش مضغوط والدفعة كبيرة، الرفض مفهوم.',make:s=>sv(s,'latepay',{}),apply:(s,e,i)=>{if(i===0){s.rep+=1;s.dir.late++;return 'وافقت. السمعة +1.';}s.rep-=2;return 'رفضت. السمعة -2.';}},
 viral:{sectors:['restaurants'],tip:'نصيحة المستشار: +4 سمعة مقابل 8000 استثمار ممتاز لو الكاش يسمح؛ السمعة ترفع زبائن الصالة وفرص كسب العقود.',make:s=>sv(s,'viral',{amount:fmt(8000),company:s.name}),apply:(s,e,i)=>{if(i===0&&s.cash>=8000){moveCash(s,-(8000),'event');s.rep+=4;return 'السمعة +4.';}s.rep+=1;return 'السمعة +1 بس.';}},
 award:{when:()=>false,tip:'نصيحة المستشار: الإسناد المباشر جاي من سمعتك بس — هامش أعلى من غير منافسة. اقبله لو عندك طاقة فاضية، واعتذر بلباقة لو مش قادر عشان متضرش العلاقة.',apply:(s,e,i)=>{const a=e.awd;const P=pack(s);
  if(i!==0){s.awdCd=s.week+3;return 'اعتذرت بلباقة. العلاقة محفوظة والسمعة ماتأثرتش.';}
  const pr={accountFrom:s.week,id:s.nid++,type:a.type,client:a.client,gov:a.gov,price:a.price,stage:0,acc:0,paid:0,advance:a.price*P.terms.advance,ret:a.price*P.terms.retention,started:s.week,deadline:a.deadline,snap:[],quality:1,costToDate:0};pr.payAmt=paySchedule(s,typeOf(s,a.type),a.price);
  s.projects.push(pr);e.pid=pr.id;moveCash(s,pr.advance,'contract',pr.id);pr.paid+=pr.advance;(pr.pays=pr.pays||[]).push({week:s.week,amt:Math.round(pr.advance),kind:'مقدم'});
  const mob=a.gov?mobCostFor(s,a.gov,a.price):0;if(mob>0){moveCash(s,-(mob),'mobilization',pr.id);pr.mobCost=mob;}
  s.awdCd=s.week+6;s.dir.awd=(s.dir.awd||0)+1;s.dir.c=(s.dir.c||0)+1;
  return 'قبلت! المقدم '+fmt(pr.advance)+' دخل حسابك'+(mob>0?' (خصم تجهيز ونقل '+fmt(mob)+')':'')+'. سمعتك ('+Math.round(s.rep)+') جابت الشغل ده من غير منافسة.';}},
 foodsafe:{sectors:['restaurants'],tip:'نصيحة المستشار: التفتيش الصحي على المطاعم بيتكرر — تظبيط الأوراق والنظافة أرخص مؤكدًا من الغرامة وخصم السمعة لو حصلت.',make:s=>{const fee=Math.min(3500,Math.max(900,Math.round(wageWeek(s)*0.5/100)*100));const fine=Math.round(fee*2.5/100)*100;const v=sv(s,'foodsafe',{amount:fmt(fee),fine:fmt(fine)});return {...v,fee,fine};},apply:(s,e,i)=>{if(i===0&&s.cash>=e.fee){moveCash(s,-(e.fee),'event');return 'الأوراق والنظافة سليمة.';}if(rnd(s)<0.35){moveCash(s,-(e.fine),'event');s.rep-=1;return 'غرامة '+fmt(e.fine)+' والسمعة -1.';}return 'عدت المرة دي.';}},
 supplier:{sectors:['restaurants'],tip:'المورد البديل بيحافظ على الخدمة. لو فعّلت بند الاستبدال، فرق السعر على المورد المتأخر، وعليك رسوم تدبير بسيطة.',make:s=>{const ms=['meat','chicken','veg'];const m=pick(s,ms);const q=Math.max(5,Math.ceil(needPerWeek(s,m)*1.5));const c=Math.round(itemPrice(s,m)*q*0.3/100)*100;const v=sv(s,'supplier',{mat:PRICES.items[m].label,amount:fmt(c)});return {...v,m,q,c,o:[...v.o,replacementLabel(c)]};},apply:(s,e,i)=>{
  if(i===2){const replacement=settleSupplierReplacement(s,e,PRICES.items[e.m].label);if(replacement){s.inv[e.m]=(s.inv[e.m]||0)+e.q;return replacement+' الخامات وصلت من المورد الجديد.';}}
  if(i===0){if(s.cash<e.c){s.slowWeek=1;return 'الكاش مش كفاية للمورد البديل — الطلبات هتقل الأسبوع ده.';}moveCash(s,-(e.c),'materials');s.inv[e.m]=(s.inv[e.m]||0)+e.q;return 'وصلت الخامات من المورد البديل ('+fmt(e.c)+' فرق سعر).';}
  s.slowWeek=1;return (i===2?'الكاش مش كفاية لرسوم الاستبدال. ':'')+'استنيت المورد، والطلبات هتقل الأسبوع ده.';}},
 hygiene:{sectors:['restaurants'],when:s=>s.week>=4,tip:'نصيحة المستشار: شكوى النظافة بتنتشر بسرعة في المنطقة — التنظيف العميق والتعويض بيوقفوا الكلام؛ التجاهل بيخصم سمعة 2.',make:s=>{const c=Math.min(2500,Math.max(600,Math.round(wageWeek(s)*0.3/100)*100));const v=sv(s,'hygiene',{amount:fmt(c)});return {...v,c};},apply:(s,e,i)=>{if(i===0&&s.cash>=e.c){moveCash(s,-(e.c),'event');s.rep+=0.5;s.morale=Math.min(100,morale(s)+2);return 'تنظيف عميق وتعويض الزبون — الموضوع اتقفل وسمعتك سليمة.';}s.rep-=2;return 'اتجاهلت الشكوى — الكلام انتشر. السمعة -2.';}},
 season:{sectors:['restaurants'],when:s=>s.week>=3,tip:'نصيحة المستشار: الموسم بيعني طلب +40% الأسبوع الجاي. التخزين المسبق بالسعر الحالي هو اللي بيحوّل الذروة لربح فعلي — من غير مخزون الذروة بتضيع.',make:s=>{const w=pack(s).walkin;let cost=0;const list={};for(const m in w.matPerCover){const q=Math.ceil(seatsOf(s)*w.turns*7*0.95*1.4*w.matPerCover[m]);if(q>0){list[m]=q;cost+=q*itemPrice(s,m);}}cost=Math.round(cost/100)*100;const v=sv(s,'season',{amount:fmt(cost)});return {...v,list,cost};},apply:(s,e,i)=>{if(i===0){if(s.cash<e.cost)return 'الكاش مش كفاية للتخزين — الموسم هيجي من غير استعداد.';moveCash(s,-(e.cost),'materials');for(const m in e.list)s.inv[m]=(s.inv[m]||0)+e.list[m];s.boostWeek=1;return 'خزّنت للموسم ('+fmt(e.cost)+') — الطلب الجاي +40% وانت جاهز.';}return 'عدّيت الموسم من غير تخزين.';}},
 delivery:{w:0.5,sectors:['restaurants'],when:s=>s.week>=6&&!s.delivery,tip:'نصيحة المستشار: الدليفري بيزود الطلبات 25% بس بياخد عمولة 15% من كل فاتورة — صافي كسب ~6% على الإيراد، وبيستهلك خامات أكتر. لو هامشك كويس والمخزن مظبوط، غالبًا كسبان.',make:s=>sv(s,'delivery',{}),apply:(s,e,i)=>{if(i===0){s.delivery=true;return 'اتفعلت خدمة الدليفري: طلبات +25% بعمولة 15% على كل فاتورة (تقدر تلغيها من كارت الواجهة).';}return 'رفضت — الصالة زي ما هي.';}},
 kitchen:{w:0.5,sectors:['restaurants'],when:s=>s.equip.length>0,tip:'نصيحة المستشار: المعدة المعطلة بتخسّرك ميزتها (+طاقة الخدمة) لمدة أسبوعين لو ما صلحتش — قارن التصليح بخسارة الزبائن.',make:s=>{const id=pick(s,s.equip);const q=pack(s).equipment.find(x=>x.id===id);const c=Math.round(q.cost*0.08/100)*100;const v=sv(s,'kitchen',{amount:fmt(c)});return {...v,eq:id,c};},apply:(s,e,i)=>{const q=pack(s).equipment.find(x=>x.id===e.eq);if(i===0){if(s.cash<e.c){s.eqDown={id:e.eq,until:s.week+2};return 'الكاش مش كفاية للتصليح — '+q.name+' معطلة أسبوعين.';}moveCash(s,-(e.c),'maintenance');return 'اتصلحت '+q.name+' ('+fmt(e.c)+') ورجعت شغالة.';}s.eqDown={id:e.eq,until:s.week+2};return q.name+' معطلة أسبوعين — طاقة الخدمة ناقصة.';}},
 weather:{sectors:['contracting'],when:s=>s.projects.some(p=>p.stage<typeOf(s,p.type).stages.length),tip:'نصيحة المستشار: الصب في موجة أمطار يخرب جودة الخرسانة ويخصم سمعة 1؛ الوقف أسبوع واحد عادة أرخص من سمعة أقل وتسليم متأخر.',make:s=>sv(s,'weather',{}),apply:(s,e,i)=>{if(i===0){s.stopWeek=1;return 'الشغل واقف الأسبوع الجاي.';}s.rep-=1;return 'كملت. السمعة -1 لمشاكل جودة.';}},
 inspect:{when:s=>s.projects.some(p=>p.stage<typeOf(s,p.type).stages.length),tip:'نصيحة المستشار: تظبيط الأوراق أرخص مؤكدًا من الغرامة لو حصلت، والتفتيش بيتكرر كل تلت سنة تقريبًا مش كل أسبوع.',make:s=>{const fee=Math.min(4000,Math.max(1200,Math.round(wageWeek(s)*0.6/100)*100));const fine=Math.round(fee*2.5/100)*100;const v=sv(s,'inspect',{amount:fmt(fee),fine:fmt(fine)});return {...v,fee,fine};},apply:(s,e,i)=>{if(i===0&&s.cash>=e.fee){moveCash(s,-(e.fee),'event');return 'الأوراق سليمة.';}if(rnd(s)<0.35){moveCash(s,-(e.fine),'event');return 'غرامة '+fmt(e.fine)+'.';}return 'عدت.';}},
 poach:{tip:'نصيحة المستشار: مطابقة العرض بتكلف ~6 أسابيع أجر فني واحد وبيحافظ على الخبرة اللي بنيتها؛ السماح بالرحيل أوفر كاش دلوقتي بس بيخصم فني وخبرة ومعنويات. لو المعنويات فوق 75 غالبًا الطاقم هيرفض العرض من نفسه.',make:s=>{const P=pack(s);const rs=P.needRoles.filter(r=>s.staff[r]>0);const r=rs.length?pick(s,rs):P.needRoles[0];
  const c=pick(s,s.comp);const amt=fmt(Math.round(P.roles[r].wage/4.33*6/1000)*1000);const v=sv(s,'poach',{comp:c.n,role:P.roles[r].name,amount:amt});return {...v,r};},
  apply:(s,e,i)=>{const P=pack(s);const r=e.r;
   if(morale(s)>=75&&rnd(s)<0.6)return 'الطاقم رفض العرض من نفسه — الولاء عالي بفضل المعنويات ('+morale(s)+').';
   if(i===0){const cost=Math.round(P.roles[r].wage/4.33*6/1000)*1000;
    if(s.cash<cost){if(s.staff[r]>0)s.staff[r]--;s.morale=Math.max(5,morale(s)-6);return 'الكاش مش كفاية لمطابقة العرض، فمشي واحد من الطاقم.';}
    moveCash(s,-(cost),'event');s.morale=Math.min(100,morale(s)+5);return 'طابقت العرض ('+fmt(cost)+'). الطاقم فضل ومعنوياته ارتفعت.';}
   if(s.staff[r]>0)s.staff[r]--;if(s.exp&&s.exp[r]>0)s.exp[r]--;s.morale=Math.max(5,morale(s)-6);
   return 'مشي واحد من طاقم '+P.roles[r].name+'. المعنويات -6.';}},
 concrete:{w:0.35,sectors:['contracting'],when:s=>s.projects.some(p=>pourStage(s,p))&&!(s.inv.conc>=10&&hqLvl(s,'plant')>0),tip:'نصيحة المستشار: عقد التوريد فيه شرط جزائي — تفعيله بيخلي المورد يعوضك ويورد الأسبوع الجاي، والتوريد العاجل بفرق سعر بيحافظ على الميعاد والمستخلصات. قارن الفرق بتكلفة أسبوع تأخير ناقص التعويض. لو محطتك جاهزة وعندك خرسانة كفاية، المورد الخارجي مش هيوقفك.',make:s=>{const ps=s.projects.filter(p=>pourStage(s,p));if(!ps.length)return null;const p=pick(s,ps);const st=stageNeed(s,p);const mat=Object.entries(st[2]).filter(([m])=>['cement','sand','agg'].includes(m)).reduce((a,[m,q])=>a+q*itemPrice(s,m)/st[1],0);const c=Math.max(500,Math.round(mat*0.08/100)*100);const v=sv(s,'concrete',{project:typeOf(s,p.type).name,client:p.client,amount:fmt(c)});const credit=Math.round(mat*SUP_PEN_WEEK);return {...v,pid:p.id,stage:p.stage,c,credit,o:['مورد بديل عاجل (فرق '+fmt(c)+' ج.م)','تفعيل الشرط الجزائي (تعويض '+fmt(credit)+' ج.م، تأجيل أسبوع)',replacementLabel(c)]};},
  apply:(s,e,i)=>{const p=s.projects.find(x=>x.id===e.pid);if(!p||(e.stage!=null&&e.stage!==p.stage))return 'الصبة دي مبقتش مطلوبة، مفيش تأثير.';
   if(i===2){const replacement=settleSupplierReplacement(s,e,'الخرسانة');if(replacement)return replacement+' مفيش تأجيل من المورد لو الموقع جاهز.';}
   if(i===0){if(s.cash<e.c){const comp0=e.credit??Math.round(e.c*0.5);moveCash(s,comp0,'supplierRefund',p.id);p.hold=(p.hold||0)+1;return 'الكاش مش كفاية للتوريد العاجل — فعّلت الشرط الجزائي: المورد دفع تعويض '+fmt(comp0)+' والصبة اتأجلت أسبوع.';}moveCash(s,-(e.c),'maintenance',p.id);return 'دفعت '+fmt(e.c)+' وحجزت مورد بديل. الصب يكمل في معاده لو تجهيزات الموقع والخامات جاهزة.';}
   const comp=e.credit??Math.round(e.c*0.5);moveCash(s,comp,'supplierRefund',p.id);p.hold=(p.hold||0)+1;s.log.unshift('شرط جزائي على مورد الخرسانة: تعويض '+fmt(comp)+' عن تأخير صبة '+typeOf(s,p.type).name+'.');
   return (i===2?'الكاش مش كفاية لرسوم الاستبدال. ':'')+'فعّلت الشرط الجزائي: المورد دفع تعويض '+fmt(comp)+' والتوريد اتأكد للأسبوع الجاي (وقف أسبوع).';}},
 equip:{w:0.5,sectors:['contracting'],when:s=>s.projects.length>0,tip:'نصيحة المستشار: الإصلاح الفوري غالبًا أوفر من نقص الطاقة أسبوعين لو عندك مشاريع شغالة، لأن الأجور بتتدفع سواء اشتغلنا أو لأ. رقّي الورشة عشان تقلل الصيانة.',make:s=>{const c=Math.round((6000+s.week*150)/1000)*1000;const v=sv(s,'equip',{amount:fmt(c)});return {...v,c};},
  apply:(s,e,i)=>{if(i===0){if(s.cash<e.c){s.equipDown=2;return 'الكاش مش كفاية للإصلاح الفوري — الطاقة هتقل أسبوعين.';}moveCash(s,-(e.c),'maintenance');return 'اتصلحت فورًا ('+fmt(e.c)+').';}s.equipDown=2;return 'الطاقة أقل 15% لمدة أسبوعين لحد ما المعدة تتصلح.';}},
 consult:{w:0.5,sectors:['contracting'],when:s=>s.projects.some(p=>p.acc>0.5),tip:'نصيحة المستشار: إعادة التنفيذ بتضيع شغل بس بترفع السمعة (+1) وبتحمي سجل الجودة؛ التسوية أسرع وبتكلف كاش. لو المشروع قريب من ميعاد التسليم، التسوية غالبًا أرخص من غرامة التأخير.',make:s=>{const ps=s.projects.filter(p=>p.acc>0.5);const p=pick(s,ps);const t=typeOf(s,p.type);const c=Math.max(5000,Math.round(p.price*0.015/1000)*1000);const v=sv(s,'consult',{project:t.name,client:p.client,stage:t.stages[p.stage][0],amount:fmt(c)});return {...v,pid:p.id,c};},
  apply:(s,e,i)=>{const p=s.projects.find(x=>x.id===e.pid);if(!p)return 'المشروع خلص خلاص.';
   if(i===0){if(p.wbs)for(const x of p.wbs){if(x.stage===p.stage&&!x.done){x.acc*=0.5;}}p.acc=(p.acc||0)*0.5;s.rep=clamp(s.rep+1,0,100);return 'أعدت التنفيذ بشكل سليم — السمعة +1، وتقدم المرحلة نزل للنص.';}
   if(s.cash<e.c){if(p.wbs)for(const x of p.wbs){if(x.stage===p.stage&&!x.done){x.acc*=0.5;}}p.acc=(p.acc||0)*0.5;return 'الكاش مش كفاية للتسوية — اضطررت لإعادة التنفيذ.';}
   moveCash(s,-(e.c),'event',p.id);return 'اتفقت مع الاستشاري ('+fmt(e.c)+') والبند اتقبل.';}},
 raise:{w:0.5,when:s=>{ensureRoster(s);return s.emps.length>0;},tip:'نصيحة المستشار: الموافقة على علاوة فردية (~8% مرتبه) بتحافظ على أعلى مهارة عندك وترفع المعنويات؛ الرفض أوفر كاش بس بيخفض المعنويات، وتاني رفض لنفس الشخص بيعني استقالة. قارن تكلفة العلاوة السنوية بتكلفة تدريب بديل جديد.',make:s=>{const P=pack(s);const es=s.emps.filter(e=>s.week>=(e.raiseCd||0));const e=(es.length?es:s.emps).slice().sort((a,b)=>b.skill-a.skill||a.id-b.id)[0];e.raiseCd=s.week+14;const nw=Math.round(P.roles[e.role].wage/4.33*e.wMul*1.08);const v=sv(s,'raise',{name:e.name,role:P.roles[e.role].name,skill:Math.round(e.skill*100)+'%',wage:fmt(nw)});return {...v,empId:e.id};},
  apply:(s,e,i)=>{const P=pack(s);const emp=(s.emps||[]).find(x=>x.id===e.empId);if(!emp)return 'الموظف مشي أصلًا.';
   if(i===0){emp.wMul=Math.round(emp.wMul*1.08*100)/100;emp.ref=0;s.morale=Math.min(100,morale(s)+3);return 'وافقت على علاوة '+emp.name+' (مرتبه بقى '+fmt(Math.round(P.roles[emp.role].wage/4.33*emp.wMul))+'/أسبوع). المعنويات ارتفعت.';}
   emp.ref=(emp.ref||0)+1;s.morale=Math.max(5,morale(s)-3);
   if(emp.ref>=2){s.staff[emp.role]--;s.emps=s.emps.filter(x=>x.id!==emp.id);return 'رفضت تاني، ف'+emp.name+' قرر ما يجددش عقده ومشي.';}
   return 'رفضت العلاوة. '+emp.name+' هيكمل بعقده الحالي، بس متضايق — رفض تاني عند التجديد هيعني رحيل.';}},
 subcon:{w:0.5,sectors:['contracting'],when:s=>s.projects.length>0,tip:'نصيحة المستشار: العقد الموقّع مع مقاول الباطن فيه شرط جزائي — تطبيقه بيرجعه للجدول بوقف أسبوع واحد من غير ما تدفع مليم. بدل التسريع أسرع بس بفلوس.',make:s=>{const p=pick(s,s.projects);const c=Math.max(5000,Math.round(p.price*0.02/1000)*1000);const v=sv(s,'subcon',{project:typeOf(s,p.type).name,client:p.client,amount:fmt(c)});return {...v,pid:p.id,c};},
  apply:(s,e,i)=>{const p=s.projects.find(x=>x.id===e.pid);if(!p)return 'المشروع خلص خلاص.';
   if(i===0){if(s.cash<e.c){p.hold=(p.hold||0)+2;return 'الكاش مش كفاية لبدل التسريع — وقف أسبوعين.';}moveCash(s,-(e.c),'overtime',p.id);return 'مقاول الباطن رجع للجدول ('+fmt(e.c)+').';}
   if(i===1){p.hold=(p.hold||0)+1;return 'طبّقت الشرط الجزائي في العقد — مقاول الباطن اتنبه ورجع يشتغل (وقف أسبوع واحد بس، ومن غير ما تدفع).';}
   p.hold=(p.hold||0)+2;return 'المشروع واقف أسبوعين بسبب مقاول الباطن.';}}};
export function needPerWeek(s,m){let n=0;for(const p of s.projects){const st=stageNeed(s,p);if(st[2][m])n+=st[2][m]/st[1];}const w=pack(s).walkin;if(w&&w.matPerCover[m])n+=seatsOf(s)*w.turns*7*0.6*w.matPerCover[m];return n;}
const replacementFee=c=>Math.min(c,Math.round(c*0.05));
const replacementLabel=c=>'تعاقد مع مورد جديد (فرق '+fmt(c)+' ج.م على القديم، عليك '+fmt(replacementFee(c))+' رسوم)';
// A failed delivery has its own settlement. Never debit a different order's invoice.
function settleSupplierReplacement(s,e,supply){const fee=replacementFee(e.c);if(s.cash<fee)return null;
 moveCash(s,-(fee),'supplierReplacement',e.pid??null);const rows=s.supplySettlements=s.supplySettlements||[];
 rows.unshift({week:s.week,supply,projectId:e.pid??null,replacementExtra:e.c,oldSupplierDebit:e.c,fee});if(rows.length>20)rows.pop();
 s.log.unshift('تسوية مورد '+supply+': فرق البديل '+fmt(e.c)+' اتخصم من حساب المورد المتأخر. رسوم التدبير '+fmt(fee)+' عليك.');
 return 'اتعاقدت مع مورد جديد. اتخصم فرق السعر '+fmt(e.c)+' من حساب المورد المتأخر؛ دفعت '+fmt(fee)+' رسوم تدبير بس.';}
export function eventOptions(e){if(!e)return [];const opts=Array.isArray(e.o)?e.o:[];
 return ((e.id==='concrete'||e.id==='supplier')&&opts.length===2&&Number.isFinite(e.c))?[...opts,replacementLabel(e.c)]:opts;}
// Contextual scenarios extend the same event slot; legacy events and saved options still resolve.
export const contextualCases=Object.fromEntries(CASES.map(c=>[c[0],c]));
const byId=(s,id)=>id==null?undefined:s.projects.find(p=>p.id===id)||s.done.find(p=>p.id===id);
function caseContext(s,gate){
 const working=s.projects.find(p=>stageNeed(s,p));
 const overdue=s.projects.find(p=>s.week>=p.started+p.deadline-3);
 const claim=[...s.projects,...s.done].flatMap(p=>(p.claims||[]).map((c,ci)=>({p,c,ci}))).find(o=>!o.c.paid&&o.c.due>s.week+1&&!o.c.exp);
 const bill=(s.bills||[]).map((b,i)=>({b,i})).sort((a,b)=>a.b.due-b.b.due)[0];
 const equipment=s.equip.find(e=>!(s.eqDown?.id===e&&s.eqDown.until>s.week));
 const worker=(s.emps||[]).find(e=>e.skill<1.2&&s.week>=(e.trCd||0));
 const cargo=(s.orders||[]).find(o=>!o.late);
 const order=(s.orders||[]).indexOf(cargo);
 const base={pid:working?.id??null,eq:equipment??null,staff:worker?.id??null,bill:bill?.i??null,order:order>=0?order:null,claim:claim?[claim.p.id,claim.ci]:null};
 const out=(name,extra={})=>({...base,name,...extra});
 if(gate==='equip'||gate==='restaurantEquip'){if(!equipment||gate==='restaurantEquip'&&!pack(s).walkin)return null;return out(pack(s).equipment.find(e=>e.id===equipment).name);}
 if(['project','lateProject','largeProject'].includes(gate)){
  const p=gate==='lateProject'?overdue:gate==='largeProject'?s.projects.find(p=>(stageNeed(s,p)?.[1]||0)>=4):working;
  return p?out(typeOf(s,p.type).name,{pid:p.id}):null;
 }
 if(gate==='claim')return claim?out(claim.c.name,{pid:claim.p.id}):null;
 if(gate==='bill')return bill?out(PRICES.items[bill.b.mat].label+' · '+fmt(bill.b.amt)+' ج.م.'):null;
 if(gate==='loan')return s.loan?.bal>0?out('قرض قائم '+fmt(s.loan.bal)+' ج.م.'):null;
 if(gate==='orders')return cargo?out(PRICES.items[cargo.mat].label+' · أسبوع '+cargo.arrive):null;
 if(gate==='train')return worker?out(worker.name):null;
 if(gate==='morale')return morale(s)<59&&Object.values(s.staff).some(Boolean)?out('معنويات '+morale(s)+'/100'):null;
 if(gate==='lowCash')return wageWeek(s)>0&&s.cash<wageWeek(s)*6?out('احتياطي أقل من ٦ أسابيع'):null;
 if(gate==='restaurant')return pack(s).walkin?out('صالة المطعم'):null;
 if(gate==='overstock')return stockLoad(s)>whCap(s)?out('حمولة '+Math.round(stockLoad(s))+' / '+whCap(s)):null;
 if(gate==='facility'){const job=hqActive(s).find(j=>j.due>s.week);return job?out(HQ_B[job.id].name,{upgrade:job.id}):null;}
 if(gate==='hungry')return !working&&s.offers.length?out('لا توجد مشاريع شغالة'):null;
 if(gate==='tax')return (13-s.week%13)%13<3?out('استحقاق أسبوع '+payables(s).taxDueWeek):null;
 if(!pack(s).materials.includes(gate))return null;
 const n=needPerWeek(s,gate)-(s.inv[gate]||0)-(s.orders||[]).filter(o=>o.mat===gate&&o.arrive<=s.week).reduce((a,b)=>a+b.qty,0);
 return n>0?out(PRICES.items[gate].label,{mat:gate,qty:Math.ceil(n*10)/10}):null;
}
export function contextEvent(s,id){
 const row=contextualCases[id];if(!row)return null;const [,gate,t,a,ac,b,bc]=row,C=caseContext(s,gate);if(!C)return null;
 const cost=Math.max(300,Math.min(6000,Math.round(wageWeek(s)*.18/50)*50));
 const charges={service:cost,rental:cost*2,overtime:cost*2,siteCheck:cost,extensionPaid:cost,bonus:cost,restaurantCheck:cost,warehouseReview:cost};
 const quote=(label,k)=>charges[k]?`${label} (${fmt(charges[k])} ج.م.)`:label;
 return {id,t,x:'الحالة الحالية: '+C.name+'. القرار ده مرتبط ببيانات شركتك الأسبوع ده.',o:[quote(a,ac),quote(b,bc)],codes:[ac,bc],c:cost,...C};
}
function queueOutcome(s,record,kind,data={},delay=1){
 const jobs=s.caseJobs=s.caseJobs||[];
 if(jobs.length>=24)return 'قائمة المتابعات ممتلئة؛ ما اتضافتش متابعة جديدة.';
 const due=s.week+delay;jobs.push({decision:record.id,kind,due,data});record.pending=(record.pending||0)+1;
 return 'متابعة أسبوع '+due+'.';
}
function accountEventPid(e){
 const gate=contextualCases[e.id]?.[1];
 if(gate==='claim')return e.claim?.[0];
 return ['project','lateProject','largeProject'].includes(gate)||['award','concrete','subcon','consult'].includes(e.id)?e.pid:undefined;
}
function applyContext(s,e,i,record){
 const code=e.codes[i],p=byId(s,e.pid),active=p&&!p.finished?p:null;
 const result=(msg)=>msg||'اتنفّذ القرار.';
 const funded=(n,k='event')=>{if(s.cash-n<wageWeek(s)*1.5)return false;moveCash(s,-n,k,accountEventPid(e)??null);return true;};
 const fail='القرار ما اتنفذش: الرصيد ما يغطيش التكلفة مع احتياطي الأجور.';
 const track=(k,data={},n=1)=>queueOutcome(s,record,k,{pid:e.pid,eq:e.eq,...data},n);
 const onClaim=(f)=>{const q=e.claim&&byId(s,e.claim[0]);return q?result(f(q,e.claim[1])):'مفيش مستخلص مؤهل دلوقتي.';};
 const changeMorale=n=>{s.morale=clamp(morale(s)+n,5,100);};
 switch(code){
 case 'service':return funded(e.c,'maintenance')?track('service',{},2):fail;
 case 'break':case 'break2':case 'break3':return track('failure',{},Number(code.at(-1))||1);
 case 'rental':return funded(e.c*2,'maintenance')?track('rental',{},1):fail;
 case 'overtime':if(!funded(e.c*2,'overtime'))return fail;if(active)active.hold=Math.max(0,(active.hold||0)-1);changeMorale(-2);return track('overtime');
 case 'tired':return track('fatigue');
 case 'throttle':changeMorale(2);return track('fatigue');
 case 'friction':return track('friction');
 case 'slow1':case 'slow2':return track('slow',{},Number(code.at(-1)));
 case 'delay1':case 'delay2':return active?track('delay',{},Number(code.at(-1))):track('slow');
 case 'holdThenClaim':return track('delayClaim',{ci:e.claim?.[1],claimPid:e.claim?.[0]});
 case 'extension':case 'extensionPaid':if(!active)return 'المشروع مش شغال حالياً.';if(code==='extensionPaid'&&!funded(e.c,'event'))return fail;active.deadline+=1;if(code==='extension')s.rep=clamp(s.rep-.5,0,100);return track('deadline');
 case 'penaltyWatch':return track('penalty');
 case 'siteCheck':return funded(e.c,'event')?track('quality'):fail;
 case 'restaurantCheck':if(!funded(e.c,'event'))return fail;changeMorale(3);return track('serviceResult');
 case 'warehouseReview':return funded(e.c,'event')?track('warehouse',{},2):fail;
 case 'focus':{if(!active)return 'المشروع مش شغال حالياً.';const ready=wbsStage(s,active,active.stage).find(x=>!x.done);return ready?result(setWbsFocus(s,active.id,ready.id)):'لا حزمة مفتوحة.';}
 case 'loan':return result(takeLoan(s));
 case 'repay':return result(repayLoan(s));
 case 'expedite':return onClaim((q,ci)=>expedite(s,q,ci));
 case 'bill':return result(payBill(s,e.bill??-1));
 case 'deferBill':{const b=(s.bills||[])[e.bill??-1];if(!b)return 'الفاتورة مش موجودة.';b.due+=1;supBump(s,b.mat,-5);return 'الفاتورة اتأجلت أسبوع؛ العلاقة مع المورد -5. '+track('bills',{},2);}
 case 'buyNow':case 'buyLead':case 'buyDeferred':return result((code==='buyNow'?buyNow:code==='buyLead'?buy:buyDeferred)(s,e.mat,e.qty));
 case 'bonus':if(!funded(e.c))return fail;changeMorale(5);return track('morale');
 case 'mediate':changeMorale(3);return track('morale',{},2);
 case 'train':return result(trainEmp(s,e.staff));
 case 'deliveryOff':case 'deliveryOn':{const want=code==='deliveryOn';if(Boolean(s.delivery)===want)return want?'الدليفري شغال بالفعل.':'الدليفري متوقف بالفعل.';return result(toggleDelivery(s));}
 case 'table':return result(buildTable(s));
 case 'fastBuild':return result(speedUpgrade(s));
 case 'fairBid':{const o=s.offers[0];return o?result(bid(s,o.id,o.fair)):'العرض مش متاح.';}
 case 'confirmOrder':{const o=(s.orders||[])[e.order??-1];if(!o)return 'الطلب غير متاح.';supBump(s,o.mat,2);return 'تأكيد عند المورد؛ سجل العلاقة +2. '+track('supplier',{mat:o.mat});}
 case 'billWatch':return track('bills');
 case 'supplierWatch':return track('supplier',{mat:(s.orders||[])[e.order??-1]?.mat});
 case 'facilityWatch':return track('facility',{upgrade:e.upgrade??hqActive(s)[0]?.id},2);
 case 'warehouseWatch':return track('warehouse');
 case 'taxWatch':return track('tax',{},Math.max(1,payables(s).taxDueWeek-s.week+1));
 case 'interestWatch':return track('interest');
 case 'claimWatch':return track('claim',{pid:e.claim?.[0],ci:e.claim?.[1]},2);
 case 'cashWatch':return track('cash');
 case 'tightCash':return track('cash',{},2);
 case 'steady':return 'استمر التشغيل بدون صرف أو تعديل.';
 default:return 'القرار ده مش مدعوم في النسخة دي — اتسجّل بدون تأثير.';
 }
}
function runCaseJobs(s,R){
 const jobs=s.caseJobs||[];if(!jobs.length)return;
 const due=jobs.filter(j=>j.due<=s.week);s.caseJobs=jobs.filter(j=>j.due>s.week);
 for(const j of due){const d=j.data,p=byId(s,d.pid),a=p&&!p.finished?p:null,record=Array.isArray(s.decisionLog)?s.decisionLog.find(x=>x.id===j.decision):null;let text='';
  switch(j.kind){
  case 'service':text=d.eq&&s.equip.includes(d.eq)?'اكتملت الخدمة الوقائية للمعدة.':'المعدة لم تعد متاحة.';if(d.eq&&s.eqDown?.id===d.eq)s.eqDown=null;break;
  case 'failure':if(!d.eq||!s.equip.includes(d.eq)){text='المعدة غير متاحة؛ العطل لم يُسجّل.';break;}
   s.eqDown={id:d.eq,until:s.week+2};if(a)a.hold=Math.max(a.hold||0,1);s.morale=clamp(morale(s)-3,5,100);
   text='المعدة تعطلّت أسبوعين؛ المعنويات −3'+(a?'، والمشروع توقف أسبوع.':'.');if(record)queueOutcome(s,record,a?'penalty':'cash',{pid:d.pid},2);break;
  case 'rental':if(a){a.hold=Math.max(0,(a.hold||0)-1);text='المعدة البديلة غطّت يوم العمل؛ توقف المشروع الحالي '+a.hold+' أسبوع.';}else text='التغطية الاحتياطية متاحة؛ لا توقف موقع مفتوح.';break;
  case 'fatigue':s.sickWeeks=Math.max(s.sickWeeks||0,1);text='إنتاجية التنفيذ −30% للأسبوع بسبب الوردية الناقصة.';break;
  case 'friction':s.morale=clamp(morale(s)-4,5,100);text='المعنويات −4 بسبب الخلاف.';break;
  case 'slow':s.slowWeek=1;text='تشغيل صالة محدود هذا الأسبوع: طلبات ×0.45 قبل حد الخامات.';break;
  case 'delay':case 'delayClaim':if(a)a.hold=Math.max(a.hold||0,1);text=a?'اتسجّل وقف أسبوع للمشروع.':'المشروع مش شغال؛ ما اتسجّلش وقف.';if(j.kind==='delayClaim'){const q=byId(s,d.claimPid),c=q?.claims?.[d.ci];if(c&&!c.paid){c.due+=1;text+=' المعاينة أخّرت الاستحقاق لأسبوع '+c.due+' بدل الأسبوع السابق (تأخير أسبوع).';}}if(record&&a)queueOutcome(s,record,'penalty',{pid:d.pid},2);break;
  case 'deadline':text=p?'موعد العقد الحالي: أسبوع '+(p.started+p.deadline)+'.':'المشروع مش متاح.';break;
  case 'penalty':{const late=a&&s.week>a.started+a.deadline;const value=Math.max(0,Math.min(a?.price*.01||0,wageWeek(s)*.35));if(late&&value&&s.cash-value>=wageWeek(s)*1.5){moveCash(s,-value,'penalty',a.id);a.pen=(a.pen||0)+value;text='اتخصمت غرامة مرحلية '+fmt(value)+' ج.م. للمشروع المتأخر.';if(record)queueOutcome(s,record,'cash',{},1);}else text=p?.finished?'المشروع سلّم بالفعل؛ غراماته المسجلة '+fmt(p.pen||0)+' ج.م.':'ما اتخصمتش غرامة مرحلية: مفيش تأخير قابل للتحصيل أو احتياطي كافي.';}break;
  case 'quality':if(a)a.quality=Math.min(1.06,(a.quality||1)+.01);text=a?'المعاينة رفعت معامل جودة التنفيذ إلى '+a.quality.toFixed(2)+'.':'المعاينة أُغلقت بعد انتهاء المشروع.';break;
  case 'overtime':text='معنويات الطاقم عند المتابعة '+morale(s)+'/100'+(a?'، توقف المشروع '+(a.hold||0)+' أسبوع.':'.');break;
  case 'serviceResult':text='آخر خدمة مسجلة: '+(s.weekRep?.walk??'غير متاحة')+' زبون.';break;
  case 'morale':text='المعنويات عند المتابعة '+morale(s)+'/100.';break;
  case 'warehouse':text='حمولة '+Math.round(stockLoad(s))+' مقابل سعة '+whCap(s)+'.';break;
  case 'bills':text='ذمم الموردين عند المتابعة '+fmt(billsOut(s))+' ج.م.؛ المتأخر '+(s.bills||[]).filter(b=>b.due<=s.week).length+'.';break;
  case 'supplier':text=d.mat?'العلاقة مع مورد '+PRICES.items[d.mat].label+': '+supRel(s,d.mat)+'/100.':'مافيش مورد مسجّل للمتابعة.';break;
  case 'facility':text=d.upgrade?'المبنى عند المستوى '+hqLvl(s,d.upgrade)+(hqActive(s).some(j=>j.id===d.upgrade)?' والترقية لسه شغالة.':'.'):'لا ترقية مسجلة.';break;
  case 'claim':{const c=p?.claims?.[d.ci];text=c?(c.paid?'اتحصّل '+fmt(c.amt)+' ج.م. أسبوع '+c.paidWeek+'.':'المستخلص لسه مفتوح وموعده أسبوع '+c.due+'.'):'المستخلص غير متاح.';}break;
  case 'tax':text='استحقاق الضريبة المقدر الآن '+fmt(payables(s).taxEst)+' ج.م.؛ الرصيد '+fmt(s.cash)+' ج.م.';break;
  case 'interest':text='رصيد أصل القرض '+fmt(s.loan?.bal||0)+' ج.م. عند المتابعة.';break;
  case 'cash':text='الرصيد الفعلي عند المتابعة '+fmt(s.cash)+' ج.م.، فواتير موردين '+fmt(billsOut(s))+' ج.م.، معنويات '+morale(s)+'/100.';if(record&&billsOut(s)>0)queueOutcome(s,record,'bills',{},1);break;
  default:text='متابعة قديمة غير معروفة اتخطّيت.';
  }
  if(record){const owner=byId(s,record.projectId)||(s.withdrawnProjects||[]).find(p=>p.id===record.projectId);
   const projectCopy=owner?.accountDecisions?.find(x=>x.id===record.id);
   for(const entry of new Set([record,projectCopy].filter(Boolean))){entry.pending=Math.max(0,(entry.pending||0)-1);entry.outcomes.push({week:s.week,text});}}
  R.notes.push(text);s.log.unshift('متابعة قرار: '+text);
 }
}

export function resolveEvent(s,i){const e=s.event,o=eventOptions(e);if(!e||!Number.isInteger(i)||i<0||i>=o.length)return;
 // Apply once to an isolated copy. If something throws after charging or scheduling, preserve the live decision and balance.
 try{const draft=JSON.parse(JSON.stringify(s));const msg=resolveEventInner(draft,draft.event,o,i);Object.assign(s,draft);return msg;}
 catch(err){const log=Array.isArray(s.errLog)?s.errLog:(s.errLog=[]);
  log.unshift({week:s.week,where:'resolveEvent',id:e.id,err:String(err&&err.message||err).slice(0,240)});log.length=Math.min(log.length,10);
  return 'القرار ما اتنفّذش بسبب خطأ. مفيش خصم أو متابعة اتسجّلت. جرّب تاني أو تخطّى الحدث.';}}
function resolveEventInner(s,e,o,i){
 const holdBefore=byId(s,accountEventPid(e))?.hold;
 const before=s.cash,r0=s.rep,m0=morale(s), seq=s.decisionSeq=(s.decisionSeq||0)+1;
 const d={id:seq,event:e.id,week:s.week,title:e.t,choice:o[i]&&typeof o[i]==='object'?o[i].t:o[i],pending:0,outcomes:[]};
 const msg=contextualCases[e.id]?applyContext(s,e,i,d):EVENTS[e.id]?.apply?.(s,e,i);
 if(!msg&&!EVENTS[e.id]&&!contextualCases[e.id]){s.log.unshift('حدث قديم مش مدعوم اتخطّى: '+(e.t||e.id));s.event=null;return 'الحدث ده مش متاح في النسخة الحالية — اتخطّى عشان تكمل لعب.';}
 Object.assign(d,{result:msg||'اتنفّذ القرار.',cash:s.cash-before,rep:s.rep-r0,morale:morale(s)-m0});
 const p=byId(s,accountEventPid(e));
 if(p){
  d.projectId=p.id;
  if(e.id==='subcon'&&i===2){d.tone='warn';d.better='تفعيل الشرط الجزائي كان هيقلل الوقف من أسبوعين لأسبوع واحد، من غير بدل تسريع.';}
  if(e.id==='subcon'&&i===1&&p.hold>(holdBefore||0)){d.tone='good';d.better='بدل التسريع كان هيشيل أسبوع الوقف، لكن بسعر '+fmt(e.c)+' ج.م. لو الرصيد يغطي.';}
  if(e.id==='concrete'&&i===0&&d.cash<0&&Number.isFinite(e.c)){
   const fee=replacementFee(e.c);d.tone='warn';d.better='لو البديل متاح بنفس الميعاد، تحميل فرق المورد على المورد المتأخر كان هيخلّي عليك رسوم تدبير بس.';d.saving=e.c-fee;
  }
  projectDecision(p,d);
 }
 const log=s.decisionLog=s.decisionLog||[];log.unshift(d);for(let k=log.length-1;k>=80;k--)if(!log[k].pending)log.splice(k,1);
 s.event=null;s.dir=s.dir||{};s.dir.decisions=(s.dir.decisions||0)+1;(s.log=s.log||[]).unshift('حدث: '+e.t+' → '+d.result);return d.result;}

// ===== HQ campus (Phase 1): 6 buildings, 30 levels each, week-based upgrades, cash speed-ups. Offline-safe: costs are paid up front, timers resolve inside advance(). =====
export const HQ_B={
 office:{name:'المكتب الإداري',icon:'🏢',base:60000,g:1.22,desc:'مشروع متزامن إضافي كل 5 مستويات، وسابقة أعمال أقوى في الترسية.'},
 yard:{name:'ساحة المعدات',icon:'🏗️',base:50000,g:1.22,desc:'+3% طاقة تنفيذ لكل مستوى.'},
 wh:{name:'المخزن',icon:'📦',base:45000,g:1.22,desc:'خصم شراء خامات 0.5% لكل مستوى (حتى 15%)، وتلف أقل.'},
 plant:{name:'محطة الخرسانة',icon:'🛢️',base:120000,g:1.22,desc:'خصم إضافي على الخرسانة والحديد 0.6% لكل مستوى (حتى 18%).'},
 wksh:{name:'الورشة',icon:'🔧',base:55000,g:1.22,desc:'-2% صيانة المعدات لكل مستوى (حتى 50%).'},
 house:{name:'سكن العمال',icon:'🏠',base:65000,g:1.22,desc:'-1% أجور لكل مستوى (حتى 25%)، ومعنويات أعلى.'}};
export const HQ_MAX=30;
export const hqLvl=(s,id)=>s.hq?.b?.[id]||0;
export function hqCost(s,id){const B=HQ_B[id];return Math.round(B.base*Math.pow(B.g,hqLvl(s,id))/1000)*1000;}
export function hqWeeks(s,id){return 1+Math.floor(hqLvl(s,id)/5);}
export const officeBonus=s=>Math.floor(hqLvl(s,'office')/5);
export const maxProjects=s=>3+level(s)+officeBonus(s);
export const yardMul=s=>1+0.03*hqLvl(s,'yard');
export const buyDisc=(s,m)=>{let d=Math.min(0.15,0.005*hqLvl(s,'wh'));if(m==='conc'||m==='steel')d+=Math.min(0.18,0.006*hqLvl(s,'plant'));return Math.min(0.35,Math.min(0.3,d)+resBuyDisc(s));};
export const upkeepMul=s=>1-Math.min(0.5,0.02*hqLvl(s,'wksh'));
export const wageMul=s=>1-Math.min(0.25,0.01*hqLvl(s,'house'));
export const spoilMul=s=>1-Math.min(0.6,0.02*hqLvl(s,'wh'));
// Office levels coordinate new upgrade crews; a paid legacy reservation keeps
// its original place behind the job it was booked after, with no second charge.
const hqLimitAt=l=>l>=10?3:l>=5?2:1;
export const hqUpgradeLimit=s=>hqLimitAt(hqLvl(s,'office'));
export const hqActive=s=>Array.isArray(s.hq?.active)?s.hq.active:s.hq?.up?[s.hq.up]:[];
export const hqQueued=s=>Array.isArray(s.hq?.q)?s.hq.q:[];
function hqState(s){
 const h=s.hq??={b:{},active:[],q:[]};h.b??={};h.q=hqQueued(s);
 if(!Array.isArray(h.active)){
  h.active=h.up?[h.up]:[];
  if(h.up&&h.q[0])h.q[0]={...h.q[0],waitFor:h.up.id};
 }
 delete h.up;return h;
}
function startHqJob(s,h,job){const {waitFor,...j}=job;j.due=s.week+j.weeks;h.active.push(j);
 s.log.unshift('بدأت ترقية '+HQ_B[j.id].name+' لمستوى '+j.target+' ('+fmt(j.cost)+')');}
function fillHqSlot(s,h){const q=h.q[0];if(q&&h.active.length<hqUpgradeLimit(s)&&!h.active.some(j=>j.id===q.waitFor))startHqJob(s,h,h.q.shift());}
export function startUpgrade(s,id){if(!Object.hasOwn(HQ_B,id))return 'المبنى غير موجود';const h=hqState(s);
 if(hqLvl(s,id)>=HQ_MAX)return 'وصلت أقصى مستوى ('+HQ_MAX+')';
 if(h.active.some(j=>j.id===id))return 'المبنى ده بيترقّى بالفعل';
 if(h.q.some(j=>j.id===id))return 'المبنى ده في قائمة الانتظار';
 const canStart=h.active.length<hqUpgradeLimit(s);
 if(!canStart&&h.q.length>=1)return 'كل أماكن الترقيات شغالة، وفيه ترقية محجوزة في الانتظار';
 const c=hqCost(s,id);if(s.cash<c)return 'الكاش مش كفاية ('+fmt(c)+')';
 moveCash(s,-(c),'facility');const job={id,target:hqLvl(s,id)+1,cost:c,weeks:hqWeeks(s,id),due:0};
 if(canStart)startHqJob(s,h,job);else h.q.push(job);
 return null;}
const hqJob=(s,id)=>hqActive(s).find(j=>j.id===id);
export function hqSpeedCost(s,id){const u=hqJob(s,id);if(!u)return 0;const left=Math.max(0,u.due-s.week);return Math.round(u.cost*0.12*left/1000)*1000;}
export function speedUpgrade(s,id){hqState(s);const u=hqJob(s,id);if(!u)return 'مفيش ترقية جارية للمبنى ده';
 if(u.due<=s.week)return 'الترقية بتخلص مع تقديم الأسبوع';
 const c=hqSpeedCost(s,id);if(s.cash<c+wageWeek(s)*2)return 'الكاش مش كفاية للتسريع بأمان ('+fmt(c)+')';
 moveCash(s,-(c),'facility');u.due=s.week;s.log.unshift('سرّعت ترقية '+HQ_B[u.id].name+' ('+fmt(c)+')');return null;}
export function tickHQ(s,R){if(!s.hq)return;const h=hqState(s),done=h.active.filter(j=>j.due<=s.week);
 h.active=h.active.filter(j=>j.due>s.week);
 for(const j of done){h.b[j.id]=j.target;
  R.notes.push('🏗️ خلصت ترقية '+HQ_B[j.id].name+' لمستوى '+j.target+'. '+HQ_B[j.id].desc);
  s.log.unshift('ترقية: '+HQ_B[j.id].name+' أصبح مستوى '+j.target);}
 fillHqSlot(s,h);}

// ===== research tree v1 (Phase 1): points from deliveries and level-ups; permanent passive boosts =====
export const RES_B={
 pm:{name:'إدارة مشاريع',icon:'📐',desc:'+4% سرعة تنفيذ لكل مستوى.'},
 proc:{name:'مشتريات وتوريد',icon:'🧾',desc:'+1.5% خصم إضافي على الخامات لكل مستوى.'},
 qa:{name:'الجودة والاستلام',icon:'✅',desc:'+1 سمعة عند كل تسليم لكل مستوى.'},
 mkt:{name:'التسويق والعلاقات',icon:'📣',desc:'+2% ميزانيات العقود المعروضة لكل مستوى.'},
 train:{name:'التدريب',icon:'🎓',desc:'الطاقم يكسب خبرة أسرع (كل مستوى يقصّر فترة الترقي).'}};
export const RES_MAX=3, RES_COST=[2,4,6];
export const resOf=s=>{s.res=s.res||{pts:0,owned:{}};return s.res;};
export const resLvl=(s,id)=>(resOf(s).owned[id])||0;
export const resSpeed=s=>1+0.04*resLvl(s,'pm');
export const resBuyDisc=s=>0.015*resLvl(s,'proc');
export const resDelivRep=s=>resLvl(s,'qa');
export const resBudMul=s=>1+0.02*resLvl(s,'mkt');
export const expThresh=s=>Math.max(2,4-0.5*resLvl(s,'train'));
export function awardRes(s,n,why){const r=resOf(s);r.pts+=n;s.log.unshift('+'+n+' نقطة بحث ('+why+') — الإجمالي '+r.pts);}
export function buyResearch(s,id){const B=RES_B[id];if(!B)return 'البحث غير موجود';const r=resOf(s);const lvl=r.owned[id]||0;
 if(lvl>=RES_MAX)return 'وصلت أقصى مستوى ('+RES_MAX+')';
 const c=RES_COST[lvl];if(r.pts<c)return 'نقاط البحث مش كفاية ('+r.pts+'/'+c+') — سلّم مشاريع عشان تكسب نقاط.';
 r.pts-=c;r.owned[id]=lvl+1;s.log.unshift('بحث: '+B.name+' مستوى '+(lvl+1)+' — '+B.desc);return null;}
function trackLevelPts(s,R){const L=level(s);if(s._lvl==null){s._lvl=L;return;}
 if(L>s._lvl){for(let i=s._lvl;i<L;i++)awardRes(s,1,'ترقية مستوى الشركة');if(R)R.notes.push('مستوى الشركة ارتفع — +1 نقطة بحث.');}s._lvl=L;}
function deliveryPts(t){return Math.max(1,Math.round(t.stages.reduce((a,x)=>a+x[1],0)/10));}

// ===== supplier contracts: agreed week + penalty clause; reliability varies by price tier and relationship =====
export function supRel(s,m){return ((s.sup||{})[m])??50;}
function supBump(s,m,d){s.sup=s.sup||{};s.sup[m]=Math.max(0,Math.min(100,(((s.sup[m])??50)+d)));}
export const SUP_PEN_WEEK=0.04, SUP_PEN_CAP=0.15;
function orderArrive(s,o,R){s.inv[o.mat]=(s.inv[o.mat]||0)+o.qty;
 const pen=Math.min(Math.round((o.val||o.cost||0)*SUP_PEN_CAP),o.pen||0);
 if(pen>0){if(o.tier==='deferred'){const b=(s.bills||[]).find(x=>x.orderId!=null&&x.orderId===o.billId);if(b)b.amt=Math.max(0,b.amt-pen);else moveCash(s,pen,'supplierRefund');}
  else moveCash(s,pen,'supplierRefund');
  R.supplierCredit=(R.supplierCredit||0)+pen;
  R.notes.push('وصلت شحنة '+o.qty+' '+PRICES.items[o.mat].label+' متأخرة — اتخصمت غرامة التأخير '+fmt(pen)+' لصالحك طبقًا للشرط الجزائي.');s.log.unshift('غرامة تأخير مورد '+PRICES.items[o.mat].label+': '+fmt(pen)+' لصالحك.');}
 else R.notes.push('وصلت شحنة: '+o.qty+' '+PRICES.items[o.mat].label+' في الميعاد المتفق عليه.');
 if(o.tier)supBump(s,o.mat,(o.late||0)>0?-5:2);}
function orderDue(s,o,R){ // returns true if the order stays pending
 if(!o.tier)return false; // legacy orders: arrive as agreed, no roll (pre-contract saves)
 const rel=supRel(s,o.mat);const p=clamp((o.tier==='cash'?0.98:0.95)+(rel-50)*0.0006,0.91,0.998);
 if(o.late)return false; // supplier must cover the delivery next week at its own cost
 const stream={rng:s.supplyRng??(s.rng^0x1e4d3c79)};const roll=rnd(stream);s.supplyRng=stream.rng;if(roll<=p)return false;
 o.late=1;o.arrive=s.week+1;o.pen=Math.min(Math.round(o.val*SUP_PEN_CAP),Math.round(o.val*SUP_PEN_WEEK));
 const bill=(s.bills||[]).find(x=>x.orderId!=null&&x.orderId===o.billId);if(bill)bill.due=Math.max(bill.due,o.arrive);
 supBump(s,o.mat,-3);
 const msg='⏳ مورد '+PRICES.items[o.mat].label+' اتأخر عن ميعاد التسليم المتفق عليه (أسبوع '+o.due+') — الشرط الجزائي بيحاسبه: غرامة متراكمة '+fmt(o.pen)+' لصالحك لحد ما يورد.';
 R.notes.push(msg);s.log.unshift(msg);return true;}

function processSupplierOrders(s,R,legacy=true){ if(s.orders&&s.orders.length){const due=s.orders.filter(o=>o.arrive<=s.week&&(legacy||o.tier));s.orders=s.orders.filter(o=>o.arrive>s.week||(!legacy&&!o.tier));
  for(const o of due){if(orderDue(s,o,R))s.orders.push(o);else orderArrive(s,o,R);}}}

function applyReadyMix(s){
 // pour produced concrete first: each م³ replaces 0.35 طن أسمنت + 0.7 م³ زلط + 0.35 م³ رمل in this week's trio stages (+3% سرعة صب)
 for(const p of s.projects){const st=stageNeed(s,p);if(!st||!st[2].cement||!st[2].agg||!st[2].sand)continue;if(!(s.inv.conc>0))continue;
  const maxU=Math.min(s.inv.conc,(st[2].cement/st[1])/0.35,(st[2].agg/st[1])/0.7,(st[2].sand/st[1])/0.35);
  if(maxU>0.01){s.inv.conc-=maxU;s.inv.cement=(s.inv.cement||0)+maxU*0.35;s.inv.agg=(s.inv.agg||0)+maxU*0.7;s.inv.sand=(s.inv.sand||0)+maxU*0.35;p._concWk=s.week;p.concUsed=(p.concUsed||0)+maxU;
   if(!p._concLog){p._concLog=1;s.log.unshift('محطتك بتورد خرسانة جاهزة لموقع '+typeOf(s,p.type).name+' — صب أسرع وأرخص من شراء الخامات منفصلة.');}}}
 }

// Estimate work with unlimited raw stock on a copy. Reuse crew, gate and material rules,
// then compare the net requirement for all sites with the same shared inventory.
export function weekMaterialPlan(s){
 if(s.sector!=='contracting'||!s.projects.length)return [];
 const sim={...s,projects:JSON.parse(JSON.stringify(s.projects)),inv:{...s.inv},log:[]};
 const buffer={};
 for(const p of sim.projects){for(const [m,q] of Object.entries(stageNeed(sim,p)?.[2]||{}))buffer[m]=(buffer[m]||1)+q;}
 if(!Object.keys(buffer).length)return [];
 Object.assign(sim.inv,buffer);
 const due={};
 for(const o of s.orders||[]){if(o.arrive<=s.week)due[o.mat]=(due[o.mat]||0)+o.qty;}
 applyReadyMix(sim);
 const cap=s.stopWeek>0?0:capacity(s)*(s.sickWeeks>0?.7:1)*(s.equipDown>0?.85:1);
 const alloc=allocCrew(sim,cap);
 sim.projects.forEach((p,i)=>{if(stageNeed(sim,p))projectProgress(sim,p,alloc[i]);});
 const rows=[];
 for(const [id,start] of Object.entries(buffer)){
  const need=start-sim.inv[id];if(need<=1e-7)continue;
  const have=s.inv[id]||0;
  rows.push({id,need,have,missing:Math.max(0,need-have),due:due[id]||0});
 }
 return rows.sort((a,b)=>Number(b.missing>1e-7)-Number(a.missing>1e-7));
}

// ===== 3-week material outlook: replays the planned work on a copy with unlimited stock to measure
// each week's gross requirement, then compares it with the real shared stock and contracted deliveries.
// Assumptions: current projects only, full planned crew, pour approvals on time, suppliers deliver in
// their contracted week. New tender wins, events and speed-ups are outside the outlook.
export function materialForecast(s,weeks=3){
 if(s.sector!=='contracting'||!s.projects.length)return null;
 const sim=JSON.parse(JSON.stringify(s));
 sim.offlineMode=true; // outlook assumes approvals happen on time; no lateness counters on the copy
 const out=[];
 for(let i=0;i<weeks;i++){
  sim.week=s.week+i;
  const buffer={};
  for(const p of sim.projects){const st=stageNeed(sim,p);if(!st)continue;for(const [m,q] of Object.entries(st[2]||{}))buffer[m]=(buffer[m]||0)+q;}
  for(const m in buffer)buffer[m]+=sim.inv[m]||0;
  Object.assign(sim.inv,buffer);
  applyReadyMix(sim);
  let cap=capacity(sim)*(sim.sickWeeks>0?.7:1)*(sim.equipDown>0?.85:1);
  if(sim.stopWeek>0){cap=0;sim.stopWeek--;}
  if(sim.sickWeeks>0)sim.sickWeeks--;if(sim.equipDown>0)sim.equipDown--;
  const alloc=allocCrew(sim,cap);
  const before={};for(const m in buffer)before[m]=sim.inv[m]||0;
  sim.projects.forEach((p,j)=>{if(stageNeed(sim,p))projectProgress(sim,p,alloc[j]);});
  for(const p of sim.projects){const t=typeOf(sim,p.type);let st=t.stages[p.stage]; // stage completion, same rule as the weekly advance
   while(st&&p.acc>=st[1]-1e-9&&p.stage<t.stages.length){p.stage++;p.acc=0;st=t.stages[p.stage];}
   if(p.stage>=t.stages.length)p.finished=true;}
  sim.projects=sim.projects.filter(p=>!p.finished);
  const use={};for(const m in before){const u=before[m]-(sim.inv[m]||0);if(u>1e-7)use[m]=u;}
  out.push({week:s.week+i,use});
 }
 const mats=new Set();for(const wk of out)for(const m in wk.use)mats.add(m);
 for(const o of s.orders||[])mats.add(o.mat);
 const rows=[];
 for(const m of mats){
  let bal=s.inv[m]||0;const per=[];
  for(let i=0;i<weeks;i++){
   const wk=s.week+i;
   const inc=(s.orders||[]).filter(o=>o.mat===m&&(i===0?o.arrive<=wk:o.arrive===wk)).reduce((a,o)=>a+o.qty,0);
   const need=out[i].use[m]||0;
   const avail=bal+inc;
   const short=Math.max(0,need-avail);
   const open=bal;
   bal=Math.max(0,avail-need);
   per.push({week:wk,need,inc,short,open,bal});
  }
  rows.push({id:m,per,lead:MAT_LEAD[m]||0});
 }
 return {weeks:out.map(w=>w.week),rows};
}

export const campaignCosts=s=>Math.ceil(wageWeek(s)*2+Campaign.dueBills(s)+logisticsWeek(s)+(s.loan?.bal||0)*(s.loan?.rate||0)+(s.week%13===0?payables(s).taxEst:0));
export function bidCampaign(s,ix,method){
 if(s.sector!=='contracting'||s.rep<70||s.over||s.campaign)return 'المناقصة مش متاحة للشركة دلوقتي.';
 const offer=Campaign.tender(ix,method);if(!offer)return 'اختار السعر وخطة التنفيذ.';
 if(!offer.win)return 'المنافس كسب بالنقاط، مفيش خصم. راجع السعر وخطة التنفيذ.';
 if(s.cash-offer.guarantee-offer.setup<Campaign.DEAL.buffer+campaignCosts(s))return 'السيولة مش كفاية للضمان واحتياطي الأجور والموردين.';
 moveCash(s,-offer.guarantee,'campaignGuarantee');moveCash(s,-offer.setup,'campaignSetup');
 s.campaign=Campaign.newCampaign(offer,s.week);moveCash(s,s.campaign.received,'campaignCollection');return null;
}
export function advance(s,campaignChoice){
 if(s.over||s.event)return;
 if(Campaign.active(s)){
  if(!campaignChoice)return 'اختار خطة المقاول العام للأسبوع ده.';
  const out=Campaign.step(s.campaign,campaignChoice,s.cash,campaignCosts(s));
  if(!out)return 'الخطة مش متاحة أو السيولة مش كفاية.';
  moveCash(s,out.incoming,'campaignCollection');moveCash(s,-out.cost,'campaignWork');moveCash(s,out.release,'campaignGuaranteeReturn');
 }ensureRoster(s);s.debt=s.debt||{bal:0};const P=pack(s);const ph=PHASES[s.market.phase];const R={week:s.week,rev:0,wages:0,mats:0,over:0,notes:[]};
 runCaseJobs(s,R);processSupplierOrders(s,R);
 // idle detection
 // resolve tenders
 for(const o of [...s.offers]){const b=s.bids[o.id];if(b==null)continue;const t=typeOf(s,o.type);let best=null;
  for(const c of s.comp){if(rnd(s)<0.35)continue;const adapt=c.m+ph.aggr+(rnd(s)-0.5)*0.08;const cb=o.fair*(1.25+adapt);
   if(!best||cb<best.cb)best={c,cb};}
  if(!best)best={c:{n:'لا أحد',l:0,w:0},cb:o.fair*1.32};
  const myScore=b*(1-clamp(s.rep,0,100)/700);const oppScore=best.cb;
  if(myScore<=oppScore&&b>=o.fair*0.7){s.projects.push({accountFrom:s.week,id:s.nid++,type:o.type,client:o.client,gov:o.gov,price:b,stage:0,acc:0,paid:0,advance:b*P.terms.advance,ret:b*P.terms.retention,started:s.week,deadline:o.deadline,snap:[],quality:1,costToDate:0});
   const pr=s.projects[s.projects.length-1];
   const gap=Math.max(0,o.fair-b);projectDecision(pr,{week:s.week,title:'تسعير العقد',result:'سعر الترسية '+fmt(b)+' ج.م. مقابل تكلفة تقديرية وقت العطاء '+fmt(o.fair)+' ج.م.',tone:gap>0?'warn':'good',better:gap>0?'العطاء كان أقل من تقدير التكلفة بـ'+fmt(gap)+' ج.م. سعّر على التكلفة وهامش المخاطر، أو سيب العطاء لو العميل مش هيقبل. السعر الأعلى مش مضمون يترسّى.':null});
   pr.payAmt=paySchedule(s,t,b);moveCash(s,pr.advance,'contract',pr.id);pr.paid+=pr.advance;R.rev+=pr.advance;(pr.pays=pr.pays||[]).push({week:s.week,amt:Math.round(pr.advance),kind:'مقدم'});const mob=mobCostFor(s,o.gov,b);if(mob>0){moveCash(s,-(mob),'mobilization',pr.id);R.over+=mob;pr.mobCost=mob;R.notes.push('تجهيز ونقل معدات لموقع '+govOf({gov:o.gov}).name+': '+fmt(mob)+' (مرة واحدة عند الترسية).');}
  s.log.unshift('كسبت: '+t.name+' لـ '+o.client+' بسعر '+fmt(b));best.c.l++;R.notes.push('كسبت '+t.name+'.');
   R.notes.push('دفعة مقدمة ('+Math.round(P.terms.advance*100)+'%): '+fmt(pr.advance)+'. المحتجز ('+Math.round(P.terms.retention*100)+'%): '+fmt(pr.ret)+' يُفرج بعد الاستلام.');
   R.notes.push('باقي القيمة مستخلصات عند إتمام كل بند في جدول الدفعات، وتُصرف بعد اعتماد الاستشاري بـ'+(P.terms.payLag?P.terms.payLag[0]+'-'+P.terms.payLag[1]:'2-4')+' أسابيع. خطط للكاش في الفترات دي.');
   R.notes.push('سعرك = '+Math.round(b/o.fair*100)+'% من التكلفة العادلة؛ أقرب منافس عرض '+fmt(best.cb)+'.');
   if(b<o.fair*0.95)R.notes.push('السعر أقل من التكلفة المتوقعة، حذار الخسارة.');}
  else{best.c.w++;let why;
   if(b<o.fair*0.7)why='عرضك أقل من 70% من التكلفة العادلة ('+fmt(o.fair)+') فالعميل اعتبره غير جاد واستبعده.';
   else{const pct=Math.round((b/best.cb-1)*100);why='سعرك كان أعلى من عرض '+best.c.n+' ('+fmt(best.cb)+') بنسبة '+pct+'%. سعر الفائز = '+Math.round(best.cb/o.fair*100)+'% من التكلفة العادلة.';}
   s.log.unshift('خسرت '+t.name+' لـ '+best.c.n+': '+why);R.notes.push('خسرت '+t.name+': '+why);}
  s.offers=s.offers.filter(x=>x.id!==o.id);delete s.bids[o.id];}
 applyReadyMix(s);
 // work
 let cap=capacity(s)*(s.sickWeeks>0?0.7:1);if(s.sickWeeks>0)s.sickWeeks--;
 if(s.equipDown>0){cap*=0.85;s.equipDown--;}let any=false;
 if(s.stopWeek>0){cap=0;s.stopWeek--;}
 const _al=allocCrew(s,cap);let _ai=0;
 for(const p of s.projects){const t=typeOf(s,p.type);const r=projectProgress(s,p,_al[_ai++]);any=any||r.eff>0;p.weeks=(p.weeks||0)+1;p._pace=r.eff||0;{const h=p._ph=(p._ph||[]);h.push(r.eff||0);if(h.length>4)h.shift();p._paceAvg=h.reduce((a,b)=>a+b,0)/h.length;}
  const st=t.stages[p.stage];
  while(p.acc>=st[1]-1e-9&&p.stage<t.stages.length){ // complete stage
   p.snap.push({week:s.week,stage:p.stage,pct:Math.round(100*(p.stage+1)/t.stages.length)});
   R.notes.push('خلصت مرحلة: '+st[0]);p.stage++;p.acc=0;if(p.stage>=t.stages.length)break;}
  // milestone payment claims: finishing a scheduled item raises a claim the client pays after consultant approval
  const sch=t.pay||[];sch.forEach((it,ci)=>{if(p.claimed&&p.claimed[ci])return;const[si,frac,nm,pct]=it;const stw=t.stages[si][1];
   const doneIt=p.stage>si||(p.stage===si&&p.acc>=stw*frac-1e-9)||p.stage>=t.stages.length;
   if(doneIt){(p.claimed=p.claimed||[])[ci]=1;
    const amt=ci===sch.length-1?Math.round(p.price-p.advance-p.ret-(p.claimedAmt||0)):(p.payAmt&&p.payAmt[ci]!=null?p.payAmt[ci]:Math.round(pct/100*p.price));
    p.claimedAmt=(p.claimedAmt||0)+amt;
    const lag=P.terms.payLag?P.terms.payLag[0]+Math.floor(rnd(s)*(P.terms.payLag[1]-P.terms.payLag[0]+1)):2+Math.floor(rnd(s)*2);
    (p.claims=p.claims||[]).push({name:nm,amt,due:s.week+lag});
    R.notes.push('خلص بند: '+nm+' — مستخلص '+fmt(amt)+' بانتظار اعتماد الاستشاري (متوقع أسبوع '+(s.week+lag)+').');}});
  if(p.stage>=t.stages.length){if(p.ret>0){(p.claims=p.claims||[]).push({name:'الإفراج عن المحتجز',amt:Math.round(p.ret),due:s.week+2});R.notes.push('الاستلام تم. المحتجز ('+fmt(p.ret)+') يُفرج بعد الاستلام الابتدائي (~أسبوعين).');}const late=Math.max(0,s.week-p.started+1-p.deadline);
   if(late>0){const pen=Math.min(p.price*0.1,p.price*0.01*late);moveCash(s,-(pen),'penalty',p.id);R.over+=pen;p.pen=(p.pen||0)+pen;s.rep+=Math.max(-4,2-late*0.4);R.notes.push('تأخير '+late+' أسبوع، غرامة '+fmt(pen));s.dir.late++;}else s.rep+=4+resDelivRep(s);
   awardRes(s,deliveryPts(t),'تسليم '+t.name);p.finished=s.week;s.done.push(p);s.log.unshift('سلّمت: '+t.name);}
  }
 s.projects=s.projects.filter(p=>!p.finished);
 // pay due claims (active projects and retention of delivered ones); clients sometimes pay late
 for(const p of [...s.projects,...s.done]){for(const c of (p.claims||[])){if(c.paid||c.due>s.week)continue;
  if(!c.delayed&&rnd(s)<(P.terms.lateP||0)){c.due+=1+Math.floor(rnd(s)*2);c.delayed=true;R.notes.push(p.client+' أجّل صرف مستخلص '+c.name+' ('+fmt(c.amt)+') لأسبوع '+c.due+'. المقاول بيموّل الفجوة.');continue;}
  c.paid=true;c.paidWeek=s.week;moveCash(s,c.amt,'contract',p.id);if(s.debt&&s.debt.bal>0){const cut=Math.min(Math.round(c.amt*0.3),s.debt.bal);if(cut>0){moveCash(s,-(cut),'debtPrincipal');s.debt.bal-=cut;R.notes.push('تحويل تلقائي للمديونية: '+fmt(cut)+' (30% من تحصيل '+c.name+').');}}p.paid+=c.amt;R.rev+=c.amt;celebrate(s,p,c,R);(p.pays=p.pays||[]).push({week:s.week,amt:c.amt,kind:c.name});
  R.notes.push('مستخلص '+c.name+' ('+p.client+'): اتحصّل '+fmt(c.amt)+' بعد اعتماد الاستشاري.');}}
 // walk-in
 if(P.walkin){const w=P.walkin;const staffCap=capacity(s);const need=NOM*0.6*seatsOf(s)/w.seats;const svc=clamp(staffCap/need,0.2,1.2);
  const demand=clamp(0.3+s.rep/160,0.2,0.95)*ph.demand*(0.9+rnd(s)*0.2);let covers=seatsOf(s)*w.turns*7*demand*Math.min(1,svc);
  if(s.delivery)covers*=1.25;if(s.boostWeek){covers*=1.4;s.boostWeek=0;R.notes.push('الموسم: طلب أعلى من العادة — اللي خزّن كسبان.');}if(s.slowWeek){covers*=0.45;s.slowWeek=0;R.notes.push('تأخر المورد قلّل طلبات الأسبوع ده بشكل ملحوظ.');}
  let c=covers;
  for(const m in w.matPerCover){const per=w.matPerCover[m];if(per>0)c=Math.min(c,(s.inv[m]||0)/per);}
  for(const m in w.matPerCover)s.inv[m]=Math.max(0,(s.inv[m]||0)-c*w.matPerCover[m]);
  {let rv=0;for(const m in w.matPerCover)rv+=c*w.matPerCover[m]*itemPrice(s,m);rv=Math.round(rv);R.rmat=(R.rmat||0)+rv;s.restMat=(s.restMat||0)+rv;}
  for(const m of ['meat','chicken','veg','fish']){const q=s.inv[m]||0;if(q>0){const spo=Math.round(q*0.02*spoilMul(s)*10)/10;s.inv[m]=Math.max(0,q-spo);s.spoilVal=(s.spoilVal||0)+spo*itemPrice(s,m);}}
  const rev=c*w.avgCheck*(1+(s.rep-20)/400)*(s.delivery?0.85:1);moveCash(s,rev,'restaurant');R.rev+=rev;R.walk=Math.round(c);R.notes.push('زبائن الصالة: '+Math.round(c)+' ('+fmt(rev)+')');if(c<covers*0.6){R.notes.push('خسرت زبائن لنقص خامات أو طاقم.');s.rep-=0.5;}}
 // staff depth: experience from worked weeks, morale drift, quits (never offline)
 s.expAcc=s.expAcc||{};s.exp=s.exp||{};const busy=any||!!P.walkin;
 if(busy){for(const r of P.needRoles){if(s.staff[r]>0){s.expAcc[r]=(s.expAcc[r]||0)+1;
  if(s.expAcc[r]>=expThresh(s)&&expLvl(s,r)<5){s.exp[r]=expLvl(s,r)+1;s.expAcc[r]=0;
   R.notes.push('💪 طاقم '+P.roles[r].name+' بقى '+EXP_NAMES[expLvl(s,r)]+' — طاقة أعلى لنفس العدد.');}}}}
 else for(const r of P.needRoles)s.expAcc[r]=Math.max(0,(s.expAcc[r]||0)-1);
 const mTarget=clamp(50+wageBoost(s)*120+hqLvl(s,'house')*0.8+(busy?8:s.projects.length?0:-15)-s.debtWeeks*10,10,100);
 s.morale=clamp(Math.round(morale(s)+(mTarget-morale(s))*0.25),5,100);
 if(morale(s)<35&&!s.offlineMode&&rnd(s)<0.25){const rs=Object.keys(s.staff).filter(r=>s.staff[r]>0);
  if(rs.length){rs.sort((a,b)=>s.staff[b]-s.staff[a]);s.staff[rs[0]]--;
   if(morale(s)<20&&rs[1])s.staff[rs[1]]--;
   R.notes.push('🚪 '+(morale(s)<20&&rs[1]?'اتنين':'واحد')+' من الطاقم ساب الشغل بسبب المعنويات الواطية ('+morale(s)+').');s.log.unshift('استقالة: معنويات واطية ('+morale(s)+').');}}
 // costs
 R.wages=wageWeek(s);moveCash(s,-(R.wages),'wages');attribWage(s,R.wages);
 {const cap=whCap(s),load=stockLoad(s);if(load>cap){const r=(load-cap)/load;let xv=0;for(const m in s.inv)xv+=(s.inv[m]||0)*(MAT_FP[m]||0)*r*itemPrice(s,m);
  const fee=Math.round(Math.min(xv*0.01,wageWeek(s)));if(fee>0){moveCash(s,-(fee),'warehouse');R.over+=fee;R.notes.push('المخزن فوق طاقته ('+Math.round(load)+'/'+cap+'): مصاريف مناولة وتخزين إضافية '+fmt(fee)+' (بحد أقصى أسبوع أجور). وسّع المخزن في المقر.');}
  if(!s.whNoted){s.whNoted=1;s.log.unshift('قاعدة جديدة: للمخزن طاقة تخزين ('+cap+' وحدة) — اللي يزيد عنها بيكلّف مصاريف مناولة 1% أسبوعيًا. رشّح ترقية المخزن من المقر.');}}}
 if(s.loan&&s.loan.bal>0){const it=Math.round(s.loan.bal*s.loan.rate);moveCash(s,-(it),'interest');R.over=(R.over||0)+it;R.notes.push('فائدة القرض قصير الأجل: '+fmt(it)+' (رصيد القرض '+fmt(s.loan.bal)+').');}
 if(s.emerg&&s.emerg.bal>0){const it=Math.round(s.emerg.bal*(s.emerg.rate||EMERG_RATE));if(it>0){s.emerg.bal+=it;R.notes.push('فائدة التمويل الطارئ ('+Math.round(EMERG_RATE*100)+'% أسبوعيًا): '+fmt(it)+' بتتراكم على الرصيد — الإجمالي '+fmt(Math.round(s.emerg.bal))+'.');}}
 // supplier deferred bills due this week — always collected (crisis path handles negative cash)
 if(s.bills&&s.bills.length){const due=s.bills.filter(b=>b.due<=s.week);s.bills=s.bills.filter(b=>b.due>s.week);
  for(const b of due){moveCash(s,-(b.amt),'supplierBill');R.mats=(R.mats||0)+b.amt;s.log.unshift('سداد فاتورة مورد آجلة: '+fmt(b.amt));
   if(s.cash<0){s.dir.lateBill=(s.dir.lateBill||0)+1;s.rep-=2;s.deferBlock=s.week+8;R.notes.push('⚠️ سداد فاتورة آجلة '+fmt(b.amt)+' دخّلك في السالب — المورد وقف البيع بالأجل 8 أسابيع والسمعة -2.');}
   else R.notes.push('سداد فاتورة مورد آجلة: '+fmt(b.amt)+'.');}}
 // site logistics for out-of-town projects
 {const lg=logisticsWeek(s);if(lg>0){bookLogistics(s);R.over=(R.over||0)+lg;R.notes.push('نقل ولوجستيات مواقع خارج الجيزة والقاهرة: '+fmt(lg)+'.');}}
 const idle=!any&&s.projects.length===0&&!P.walkin;if(idle){s.dir.idle++;s.rep-=0.1;R.notes.push('أسبوع بلا شغل.');}
 // quarterly taxes, insurance and license renewal — charged on what you actually collected
 s.taxAcc=(s.taxAcc||0)+R.rev;
 if(s.week%13===0){const tax=Math.max(2000,Math.round(s.taxAcc*0.02));moveCash(s,-(tax),'tax');R.over=(R.over||0)+tax;s.taxAcc=0;
  R.notes.push('ضرائب وتأمينات وتراخيص ربع سنوية: '+fmt(tax)+' (2% من إجمالي التحصيلات، حد أدنى 2000). خصص لها من كل دفعة.');}
 {const ww=wageWeek(s);if(s.cash<ww*2)s.dir.thin=(s.dir.thin||0)+1;if(s.sector==='contracting'&&stockLoad(s)>whCap(s))s.dir.over=(s.dir.over||0)+1;}
 // market evolution
 s.market.tr=s.market.tr||{};s.market.hist=s.market.hist||{};
 for(const m of P.materials){let i=s.market.idx[m];s.market.tr[m]=i;const seas=(SEAS_F[SEAS_GRP[m]||'con']||(()=>0))((s.week-1)%52);
  i*=1+(rnd(s)-0.5)*0.04+(ph.price-1)*0.15+seas;i+=(1-i)*0.02;s.market.idx[m]=clamp(i,0.7,1.8);
  const h=s.market.hist[m]=s.market.hist[m]||[];h.push(Math.round(s.market.idx[m]*1000)/1000);if(h.length>12)h.shift();}
 s.market.left--;if(s.market.left<=0){const ks=Object.keys(PHASES);let np=pick(s,ks);
  if(s.dir.hoard>3&&rnd(s)<0.3)np='supply';if(s.dir.low>3&&rnd(s)<0.4)np='pricewar';s.market.phase=np;s.market.left=3+Math.floor(rnd(s)*5);
  s.pendingNews='السوق: '+PHASES[np].name+'. '+PHASES[np].why;if(np==='pricewar'&&s.dir.low>3)s.pendingNews+=' (بسبب تسعيرك المنخفض المتكرر، المنافسين بدأوا يخفضوا).';}
 for(const c of s.comp){ if(s.dir.low>2)c.m=clamp(c.m-0.005,-0.15,0.15);}
 s.rep=clamp(s.rep,0,100);spawnOffers(s);for(const o of s.offers)o.ttl--;s.offers=s.offers.filter(o=>o.ttl>0||s.bids[o.id]);tryDirectAward(s,R);
 R.cash=Math.round(s.cash);R.rep=Math.round(s.rep);s.history.unshift(R);if(s.history.length>60)s.history.pop();s.weekRep=R;
 // debt & recovery (replaces hard bankruptcy): weekly shortfall converts to carried debt at 1%/week interest,
 // 30% of every collection auto-diverts to it, 3 straight short weeks -> client pulls the biggest project + 10% penalty.
 {const hadDebt=s.debt.bal>0;
  if(hadDebt){const it=Math.round(s.debt.bal*0.01);if(it>0){s.debt.bal+=it;R.over=(R.over||0)+it;R.notes.push('فائدة مديونية (1% أسبوعيًا): '+fmt(it)+' — الرصيد '+fmt(s.debt.bal)+'.');}}
  if(s.cash<0){s.debt.bal+=-s.cash;R.notes.push('🚨 الكاش مش كفاية — اتضاف '+fmt(-s.cash)+' للمديونية (الرصيد '+fmt(s.debt.bal)+'). 30% من أي تحصيل جاي بيتحوّل للسداد تلقائيًا.');moveCash(s,-s.cash,'shortfallFinance');s.debtWeeks++;}
  else s.debtWeeks=0;
  if(s.debtWeeks>=3&&s.projects.length)withdrawProject(s,R);
  if(hadDebt&&s.debt.bal<=0){s.rep=clamp(s.rep+2,0,100);R.notes.push('✅ اتسددت المديونية بالكامل — السوق بيلاحظ الالتزام (سمعة +2).');s.log.unshift('اتسددت المديونية بالكامل.');}
  if(s.debt.bal>4*s.start&&!s.projects.length&&!Campaign.active(s)&&receivables(s)<=0){s.over='insolvent';s.log.unshift('إعسار كامل: المديونية ('+fmt(s.debt.bal)+') تجاوزت 4 أضعاف رأس المال ومفيش شغل ولا مستحقات.');}}
 s.week++;tickHQ(s,R);tickBuilds(s);trackLevelPts(s,R);
 if(rnd(s)<0.22&&!s.over&&!s.event){s.evCd=s.evCd||{};const CD={inspect:13,raise:8,poach:10,sick:10,weather:8,subcon:12,concrete:10,consult:8,equip:8,latepay:6,price:6,viral:8,foodsafe:13,supplier:8,hygiene:10,season:10,delivery:16,kitchen:12};const recent=new Set((s.recentCases||[]).slice(0,5));const contextual=Object.keys(contextualCases).filter(k=>!recent.has(k)&&!(s.evCd[k]>s.week)&&caseContext(s,contextualCases[k][1]));
  // Use a dedicated PRNG stream so contextual selection does not perturb market or tender rolls.
  const stream={rng:s.caseRng??(s.rng^0x437659a1)}, useCase=contextual.length&&rnd(stream)<.58;
  if(contextual.length)s.caseRng=stream.rng;
  if(useCase){const id=pick(stream,contextual);s.caseRng=stream.rng;const e=contextEvent(s,id);if(e){s.event=e;s.evCd[id]=s.week+8;(s.recentCases=s.recentCases||[]).unshift(id);s.recentCases.length=Math.min(8,s.recentCases.length);return;}}
  const ids=Object.keys(EVENTS).filter(k=>(!EVENTS[k].sectors||EVENTS[k].sectors.includes(s.sector))&&!(s.evCd[k]>s.week)&&(k!=='poach'||(s.week>=8&&P.needRoles.some(r=>s.staff[r]>0)))&&(!EVENTS[k].when||EVENTS[k].when(s)));if(ids.length){let id=pick(s,ids);if(EVENTS[id].w&&rnd(s)>EVENTS[id].w){const ids2=ids.filter(k=>!EVENTS[k].w);if(ids2.length)id=pick(s,ids2);}s.evCd[id]=s.week+(CD[id]||6);const e=EVENTS[id].make(s);s.event={id,...e};}}
}
function withdrawProject(s,R){let p=null;for(const q of s.projects)if(!p||(q.price-q.paid)>(p.price-p.paid))p=q;
 if(!p)return;const t=typeOf(s,p.type);const pen=Math.round((p.price-p.paid)*0.10);
 s.projects=s.projects.filter(q=>q!==p);p.withdrawn=s.week;p.pen=(p.pen||0)+pen;
 (s.withdrawnProjects??=[]).push(p);projectDecision(p,{week:s.week,title:'سحب المشروع',result:'اتطبق شرط جزائي '+fmt(pen)+' ج.م. على المديونية بعد ٣ أسابيع تعثر.',better:'حافظ على احتياطي أجور، وراجع التحصيل وخطة التوريد قبل دخول مرحلة التعثر.',tone:'warn'});s.debt.bal+=pen;s.rep=Math.max(0,s.rep-5);s.debtWeeks=0;s.dir.debtWd=(s.dir.debtWd||0)+1;
 R.notes.push('🔴 سحب شغل: '+p.client+' فسخ عقد '+t.name+' بعد 3 أسابيع تعثر وطبّق شرط جزائي '+fmt(pen)+' (10% من قيمة الشغل الباقي). السمعة -5.');
 s.log.unshift('فسخ عقد '+t.name+' ('+p.client+') وسحب الشغل — شرط جزائي '+fmt(pen)+' على المديونية.');s.pendingNews='سحب شغل '+t.name+' من '+p.client+' هز سمعتك في السوق.';}
export function payDebt(s){s.debt=s.debt||{bal:0};if(s.debt.bal<=0)return 'مفيش مديونية.';
 const keep=wageWeek(s)*2;const pay=Math.min(s.debt.bal,Math.max(0,Math.round(s.cash-keep)));
 if(pay<=0)return 'الكاش مش كفاية للسداد مع إبقاء احتياطي أجور أسبوعين ('+fmt(Math.round(keep))+').';
 moveCash(s,-(pay),'debtPrincipal');s.debt.bal-=pay;s.log.unshift('سداد من المديونية: '+fmt(pay)+' — الباقي '+fmt(s.debt.bal)+'.');
 if(s.debt.bal<=0){s.rep=clamp(s.rep+2,0,100);s.log.unshift('اتسددت المديونية بالكامل — السمعة +2.');}return null;}
export function advisor(s){const P=pack(s);const tips=[];const w=wageWeek(s);const cap=capacity(s);
 if(s.debt&&s.debt.bal>0)tips.unshift('⛓️ عليك مديونية '+fmt(Math.round(s.debt.bal))+' بفائدة 1% أسبوعيًا. 30% من كل تحصيل بيتحوّل ليها تلقائيًا، و3 أسابيع تعثر متتالية = سحب أكبر مشروع بشرط جزائي 10%. أسرع سداد: مستخلص عاجل + عقد جديد بسعر عادل.');
 tips.push(s.cash<w*4?'الكاش ('+fmt(s.cash)+') يكفي أقل من 4 أسابيع من المصاريف ('+fmt(w)+' أسبوعيًا). قلل الصرف أو خد دفعات.':'الكاش يكفي '+(s.cash/w).toFixed(1)+' أسبوع من المصاريف الثابتة.');
 const need=s.projects.reduce((a,p)=>a+NOM*typeOf(s,p.type).size,0);if(P.needRoles&&cap<need)tips.push('طاقتك '+cap.toFixed(1)+' وبتحتاج حوالي '+need.toFixed(1)+' للشغل الحالي: فكر تعين.');if(cap>need*2&&s.projects.length)tips.push('طاقتك أكتر من الحاجة بكتير: الأجور بتضغط.');
 for(const p of s.projects){if(p.hold>0)tips.push(typeOf(s,p.type).name+' واقف '+p.hold+' أسبوع بسبب حدث في الموقع.');else if(p.stuck)tips.push(typeOf(s,p.type).name+' واقف بسبب نقص '+p.stuck+'.');}
 // cash-gap planning: compare burn rate with the next expected inflow
 {let nxt=null,nxtAmt=0,nxtName='';
  for(const p of [...s.projects,...s.done])for(const c of (p.claims||[]))if(!c.paid&&(nxt===null||c.due<nxt)){nxt=c.due;nxtAmt=c.amt;nxtName=c.name;}
  if(nxt===null)for(const p of s.projects){if(nxt!==null)break;const t=typeOf(s,p.type);const sch=t.pay||[];
   for(let ci=0;ci<sch.length;ci++){if(p.claimed&&p.claimed[ci])continue;const[si,frac,nm,pct]=sch[ci];
    if(p.stage>si)continue;let w=0;
    if(p.stage===si)w=Math.max(0,t.stages[si][1]*frac-(p.acc||0));
    else{w=Math.max(0,t.stages[p.stage][1]-(p.acc||0));for(let j=p.stage+1;j<si;j++)w+=t.stages[j][1];w+=t.stages[si][1]*frac;}
    const pace=(p._pace&&p._pace>0.02)?Math.max(0.02,p._paceAvg||p._pace):null;
    nxt=pace===null?-1:s.week+Math.ceil(w/pace)+3;nxtAmt=Math.round(pct/100*p.price);nxtName=nm+(pace===null?'|stalled':(pace<0.85?'|slow':''));break;}}
  const wk2=wageWeek(s);
  if(nxt!==null){
   if(nxt===-1){tips.push('⚠️ أقرب دفعة ('+nxtName.replace('|stalled','')+' ~'+fmt(nxtAmt)+') مش بتتحرك: البند واقف فعليًا — راجع تبويب الشغل (خامات ناقصة، طاقم أقل من المطلوب، أو بوابة صب بتستناك).');}
   else{const slow=nxtName.includes('|slow');nxtName=nxtName.split('|')[0];
    const gap=Math.max(0,nxt-s.week);
    if(gap>0&&s.cash<wk2*gap)tips.push('⚠️ فجوة تمويل: أقرب دفعة ('+nxtName+' ~'+fmt(nxtAmt)+') متوقعة بعد ~'+gap+' أسبوع'+(slow?' (محسوبة على وتيرة الشغل الحالية — الطاقم أقل من المطلوب)':'')+'، والكاش ('+fmt(s.cash)+') يكفي '+(s.cash/wk2).toFixed(1)+' أسبوع مصاريف فقط. قلل الصرف، سرّع إتمام البند، أو خد شغل صغير يغطي الفجوة.');
    else tips.push('أقرب دفعة متوقعة: '+nxtName+' ~'+fmt(nxtAmt)+' بعد ~'+gap+' أسبوع'+(slow?' (على الوتيرة الحالية — زوّد الطاقم يقل)':'')+' — الكاش مغطي الفترة دي '+(s.cash>=wk2*gap?'✅':'❌')+'.');}}}
 for(const m of P.materials){const n=needPerWeek(s,m);if(n>0&&s.inv[m]<n)tips.push('مخزون '+PRICES.items[m].label+' ('+Math.round(s.inv[m])+') أقل من احتياج الأسبوع ('+Math.round(n)+').');}
 const wonN=s.done.length,lostN=s.comp.reduce((a,c)=>a+c.w,0);
 if(wonN+lostN>0)tips.push('سجل العطاءات: كسبت '+wonN+' وخسرت '+lostN+'. القاعدة: سعّر فوق التكلفة العادلة بهامش 15-30%؛ أقل من كده بتشتري الشغل بفلوسك.'+(s.dir.low>0?' تنبيه: عروضك المنخفضة المتكررة بتدرب المنافسين يخفضوا.':''));
 if(s.spoilVal&&s.spoilVal>800)tips.push('هالك المخزون كلفك ~'+fmt(s.spoilVal)+' من بداية الشغل (2% من اللحوم والخضار بيتلف أسبوعيًا). اشترِ على قد احتياجك الأسبوعي.');
 if(s.week%13===12)tips.push('الأسبوع الجاي فيه ضرائب وتأمينات ربع سنوية (~'+fmt(Math.max(2000,(s.taxAcc||0)*0.02))+'). خلي الكاش جاهز.');
 if(morale(s)<45)tips.push('المعنويات واطية ('+morale(s)+'): '+(morale(s)<35?'الإنتاجية أقل 15% وممكن ناس تسيب الشغل.':'لو نزلت أكتر الإنتاجية هتقل.')+' الحلول: علاوة +5%، أو رقّي سكن العمال، أو ثبّت الشغل.');
 const wk=P.walkin;if(wk){const per=Object.keys(wk.matPerCover).reduce((a,m)=>a+wk.matPerCover[m]*itemPrice(s,m),0);
  tips.push('الصالة: متوسط الفاتورة '+wk.avgCheck+' ج وتكلفة مواد الفرد ~'+Math.round(per)+' ج ('+Math.round(per/wk.avgCheck*100)+'%). النسبة الصحية 25-33%؛ لو أعلى راجع المشتريات أو ارفع الأسعار.');}
 {const L=liquidity(s);if(L.low)tips.unshift('🚨 تحذير سيولة: الكاش ('+fmt(s.cash)+') يكفي '+Math.max(0,L.runway).toFixed(1)+' أسبوع فقط. الحلول: (1) مستخلص عاجل على شغل منفذ، (2) قرض قصير الأجل بفائدة 0.6% أسبوعيًا ورسوم 2%، (3) تقليل العمالة أو تأجيل شراء الخامات. مستحقاتك عند العملاء: '+fmt(L.rc)+'.');}
 return tips;}
export function managerReport(s){const D=s.dir,M=[],W=[];
 const add=(id,n,thr,text,tab)=>{if(n>=thr)M.push({id,n,text,tab,sev:n>=thr*2?2:1});};
 add('low',D.low||0,3,'سعّرت '+(D.low||0)+' عطاء أقل من التكلفة العادلة بأكتر من 10%. ده بيخلّي المنافسين يخفضوا وهامشك يضيع. ارفع سعرك على الأقل لسعر التكلفة العادلة.','offers');
 add('rush',D.rush||0,3,'اشتريت '+(D.rush||0)+' مرة "فوري +5%" ودفعت علاوة حوالي '+fmt(D.rushPrem||0)+'. اطلب بدري بحد إعادة الطلب بدل الشراء الفوري.','market');
 add('lateBill',D.lateBill||0,1,'فواتير مورد اتسددت متأخرة '+(D.lateBill||0)+' مرة وبسببها اتوقف البيع بالأجل. سدد الفاتورة قبل ميعادها بأسبوع.','market');
 add('thin',D.thin||0,4,'الكاش نزل تحت أجور أسبوعين '+(D.thin||0)+' أسبوع. خد مستخلص عاجل أو قلل المصاريف قبل ما توقع عقد جديد.','fin');
 add('over',D.over||0,3,'المخزن زاد عن طاقته '+(D.over||0)+' أسبوع وده بيكلف مناولة. اشترِ على قد احتياج الأسبوع أو رقّي المخزن.','hq');
 add('hoard',D.hoard||0,3,'بتخزن خامات بكتر قبل زيادات الأسعار ('+(D.hoard||0)+' مرة). ممكن تعمل أزمة إمداد وتغلّي السوق عليك.','market');
 add('late',D.late||0,3,'اتأخرت في '+(D.late||0)+' مشروع. السمعة والغرامات بيتأثروا. زوّد الطاقم أو خد شغل أقل.','work');
 add('debtWd',D.debtWd||0,1,'اتسحب منك شغل بسبب التعثر ('+(D.debtWd||0)+' مرة) واتطبّق شرط جزائي. قوّي سيولتك قبل العقود الكبيرة: احتياطي أسبوعين أجور + متابعة حد إعادة الطلب.','fin');
 if((D.low||0)===0&&(D.bids||0)>=5)W.push('تسعيرك منضبط: '+(D.bids||0)+' عطاء من غير تسعير تحت التكلفة.');
 if((D.rush||0)===0&&s.week>=10)W.push('مفيش ولا شراء فوري مكلف — تخطيط التوريد ممتاز.');
 const S2=M.sort((a,b)=>b.sev-a.sev||b.n-a.n);
 const sug=priorities(s).slice(0,3).map(p=>({icon:p.icon,text:p.text,tab:p.tab}));
 return {mistakes:S2,wins:W,suggest:sug,facts:{week:s.week,cash:Math.round(s.cash),weeklyWages:Math.round(wageWeek(s)),decisions:D.decisions||0,bids:D.bids||0}};}
// ---- manager advice cards: staffing plan + price outlook. Pure reads — the user decides. ----
// Staffing need mirrors the weekly progress model: each active project consumes NOM*size capacity
// per week to run at full pace (projectProgress), and the restaurant hall consumes NOM*0.6*seats/base (walkin svc).
export function staffPlan(s){const P=pack(s);const items=[];let need=0;
 for(const p of s.projects){if(p.hold>0)continue;const t=typeOf(s,p.type);const n=NOM*t.size;need+=n;items.push({what:t.name,n});}
 const w=P.walkin;if(w){const n=NOM*0.6*seatsOf(s)/w.seats;need+=n;items.push({what:'خدمة الصالة',n});}
 const cap=capacity(s);
 const b=s.equip.reduce((a,e)=>(s.eqDown&&s.eqDown.id===e&&s.week<s.eqDown.until)?a:a+P.equipment.find(x=>x.id===e).boost,0);
 const mul=crewSkillMul(s)*(1+b)*yardMul(s)*moraleMul(s);
 const roles=P.needRoles.map(r=>({r,name:P.roles[r].name,cur:s.staff[r]||0,perHead:P.roles[r].skill*expMul(s,r)*mul,wkWage:P.roles[r].wage/4.33}));
 const gap=need-cap;const hires={};let addWage=0;
 if(gap>0){const order=[...roles].sort((a,b)=>(b.perHead/b.wkWage)-(a.perHead/a.wkWage));let g=gap,guard=0;
  while(g>1e-6&&guard<40){const best=order[0];hires[best.r]=(hires[best.r]||0)+1;addWage+=best.wkWage;g-=best.perHead;guard++;}}
 return {need,cap,gap,items,roles,hires,addWage:Math.round(addWage),wages:Math.round(wageWeek(s))};}
// Price outlook: replays the 2-G drift formula without its random term (mean path), so it is a
// deterministic estimate — the actual draw adds ±2%/week noise and the phase can flip when left hits 0.
export function priceOutlook(s,weeks){weeks=weeks||6;const P=pack(s);const ph=PHASES[s.market.phase]||PHASES.stable;
 const free=Math.max(0,whCap(s)-stockLoad(s));const items=[];
 for(const m of P.materials){let i=(s.market.idx&&s.market.idx[m])||1;const i0=i;const sf=SEAS_F[SEAS_GRP[m]||'con']||(()=>0);
  for(let k=1;k<=weeks;k++){i*=1+(ph.price-1)*0.15+sf((s.week-1+k)%52);i+=(1-i)*0.02;i=clamp(i,0.7,1.8);}
  const pct=Math.round((i/i0-1)*1000)/10;
  const need=needPerWeek(s,m);const lead=MAT_LEAD[m]||0;const spoil=['meat','chicken','veg','fish'].includes(m);
  let buy=0;
  if(need>0.05&&pct>=2){buy=Math.ceil(need*(lead+2));
   if(spoil)buy=Math.min(buy,Math.ceil(need*2)); // fresh goods spoil 2%/week — cap cover at 2 weeks
   const fp=MAT_FP[m]||0;if(fp>0)buy=Math.min(buy,Math.floor(free/fp));}
  items.push({m,label:PRICES.items[m].label,unit:PRICES.items[m].unit,pct,need:Math.round(need*10)/10,lead,buy,cost:buy?Math.round(buy*itemPrice(s,m)):0,spoil});}
 return {phase:ph.name,phaseLeft:s.market.left,weeks,free:Math.round(free),whCap:whCap(s),items};}
export function directorNote(s){const d=s.dir;const a=[];if(d.low>2)a.push('بتسعّر تحت التكلفة كتير؛ المنافسين بدأوا يخفضوا عشان يلحقوك.');if(d.hoard>2)a.push('بتخزن خامات؛ السوق ممكن يتحرك لأزمة إمداد.');if(d.late>2)a.push('تأخيرات متكررة بتأثر على سمعتك وعقودك.');if(!a.length)a.push('لسه بيتعلم من قراراتك.');return a;}
export const stageProgress=(s,p)=>{const t=typeOf(s,p.type);const total=t.stages.reduce((a,x)=>a+x[1],0);let done=0;for(let i=0;i<p.stage;i++)done+=t.stages[i][1];const cur=p.stage<t.stages.length?Math.min(p.acc,t.stages[p.stage][1]):0;return Math.min(1,(done+cur)/total);};

// ---- liquidity tools ----
export const receivables=s=>{let t=0;for(const p of [...s.projects,...s.done])for(const c of (p.claims||[]))if(!c.paid)t+=c.amt;return t;};
export const executedUnclaimed=(s,p)=>{const pool=p.price-p.advance-p.ret;return Math.max(0,Math.round(stageProgress(s,p)*pool-(p.claimedAmt||0)));};
export function urgentInvoice(s,pid){const p=s.projects.find(x=>x.id===pid);if(!p)return 'المشروع مش موجود';
 if(p.urgentWeek&&s.week-p.urgentWeek<4)return 'قدمت مستخلص عاجل من أقل من 4 أسابيع؛ الاستشاري مش هيعتمد تاني بسرعة.';
 const t=typeOf(s,p.type);const sch=t.pay||[];const fin=sch.length?p.price-p.advance-p.ret-sch.slice(0,-1).reduce((a,x)=>a+Math.round(x[3]/100*p.price),0):0;
 const cap=Math.round(fin*0.8-(p.urgentTot||0));const amt=Math.min(Math.round(executedUnclaimed(s,p)*0.6),cap);
 if(amt<1000)return 'مفيش شغل منفذ وغير مستخلص بقيمة كافية لمستخلص عاجل. كمّل بند الأول.';
 p.urgentWeek=s.week;p.urgentTot=(p.urgentTot||0)+amt;p.claimedAmt=(p.claimedAmt||0)+amt;(p.claims=p.claims||[]).push({name:'مستخلص عاجل (60% من المنفذ المعتمد)',amt,due:s.week+1,urgent:true});
 projectDecision(p,{week:s.week,title:'طلب مستخلص عاجل',result:'اتسجّل مستخلص '+fmt(amt)+' ج.م. متوقع الأسبوع الجاي؛ لسه ماتحصّلش.',tone:'good'});
 s.log.unshift('مستخلص عاجل '+fmt(amt)+' على '+typeOf(s,p.type).name+' (يُصرف الأسبوع الجاي)');return null;}
export function takeLoan(s){if(s.debt&&s.debt.bal>0)return 'مفيش قرض جديد وعليك مديونية ('+fmt(s.debt.bal)+') — سدّدها الأول.';if(s.loan&&s.loan.bal>0)return 'عندك قرض قائم؛ سدّده الأول.';const amt=Math.round(s.start*0.25/1000)*1000;const fee=Math.round(amt*0.02);
 s.loan={bal:amt,rate:0.006,fee};moveCash(s,amt,'loanPrincipalIn');moveCash(s,-fee,'loanFee');s.log.unshift('قرض قصير الأجل '+fmt(amt)+' (رسوم '+fmt(fee)+'، فائدة 0.6% أسبوعيًا)');return null;}
export function repayLoan(s){if(!s.loan||s.loan.bal<=0)return 'مفيش قرض.';const pay=Math.min(s.loan.bal,Math.max(0,Math.round(s.cash-wageWeek(s)*2)));if(pay<=0)return 'الكاش مش كفاية للسداد مع إبقاء احتياطي أسبوعين.';
 moveCash(s,-(pay),'loanPrincipal');s.loan.bal-=pay;s.log.unshift('سددت '+fmt(pay)+' من القرض');return null;}

// ---- withdrawal guard: visible countdown + same-week recovery funding ----
// The withdrawal rule lives in advance(): 3 straight weeks closing with negative cash and the client
// of the biggest remaining contract cancels it (10% penalty). This exposes that countdown so the
// player can act before pressing «قدّم أسبوع».
export function withdrawalRisk(s){
 if(s.sector!=='contracting'||!s.projects.length||(s.debtWeeks||0)<=0)return null;
 let atRisk=null;for(const p of s.projects)if(!atRisk||(p.price-p.paid)>(atRisk.price-atRisk.paid))atRisk=p;
 return {weeksLeft:3-(s.debtWeeks||0),name:typeOf(s,atRisk.type).name,client:atRisk.client,
  remaining:Math.round(atRisk.price-atRisk.paid),penalty:Math.round((atRisk.price-atRisk.paid)*0.10),debt:Math.round((s.debt&&s.debt.bal)||0)};}
// ---- decision cards: one-line actionable alerts for the home strip. Pure reads — every money
// action carries its cost and the UI asks for confirmation before running it. A card stays visible
// until its condition clears (delivery arrives, order placed, cash recovered); there is no dismiss.
export function decisionCards(s){
 const out=[];
 if(s.sector!=='contracting')return out;
 const price=m=>itemPrice(s,m),disc=m=>buyDisc(s,m),unit=m=>PRICES.items[m].unit;
 const F=materialForecast(s,3);
 const byMat={};if(F)for(const r of F.rows)byMat[r.id]=r;
 // verified net gap before a given week: per-week shortfalls already net carried stock and contracted
 // deliveries, so summing the short weeks before the revised arrival gives the true cover quantity.
 const gapBefore=(mat,wk)=>{const r=byMat[mat];if(!r)return 0;let g=0;for(const p of r.per)if(p.week<wk)g+=p.short;return Math.ceil(g-1e-9);};
 // 1) late supplier orders, merged with that material's shortage card. Compensation is owed to the
 // player; the cover suggestion is only the net gap before the revised arrival — never the whole
 // shipment, which still arrives. No gap, no purchase recommendation.
 const lateMats=new Set();
 for(const o of (s.orders||[])){if(!o.late||o.covered)continue;
  lateMats.add(o.mat);
  const gap=gapBefore(o.mat,o.arrive),u=unit(o.mat);
  const card={k:'lateOrd-'+o.mat,sev:95,tone:'bad',mat:o.mat,tab:'market',
   title:'شحنة '+PRICES.items[o.mat].label+' اتأخرت',
   line:'التعويض '+fmt(o.pen||0)+' لصالحك · التسليم الجديد أسبوع '+o.arrive+(gap>0?' · الفجوة لحد التسليم: '+gap+' '+u:' · مخزونك وطلباتك مغطّية لحد التسليم'),
   alt:{kind:'wait',label:'استنى التسليم'}};
  if(gap>0){const cost=Math.round(price(o.mat)*(1-disc(o.mat))*1.05*gap);
   card.act={kind:'buyNow',mat:o.mat,qty:gap,cost,label:'غطّي '+gap+' '+u+' فورًا',
    confirm:'تستلم '+gap+' '+u+' '+PRICES.items[o.mat].label+' دلوقتي مقابل '+fmt(cost)+' (+5% علاوة الفورية) — مقدار الفجوة بس. الشحنة الأصلية ('+o.qty+' '+u+') لسه جاية أسبوع '+o.arrive+' وبتعويضها.'};}
  out.push(card);}
 // 2) materials the 3-week forecast says will run short (materials with a late-order card are merged above)
 if(F)for(const r of F.rows){
  if(lateMats.has(r.id))continue;
  const first=r.per.find(p=>p.short>1e-7);if(!first)continue;
  const need=Math.ceil(first.short),lead=r.lead,label=PRICES.items[r.id].label,u=unit(r.id);
  if(lead>0&&s.week+lead<=first.week){
   const cost=Math.round(price(r.id)*(1-disc(r.id))*need);
   out.push({k:'ord-'+r.id,sev:85,tone:'warn',mat:r.id,tab:'market',
    title:'اطلب '+label+' النهارده',
    line:'محتاج '+need+' '+u+' أسبوع '+first.week+' · التوريد '+lead+' أسبوع — الطلب العادي لسه هيلحق',
    act:{kind:'buy',mat:r.id,qty:need,cost,label:'اطلب '+need+' '+u,
     confirm:'عقد توريد '+need+' '+u+' '+label+' بـ '+fmt(cost)+' — التسليم المتفق عليه أسبوع '+(s.week+lead)+' بشرط جزائي عن التأخير.'},
    alt:{kind:'wait',label:'استنى'}});}
  else{
   const cost=Math.round(price(r.id)*(1-disc(r.id))*1.05*need);
   out.push({k:'rush-'+r.id,sev:90,tone:'bad',mat:r.id,tab:'market',
    title:label+' مش هيلحق',
    line:'محتاج '+need+' '+u+' أسبوع '+first.week+(lead>0?' · التوريد العادي ('+lead+' أسبوع) هيتأخر':' · مفيش مخزون يكفي'),
    act:{kind:'buyNow',mat:r.id,qty:need,cost,label:'فوري +5%',
     confirm:'تستلم '+need+' '+u+' '+label+' فورًا مقابل '+fmt(cost)+' (+5% علاوة الفورية).'},
    alt:{kind:'wait',label:'استنى'}});}}
 // 3) withdrawal countdown: act before advancing the week
 const W=withdrawalRisk(s);
 if(W)out.push({k:'wd',sev:100,tone:'bad',tab:'fin',
  title:'سحب «'+W.name+'» بعد '+W.weeksLeft+' أسبوع تعثر',
  line:'الغرامة ~'+fmt(W.penalty)+' · المديونية '+fmt(W.debt)+' — دبّر كاش قبل «قدّم أسبوع»',
  act:{kind:'goEmerg',label:'تمويل طارئ فوري'},
  alt:{kind:'go',tab:'fin',label:'خصم مستخلص'}});
 // 4) thin cash runway (when no withdrawal countdown is already showing)
 const L=liquidity(s);
 if(!W&&L.low)out.push({k:'liq',sev:80,tone:'warn',tab:'fin',
  title:'الكاش يكفي '+Math.max(0,L.runway).toFixed(1)+' أسبوع بس',
  line:'مستحقاتك عند العملاء '+fmt(L.rc)+' — وصّل كاش قبل ما المصاريف تسبقك',
  act:{kind:'goEmerg',label:'تمويل طارئ'},
  alt:{kind:'go',tab:'fin',label:'الحسابات'}});
 // 5) overdue client claims
 const RC=receivablesList(s).list.filter(r=>r.late);
 if(RC.length)out.push({k:'cl',sev:70,tone:'warn',tab:'fin',
  title:'مستخلصات متأخرة بـ '+fmt(RC.reduce((a,x)=>a+x.amt,0)),
  line:RC[0].name+' — '+RC[0].client+' · التحصيل بيتحدد من الحسابات',
  alt:{kind:'go',tab:'fin',label:'افتح الحسابات'}});
 // 6) stuck projects
 for(const p of s.projects){if(!p.stuck)continue;
  out.push({k:'stuck-'+p.id,sev:88,tone:'bad',tab:p.stuck==='خامات'?'market':'staff',
   title:typeOf(s,p.type).name+' واقف — '+(p.stuck==='خامات'?'نقص خامات':'نقص عمالة'),
   line:p.stuck==='خامات'?'اشتري الناقص من السوق عشان الشغل يمشي':'عيّن أو قلل المشاريع المتزامنة',
   alt:{kind:'go',tab:p.stuck==='خامات'?'market':'staff',label:p.stuck==='خامات'?'افتح السوق':'افتح الموظفين'}});}
 // 7) overdue supplier bills: stop the deferred-sale freeze before it starts
 const lateBills=(s.bills||[]).map((b,i)=>({b,i})).filter(x=>x.b.due<=s.week);
 if(lateBills.length){const x=lateBills[0];
  out.push({k:'bill-'+x.i,sev:75,tone:'warn',tab:'market',
   title:'فاتورة '+PRICES.items[x.b.mat].label+' مستحقة',
   line:fmt(x.b.amt)+(lateBills.length>1?' · وفيه '+(lateBills.length-1)+' كمان':'')+' — التأخير بيوقف البيع بالأجل 8 أسابيع',
   act:{kind:'payBill',i:x.i,cost:x.b.amt,label:'سدد '+fmt(x.b.amt),
    confirm:'سداد فاتورة '+PRICES.items[x.b.mat].label+' ×'+x.b.qty+' بـ '+fmt(x.b.amt)+' من الكاش دلوقتي.'},
   alt:{kind:'wait',label:'استنى'}});}
 // 8) work waiting for the player's approval on site
 let gates=0;for(const p of s.projects)for(const e of elements(s,p))if(e.state==='ready')gates++;
 if(gates)out.push({k:'gates',sev:60,tone:'info',tab:'work',
  title:gates+' بند جاهز للصب/الاعتماد',
  line:'كل تأخير في الاعتماد بيكلف نص أسبوع من الشغل',
  alt:{kind:'go',tab:'work',label:'افتح الشغل'}});
 return out.sort((a,b)=>b.sev-a.sev).slice(0,5);}
// Same-week funding, priced higher than the regular loan (which is 0.6%/week + 2% fee and refuses debt):
// 1) emergency finance secured by pending claims — cash now, 5% fee added to the balance, 2%/week
//    capitalized until repaid;
// 2) invoice discounting — collect a pending claim NOW at an 8% discount instead of waiting for its due week.
export const EMERG_RATE=0.02,EMERG_FEE=0.05,DISC_FEE=0.08;
export const emergencyCap=s=>Math.round(Math.max(50000,receivables(s)*0.5)/1000)*1000;
export function emergencyInfo(s){const amt=emergencyCap(s);const fee=Math.round(amt*EMERG_FEE);
 return {amt,fee,bal:amt+fee,rate:EMERG_RATE,active:s.emerg&&s.emerg.bal>0?Math.round(s.emerg.bal):0};}
export function emergencyFinance(s){if(s.emerg&&s.emerg.bal>0)return 'سدّد التمويل الطارئ القائم الأول ('+fmt(Math.round(s.emerg.bal))+').';
 const amt=emergencyCap(s);const fee=Math.round(amt*EMERG_FEE);
 s.emerg={bal:amt+fee,rate:EMERG_RATE};moveCash(s,amt,'emergencyIn');
 s.log.unshift('تمويل طارئ '+fmt(amt)+' بضمان المستخلصات (رسوم '+fmt(fee)+' على الرصيد، فائدة '+Math.round(EMERG_RATE*100)+'% أسبوعيًا بتتراكم لحد السداد).');return null;}
export function repayEmergency(s){if(!s.emerg||s.emerg.bal<=0)return 'مفيش تمويل طارئ قائم.';
 const pay=Math.min(Math.round(s.emerg.bal),Math.max(0,Math.round(s.cash-wageWeek(s)*2)));
 if(pay<=0)return 'الكاش مش كفاية للسداد مع إبقاء احتياطي أجور أسبوعين.';
 moveCash(s,-pay,'emergencyRepay');s.emerg.bal-=pay;s.log.unshift('سددت '+fmt(pay)+' من التمويل الطارئ'+(s.emerg.bal<=0?' — اتقفل بالكامل.':''));return null;}
export function discountableClaims(s){const out=[];for(const p of [...s.projects,...(s.done||[])])(p.claims||[]).forEach((c,ci)=>{if(c.paid)return;
 out.push({pid:p.id,ci,name:c.name,client:p.client,amt:Math.round(c.amt),due:c.due,fee:Math.round(c.amt*DISC_FEE),net:Math.round(c.amt*(1-DISC_FEE))});});
 return out.sort((a,b)=>a.due-b.due);}
export function discountClaim(s,pid,ci){const p=[...s.projects,...(s.done||[])].find(x=>x.id===pid);if(!p)return 'المشروع مش موجود';
 if(s.emerg&&s.emerg.bal>0)return 'مستخلصاتك مرهونة كضمان للتمويل الطارئ القائم — سدّده الأول وبعدها تقدر تخصم أي مستخلص.';
 const c=(p.claims||[])[ci];if(!c||c.paid)return 'المستخلص مش متاح';
 const fee=Math.round(c.amt*DISC_FEE);c.paid=true;c.paidWeek=s.week;c.discounted=1;p.paid+=c.amt;
 moveCash(s,c.amt-fee,'claimDiscount',p.id);
 projectDecision(p,{week:s.week,title:'خصم مستخلص',result:'اتقبض بدري برسوم '+fmt(fee)+' ج.م.',better:'لو مفيش فجوة سيولة، التحصيل في ميعاده يوفر رسوم الخصم.',saving:fee,tone:'warn'});
 s.log.unshift('خصم مستخلص: '+c.name+' ('+p.client+') — استلمت '+fmt(c.amt-fee)+' دلوقتي بدل '+fmt(c.amt)+' أسبوع '+c.due+' (تكلفة الخصم '+fmt(fee)+').');return null;}
export function liquidity(s){const w=wageWeek(s);const runway=w>0?s.cash/w:99;return {runway,rc:receivables(s),low:runway<3};}

// ---- milestone rewards ----
export function celebrate(s,p,c,R){s.ms=(s.ms||0)+1;const reg=!c.urgent&&c.name!=='الإفراج عن المحتجز';if(reg)s.rep=Math.min(100,s.rep+0.4);
 (s.cele=s.cele||[]).unshift({week:s.week,name:c.name,amt:c.amt,client:p.client,rep:reg?0.4:0,type:typeOf(s,p.type).name});if(s.cele.length>8)s.cele.pop();if(R)R.cele=(R.cele||0)+1;}
export const badges=s=>{const n=s.ms||0,d=s.done.length;return [[1,'🥉 أول مستخلص'],[5,'🥈 5 مستخلصات'],[15,'🥇 15 مستخلص'],[30,'🏆 30 مستخلص']].filter(b=>n>=b[0]).map(b=>b[1]).concat([[1,'🏁 أول تسليم'],[5,'🏅 5 تسليمات']].filter(b=>d>=b[0]).map(b=>b[1]));};
// ---- Phase 2-B: wage attribution helper + accounting analytics (read-only over real state) ----
function attribWage(s,wg){const ps=[...s.projects,...s.done.filter(p=>p.finished===s.week)];let tot=0;for(const p of ps)tot+=p._eff||0;if(tot<=0)return;for(const p of ps)p.wageAcc=(p.wageAcc||0)+wg*(p._eff||0)/tot;}
export function receivablesList(s){const list=[];for(const p of [...s.projects,...(s.done||[])])for(const c of (p.claims||[])){if(c.paid)continue;list.push({client:p.client,proj:typeOf(s,p.type).name,name:c.name,amt:Math.round(c.amt),due:c.due,late:c.due<=s.week});}list.sort((a,b)=>a.due-b.due);return {list,total:list.reduce((a,x)=>a+x.amt,0)};}
export function payables(s){const bills=(s.bills||[]).map(b=>({mat:b.mat,amt:Math.round(b.amt),due:b.due,late:b.due<=s.week}));const billTotal=bills.reduce((a,b)=>a+b.amt,0);const wg=wageWeek(s);const loan=s.loan&&s.loan.bal>0?{bal:Math.round(s.loan.bal),weekly:Math.round(s.loan.bal*s.loan.rate)}:null;const emerg=s.emerg&&s.emerg.bal>0?{bal:Math.round(s.emerg.bal),weekly:Math.round(s.emerg.bal*(s.emerg.rate||EMERG_RATE))}:null;const w2t=(13-s.week%13)%13;const taxEst=Math.max(2000,Math.round((s.taxAcc||0)*0.02));return {bills,billTotal,loan,emerg,wages:Math.round(wg),taxEst,taxDueWeek:s.week+w2t,total:billTotal+(loan?loan.bal:0)+(emerg?emerg.bal:0)+Math.round(wg)};}
export function finSummary(s){const r=receivablesList(s),p=payables(s);return {cash:Math.round(s.cash),recv:r.total,pay:p.total,net:Math.round(s.cash)+r.total-p.total};}
export function cashflow(s,n=8){return s.history.slice(0,n).map(r=>({week:r.week,inflow:Math.round(r.rev),out:Math.round((r.wages||0)+(r.mats||0)+(r.over||0)),net:Math.round(r.rev-(r.wages||0)-(r.mats||0)-(r.over||0)),cash:r.cash})).reverse();}
export function pl(s){const rows=s.history.map(r=>({week:r.week,rev:r.rev||0,wages:r.wages||0,mats:r.mats||0,over:r.over||0}));const agg=rs=>{const a={rev:0,wages:0,mats:0,over:0};for(const r of rs){a.rev+=r.rev;a.wages+=r.wages;a.mats+=r.mats;a.over+=r.over;}a.net=Math.round(a.rev-a.wages-a.mats-a.over);a.rev=Math.round(a.rev);a.wages=Math.round(a.wages);a.mats=Math.round(a.mats);a.over=Math.round(a.over);return a;};
 const weekly=rows.slice(0,6).map(r=>Object.assign({label:'\u0623\u0633\u0628\u0648\u0639 '+r.week},agg([r]))).reverse();
 const buckets=(sz,last,pre)=>{const m={};for(const r of rows){const k=Math.ceil(r.week/sz);(m[k]=m[k]||[]).push(r);}return Object.keys(m).map(Number).sort((a,b)=>b-a).slice(0,last).map(k=>Object.assign({label:pre+k},agg(m[k]))).reverse();};
 return {weekly,monthly:buckets(4,3,'\u0634\u0647\u0631 '),quarterly:buckets(13,2,'\u0631\u0628\u0639 ')};}
export function projectPL(s){const out=[];for(const p of [...s.projects,...(s.done||[]).slice(-5).reverse()]){const t=typeOf(s,p.type);const direct=Math.round((p.matCost||0)+(p.wageAcc||0)+(p.mobCost||0)+(p.pen||0));out.push({id:p.id,name:t.name,client:p.client,active:!p.finished,price:Math.round(p.price),paid:Math.round(p.paid||0),remain:Math.round(p.price-(p.paid||0)),mat:Math.round(p.matCost||0),wage:Math.round(p.wageAcc||0),mob:Math.round(p.mobCost||0),pen:Math.round(p.pen||0),direct,margin:Math.round((p.paid||0)-direct)});}return out;}
export function accountProjects(s){return [...s.projects,...(s.done||[]).slice().reverse(),...(s.withdrawnProjects||[]).slice().reverse()];}
export function projectAccount(s,p){
 const gross=p.paid||0;
 const discount=(p.claims||[]).reduce((n,c)=>n+(c.paid&&c.discounted?Math.round(c.amt*DISC_FEE):0),0);
 const claims=p.withdrawn?[]:(p.claims||[]).filter(c=>!c.paid);
 const outstanding=claims.reduce((n,c)=>n+c.amt,0);
 // Cumulative legacy cost fields plus new tagged cash costs. Never add shared stock purchases a second time.
 const costs=[p.matCost||0,p.wageAcc||0,p.mobCost||0,p.pen||0,p.accountExtras||0,discount].map(Math.round);
 const direct=costs.reduce((n,c)=>n+c,0);
 const sold=Math.round(gross),price=Math.round(p.price),due=Math.round(outstanding);
 const decisions=p.accountDecisions||[];
 return {id:p.id,name:typeOf(s,p.type)?.name||'مشروع',client:p.client,price,paid:sold,netPaid:sold-discount,
  due,remain:Math.max(0,price-sold-due),costs,direct,gap:sold-direct,
  margin:p.finished?sold+due-direct:null,status:p.withdrawn?'مسحوب':p.finished?'تم التسليم':'جاري التنفيذ',
  withdrawn:!!p.withdrawn,trackedFrom:p.accountFrom??null,claims,decisions,
  payments:[...(p.pays||[]),...(p.claims||[]).filter(c=>c.paid&&c.discounted).map(c=>({week:c.paidWeek,amt:c.amt-Math.round(c.amt*DISC_FEE),kind:c.name+' (بعد الخصم)'}))].sort((a,b)=>b.week-a.week),
  stages:(p.snap||[]).map(r=>({...r,name:typeOf(s,p.type)?.stages[r.stage]?.[0]})).filter(r=>r.name).reverse()};
}
export function forecast(s,n=4){
 const r=receivablesList(s).list,p=payables(s),lg=logisticsWeek(s);const rows=[];
 let cash=s.cash,minCash=s.cash,minWeek=s.week,debt=s.debt?.bal||0,taxAcc=s.taxAcc||0;
 const sum=x=>x.reduce((a,b)=>a+b.amt,0);
 for(let i=0;i<n;i++){
  const w=s.week+i, due=r.filter(x=>i===0?x.due<=w:x.due===w),inn=sum(due), bills=sum(p.bills.filter(x=>i===0?x.due<=w:x.due===w));
  let debtPay=0;for(const c of due){const cut=Math.min(debt,Math.round(c.amt*.3));debt-=cut;debtPay+=cut;}
  taxAcc+=inn;const tax=w%13===0?Math.max(2000,Math.round(taxAcc*.02)):0;if(tax)taxAcc=0;
  const interest=p.loan?.weekly||0, out=bills+p.wages+interest+lg+tax+debtPay;cash+=inn-out;
  if(debt>0)debt+=Math.round(debt*.01);
  rows.push({week:w,inflow:inn,out,cash:Math.round(cash),wages:p.wages,bills,interest,logistics:lg,tax,debtPay});if(cash<minCash){minCash=cash;minWeek=w;}
 }
 return {rows,minCash:Math.round(minCash),minWeek};
}
// Nominal linear contract baseline, not a fabricated historical schedule. ETA is conditional on recent recorded work.
export function projectControl(s,p){
 const t=typeOf(s,p.type), total=t.stages.reduce((n,st)=>n+st[1],0), actual=stageProgress(s,p), elapsed=Math.max(0,s.week-p.started);
 const planned=Math.min(1,elapsed/Math.max(1,p.deadline)), due=p.started+p.deadline, left=Math.max(0,total*(1-actual));
 const physical=capacity(s)*(s.sickWeeks>0?.7:1)*(s.equipDown>0?.85:1)*(s.stopWeek>0?0:1);
 const need=NOM*t.size, allocated=allocCrew(s,physical)[s.projects.indexOf(p)]||0;
 const equip=pack(s).equipment.map(e=>({id:e.id,name:e.name,status:!s.equip.includes(e.id)?'notOwned':s.eqDown?.id===e.id&&s.week<s.eqDown.until?'down':'active'}));
 const pace=p._paceAvg>0?p._paceAvg:null, shortage=weeklySupplyQuote(s,p),gate=elements(s,p).find(e=>e.state==='ready');
 const eta=pace&&allocated>0&&!p.hold&&!gate&&!p.stuck?s.week+Math.ceil(left/pace):null;
 const op=t.stages[p.stage];const delayed=t.stages.map(([name,units],i)=>({name,plannedAt:p.started+Math.ceil(t.stages.slice(0,i+1).reduce((n,g)=>n+g[1],0)/total*p.deadline),done:i<p.stage})).filter(x=>!x.done&&x.plannedAt<s.week);
 return {name:t.name,total,actual,planned,elapsed,due,left,need,allocated,equip,pace,eta,delayed,shortage,gate:gate?.key||null,hold:p.hold||0,stuck:p.stuck||null,requirements:Object.entries(op?.[2]||{}).map(([id,qty])=>({id,remaining:qty*Math.max(0,1-(p.acc||0)/op[1]),have:s.inv[id]||0,incoming:(s.orders||[]).filter(o=>o.mat===id).reduce((n,o)=>n+o.qty,0)})),profit:projectPL(s).find(x=>x.id===p.id)};
}
export function riskLevel(s){const f=forecast(s,8),wg=wageWeek(s);
 if(s.debt&&s.debt.bal>0)return {level:(s.debtWeeks||0)>0?'danger':'warn',why:'مديونية قائمة '+fmt(Math.round(s.debt.bal))+' بفائدة 1% أسبوعيًا — 30% من كل تحصيل بيتحوّل ليها تلقائيًا.'};
 if(s.cash<0||(s.debtWeeks||0)>0)return {level:'danger',why:'الكاش سالب أو تعثر سداد — الالتزامات مهددة.'};
 if(f.minCash<0)return {level:'danger',why:'\u0627\u0644\u062a\u0646\u0628\u0624: \u0627\u0644\u0643\u0627\u0634 \u0628\u064a\u0646\u0632\u0644 \u062a\u062d\u062a \u0627\u0644\u0635\u0641\u0631 \u0623\u0633\u0628\u0648\u0639 '+f.minWeek+' \u0644\u0648 \u0645\u0641\u064a\u0634 \u062a\u062d\u0635\u064a\u0644 \u062c\u062f\u064a\u062f.'};
 if(f.minCash<wg*2)return {level:'warn',why:'\u0623\u0642\u0644 \u0646\u0642\u0637\u0629 \u0645\u062a\u0648\u0642\u0639\u0629 ('+fmt(f.minCash)+') \u0623\u0642\u0644 \u0645\u0646 \u0627\u062d\u062a\u064a\u0627\u0637\u064a \u0623\u0633\u0628\u0648\u0639\u064a\u0646 \u0623\u062c\u0648\u0631.'};
 return {level:'safe',why:'\u0627\u0644\u0643\u0627\u0634 \u0645\u063a\u0637\u064a \u0627\u0644\u0627\u0644\u062a\u0632\u0627\u0645\u0627\u062a \u0627\u0644\u0645\u062a\u0648\u0642\u0639\u0629 8 \u0623\u0633\u0627\u0628\u064a\u0639 \u0642\u062f\u0627\u0645 \u0628\u0623\u0645\u0627\u0646.'};}
export function restPL(s){return {mat:Math.round(s.restMat||0),spoil:Math.round(s.spoilVal||0)};}

// ---- Phase 2-D: smart manager (read-only analytics over real state; no rnd, no mutations) ----
function wkMarginPerCap(s){ // average weekly gross margin of active projects per week of remaining work
 let m=0;for(const p of s.projects){const t=typeOf(s,p.type);const fc=fairCost(s,t);
  const wks=Math.max(1,t.stages.reduce((a,x)=>a+x[1],0)*(1-stageProgress(s,p)));
  m+=(p.price-fc)/wks;}
 return m;}
export function priorities(s){const P=pack(s);const out=[];const wk=wageWeek(s);
 const pb=payables(s);const lateBills=pb.bills.filter(b=>b.late);
 if(lateBills.length)out.push({icon:'🧾',text:'عندك '+lateBills.length+' فاتورة مورد متأخرة ('+fmt(lateBills.reduce((a,b)=>a+b.amt,0))+') — التأخير بيوقف البيع بالأجل وبيخصم سمعة. سددها دلوقتي.',tab:'market',score:95});
 const rl=receivablesList(s).list.filter(r=>r.late);
 if(rl.length)out.push({icon:'📞',text:'مستخلصات متأخرة عند العملاء بـ '+fmt(rl.reduce((a,x)=>a+x.amt,0))+' ('+rl[0].name+' — '+rl[0].client+'). تابع التحصيل.',tab:'fin',score:90});
 const L=liquidity(s);if(L.low)out.push({icon:'🚨',text:'الكاش يكفي '+Math.max(0,L.runway).toFixed(1)+' أسبوع بس. الحلول: مستخلص عاجل، قرض قصير، أو تقليل صرف.',tab:'fin',score:88});
 for(const p of s.projects){if(p.stuck)out.push({icon:'⛔',text:typeOf(s,p.type).name+' واقف بسبب نقص '+(p.stuck==='خامات'?'خامات — اشترِ اللي ناقص من السوق':'عمالة — عيّن أو قلل المشاريع المتزامنة')+'.',tab:p.stuck==='خامات'?'market':'staff',score:85});
  if(p.hold>0)out.push({icon:'⏸️',text:typeOf(s,p.type).name+' واقف '+p.hold+' أسبوع (حدث موقع).',tab:'work',score:40});}
 {let gates=0;for(const p of s.projects)for(const e of elements(s,p))if(e.state==='ready')gates++;
  if(gates)out.push({icon:'🏗️',text:gates+' بند جاهز للصب/الاعتماد بيستناك في الشغل — كل تأخير بيكلف نص أسبوع.',tab:'work',score:80});}
 if(s.week%13>=11)out.push({icon:'💰',text:'ضرائب وتأمينات ربع سنوية (~'+fmt(pb.taxEst)+') جاية أسبوع '+pb.taxDueWeek+'. حضّر الكاش.',tab:'fin',score:70});
 {const rp=[];for(const m of P.materials){if(!MAT_LEAD[m])continue;const need=reorderPoint(s,m);if(need>0&&(s.inv[m]||0)<need){const inc=(s.orders||[]).filter(o=>o.mat===m).reduce((a,o)=>a+o.qty,0);if((s.inv[m]||0)+inc<need)rp.push(PRICES.items[m].label);}}
  if(rp.length)out.push({icon:'📦',text:'مخزون '+rp.join(' و')+' تحت حد إعادة الطلب — اطلب دلوقتي عشان الشحنة توصل قبل الاحتياج (مدة التوريد '+MAT_LEAD[Object.keys(MAT_LEAD).find(k=>PRICES.items[k].label===rp[0])||'steel']+' أسبوع).',tab:'market',score:78});}
 const idleCrew=!s.projects.length&&!P.walkin;
 if(idleCrew&&s.offers.length)out.push({icon:'📋',text:'مفيش شغل شغال وطاقمك بيتدفع له '+fmt(wk)+' أسبوعيًا — قدّم على العقود المعروضة.',tab:'offers',score:75});
 {const capLeft=capacity(s)-s.projects.reduce((a,p)=>a+NOM*typeOf(s,p.type).size,0);
  if(!idleCrew&&capLeft>NOM*0.5&&s.offers.length&&s.projects.length<maxProjects(s))out.push({icon:'➕',text:'عندك طاقة فاضلة ('+capLeft.toFixed(1)+') وتقدر تاخد مشروع تاني — بص على العقود المعروضة.',tab:'offers',score:55});}
 if(morale(s)<45)out.push({icon:'😟',text:'المعنويات '+morale(s)+' — علاوة 5% أو ترقية سكن العمال قبل ما حد يسيب الشغل.',tab:'staff',score:65});
 if(!out.length)out.push({icon:'✅',text:'كل حاجة ماشية. راجع الاستثمارات المقترحة تحت — أفضل استرداد أولاً.',tab:'hq',score:10});
 return out.sort((a,b)=>b.score-a.score).slice(0,5);}
// Identical-volume counterfactual; no projected contract wins or additional sales are treated as savings.
export function upgradePreview(s,kind,id){
 const P=pack(s),copy={...s, hq:{...s.hq,b:{...s.hq?.b}},res:{...s.res,owned:{...s.res?.owned}},equip:[...s.equip]}, metric=(name,before,after,unit='')=>({name,before,after,unit});
 let name,level,next,cost=0,points=0,weeks=0,wait=0,benefit='',blocked='';
 if(kind==='hq'&&HQ_B[id]){
  name=HQ_B[id].name;level=hqLvl(s,id);next=level+1;if(next>HQ_MAX)return null;cost=hqCost(s,id);weeks=hqWeeks(s,id);const active=hqActive(s),queued=hqQueued(s),full=active.length>=hqUpgradeLimit(s);wait=full?Math.max(1,Math.min(...active.map(j=>j.due-s.week))):0;copy.hq.b[id]=next;benefit=HQ_B[id].desc;
  if(active.some(j=>j.id===id)||queued.some(j=>j.id===id))blocked='مجدولة بالفعل';else if(full&&queued.length)blocked='قائمة الانتظار مليانة';
 }else if(kind==='res'&&RES_B[id]){
  name=RES_B[id].name;level=s.res?.owned?.[id]||0;next=level+1;if(next>RES_MAX)return null;points=RES_COST[level];copy.res.owned[id]=next;benefit=RES_B[id].desc;if((s.res?.pts||0)<points)blocked='نقاط البحث مش كفاية';
 }else if(kind==='equip'){
  const e=P.equipment.find(x=>x.id===id);if(!e||s.equip.includes(id))return null;name=e.name;level=0;next=1;cost=e.cost;benefit='معدة متاحة للموقع أو الصالة؛ الاستفادة مرتبطة بالطاقم والطلب.';copy.equip.push(id);
 }else if(kind==='train'){
  const e=(s.emps||[]).find(x=>String(x.id)===String(id));if(!e||e.skill>=1.2)return null;
  name='تدريب '+e.name;level=Math.round(e.skill*100);next=Math.round(Math.min(1.2,e.skill+.02)*100);cost=Math.round(2*P.roles[e.role].wage/4.33/100)*100;benefit='تدريب فوري. قابل للتكرار بعد 4 أسابيع.';copy.emps=s.emps.map(x=>x===e?{...e,skill:Math.round(Math.min(1.2,e.skill+.02)*1000)/1000}:x);
  if(s.week<(e.trCd||0))blocked='التدريب ما زال في فترة الانتظار';else if(s.cash<cost+wageWeek(s)*2)blocked='الرصيد لا يغطي التكلفة والاحتياطي';
 }else if(kind==='table'&&P.walkin){
  name='طاولة إضافية';level=s.xt||0;next=level+1;if(level+(s.builds?.length||0)>=TABLE_MAX)return null;cost=TABLE_COST;weeks=1;copy.xt=next;benefit='+2 مقعد. الطلب والخامات والطاقم يحددوا عدد الزبائن الفعلي.';
  if(s.cash<cost+wageWeek(s)*2.5)blocked='الرصيد لا يغطي التكلفة والاحتياطي';
 }else return null;
 if(!blocked&&cost>s.cash)blocked='الكاش مش كفاية';
 // Readers such as resLvl initialize missing data. Give them private containers, not the save.
 const before={...s,res:{...s.res,owned:{...s.res?.owned}}};
 const capA=capacity(before),capB=capacity(copy),wageA=wageWeek(before),wageB=wageWeek(copy);
 const newWorkA=capA*resSpeed(before),newWorkB=capB*resSpeed(copy);
 const holdMat=P.materials.filter(m=>m!=='conc').reduce((v,m)=>{const q=Math.min(needPerWeek(before,m),needPerWeek(copy,m));return v+q*itemPrice(before,m)*(buyDisc(copy,m)-buyDisc(before,m));},0);
 const fixed=wageA-wageB, weekly=fixed+holdMat;
 const stats=[metric('طاقة الطاقم',capA,capB),metric('معامل سرعة التنفيذ',resSpeed(before),resSpeed(copy),'×'),metric('تشغيل ثابت أسبوعياً',wageA,wageB,' ج.م')];
 if(kind==='hq'&&id==='office')stats.push(metric('أقصى مشاريع متزامنة',maxProjects(before),maxProjects(copy)),metric('ترقيات مقر متزامنة',hqUpgradeLimit(before),hqUpgradeLimit(copy)));
 if(kind==='hq'&&id==='wh')stats.push(metric('مساحة تخزين',whCap(before),whCap(copy)),metric('مضاعف تلف المخزون',spoilMul(before),spoilMul(copy),'×'));
 if(kind==='hq'&&(id==='wh'||id==='plant')||kind==='res'&&id==='proc'){
  const key=id==='plant'?'steel':P.materials.find(m=>m!=='conc');if(PRICES.items[key])stats.push(metric('خصم '+PRICES.items[key].label,buyDisc(before,key)*100,buyDisc(copy,key)*100,'%'));
 }
 if(kind==='hq'&&id==='house')stats.push(metric('معامل الأجور',wageMul(before),wageMul(copy),'×'));
 if(kind==='hq'&&id==='wksh')stats.push(metric('معامل الصيانة',upkeepMul(before),upkeepMul(copy),'×'));
 if(kind==='res'&&id==='mkt')stats.push(metric('معامل ميزانية العقود',resBudMul(before),resBudMul(copy),'×'));
 if(kind==='res'&&id==='qa')stats.push(metric('سمعة إضافية لكل تسليم',resDelivRep(before),resDelivRep(copy)));
 if(kind==='res'&&id==='train')stats.push(metric('عتبة اكتساب خبرة',expThresh(before),expThresh(copy),' أسابيع شغل'));
 if(kind==='train')stats.push(metric('مهارة الموظف',level,next,'%'));
 if(kind==='table')stats.push(metric('المقاعد',seatsOf(before),seatsOf(copy)));
 return {kind,id,name,level,next,cost,points,weeks,wait,benefit,blocked,stats,productivity:newWorkA>0?(newWorkB/newWorkA-1)*100:null,fixed,materials:holdMat,weekly,monthly:weekly*4.33,payback:cost>0&&weekly>.01?Math.ceil(cost/weekly):null};
}
export function upgradeOptions(s){return [...Object.keys(HQ_B).map(id=>['hq',id]),...Object.keys(RES_B).map(id=>['res',id]),...pack(s).equipment.map(e=>['equip',e.id]),...(s.emps||[]).map(e=>['train',String(e.id)]),['table','table']].map(([k,id])=>upgradePreview(s,k,id)).filter(Boolean);}
export function roi(s){return upgradeOptions(s).map(x=>({...x,note:x.payback==null?'مفيش استرداد نقدي مثبت بالوضع الحالي':'على الاستهلاك الحالي بعد اكتمال الترقية'})).sort((a,b)=>(a.payback??Infinity)-(b.payback??Infinity));}
export function weekDigest(s){const h=s.history;if(!h.length)return null;const r=h[0],prev=h[1];
 const net=Math.round((r.rev||0)-(r.wages||0)-(r.mats||0)-(r.over||0));
 return {week:r.week,rev:Math.round(r.rev||0),net,cash:r.cash,delta:prev?Math.round((r.cash||0)-(prev.cash||0)):0,
  wages:Math.round(r.wages||0),mats:Math.round(r.mats||0),over:Math.round(r.over||0),
  notes:(r.notes||[]).slice(0,3),off:!!r.off,focus:priorities(s)[0]};}

// ---- 2-E warehouse & procurement helpers (read-only) ----
// Storage footprint per unit, lead time in weeks per material (contracting supply chain).
export const MAT_FP={steel:1,cement:1,agg:2,sand:2,form:1,bricks:1,finish:1,meat:0,chicken:0,veg:0,dry:0,pack:0,conc:2};
export const MAT_LEAD={steel:2,cement:1,agg:1,sand:1,form:1,bricks:1,finish:1}; // restaurant materials: instant (fresh goods)
export function storagePreview(s,m,q,arriveWk){
 const fp=MAT_FP[m]||0;if(!fp||!q)return null;const cap=whCap(s);
 const at=arriveWk||s.week;const inc=(s.orders||[]).filter(o=>!o.covered&&(o.arrive||0)<=at);
 const feeFor=eq=>{let load=stockLoad(s)+eq*fp;for(const o of inc)load+=(o.qty||0)*(MAT_FP[o.mat]||0);
  if(load<=cap)return {load,fee:0};const r=(load-cap)/load;let xv=eq*fp*r*itemPrice(s,m);
  for(const k in s.inv)xv+=(s.inv[k]||0)*(MAT_FP[k]||0)*r*itemPrice(s,k);
  for(const o of inc)xv+=(o.qty||0)*(MAT_FP[o.mat]||0)*r*itemPrice(s,o.mat);
  return {load,fee:Math.round(Math.min(xv*0.01,wageWeek(s)))};};
 const w=feeFor(q),b=feeFor(0);
 return {load:Math.round(w.load),baseLoad:Math.round(b.load),cap,fee:w.fee,baseFee:b.fee,inc:Math.max(0,w.fee-b.fee)};}
export const whCap=s=>40+30*hqLvl(s,'wh');
export const stockLoad=s=>{let v=0;for(const m in s.inv)v+=(s.inv[m]||0)*(MAT_FP[m]||0);return v;};
export const reorderPoint=(s,m)=>Math.ceil(needPerWeek(s,m)*((MAT_LEAD[m]||0)+1));

// ---- offline progress (safe design) ----
// 1 real hour = 1 game week, max 7 weeks. Only funded, staffed work with stock already owned advances.
// No tenders, events, market moves, buying, hiring, loans, taxes or late-penalties; cash never goes below zero.
export const OFFLINE_MAX=7;
export function catchUp(s,now){
 if(!s||s.over||Campaign.active(s)||!Number.isFinite(now))return null;if(!Number.isFinite(s.lastSeen)||s.lastSeen<=0){s.lastSeen=now;return null;}
 const elapsed=Math.floor((now-s.lastSeen)/3600000),weeks=Math.min(OFFLINE_MAX,elapsed);if(weeks<1)return null;
 ensureRoster(s);s.debt=s.debt||{bal:0};
 const P=pack(s);const A={weeks:0,paid:0,wages:0,done:[],stages:[],milestones:[],walk:0,startCash:Math.round(s.cash),stop:null,from:s.week};
 s.offlineMode=true;
 for(let i=0;i<weeks;i++){
  if(s.event){A.stop='في قرار منتظر منك (حدث) — الشغل وقف لحد ما تقرر.';break;}
  const wg=wageWeek(s);if(s.cash<wg*1.5){A.stop='الكاش مش كفاية لأجور أسبوع إضافي بأمان. وقفت عشان متدخلش في أزمة.';break;}
  const taxDue=(s.week%13===0)?Math.max(2000,Math.round((s.taxAcc||0)*0.02)):0;
  if(taxDue&&s.cash<taxDue+wg*2.5){A.stop='ضرايب وتأمينات ربع سنوية ('+fmt(taxDue)+') والكاش مش مغطيها بأمان — محتاجة قرارك.';break;}
  tickBuilds(s);const R={week:s.week,rev:0,wages:0,mats:0,over:0,notes:[]};runCaseJobs(s,R);processSupplierOrders(s,R);let cap=capacity(s)*(s.sickWeeks>0?0.7:1);if(s.sickWeeks>0)s.sickWeeks--;if(s.equipDown>0){cap*=0.85;s.equipDown--;}if(s.stopWeek>0){cap=0;s.stopWeek--;}const _al=allocCrew(s,cap);let _ai=0,any=false;const paid0=A.paid;
  for(const p of s.projects){const t=typeOf(s,p.type);const r=projectProgress(s,p,_al[_ai++]);any=any||r.eff>0;p.weeks=(p.weeks||0)+1;p._pace=r.eff||0;{const h=p._ph=(p._ph||[]);h.push(r.eff||0);if(h.length>4)h.shift();p._paceAvg=h.reduce((a,b)=>a+b,0)/h.length;}
   const st=t.stages[p.stage];
   while(p.acc>=st[1]-1e-9&&p.stage<t.stages.length){p.snap.push({week:s.week,stage:p.stage,pct:Math.round(100*(p.stage+1)/t.stages.length)});A.stages.push(t.name+': '+st[0]);p.stage++;p.acc=0;if(p.stage>=t.stages.length)break;}
   const sch=t.pay||[];sch.forEach((it,ci)=>{if(p.claimed&&p.claimed[ci])return;const[si,frac,nm,pct]=it;const stw=t.stages[si][1];
    if(p.stage>si||(p.stage===si&&p.acc>=stw*frac-1e-9)||p.stage>=t.stages.length){(p.claimed=p.claimed||[])[ci]=1;
     const amt=ci===sch.length-1?Math.round(p.price-p.advance-p.ret-(p.claimedAmt||0)):(p.payAmt&&p.payAmt[ci]!=null?p.payAmt[ci]:Math.round(pct/100*p.price));p.claimedAmt=(p.claimedAmt||0)+amt;
     const lag=P.terms.payLag?P.terms.payLag[0]+Math.floor(rnd(s)*(P.terms.payLag[1]-P.terms.payLag[0]+1)):3;
     (p.claims=p.claims||[]).push({name:nm,amt,due:s.week+lag});A.milestones.push(nm+' ('+fmt(amt)+')');}});
   if(p.stage>=t.stages.length){if(p.ret>0)(p.claims=p.claims||[]).push({name:'الإفراج عن المحتجز',amt:Math.round(p.ret),due:s.week+2});
    s.rep+=4+resDelivRep(s);awardRes(s,deliveryPts(t),'تسليم '+t.name);p.finished=s.week;s.done.push(p);s.log.unshift('سلّمت: '+t.name+' (وانت بره اللعبة)');A.done.push(t.name);}}
  s.projects=s.projects.filter(p=>!p.finished);
  // owed milestone payments arrive on schedule (no late-payer surprises while away)
  for(const p of [...s.projects,...s.done])for(const c of (p.claims||[])){if(c.paid||c.due>s.week)continue;c.paid=true;c.paidWeek=s.week;moveCash(s,c.amt,'contract',p.id);if(s.debt&&s.debt.bal>0){const cut=Math.min(Math.round(c.amt*0.3),s.debt.bal);if(cut>0){moveCash(s,-(cut),'debtPrincipal');s.debt.bal-=cut;A.debtPay=(A.debtPay||0)+cut;}}p.paid+=c.amt;A.paid+=c.amt;R.rev+=c.amt;(p.pays=p.pays||[]).push({week:s.week,amt:c.amt,kind:c.name});celebrate(s,p,c,R);}
  if(P.walkin){const w=P.walkin;const svc=clamp(capacity(s)/(NOM*0.6*seatsOf(s)/w.seats),0.2,1.2);const demand=clamp(0.3+s.rep/160,0.2,0.95)*(0.9+rnd(s)*0.2);let c=seatsOf(s)*w.turns*7*demand*Math.min(1,svc);if(s.slowWeek){c*=.45;s.slowWeek=0;}if(s.boostWeek){c*=1.4;s.boostWeek=0;}
   for(const m in w.matPerCover){const per=w.matPerCover[m];if(per>0)c=Math.min(c,(s.inv[m]||0)/per);}
   for(const m in w.matPerCover)s.inv[m]=Math.max(0,(s.inv[m]||0)-c*w.matPerCover[m]);
   {let rv=0;for(const m in w.matPerCover)rv+=c*w.matPerCover[m]*itemPrice(s,m);rv=Math.round(rv);R.rmat=(R.rmat||0)+rv;s.restMat=(s.restMat||0)+rv;}
   for(const m of ['meat','chicken','veg','fish']){const q=s.inv[m]||0;if(q>0){const spo=Math.round(q*0.02*spoilMul(s)*10)/10;s.inv[m]=Math.max(0,q-spo);}}
   const rev=c*w.avgCheck*(1+(s.rep-20)/400)*(s.delivery?0.85:1);moveCash(s,rev,'restaurant');A.paid+=rev;R.rev+=rev;A.walk+=Math.round(c);}
  moveCash(s,-(wg),'wages');A.wages+=wg;R.wages=wg;attribWage(s,wg);s.taxAcc=(s.taxAcc||0)+(A.paid-paid0);if(taxDue){moveCash(s,-(taxDue),'tax');A.tax=(A.tax||0)+taxDue;R.over=(R.over||0)+taxDue;s.taxAcc=0;}
  // deferred supplier bills: offline pays only what the cash safely covers; the rest wait for you
  if(s.bills&&s.bills.length){const keep=[];for(const b of s.bills){if(b.due<=s.week){if(s.cash-wg>=b.amt){moveCash(s,-(b.amt),'supplierBill');A.bills=(A.bills||0)+b.amt;R.mats=(R.mats||0)+b.amt;}else keep.push(b);}else keep.push(b);}s.bills=keep;}
  {const lg=logisticsWeek(s);if(lg>0&&s.cash-wg>=lg){bookLogistics(s);A.log=(A.log||0)+lg;R.over=(R.over||0)+lg;}}
  {if(s.debt.bal>0){const it=Math.round(s.debt.bal*0.01);if(it>0)s.debt.bal+=it;}if(s.cash<0){s.debt.bal+=-s.cash;A.debt=(A.debt||0)+(-s.cash);moveCash(s,-s.cash,'shortfallFinance');}}
  {s.expAcc=s.expAcc||{};s.exp=s.exp||{};const busy2=any||!!P.walkin;
   if(busy2){for(const r of P.needRoles){if(s.staff[r]>0){s.expAcc[r]=(s.expAcc[r]||0)+1;
    if(s.expAcc[r]>=expThresh(s)&&expLvl(s,r)<5){s.exp[r]=expLvl(s,r)+1;s.expAcc[r]=0;}}}}
   else for(const r of P.needRoles)s.expAcc[r]=Math.max(0,(s.expAcc[r]||0)-1);
   const mT=clamp(50+wageBoost(s)*120+hqLvl(s,'house')*0.8+(busy2?8:s.projects.length?0:-15),10,100);
   s.morale=clamp(Math.round(morale(s)+(mT-morale(s))*0.25),5,100);}
  s.week++;A.weeks++;tickHQ(s,R);tickBuilds(s);R.cash=Math.round(s.cash);R.rep=Math.round(s.rep);R.off=1;s.history.unshift(R);if(s.history.length>60)s.history.pop();for(const n of R.notes)A.stages.push(n);
  if(!any&&!s.projects.length&&!P.walkin){break;}
 }
 s.offlineMode=false;trackLevelPts(s,null);s.rep=clamp(s.rep,0,100);
 {const left=(s.bills||[]).filter(b=>b.due<=s.week).length;if(left)A.billsLeft=left;}
 // why did work stop? report the first stuck project
 const stuck=s.projects.find(p=>p.stuck);if(!A.stop&&stuck)A.stop='شغل '+typeOf(s,stuck.type).name+' واقف بسبب نقص '+stuck.stuck+' — محتاج شراء/تعيين منك.';
 if(!A.stop&&A.weeks<weeks)A.stop='مفيش شغل شغال — قدّم على عقود جديدة.';
 if(!A.stop&&Math.floor((now-s.lastSeen)/3600000)>OFFLINE_MAX)A.stop='وصلت للحد الأقصى للتقدم وانت بره ('+OFFLINE_MAX+' أسابيع).';
 s.lastSeen=now;
 A.endCash=Math.round(s.cash);A.to=s.week;A.safeNote='التقدم وانت بره بيشتغل بس على الشغل الممول وفيه خامات وعمالة؛ مفيش شراء أو تعيين أو قرض أو أحداث عشوائية أو عقود جديدة. الأجور والضرايب الربع سنوية بتتدفع بس لو الكاش بيغطيها بأمان، والكاش مش بينزل تحت الصفر.';
 if(A.weeks<1&&!A.stop)return null;s.away=A;return A;}
