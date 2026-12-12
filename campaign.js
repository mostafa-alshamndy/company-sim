// Optional fixed-scope general contractor pilot. No startup or migration writes.
export const DEAL={title:'مجمّع النخيل السكني',goal:8,buffer:1200000,tiers:[20800000,22400000,24000000]};
export const LOTS=[{name:'الهيكل والتشطيبات',units:12,unitCost:850000,due:5,share:.5,scope:'تجهيز المباني، الهيكل والتشطيبات حتى الفحص الداخلي',boq:'٣٬٦٠٠ م³ خرسانة، ٤٥٠ طن حديد (إجمالي تقدير المناقصة)'},
 {name:'شبكات المرافق',units:10,unitCost:600000,due:6,share:.35,scope:'الحفر، تمديد الشبكات، الربط واختبار الضغط',boq:'٢٬٤٠٠ متر مواسير، ٦٠ غرفة تفتيش'},
 {name:'اختبارات وتسليم المجمّع',units:4,unitCost:350000,due:8,share:.15,scope:'التشغيل المتكامل وتسليم الأعمال بعد انتهاء المباني والمرافق',boq:'٤ قطاعات للاختبار والتسليم'}];
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const fee=140000, rent=630000, crew=1050000;
export const rivals=[{name:'المحور للمقاولات',score:83,desc:'سعر أقل، خطة تسليم عادية'},{name:'الدلتا للبنية التحتية',score:81,desc:'خطة أقوى، عرض أغلى'}];
export const methods=[['shared','مشاركة ونش واحد'],['phased','تنفيذ مرحلي وتوزيع الونش'],['reserved','حجز مسبق لمعدة احتياطية']];
export function tender(priceIndex,method){const price=DEAL.tiers[priceIndex];if(!price||!['shared','phased','reserved'].includes(method))return null;
 const pricePoints=50-priceIndex*5, planPoints=({shared:18,phased:24,reserved:25})[method], capacityPoints=({shared:10,phased:15,reserved:18})[method];
 const score=pricePoints+planPoints+capacityPoints;
 return {price,score,pricePoints,planPoints,capacityPoints,method,setup:method==='reserved'?1350000:0,win:score>Math.max(...rivals.map(r=>r.score)),guarantee:Math.round(price*.10)};}
export const baselineCost=offer=>LOTS.reduce((n,l)=>n+l.units*l.unitCost,0)+LOTS[2].due*fee+offer.setup;
export function newCampaign(deal,week){return {v:1,status:'active',start:week,period:1,deal,progress:[0,0,0],finished:[0,0,0],paid:[false,false,false],claims:[],cost:deal.setup,received:Math.round(deal.price*.2),low:null,held:deal.guarantee,ledger:[]};}
export const active=s=>s.campaign?.status==='active';
export const dueBills=s=>(s.bills||[]).filter(b=>b.due<=s.week+1).reduce((n,b)=>n+b.amt,0);
export function choices(c){if(c?.status!=='active')return [];const [b,u,h]=c.progress;const buildings=b<LOTS[0].units,utilities=u<LOTS[1].units;
 if(buildings&&utilities){const extra=c.deal.method==='reserved'?240000:rent;
  return [{id:'build',name:'قدّم شغل المباني',desc:'طاقم المباني ياخد الونش؛ المرافق تشتغل على البنود اللي مش محتاجاه.',work:[3,1,0],extra:0},
   {id:'utility',name:'قدّم ربط المرافق',desc:'الونش يروح للمرافق؛ فريق المباني يكمل البنود الخفيفة.',work:[1,3,0],extra:0},
   {id:'rent',name:'أجّر ونش إضافي',desc:'الموقعين يشتغلوا من غير ما يتنافسوا على الونش.',work:[3,3,0],extra},
   {id:'keep',name:'كمّل بالخطة الحالية',desc:'وزّع الونش بين الموقعين؛ كل واحد يتقدم وحدتين في الأسبوع.',work:[2,2,0],extra:0}];}
 if(buildings||utilities){const i=buildings?0:1;const w=[0,0,0];w[i]=3;const x=[...w];x[i]=4;return [{id:'keep',name:'كمّل بالطاقم الحالي',desc:'ركّز الفريق على البند المتبقي.',work:w,extra:0},{id:'crew',name:'استعن بفريق إضافي',desc:'وحدة تنفيذ إضافية لو لسه فيه شغل كفاية.',work:x,extra:crew}];}
 if(h<LOTS[2].units)return [{id:'keep',name:'اختبارات على مرحلتين',desc:'فريق الاختبارات يسلّم وحدتين كل أسبوع.',work:[0,0,2],extra:0},{id:'crew',name:'فريق اختبار إضافي',desc:'اختبر الأربع وحدات في أسبوع واحد.',work:[0,0,4],extra:crew}];
 return [{id:'keep',name:'تابع تحصيل المستخلصات',desc:'التنفيذ خلص؛ مفيش مصاريف تشغيل للحزمة الأسبوع ده.',work:[0,0,0],extra:0}];}
