// Sector packs: all sector-specific data lives here. The engine never mentions a sector.
// Wages/rents come from PRICES.wages / PRICES.rent (sourced, dated; est=true means still an estimate).
import PRICES from './prices.json' with {type:'json'};
const W=PRICES.wages, R=PRICES.rent;
export const SECTORS = {
contracting: {
  id:'contracting', name:'مقاولات وإنشاءات', icon:'🏗️', capital:[500000,1000000,2000000],
  roles:{ engineer:{name:'مهندس موقع',wage:W.engineer.monthly,skill:3}, foreman:{name:'مقاول باطن / ملاحظ',wage:W.foreman.monthly,skill:2}, worker:{name:'عامل',wage:W.worker.monthly,skill:1}, accountant:{name:'محاسب',wage:W.accountant.monthly,skill:0}, driver:{name:'سائق / ونش',wage:W.driver.monthly,skill:1} },
  startStaff:{engineer:1,foreman:1,worker:3,accountant:0,driver:0},
  materials:['steel','cement','agg','sand','form','bricks','finish'],
  needRoles:['engineer','foreman','worker'],
  equipment:[{id:'mixer',name:'خلاطة خرسانة',cost:60000,boost:0.10,upkeep:600},{id:'crane',name:'ونش',cost:250000,boost:0.25,upkeep:2500},{id:'scaffold',name:'سقالات',cost:90000,boost:0.12,upkeep:300}],
  contractTypes:[
   {id:'villa',name:'فيلا سكنية',size:1,pay:[[1,1,'الأساسات',15],[2,0.5,'أعمدة الهيكل',10],[2,1,'أسقف الهيكل',10],[3,1,'المباني',15],[4,0.5,'المحارة',10],[4,1,'التشطيبات',7],[5,1,'الواجهات',3],[6,1,'الاستلام النهائي',10]],stages:[['الحفر والتجهيز',2,{sand:20}],['الأساسات (خرسانة مسلحة)',3,{steel:2.5,cement:12,sand:16,agg:28,form:15}],['الهيكل الخرساني (أعمدة وأسقف)',5,{steel:9.5,cement:30,sand:38,agg:68,form:60}],['المباني (طوب ومونة)',4,{bricks:35,cement:12,sand:28}],['المحارة والتشطيبات',6,{finish:380,cement:8,sand:30}],['الواجهات',2,{finish:120}],['الاستلام النهائي',1,{}]],baseCost:2400000,minRep:0},
   {id:'shop',name:'محل تجاري',size:0.4,pay:[[1,1,'الأساسات والهيكل',30],[2,1,'المباني',20],[3,1,'المحارة والتشطيبات',20],[4,1,'الاستلام',10]],stages:[['تجهيز الموقع',1,{sand:5}],['الأساسات والهيكل',2,{steel:2.5,cement:9,sand:11,agg:20,form:20}],['المباني',2,{bricks:6,cement:3,sand:6}],['المحارة والتشطيبات',3,{finish:120,cement:3,sand:5}],['الاستلام',1,{}]],baseCost:800000,minRep:0},
   {id:'building',name:'عمارة سكنية',size:2.5,pay:[[1,1,'الأساسات',15],[2,0.34,'هيكل الدور الأول',7],[2,0.67,'هيكل الدور الثاني',7],[2,1,'هيكل الدور الثالث',6],[3,1,'المباني',15],[4,0.5,'المحارة',8],[4,1,'التشطيبات',7],[5,1,'الواجهات',5],[6,1,'الاستلام النهائي',10]],stages:[['الحفر والتجهيز',3,{sand:60}],['الأساسات',4,{steel:8,cement:40,sand:55,agg:95,form:50}],['الأدوار (هيكل خرساني)',9,{steel:32,cement:86,sand:108,agg:195,form:190}],['المباني',6,{bricks:110,cement:35,sand:85}],['المحارة والتشطيبات',8,{finish:1100,cement:25,sand:90}],['الواجهات',3,{finish:150}],['الاستلام',1,{}]],baseCost:7500000,minRep:25}
  ],
  clients:['م. أحمد سليمان','شركة النيل للتطوير','الحاج رمضان','أ. هالة منصور','مستثمر خليجي'],
  scene:'site', terms:{advance:0.15,retention:0.05,payLag:[2,4],lateP:0.18}, overhead:R.contracting_office.monthly, levelNames:['شركة ناشئة','مقاول معروف','مقاول كبير','مجموعة إنشائية']
},
restaurants: {
  id:'restaurants', name:'مطاعم وكافيهات', icon:'🍽️', capital:[400000,800000,1500000],
  roles:{ chef:{name:'شيف',wage:W.chef.monthly,skill:3}, cook:{name:'طباخ',wage:W.cook.monthly,skill:2}, waiter:{name:'ويتر',wage:W.waiter.monthly,skill:1}, cashier:{name:'كاشير / محاسب',wage:W.cashier.monthly,skill:0}, cleaner:{name:'عامل نظافة',wage:W.cleaner.monthly,skill:0} },
  startStaff:{chef:1,cook:1,waiter:2,cashier:1,cleaner:0},
  materials:['meat','chicken','veg','dry','pack'],
  needRoles:['chef','cook','waiter'],
  equipment:[{id:'oven',name:'فرن احترافي',cost:45000,boost:0.12,upkeep:300},{id:'fridge',name:'تلاجة عرض',cost:35000,boost:0.08,upkeep:250},{id:'pos',name:'نظام كاشير',cost:20000,boost:0.06,upkeep:150}],
  contractTypes:[
   {id:'party',name:'حفلة 60 فرد (كاترينج)',size:0.5,pay:[[2,1,'التسليم',60]],stages:[['تحضير',1,{veg:40,dry:30}],['الطهي',1,{meat:35,chicken:30,dry:15}],['التقديم',1,{pack:80}]],baseCost:45000,minRep:0},
   {id:'wedding',name:'فرح 250 فرد',size:2,pay:[[3,1,'التسليم',60]],stages:[['حجز وتجهيز',1,{dry:60}],['تحضير',2,{veg:120,dry:90}],['الطهي',1,{meat:120,chicken:100}],['التقديم',1,{pack:300}]],baseCost:230000,minRep:20},
   {id:'corp',name:'عقد وجبات شركة (شهري)',size:1.2,pay:[[1,1,'تشغيل أسبوع 1',15],[2,1,'تشغيل أسبوع 2',15],[3,1,'تشغيل أسبوع 3',15],[4,1,'التسليم والتحصيل',15]],stages:[['تجهيز الاتفاق',1,{pack:100}],['التشغيل أسبوع 1',1,{chicken:70,dry:60,veg:50,pack:200}],['التشغيل أسبوع 2',1,{chicken:70,dry:60,veg:50,pack:200}],['التشغيل أسبوع 3',1,{chicken:70,dry:60,veg:50,pack:200}],['التسليم والتحصيل',1,{}]],baseCost:140000,minRep:10}
  ],
  clients:['شركة الدلتا','أ. منى فؤاد','عائلة الجوهري','بنك القاهرة','نادي الشروق'],
  scene:'restaurant', terms:{advance:0.4,retention:0,payLag:[1,2],lateP:0.08}, overhead:R.restaurant_place.monthly, levelNames:['مطعم جديد','مطعم معروف','علامة محلية','سلسلة مطاعم'],
  walkin:{seats:24,avgCheck:260,turns:1.8,matPerCover:{chicken:0.12,meat:0.08,veg:0.15,dry:0.1,pack:1}}
}};
