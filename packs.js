// Sector packs: all sector-specific data lives here. The engine never mentions a sector.
// Wages/rents come from PRICES.wages / PRICES.rent (sourced, dated; est=true means still an estimate).
import PRICES from './prices.json' with {type:'json'};
const W=PRICES.wages, R=PRICES.rent;
export const SECTORS = {
contracting: {
  id:'contracting', name:'مقاولات وإنشاءات', icon:'🏗️', capital:[500000,1000000,2000000],
  roles:{ engineer:{name:'مهندس موقع',wage:W.engineer.monthly,skill:3}, foreman:{name:'مقاول باطن / ملاحظ',wage:W.foreman.monthly,skill:2}, worker:{name:'عامل',wage:W.worker.monthly,skill:1}, accountant:{name:'محاسب',wage:W.accountant.monthly,skill:0}, driver:{name:'سائق / ونش',wage:W.driver.monthly,skill:1}, proc:{name:'مسؤول مشتريات',wage:W.accountant.monthly,skill:0} },
  startStaff:{engineer:1,foreman:1,worker:3,accountant:0,driver:0,proc:0},
  materials:['steel','cement','agg','sand','form','bricks','finish'],
  needRoles:['engineer','foreman','worker'],
  equipment:[{id:'mixer',name:'خلاطة خرسانة',cost:60000,boost:0.10,upkeep:600},{id:'crane',name:'ونش',cost:250000,boost:0.25,upkeep:2500},{id:'scaffold',name:'سقالات',cost:90000,boost:0.12,upkeep:300}],
  contractTypes:[
   {id:'villa',name:'فيلا سكنية',size:1,pay:[[1,1,'الأساسات',15],[2,0.5,'أعمدة الهيكل',10],[2,1,'أسقف الهيكل',10],[3,1,'المباني',15],[4,0.5,'المحارة',10],[4,1,'التشطيبات',7],[5,1,'الواجهات',3],[6,1,'الاستلام النهائي',10]],stages:[['الحفر والتجهيز',2,{sand:20}],['الأساسات (خرسانة مسلحة)',3,{steel:2.5,cement:12,sand:16,agg:28,form:15}],['الهيكل الخرساني (أعمدة وأسقف)',5,{steel:9.5,cement:30,sand:38,agg:68,form:60}],['المباني (طوب ومونة)',4,{bricks:35,cement:12,sand:28}],['المحارة والتشطيبات',6,{finish:380,cement:8,sand:30}],['الواجهات',2,{finish:120}],['الاستلام النهائي',1,{}]],baseCost:2400000,minRep:0},
   {id:'shop',name:'محل تجاري',size:0.4,pay:[[1,1,'الأساسات والهيكل',30],[2,1,'المباني',20],[3,1,'المحارة والتشطيبات',20],[4,1,'الاستلام',10]],stages:[['تجهيز الموقع',1,{sand:5}],['الأساسات والهيكل',2,{steel:2.5,cement:9,sand:11,agg:20,form:20}],['المباني',2,{bricks:6,cement:3,sand:6}],['المحارة والتشطيبات',3,{finish:120,cement:3,sand:5}],['الاستلام',1,{}]],baseCost:800000,minRep:0},
   {id:'building',name:'عمارة سكنية',size:2.5,pay:[[1,1,'الأساسات',15],[2,0.34,'هيكل الدور الأول',7],[2,0.67,'هيكل الدور الثاني',7],[2,1,'هيكل الدور الثالث',6],[3,1,'المباني',15],[4,0.5,'المحارة',8],[4,1,'التشطيبات',7],[5,1,'الواجهات',5],[6,1,'الاستلام النهائي',10]],stages:[['الحفر والتجهيز',3,{sand:60}],['الأساسات',4,{steel:8,cement:40,sand:55,agg:95,form:50}],['الأدوار (هيكل خرساني)',9,{steel:32,cement:86,sand:108,agg:195,form:190}],['المباني',6,{bricks:110,cement:35,sand:85}],['المحارة والتشطيبات',8,{finish:1100,cement:25,sand:90}],['الواجهات',3,{finish:150}],['الاستلام',1,{}]],baseCost:7500000,minRep:25},
   {id:'mosque',name:'مسجد',size:1.5,pay:[[1,1,'الأساسات',15],[2,0.6,'الهيكل',10],[3,1,'المئذنة',8],[4,1,'المباني',15],[5,0.5,'المحارة',10],[5,1,'التشطيبات والزخارف',14],[6,1,'الاستلام',8]],stages:[['الحفر والتجهيز',2,{sand:25}],['الأساسات (خرسانة مسلحة)',3,{steel:3,cement:15,sand:20,agg:34,form:20}],['الهيكل والقباب',5,{steel:11,cement:34,sand:42,agg:76,form:70}],['المئذنة',3,{steel:4,cement:10,sand:12,form:25}],['المباني (طوب ومونة)',4,{bricks:45,cement:15,sand:34}],['المحارة والتشطيبات والزخارف',7,{finish:520,cement:10,sand:36}],['الاستلام النهائي',1,{}]],baseCost:3200000,minRep:15},
   {id:'school',name:'مدرسة',size:3,pay:[[1,1,'الأساسات',14],[2,0.34,'الدور الأول',7],[2,0.67,'الدور الثاني',7],[2,1,'الدور الثالث',6],[3,1,'المباني',16],[4,0.5,'المحارة',8],[4,1,'التشطيبات',7],[5,1,'الملاعب والسور',7],[6,1,'الاستلام',8]],stages:[['الحفر والتجهيز',3,{sand:70}],['الأساسات',5,{steel:10,cement:48,sand:62,agg:108,form:60}],['الأدوار (هيكل خرساني)',10,{steel:36,cement:96,sand:120,agg:215,form:210}],['المباني (طوب ومونة)',7,{bricks:130,cement:40,sand:95}],['المحارة والتشطيبات',9,{finish:1250,cement:28,sand:100}],['الملاعب والسور',4,{agg:45,cement:14,bricks:25,finish:60}],['الاستلام النهائي',1,{}]],baseCost:9000000,minRep:35},
   {id:'factory',name:'مصنع / مخزن صناعي',size:4,pay:[[1,1,'الأساسات',14],[2,0.5,'نصف الهيكل المعدني',9],[2,1,'اكتمال الهيكل',9],[3,1,'الأسقف والحوائط',14],[4,1,'الأرضيات الصناعية',10],[5,0.6,'التشطيبات',8],[5,1,'التجهيزات',8],[6,1,'الاستلام',8]],stages:[['تجهيز الموقع والطرق الداخلية',4,{sand:90,agg:60}],['القواعد والأساسات',6,{steel:14,cement:60,sand:75,agg:130,form:70}],['الهيكل المعدني (جمالونات)',10,{steel:90,form:60}],['الأسقف والحوائط (ألواح معدنية)',8,{steel:55,finish:200}],['الأرضيات الصناعية',6,{cement:70,sand:60,agg:120}],['التشطيبات والتجهيزات',8,{finish:900,cement:20,sand:40}],['الاستلام النهائي',1,{}]],baseCost:15000000,minRep:50},
   {id:'tower',name:'برج سكني (١٢ دور)',size:8,pay:[[1,1,'الأساسات العميقة',13],[2,1,'أول دورين',7],[3,0.5,'الأدوار ٣-٨ (النصف الأول)',10],[3,1,'الأدوار ٣-٨ (مكتملة)',10],[4,1,'الأدوار العليا',8],[5,1,'المباني',12],[6,0.5,'المحارة',7],[6,1,'التشطيبات',6],[7,1,'الواجهات',3],[8,1,'الاستلام',4]],stages:[['الحفر العميق والتجهيز',6,{sand:200}],['الأساسات العميقة (لبشة)',8,{steel:30,cement:120,sand:150,agg:260,form:90}],['هيكل الدور الأول والثاني',8,{steel:26,cement:64,sand:80,agg:145,form:140}],['هيكل الأدوار المتكررة (٣-٨)',20,{steel:75,cement:180,sand:225,agg:410,form:400}],['هيكل الأدوار العليا (٩-١٢)',12,{steel:48,cement:115,sand:145,agg:265,form:260}],['المباني (طوب ومونة)',12,{bricks:260,cement:75,sand:190}],['المحارة والتشطيبات',16,{finish:2400,cement:55,sand:200}],['الواجهات',5,{finish:320}],['الاستلام النهائي',2,{}]],baseCost:32000000,minRep:65}
  ],
  clients:['م. أحمد سليمان','شركة النيل للتطوير','الحاج رمضان','أ. هالة منصور','مستثمر خليجي'],
  scene:'site', terms:{advance:0.20,retention:0.05,payLag:[2,4],lateP:0.18}, overhead:R.contracting_office.monthly, levelNames:['شركة ناشئة','مقاول معروف','مقاول كبير','مجموعة إنشائية']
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
