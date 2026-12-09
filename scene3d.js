import * as THREE from 'three';
const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.85,metalness:0,...o});
function box(w,h,d,c,x,y,z,o){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),M(c,o));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;}
function cyl(r,h,c,x,y,z,seg=16){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,seg),M(c));m.position.set(x,y,z);m.castShadow=true;return m;}
function person(col,x,z,skin=0xd9a77a){const g=new THREE.Group();g.add(cyl(.12,.5,col,0,.5,0),cyl(.09,.12,skin,0,.86,0),box(.1,.08,.1,0xf5c518,0,.97,0,{}));g.position.set(x,0,z);g.userData.walk={x,z,t:Math.random()*6};return g;}
function label(text,col){const c=document.createElement('canvas');c.width=360;c.height=96;const x=c.getContext('2d');x.fillStyle='rgba(15,23,42,.88)';x.beginPath();x.roundRect?x.roundRect(4,8,352,80,20):x.rect(4,8,352,80);x.fill();x.strokeStyle=col;x.lineWidth=4;x.stroke();x.fillStyle=col;x.font='bold 40px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(text,180,50);
 const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthTest:false}));sp.scale.set(5.4,1.44,1);sp.renderOrder=10;return sp;}
export function createScene(canvas){
 const r=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power'});r.setPixelRatio(Math.min(devicePixelRatio,2));r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
 const sc=new THREE.Scene();sc.background=new THREE.Color(0xbfd9ef);sc.fog=new THREE.Fog(0xbfd9ef,40,90);
 const cam=new THREE.PerspectiveCamera(50,1,.1,200);let az=.8,el=.5,dist=26,tgt=new THREE.Vector3(0,3,0);
 const sun=new THREE.DirectionalLight(0xffffff,1.9);sun.position.set(14,22,10);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-25,right:25,top:25,bottom:-25,near:1,far:70});sc.add(sun,new THREE.HemisphereLight(0xdfeeff,0x8a7a5a,.9));
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(120,120),M(0xc9b98f));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;sc.add(ground);
 let dyn=new THREE.Group();sc.add(dyn);const walkers=[];let crane=null;let t0=0;let anims=[];
 function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;r.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();}
 function place(){cam.position.set(tgt.x+dist*Math.cos(el)*Math.sin(az),tgt.y+dist*Math.sin(el),tgt.z+dist*Math.cos(el)*Math.cos(az));cam.lookAt(tgt);}
 // orbit + pinch
 const pts=new Map();let pd=0;
 canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY});});
 let dn=null,onPick=null;canvas.addEventListener('pointerdown',e=>{dn={x:e.clientX,y:e.clientY,t:performance.now()};});
 canvas.addEventListener('pointerup',e=>{pts.delete(e.pointerId);pd=0;if(dn&&onPick&&Math.hypot(e.clientX-dn.x,e.clientY-dn.y)<8&&performance.now()-dn.t<500){const rc=canvas.getBoundingClientRect();const v=new THREE.Vector2((e.clientX-rc.left)/rc.width*2-1,-(e.clientY-rc.top)/rc.height*2+1);const ray=new THREE.Raycaster();ray.setFromCamera(v,cam);const hit=ray.intersectObjects(dyn.userData.pick||[],false)[0];onPick(hit?hit.object.userData.pickKey:null);}dn=null;});canvas.addEventListener('pointercancel',e=>{pts.delete(e.pointerId);pd=0;});
 canvas.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;if(pts.size===1){az-=(e.clientX-p.x)*.01;el=Math.max(.1,Math.min(1.4,el+(e.clientY-p.y)*.01));}
  p.x=e.clientX;p.y=e.clientY;if(pts.size===2){const [a,b]=[...pts.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);if(pd)dist=Math.max(8,Math.min(60,dist*(pd/d)));pd=d;}});
 canvas.addEventListener('wheel',e=>{e.preventDefault();dist=Math.max(8,Math.min(60,dist*(1+e.deltaY*.001)));},{passive:false});
 function clear(){sc.remove(dyn);dyn.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});dyn=new THREE.Group();sc.add(dyn);walkers.length=0;anims=[];crane=null;}
 // ---- company growth: HQ by level, parked fleet by equipment, team by headcount
 function hq(g,ex,x0,z0,sector){
  if(!ex)return;const lv=ex.lv|0,eq=ex.equip||[],n=Math.min(12,ex.staff|0);
  const glass={metalness:.5,roughness:.15};
  if(sector==='c'){
   if(lv===0){g.add(box(5,2.4,2.4,0x3b82f6,x0,1.3,z0),box(5.2,.15,2.6,0xeeeeee,x0,2.55,z0),box(.9,1.7,.05,0xffffff,x0+1,1.1,z0+1.25),box(1.4,.5,.04,0xf5c518,x0,2.9,z0+1.25));}
   else if(lv===1){g.add(box(7,3,4.5,0xf3ead7,x0,1.5,z0),box(7.3,.25,4.8,0x8b2e2e,x0,3.1,z0));for(let k=-2;k<=2;k+=2)g.add(box(1.1,1.1,.05,0x4a90c2,x0+k,1.8,z0+2.28,glass));g.add(box(1,2,.06,0x5a3a20,x0+2.8,1,z0+2.28),box(3,.6,.1,0x16a34a,x0,3.6,z0+2.3));}
   else if(lv===2){g.add(box(8,6,5,0xe5e7eb,x0,3,z0));for(let r=0;r<2;r++)for(let k=-3;k<=3;k+=1.5)g.add(box(1.1,1.4,.05,0x4a90c2,x0+k,1.7+r*3,z0+2.55,glass));g.add(box(8.4,.3,5.4,0x374151,x0,6.15,z0),box(3.4,.7,.1,0x16a34a,x0,6.7,z0+2.6),box(3,.2,1.6,0x8b2e2e,x0,2.5,z0+3.2));}
   else{g.add(box(9,12,6,0xcbd5e1,x0,6,z0));for(let r=0;r<5;r++)for(let k=-3.5;k<=3.5;k+=1.4)g.add(box(1.1,1.5,.05,0x38bdf8,x0+k,1.6+r*2.2,z0+3.05,glass));g.add(box(9.4,.4,6.4,0x1f2937,x0,12.2,z0),box(4,1,.12,0x16a34a,x0,13.1,z0+3.1),box(3.4,.2,1.8,0x8b2e2e,x0,2.5,z0+3.9),cyl(.05,3,0x888,x0+4,13.7,z0+2),box(1.2,.6,.04,0x16a34a,x0+4.6,14.7,z0+2));}
   // fleet: pickup always from level 1, mixer truck if owned, dump truck level 2+, second pickup level 3
   const veh=(x,z,c,w=2.4)=>{g.add(box(w,1,1.3,c,x,.7,z),box(1,.8,1.3,0x222,x+w/2+.3,.6,z),box(.4,.4,.4,0x111,x-.6,.25,z+.6),box(.4,.4,.4,0x111,x+.6,.25,z+.6));};
   const vz=z0+5;let vx=x0-3;
   if(lv>=1){veh(vx,vz,0xffffff);vx+=4;}
   if(eq.includes('mixer')){g.add(box(3.4,.6,1.5,0x2563eb,vx,.6,vz),box(1,1,1.4,0x1d4ed8,vx+1.9,.9,vz));const d=new THREE.Mesh(new THREE.CylinderGeometry(.7,.7,2,10),M(0xe5e7eb));d.rotation.z=Math.PI/2.4;d.position.set(vx-.3,1.5,vz);g.add(d);vx+=4.5;}
   if(lv>=2){veh(vx,vz,0xe8a317,3);vx+=4;}
   if(lv>=3){veh(vx,vz,0x1d4ed8);vx+=4;}
   if(eq.includes('scaffold'))for(let i=0;i<4;i++)g.add(box(.06,2,.06,0xd0a000,x0-5+i*.5,1,z0-4),box(.06,2,.06,0xd0a000,x0-5+i*.5,1,z0-3.4));
  } else {
   g.add(box(8,.05,2.4,0x9ca3af,x0,.05,z0));
   if(lv>=1){for(let i=0;i<Math.min(3,lv+(eq.length>1?1:0));i++){g.add(box(1.3,.5,.45,0xdc2626,x0+i*1.8-2,.45,z0),cyl(.2,.06,0x111,x0+i*1.8-2.5,.2,z0+.2),cyl(.2,.06,0x111,x0+i*1.8-1.5,.2,z0+.2),box(.5,.5,.5,0xfbbf24,x0+i*1.8-2.2,1,z0));}}
  }
  // team gathered near the office
  for(let i=0;i<n;i++){const p=person(sector==='c'?[0xe35a00,0x2b6cb0,0x2f855a,0xffffff][i%4]:[0xffffff,0x222222][i%2],x0-3+(i%6)*1.2,z0+3.8+Math.floor(i/6)*1.1);g.add(p);walkers.push(p);}
 }
 // ---- contracting: building grows with progress (0..1) and stage index
  function site(ph,floors,hasCrane,stIdx,ex){
  const g=dyn;const c01=clamp01;
  let E_=c01(ph.exc||0),F=c01(ph.found||0),S_=c01(ph.struct||0),B=c01(ph.brick||0),P=c01(ph.fin||0),FA=c01(ph.facade!=null?ph.facade:P),H=c01(ph.handover||0);
  const any=E_+F+S_+B+P+FA+H;const fw=floors>3?9:8,fd=6,fh=2.4;const built=B>=1&&P>=1;
  // plot, fence, gate
  g.add(box(28,.1,24,0xa89a72,0,.05,0));
  if(H<.5){for(let i=-14;i<=14;i+=2){g.add(box(.08,1.2,.08,0x555555,i,.6,12),box(.08,1.2,.08,0x555555,i,.6,-12));}
   g.add(box(28,.5,.05,0xe8a317,0,.9,12),box(28,.5,.05,0xe8a317,0,.9,-12));}
  // road, cabin, trees, sign
  g.add(box(70,.05,6,0x3a3a3a,0,.03,17),box(70,.06,.2,0xffffff,0,.07,17));
  g.add(box(4,2.4,2.4,0x3b82f6,-12,1.3,7),box(4.2,.15,2.6,0xeeeeee,-12,2.55,7),box(.9,1.2,.05,0xffffff,-12,1.1,8.25));
  for(const [x,z] of [[-19,-6],[-18,8],[19,-8],[20,6],[-23,0],[23,0]]){g.add(cyl(.25,2,0x6b4a2a,x,1,z),new THREE.Mesh(new THREE.SphereGeometry(1.4,10,8),M(0x2f7d32)).translateX(x).translateY(3).translateZ(z));}
  g.add(box(1.5,.1,5,0xf5c518,13.4,2.2,-3),box(.1,2.2,.1,0x666,13.4,1.1,-5.5),box(.1,2.2,.1,0x666,13.4,1.1,-.5));
  // delivery truck driving along the road (animated)
  {const tr=new THREE.Group();tr.add(box(3.2,1.3,1.6,0xdd3333,0,.9,0),box(1.1,1,1.6,0x333333,2,.7,0),box(.5,.5,.5,0x222,-1,.3,.9),box(.5,.5,.5,0x222,1.4,.3,.9));tr.position.set(-40,0,17.5);g.add(tr);anims.push(t=>{tr.position.x=((t/55)%90)-45;});}
  // 0) empty land: survey pegs and string lines
  if(E_<.4){for(const [x,z] of [[-fw/2-.6,-fd/2-.6],[fw/2+.6,-fd/2-.6],[-fw/2-.6,fd/2+.6],[fw/2+.6,fd/2+.6]])g.add(box(.1,.7,.1,0xb45309,x,.35,z),box(.2,.12,.2,0xdc2626,x,.72,z));
   g.add(box(fw+1.2,.03,.03,0xdc2626,0,.55,-fd/2-.6),box(fw+1.2,.03,.03,0xdc2626,0,.55,fd/2+.6),box(.03,.03,fd+1.2,0xdc2626,-fw/2-.6,.55,0),box(.03,.03,fd+1.2,0xdc2626,fw/2+.6,.55,0));}
  if(any===0){g.add(box(2.4,1.4,.1,0xffffff,0,1.6,fd/2+2),box(.1,1.6,.1,0x555,-1,.8,fd/2+2),box(.1,1.6,.1,0x555,1,.8,fd/2+2),box(2,1,.05,0x16a34a,0,1.6,fd/2+2.06));}
  // 1) excavation: pit, dirt mounds, excavator (animated) and dump truck
  if(E_>0&&F<1){g.add(box(fw+1.8,.04,fd+1.8,0x3b2a14,0,.11,0));
   const mh=.25+E_*1.1;for(const [x,z,w,d] of [[-fw/2-2.6,-1,2.4,5],[fw/2+2.6,1.5,2.2,4],[0,-fd/2-2.4,6,1.8]])g.add(box(w,mh,d,0x8a6b3f,x,mh/2,z),box(w*.6,mh*.6,d*.6,0x9a7a4a,x,mh+mh*.3,z));}
  if(E_>0&&E_<1||(E_>=1&&F<=0&&stIdx<=1)){const ex=new THREE.Group();ex.add(box(3,.5,1.4,0x222222,0,.3,0),box(2.2,.8,1.5,0xf5a300,0,.9,0),box(.9,.9,.9,0x333333,.5,1.6,0));
   const arm=new THREE.Group();arm.position.set(-1,1.3,0);arm.add(box(2.8,.25,.3,0xf5a300,-1.4,0,0),box(.8,.6,.8,0x666666,-3,-.3,0));ex.add(arm);ex.position.set(-fw/2-4.8,0,0);ex.rotation.y=0;g.add(ex);anims.push(t=>{arm.rotation.z=Math.sin(t/650)*.35+.25;});
   g.add(box(3.4,1.2,1.7,0xe8a317,fw/2+5.5,.9,-4),box(1,1,1.7,0x333,fw/2+7.4,.7,-4));}
  // 2) foundations: blinding, rebar mesh + formwork (prep), concrete pour, wet curing; element-driven
  const els=(ex&&ex.els)||[];const elOf=(k,fl)=>els.find(e=>e.kind===k&&(fl==null||e.fl===fl));
  const fe=elOf('found');const Ff=fe?fe.loc:F;
  const avg=k=>{const a=els.filter(e=>e.kind===k);return a.length?a.reduce((x,e)=>x+e.loc,0)/a.length:null;};
  {const b=avg('wall'),pl_=avg('plaster'),fa_=avg('facade'),h_=avg('handover');if(b!=null)B=b;if(pl_!=null)P=pl_;if(fa_!=null)FA=fa_;if(h_!=null)H=h_;}
  const wl=i=>{const e=elOf('wall',i);return e?e.loc:c01(B*floors-i);};const pll=i=>{const e=elOf('plaster',i);return e?e.loc:c01(P*floors-i);};
  if(F>0||fe&&fe.state!=='notstarted'||Ff>0){g.add(box(fw+.6,.12,fd+.6,0x8a8a8a,0,.14,0));
   if(Ff<.65){const pr=c01(Ff/.45);for(let i=0;i<=9;i++)g.add(box(fw*pr,.04,.04,0x7a3b2e,-fw/2*(1-pr),.34,-fd/2+i*fd/9));for(let i=0;i<=12;i++)g.add(box(.04,.04,fd*pr,0x7a3b2e,-fw/2+i*fw/12,.38,-fd/2*(1-pr)));
    if(Ff>.1)for(const [w,d,x,z] of [[fw+.8,.08,0,-fd/2-.3],[fw+.8,.08,0,fd/2+.3],[.08,fd+.8,-fw/2-.3,0],[.08,fd+.8,fw/2+.3,0]])g.add(box(w,.6,d,0xb88a4a,x,.45,z));}
   const pour=.08+.38*c01((Ff-.45)/.2);if(Ff>=.45)g.add(box(fw+.5,pour,fd+.5,Ff<1?0x8d8d8d:0xa8a8a8,0,.12+pour/2,0));}
  if((Ff>.45&&Ff<.7)||(elOf('slab')&&els.some(e=>e.kind!=='found'&&e.state==='pouring'))){const mx=new THREE.Group();const drum=new THREE.Mesh(new THREE.CylinderGeometry(.8,.8,2.6,12),M(0xe5e7eb));drum.rotation.z=Math.PI/2.4;drum.position.set(-.3,1.7,0);mx.add(box(4.2,.6,1.8,0x2563eb,0,.7,0),box(1.2,1.2,1.7,0x1d4ed8,2.1,1.3,0),drum);mx.position.set(-fw/2-5.5,0,fd/2+2);g.add(mx);anims.push(t=>{drum.rotation.y=t/400;});}
  // 3) structure per floor: column cage + formwork -> pour -> cure; slab deck formwork + rebar -> pour -> cure
  for(let i=0;i<floors;i++){const ce=elOf('col',i),se=elOf('slab',i);
   const cl=ce?ce.loc:(()=>{const a=c01(S_*floors-i);return a;})(),sl=se?se.loc:(()=>{const a=c01(S_*floors-i);return a>=.99?1:0;})();
   if(cl<=0&&sl<=0)continue;const y0=.5+i*fh;const cp=[[-fw/2,-fd/2],[fw/2,-fd/2],[-fw/2,fd/2],[fw/2,fd/2],[0,-fd/2],[0,fd/2],[-fw/2,0],[fw/2,0]];
   if(cl<.45){const h=fh*c01(cl/.45);for(const [x,z] of cp){g.add(box(.1,h,.1,0x7a3b2e,x-.1,y0+h/2,z-.1),box(.1,h,.1,0x7a3b2e,x+.1,y0+h/2,z+.1));g.add(box(.5,h,.5,0xb88a4a,x,y0+h/2,z,{transparent:true,opacity:.35}));}}
   else{const h=fh*(cl<.65?c01((cl-.45)/.2):1);for(const [x,z] of cp)g.add(box(.35,h,.35,cl<1?0x8a8a8a:0x9b9b9b,x,y0+h/2,z));}
   if(sl>0){const ty=y0+fh;if(sl<.45){g.add(box(fw+.4,.1,fd+.4,0xb88a4a,0,ty-.08,0));const pr=c01(sl/.45);for(let k=0;k<=8;k++)g.add(box(fw*pr,.04,.04,0x7a3b2e,-fw/2*(1-pr),ty+.06,-fd/2+k*fd/8));for(let k=0;k<=10;k++)g.add(box(.04,.04,fd*pr,0x7a3b2e,-fw/2+k*fw/10,ty+.1,-fd/2*(1-pr)));}
    else{const th=.25*(sl<.65?c01((sl-.45)/.2):1);g.add(box(fw+.4,th+.001,fd+.4,sl<1?0x8d8d8d:0xaaaaaa,0,ty-.1+th/2,0));}}}
  // 4) brick masonry rising, brick pallets
  if(B>0){for(let i=0;i<floors;i++){const a=wl(i);if(a<=0)continue;const y0=.5+i*fh;const wc=P>0?0xd8b48a:0xb5651d;
    g.add(box(fw,fh*a,.25,wc,0,y0+fh*a/2,-fd/2),box(fw,fh*a,.25,wc,0,y0+fh*a/2,fd/2),box(.25,fh*a,fd,wc,-fw/2,y0+fh*a/2,0),box(.25,fh*a,fd,wc,fw/2,y0+fh*a/2,0));}}
  if(S_>=1||B>0){if(B<1){for(let i=0;i<4;i++)g.add(box(1.2,.7,.9,0xb5651d,-fw/2-3,.4+.01,-3+i*1.1),box(1.2,.04,.9,0x777,-fw/2-3,.78,-3+i*1.1));}}
  // 5) plaster and finishing: cream coat floor by floor, windows, door, painters
  if(P>0){for(let i=0;i<floors;i++){const a=pll(i);if(a<=0)continue;const y0=.5+i*fh;
    g.add(box(fw+.08,fh*a,.3,0xf1e6d0,0,y0+fh*a/2,fd/2+.02),box(fw+.08,fh*a,.3,0xf1e6d0,0,y0+fh*a/2,-fd/2-.02),box(.3,fh*a,fd+.08,0xf1e6d0,fw/2+.02,y0+fh*a/2,0),box(.3,fh*a,fd+.08,0xf1e6d0,-fw/2-.02,y0+fh*a/2,0));
    if(a>.6&&P>.4)for(let k=-2;k<=2;k++)g.add(box(.9,1,.05,0x4a90c2,k*1.5,y0+1.4,fd/2+.2,{metalness:.5,roughness:.2}));}
   if(P>.8)g.add(box(1.2,2,.08,0x5a3a20,0,1.5,fd/2+.2));
   if(P<1){g.add(box(.1,3,.1,0xaaaaaa,fw/2+1,1.6,fd/2+1.2),box(.1,3,.1,0xaaaaaa,fw/2+1.6,1.6,fd/2+1.2));for(let y=.6;y<3;y+=.5)g.add(box(.7,.05,.08,0xaaaaaa,fw/2+1.3,y,fd/2+1.2));g.add(cyl(.2,.3,0xffffff,fw/2+3,.2,fd/2+2),cyl(.2,.3,0x2563eb,fw/2+3.5,.2,fd/2+2.3));}}
  // 6) facade: stone base, balconies, canopy, roof edge
  if(FA>0){g.add(box(fw+.5,1,.3,0x8b7355,0,.5+.5,fd/2+.1,{}));g.add(box(fw+.5,1,.3,0x8b7355,0,1,-fd/2-.1));
   if(FA>.4)for(let i=1;i<floors;i++){const y0=.5+i*fh;for(const bx of [-2,2]){g.add(box(2.2,.12,.85,0xcfc4ae,bx,y0,fd/2+.45),box(2.2,.55,.06,0x334155,bx,y0+.42,fd/2+.85),box(.06,.55,.85,0x334155,bx-1.1,y0+.42,fd/2+.45),box(.06,.55,.85,0x334155,bx+1.1,y0+.42,fd/2+.45));}}
   if(FA>.7){g.add(box(2.6,.16,1.3,0x8b2e2e,0,2.8,fd/2+.75),box(2,.18,.6,0xb9b9b9,0,.1,fd/2+.55));}
   if(FA>.2){const ty=.5+floors*fh;g.add(box(fw+.8,.35,fd+.8,0x8b2e2e,0,ty+.17,0));g.add(box(fw+.9,.2,.2,0xdddddd,0,ty,fd/2+.45));}}
  // 7) handover: rooftop, path, garden, lights, flag, key sign, fence removed
  if(H>0||FA>=1){const ry=.5+floors*fh+.35;
   g.add(box(2,1.4,1.6,0xd8cfc0,-fw/2+1.4,ry+.7,-fd/2+1.1),box(2.2,.18,1.8,0xbfb49e,-fw/2+1.4,ry+1.45,-fd/2+1.1));
   for(const [tx,tz] of [[1.6,-1.2],[3.4,.6],[.2,.9]])g.add(cyl(.5,.9,0xf5f5f5,tx,ry+.45,tz));
   g.add(box(2.2,.06,4,0xd9d2c0,0,.08,fd/2+2.8));
   for(const lx of [-3,3]){g.add(box(.1,2.6,.1,0x3f3f46,lx,1.3,fd/2+2.6),box(.4,.25,.4,0xfde68a,lx,2.7,fd/2+2.6,{emissive:0xfde68a,emissiveIntensity:.6}));}
   for(const [x,z] of [[-fw/2-2,fd/2+2.7],[fw/2+2,fd/2+2.7]]){g.add(cyl(.16,1,0x6b4a2a,x,.5,z),new THREE.Mesh(new THREE.SphereGeometry(.9,10,8),M(0x2f7d32)).translateX(x).translateY(1.7).translateZ(z));}
   g.add(box(3,.5,.3,0x2f7d32,-fw/2-2,.3,fd/2+1.2),box(3,.5,.3,0x2f7d32,fw/2+2,.3,fd/2+1.2));}
  if(H>0){const fl=new THREE.Group();fl.add(box(.06,4,.06,0x888,0,2,0),box(1.1,.7,.04,0x16a34a,.6,3.5,0));fl.position.set(fw/2+3,0,fd/2+3);g.add(fl);anims.push(t=>{fl.children[1].rotation.y=Math.sin(t/300)*.25;});
   g.add(box(2.2,1.2,.08,0x16a34a,0,1.6,fd/2+4.2),box(.1,1.4,.1,0x555,-1,.8,fd/2+4.2),box(.1,1.4,.1,0x555,1,.8,fd/2+4.2));}
  // scaffolding while the shell is being built or finished
  if(S_>0&&FA<.8){const top=Math.min(floors*fh+.5,.5+Math.max(S_,B)*floors*fh+fh);for(let x=-fw/2-.6;x<=fw/2+.6;x+=1.6)g.add(box(.06,top,.06,0xd0a000,x,top/2,fd/2+.9));for(let y=1;y<top;y+=1.8)g.add(box(fw+1.4,.06,.9,0xaa7a00,0,y,fd/2+.9));}
  // material piles by stage: steel and gravel, cement bags, bricks, paint and tiles
  if(H<.5){if(F>0||E_>=1&&S_<1){g.add(box(3.2,.12,.12,0x7a3b2e,-9,.15,-8),box(3.2,.12,.12,0x7a3b2e,-9,.3,-8),box(3.2,.12,.12,0x7a3b2e,-9,.45,-8),box(2,.6,1.5,0x777777,-6,.3,-8.5),box(2,.5,1.4,0xc9a24a,-3.5,.25,-8.5));}
   if(S_>0&&B<1)for(let i=0;i<6;i++)g.add(box(.6,.3,.4,0xd1d5db,6+(i%3)*.7,.2+Math.floor(i/3)*.3,-8));
   if(P>0&&P<1)for(let i=0;i<4;i++)g.add(box(.7,.1,.7,0xe5e7eb,6,.1+i*.1,-8));}
  // tower crane while concrete/masonry work happens (needs the crane equipment); hook bobs
  if(hasCrane&&S_>0&&FA<.9){const cr=new THREE.Group();cr.add(box(.5,.5+floors*fh+4,.5,0xf5c518,0,(floors*fh+4.5)/2,0));const arm=new THREE.Group();arm.position.y=floors*fh+4.5;arm.add(box(12,.4,.4,0xf5c518,2,0,0),box(.3,2,.3,0x888888,6,-1,0),box(1.2,.7,1,0x444,-3,.4,0));cr.add(arm);cr.position.set(-8,0,6);g.add(cr);crane=arm;}
  // workers: crews by stage, painters in white during plaster
  const wk=H>=1?3:Math.min(9,2+Math.round(any*1.2));for(let i=0;i<wk;i++){const col=(P>0&&P<1)?(i%2?0xffffff:0x2b6cb0):[0xe35a00,0x2b6cb0,0x2f855a][i%3];const p=person(col,-6+Math.random()*12,-6+Math.random()*12);g.add(p);walkers.push(p);}
  // interactive pick volumes and state markers
  g.userData.pick=[];const stN=ex&&ex.stage!=null?ex.stage:stIdx;
  const KW={found:['صب','معالجة'],col:['صب','معالجة'],slab:['صب','معالجة']};
  for(const e of els){if(e.si!==stN&&e.state!=='ready')continue;let pm=null,ly=1.6;
   if(e.kind==='found'){pm=box(fw+.8,.8,fd+.8,0xffffff,0,.4,0);ly=1.6;}
   else if(e.kind==='slab'){pm=box(fw+.5,.5,fd+.5,0xffffff,0,.5+(e.fl+1)*fh-.05,0);ly=1.2;}
   else if(e.kind==='col'){pm=box(1,fh,1,0xffffff,e.fl%2?fw/2:-fw/2,.5+e.fl*fh+fh/2,e.fl%2?-fd/2:fd/2);ly=1.6;}
   else if(e.kind==='wall'||e.kind==='plaster'){pm=box(fw+.5,fh*.92,fd+.5,0xffffff,0,.5+e.fl*fh+fh/2,0);ly=fh/2+.9;}
   else if(e.kind==='facade'){pm=box(fw+1,floors*fh,.7,0xffffff,0,.5+floors*fh/2,fd/2+.6);ly=floors*fh/2+.8;}
   else if(e.kind==='handover'){pm=box(3.6,2.6,2.4,0xffffff,0,1.5,fd/2+1.8);ly=2.2;}
   if(!pm)continue;
   const sel=ex&&ex.sel===e.key;pm.material=new THREE.MeshBasicMaterial({color:e.state==='ready'?0xfacc15:0x38bdf8,transparent:true,opacity:sel?.35:(e.state==='ready'?.28:0),depthWrite:false});pm.castShadow=false;pm.userData.pickKey=e.key;g.add(pm);g.userData.pick.push(pm);
   if(e.state==='ready')anims.push(t=>{pm.material.opacity=.15+.2*(.5+.5*Math.sin(t/260));});
   const mat=(e.kind==='found'||e.kind==='col'||e.kind==='slab');
   if(e.state!=='done'){const pct=Math.round((1-Math.min(1,e.left/(e.weeks||1)))*100);const w=e.left.toFixed(1)+'أ';const txt=e.state==='ready'?(e.kind==='handover'?'✅ جاهز للتسليم - اضغط':'✅ جاهز للصب - اضغط'):e.state==='curing'?(mat?'معالجة ':'تجفيف ')+pct+'% · '+w:e.state==='pouring'?(mat?'صب ':'تنفيذ ')+pct+'% · '+w:e.state==='preparing'?'تجهيز '+pct+'% · '+w:'⏳ في الانتظار';
    const dim=!e.cur&&e.state!=='ready'&&!sel;
    const sp=label(txt,e.state==='ready'?'#facc15':e.state==='done'?'#4ade80':dim?'#94a3b8':'#e2e8f0');if(dim)sp.scale.set(4,1.07,1);
    const pos=pm.position;sp.position.set(pos.x,pos.y+ly,pos.z);g.add(sp);if(!dim)anims.push(t=>{sp.position.y=pos.y+ly+Math.sin(t/400+e.c0*9)*.12;});else sp.position.y-=.5;}}
  // yard hotspots: equipment (site cabin), stock (material piles), payments board
  for(const [key,x,y,z,w,h,d,txt,col] of [['eq',-12,1.3,7,4.4,2.6,2.6,'المعدات','#93c5fd'],['stock',-6,.7,-8.5,9,1.6,2.6,'المخزن','#fcd34d'],['pay',13.4,1.3,-3,1.6,2.6,5.2,'المستخلصات','#86efac']]){
   const pm=box(w,h,d,0xffffff,x,y,z);const sel=ex&&ex.sel===key;pm.material=new THREE.MeshBasicMaterial({color:0x38bdf8,transparent:true,opacity:sel?.3:0,depthWrite:false});pm.castShadow=false;pm.userData.pickKey=key;g.add(pm);g.userData.pick.push(pm);
   const sp=label(txt,col);sp.scale.set(3.4,.92,1);sp.position.set(x,y+(key==='pay'?2.7:key==='stock'?1.9:2.5),z);g.add(sp);}
  hq(g,ex,-20,-3,'c');
  tgt.set(ex&&ex.lv>=1?-3:0,Math.max(2,floors*fh*.45)+(ex&&ex.lv>=3?2:0),0);dist=(floors>3?36:26)+(ex?ex.lv*2.5:0);
 }
 // ---- restaurant: fit-out grows with progress; customers fill seats with occupancy
 function resto(prog,occ,staff,rep,ex){
  const g=dyn;const hasEq=id=>!ex||(ex.equip||[]).includes(id);const ghost=(w,h,d,x,y,z)=>box(w,h,d,0x93c5fd,x,y,z,{transparent:true,opacity:.35});const fit=clamp01(prog);
  g.add(box(24,.1,18,0xd8c9aa,0,.05,0,{}));
  // shell: bare concrete early, warm paint once fit-out starts
  const wallC=fit<.3?0xc9c9c9:0xf3ead7;
  for(const [w,d,x,z] of [[24,.3,0,-9],[.3,18,-12,0],[.3,18,12,0]])g.add(box(w,4,d,wallC,x,2,z));
  g.add(box(24,.3,.3,0x333,0,3.8,9));
  // storefront: glass front with frames and door (once painted)
  if(fit>=.3){for(let i=0;i<6;i++){const x=-10+i*4;
    g.add(box(3.4,3.2,.08,0x9fd8f0,x,1.7,9,{metalness:.5,roughness:.12,transparent:true,opacity:.45}));
    g.add(box(.14,3.4,.14,0x2b2b2b,x-1.75,1.7,9));}
   g.add(box(.14,3.4,.14,0x2b2b2b,11.9,1.7,9),box(1.3,2.6,.1,0x1f2937,2,1.3,9),box(.08,.4,.08,0xd1d5db,2.5,1.3,9.1));
   g.add(box(24,.5,.3,0x8b2e2e,0,3.65,9));} // sign band base
  // renovation props early on
  if(fit<.3){g.add(box(.9,2.4,.08,0xb45309,-6,1.2,6,{}),box(1.6,.08,.9,0xb45309,-6,2.4,6));
   for(const [x,z] of [[-2,4],[1.5,5.5],[6,3]])g.add(cyl(.32,.5,0xf8fafc,x,.25,z));
   g.add(box(2.4,.06,3,0x94a3b8,4,.14,6),box(1.4,.8,1,0x78716c,-8,.4,4),box(1.2,.6,.9,0xa8a29e,-8,1.1,4.2));}
  // floor tiles spread with fit-out
  if(fit>=.3){const rows=Math.round(9*clamp01((fit-.3)/.25));for(let x=-11;x<12;x+=2)for(let z=-8;z<9;z+=2)if(z<-8+rows*2&&((x+z)/2)%2===0)g.add(box(2,.02,2,0xc3b08a,x,.11,z));}
  // kitchen: steel line, stove with pots, hood, shelves, fridge, veg crates
  g.add(box(10,.9,2,0xb7bcc2,-7,.45,-7,{metalness:.5,roughness:.4}),box(10,.1,2.2,0x333,-7,.95,-7));
  g.add(box(2.5,1.6,1.2,0x9aa0a6,-11,.8,-4,{metalness:.5}),box(1.4,.9,1.4,0x222,-3,.45,-4));
  g.add(box(3,2.2,.2,0x8a5a2b,-4,1.1,-8.8),box(8,.06,.9,0x6d4a2a,-7,2.3,-8.6));
  for(let i=0;i<5;i++)g.add(cyl(.18,.25,0xbbbbbb,-10+i*1.2,1.1,-7));
  if(fit>=.3){g.add(box(2.4,.9,.14,0x64748b,-3,2.6,-7,{metalness:.6,roughness:.3}),box(.5,1.1,.4,0x64748b,-3,3.5,-7,{metalness:.6}));
   for(let i=0;i<4;i++)g.add(box(.8,.5,.5,[0xea580c,0x16a34a,0xdc2626,0xeab308][i],1.5+i*1,.35,-7.6));
   g.add(box(3,.1,1,0x6d4a2a,-7,1.7,-8.6));for(let i=0;i<6;i++)g.add(cyl(.14,.3,[0xf43f5e,0xf59e0b,0x84cc16][i%3],-9.5+i*1,1.95,-8.6));}
  // counter with display fridge and bar stools
  g.add(box(7,1,1.2,0x6d4a2a,5,.5,-6),box(7,.1,1.4,0x222,5,1.05,-6));
  if(fit>=.55){if(hasEq('fridge'))g.add(box(1.8,1.3,1,0xe2e8f0,9,.75,-6,{metalness:.4}),box(1.7,.9,.9,0x93c5fd,9,.85,-6,{transparent:true,opacity:.5}));
   for(let i=0;i<3;i++){const x=3+i*2;g.add(cyl(.22,.06,0x991b1b,x,.62,-4.9),cyl(.05,.6,0x333,x,.31,-4.9),cyl(.18,.03,0x333,x,.02,-4.9));}
   g.add(box(1.6,.9,.06,0x111827,5,2.5,-8.85),box(1.5,.8,.02,0x0ea5e9,5,2.5,-8.81));}
  // tables appear with fit-out; record seats for customers
  const TT=(ex&&ex.tables)||12;const nT=fit<.55?0:Math.min(18,Math.round(4+clamp01((fit-.55)/.45)*(TT-4)));const seats=[];let k=0;
  for(let r=0;r<3;r++)for(let c=0;c<6&&k<nT;c++,k++){const x=-8+c*3.2,z=-1.5+r*3.3;
   g.add(cyl(.7,.08,0x7b4f2a,x,.8,z),cyl(.07,.8,0x333,x,.4,z),cyl(.3,.03,0x333,x,.02,z));
   for(const [dx,dz] of [[1,0],[-1,0]]){g.add(box(.5,.08,.5,0xb0402a,x+dx,.5,z+dz),box(.5,.5,.08,0xb0402a,x+dx*1.22,.75,z+dz));seats.push([x+dx,z+dz]);}}
  // decor late: pendant lights, wall art, AC, curtains, plants
  if(fit>=.55){for(let i=0;i<6;i++)g.add(cyl(.25,.3,0xffd27a,-8+i*3.2,3.3,1));
   for(let i=0;i<3;i++)g.add(box(1.1,1.4,.06,[0x0ea5e9,0xf43f5e,0x84cc16][i],-11.8,2.2,-3+i*3));
   g.add(box(1.6,.5,.3,0xe2e8f0,11.7,3,-4),box(1.6,.5,.3,0xe2e8f0,11.7,3,2));
   for(const [x,z] of [[-11,8],[11,8],[0,8.2]]){g.add(cyl(.35,.5,0xb45309,x,.25,z),new THREE.Mesh(new THREE.SphereGeometry(.55,8,6),M(0x2f9e44)).translateX(x).translateY(1).translateZ(z));}}
  // outdoor once open: awning, umbrella tables, menu board, sidewalk, road, lit sign
  if(fit>=.85){g.add(box(8,.12,2.6,0xb91c1c,2,3.1,10.6,{side:THREE.DoubleSide}));
   for(const x of [-1.6,5.6])g.add(box(.08,3,.08,0x444,x,1.5,11.6));
   for(const [x,z] of [[-4,12],[3,13.2],[9,12]]){g.add(cyl(.55,.06,0xf8fafc,x,.75,z),cyl(.05,.75,0x333,x,.37,z),cyl(.9,.08,0xe11d48,x,2.2,z,8),cyl(.05,1.5,0x333,x,1.1,z));
    for(const a of [0,2.1,4.2])g.add(box(.4,.4,.4,0x0f766e,x+Math.sin(a)*.95,.25,z+Math.cos(a)*.95));}
   g.add(box(.9,1.3,.08,0x1f2937,8.5,.75,10.4),box(.8,1.2,.02,0xfbbf24,8.5,.75,10.45));
   g.add(box(5,1,.2,0xf59e0b,0,3.3,9.2,{emissive:0xf59e0b,emissiveIntensity:.35}),box(4.6,.7,.1,0x111,0,3.3,9.15));
   g.add(box(2,.04,1.2,0x9ca3af,2,.06,10.4));}
  g.add(box(60,.05,6,0x3a3a3a,0,.03,17),box(60,.06,.2,0xffffff,0,.07,17));
  g.add(box(26,.04,4,0x9ca3af,0,.04,12));
  for(const [x,z] of [[-16,-6],[-17,6],[16,-7],[17,5]]){g.add(cyl(.25,2,0x6b4a2a,x,1,z),new THREE.Mesh(new THREE.SphereGeometry(1.4,10,8),M(0x2f7d32)).translateX(x).translateY(3).translateZ(z));}
  for(const x of [-14,14]){g.add(box(.12,4.5,.12,0x3f3f46,x,2.25,14.6),box(.5,.3,.5,0xfde68a,x,4.6,14.6));}
  // staff: chefs white near kitchen, waiters dark roaming the hall
  const nS=Math.min(8,1+(staff||2));for(let i=0;i<nS;i++){const chef=i<2;const p=person(chef?0xffffff:0x222222,chef?-9+Math.random()*6:-6+Math.random()*12,chef?-6.5+Math.random()*2:-2+Math.random()*6);g.add(p);walkers.push(p);}
  // customers seated at real seats
  const nC=Math.min(seats.length,Math.round(seats.length*occ));const order=[...seats.keys()].sort(()=>Math.random()-.5);
  for(let i=0;i<nC;i++){const [x,z]=seats[order[i]];const p=person([0x3b82f6,0xe11d48,0x22c55e,0xf59e0b][i%4],x,z);p.scale.setScalar(.9);p.userData.walk=null;g.add(p);}
  // equipment: owned = real unit, not owned = translucent ghost you can tap to buy
  if(hasEq('oven')){g.add(box(1.9,2,1.6,0xb7bcc2,-11,1,-1,{metalness:.6,roughness:.3}),box(1.5,.8,.1,0x111827,-10.2,1.2,-1),box(1.2,.5,.1,0xf97316,-10.2,1.2,-.94,{emissive:0xf97316,emissiveIntensity:.7}));}
  else g.add(ghost(1.9,2,1.6,-11,1,-1));
  if(!hasEq('fridge'))g.add(ghost(1.8,1.3,1,9,.75,-6));
  if(hasEq('pos'))g.add(box(.9,.6,.7,0x1f2937,6.5,1.35,-6),box(.8,.45,.04,0x38bdf8,6.5,1.5,-5.64,{emissive:0x38bdf8,emissiveIntensity:.5}));
  else g.add(ghost(.9,.6,.7,6.5,1.35,-6));
  // tables being built: ghost table + timer
  for(let i=0;i<((ex&&ex.pend)||0);i++){const k=nT+i;const r=Math.floor(k/6),c=k%6;const x=-8+c*3.2,z=-1.5+r*3.3;g.add(ghost(1.4,.8,1.4,x,.45,z));}
  // hotspots
  g.userData.pick=[];
  for(const [key,x,y,z,w,h,d,txt,own,ly] of [
   ['tbl',0,.6,2.7,22,1.2,9,'الطاولات',true,2.6],['oven',-11,1,-1,2.2,2.2,1.8,'الفرن',hasEq('oven'),3.2],['fridge',9,.75,-6,2,1.5,1.2,'التلاجة',hasEq('fridge'),2.6],['pos',6.5,1.35,-6,1.2,.9,1,'الكاشير',hasEq('pos'),2.4],
   ['staff',-7,.9,-7,10,1.4,2.2,'الطاقم',true,2.8],['stock',-7,2.2,-8.6,8,1.2,1,'المخزن',true,2.6],['door',0,3.3,9.2,5,1.3,.8,'الواجهة',true,1.6]]){
   const pm=box(w,h,d,0xffffff,x,y,z);const sel=ex&&ex.sel===key;pm.material=new THREE.MeshBasicMaterial({color:0x38bdf8,transparent:true,opacity:sel?.3:0,depthWrite:false});pm.castShadow=false;pm.userData.pickKey=key;g.add(pm);g.userData.pick.push(pm);
   const sp=label((own?'':'+ ')+txt,own?'#86efac':'#facc15');sp.scale.set(3.4,.92,1);sp.position.set(x,y+ly,z);g.add(sp);}
  if(ex&&ex.pend){const sp=label('طاولة تحت الإنشاء',"#facc15");sp.scale.set(4,1.05,1);sp.position.set(0,3.4,4);g.add(sp);}
  hq(g,ex,-8,15.4,'r');
  if(ex&&ex.lv>=3){g.add(box(12,3.4,.3,0xf3ead7,19,1.7,-9),box(.3,3.4,8,0xf3ead7,13,1.7,-5),box(5,.8,.1,0xf59e0b,19,3.6,-8.8,{emissive:0xf59e0b,emissiveIntensity:.35}));}
  tgt.set(0,1.5,3);dist=24+(ex&&ex.lv>=1?4:0);
 }
 const clamp01=x=>Math.max(0,Math.min(1,x));
 function render(t){resize();place();for(const f of anims)f(t);if(crane)crane.rotation.y=Math.sin(t/3000)*.8;for(const p of walkers){const w=p.userData.walk;w.t+=.01;p.position.x=w.x+Math.sin(w.t)*1.2;p.position.z=w.z+Math.cos(w.t*.8)*.8;p.rotation.y=w.t;}r.render(sc,cam);}
 let raf=0;function loop(t){render(t);raf=requestAnimationFrame(loop);}
 return {site:(...a)=>{clear();site(...a);},resto:(...a)=>{clear();resto(...a);},start(){cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);},stop(){cancelAnimationFrame(raf);},shot(){render(0);return canvas.toDataURL('image/png');},setView(a,e,d){az=a;el=e;dist=d;},onPick(f){onPick=f;}};
}