export function proposal(c,id){const row=id==='pause'&&c.status==='active'&&!c.finished.every(Boolean)?{id,name:'أجّل التنفيذ أسبوع',desc:'مفيش شغل جديد، والموعد ما بيتغيرش.',work:[0,0,0],extra:0}:choices(c).find(x=>x.id===id);if(!row)return null;const work=row.work.map((x,i)=>Math.min(x,LOTS[i].units-c.progress[i]));const base=work.reduce((n,w,i)=>n+w*LOTS[i].unitCost,0)+(work.some(Boolean)?fee:0);return {...row,work,cost:base+row.extra};}
export function indicators(c,cash,id,coreBills){const p=proposal(c,id);if(!p)return null;
 const result=c.progress.map((v,i)=>v+p.work[i]), incoming=c.claims.filter(x=>x.at<=c.period).reduce((n,x)=>n+x.amount,0);
 // Planning estimate only: current choice, unfinished quantities at their unit rates,
 // and an overhead allowance through the original handover deadline.
 const minWork=LOTS.reduce((n,l,i)=>n+(l.units-result[i])*l.unitCost,0);
 const remainingEstimate=c.finished.every(Boolean)?0:(minWork+fee*Math.max(0,LOTS[2].due-c.period));
 return {...p,result,incoming,reserve:cash+incoming-p.cost-coreBills,estimatedMargin:(c.deal.price-c.cost-p.cost-remainingEstimate)/c.deal.price,
  overdue:LOTS.map((l,i)=>!c.finished[i]&&result[i]<l.units&&c.period>=l.due?l.name:null).filter(Boolean)};}

export function step(c,id,cash,coreBills){const p=proposal(c,id);if(!p)return null;
 const due=c.claims.filter(x=>x.at<=c.period),incoming=due.reduce((n,x)=>n+x.amount,0);
 if(cash+incoming<p.cost)return null;
 c.claims=c.claims.filter(x=>x.at>c.period);c.received+=incoming;c.cost+=p.cost;
 const balance=cash+incoming-p.cost;c.low=Math.min(c.low??Infinity,balance-coreBills);
 for(let i=0;i<LOTS.length;i++){
  c.progress[i]+=p.work[i];const lot=LOTS[i];
  if(!c.finished[i]&&c.progress[i]>=lot.units){c.finished[i]=c.period;const late=Math.max(0,c.period-lot.due);
   const amount=Math.round(c.deal.price*lot.share*(.8-Math.min(.1,late*.01)));
   c.claims.push({at:c.period+2,amount});}}
 c.ledger.push({period:c.period,id,cost:p.cost,incoming});
 const done=c.finished.every(Boolean), settled=done&&!c.claims.length;
 if(settled){const onTime=c.finished.every((week,i)=>week<=LOTS[i].due),margin=(c.received-c.cost)/c.received;
  c.result={onTime,margin,liquid:c.low>=DEAL.buffer,won:onTime&&margin>=DEAL.goal/100&&c.low>=DEAL.buffer};c.status='closed';}
 const release=settled?c.held:0;if(release)c.held=0;
 c.period++;return {cost:p.cost,incoming,release};}
