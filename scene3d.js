import * as THREE from 'three';
const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.85,metalness:0,...o});
function box(w,h,d,c,x,y,z,o){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),M(c,o));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;}
function cyl(r,h,c,x,y,z,seg=16){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,seg),M(c));m.position.set(x,y,z);m.castShadow=true;return m;}
function person(col,x,z,skin=0xd9a77a){const g=new THREE.Group();g.add(cyl(.12,.5,col,0,.5,0),cyl(.09,.12,skin,0,.86,0),box(.1,.08,.1,0xf5c518,0,.97,0,{}));g.position.set(x,0,z);g.userData.walk={x,z,t:Math.random()*6};return g;}
function label(text,col){const c=document.createElement('canvas');c.width=360;c.height=96;const x=c.getContext('2d');x.fillStyle='rgba(15,23,42,.88)';x.beginPath();x.roundRect?x.roundRect(4,8,352,80,20):x.rect(4,8,352,80);x.fill();x.strokeStyle=col;x.lineWidth=4;x.stroke();x.fillStyle=col;x.font='bold 40px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(text,180,50);
 const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthTest:false}));sp.scale.set(5.4,1.44,1);sp.renderOrder=10;return sp;}
// Small deterministic surface tiles, shared across stages. No network assets.
function surface(kind){
 const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');const tile=ctx.createImageData(128,128);
 let seed=37;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  let a=(y*128+x)*4,n=(rand()-.5)*23+Math.sin(x*.196+y*.099)*3;
  if(kind==='wood') n+=Math.sin(x*.64+Math.sin(y*.11))*12+(x%32<2?-37:0);
  if(kind==='brick'){const row=y>>4,m=y%16<2||(x+(row%2?16:0))%32<2;n=m?44:(n+((row*7+((x+(row%2?16:0))>>5)*11)%19));}
  if(kind==='sand')n=(rand()-.5)*31+(rand()<.04?-17:0);
  const base=kind==='brick'?[145,92,73]:kind==='wood'?[155,128,91]:kind==='sand'?[193,178,147]:[163,164,159];
  tile.data[a]=base[0]+n;tile.data[a+1]=base[1]+n;tile.data[a+2]=base[2]+n;tile.data[a+3]=255;
 }
 ctx.putImageData(tile,0,0);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=2;return tex;
}

export function createScene(canvas){
 const mobile=matchMedia('(pointer: coarse)').matches;
 const limited=mobile&&((navigator.deviceMemory||4)<=3||(navigator.hardwareConcurrency||4)<=4);
 let lite=limited,slow=0,started=0,cw=0,ch=0,cinema=false,lost=false;const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const r=new THREE.WebGLRenderer({canvas,antialias:!limited,powerPreference:'low-power'});
 r.outputColorSpace=THREE.SRGBColorSpace;r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.02;
 function fidelity(){r.setPixelRatio(Math.min(window.devicePixelRatio||1,lite?1:mobile?1.35:1.75));r.shadowMap.enabled=!lite;r.shadowMap.type=THREE.PCFSoftShadowMap;cw=ch=0;}
 fidelity();
 const sc=new THREE.Scene();sc.background=new THREE.Color(0xb5cfe0);sc.fog=new THREE.Fog(0xc5d6dc,42,89);
 const cam=new THREE.PerspectiveCamera(45,1,.1,150);let az=.76,el=.62,dist=28,viewAz=az,viewEl=el,viewDist=dist,tgt=new THREE.Vector3(0,2,0),defaultDist=28,viewKey='';
 const sun=new THREE.DirectionalLight(0xffe5c7,2.65);sun.position.set(-13,26,18);sun.castShadow=true;sun.shadow.mapSize.set(mobile?768:1024,mobile?768:1024);sun.shadow.bias=-.00008;sun.shadow.normalBias=.035;
 Object.assign(sun.shadow.camera,{left:-21,right:21,top:21,bottom:-21,near:1,far:60});sc.add(sun,new THREE.HemisphereLight(0xe4f0ff,0xaa947c,1.58));const bounce=new THREE.DirectionalLight(0xc3deff,.42);bounce.position.set(10,8,-18);sc.add(bounce);
 const maps=Object.fromEntries(['sand','concrete','wood','brick'].map(k=>[k,surface(k)]));
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(120,120),M(0xb8a789));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;sc.add(ground);
 function finish(w,h,d,k,x,y,z,tint=0xffffff){const m=box(w,h,d,tint,x,y,z,{map:maps[k]});const uv=m.geometry.getAttribute('uv');for(let i=0;i<uv.count;i++){
   const side=i>>2, sx=side<2?d:w, sy=side===2||side===3?d:h;const unit=k==='brick'?1.35:k==='wood'?1.4:3.1;uv.setXY(i,uv.getX(i)*sx/unit,uv.getY(i)*sy/unit);}
   return m;
 }
 function batch(g,color,rows){if(!rows.length)return;const m=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),M(color),rows.length);const o=new THREE.Object3D();rows.forEach(([w,h,d,x,y,z,angle=0],i)=>{o.scale.set(w,h,d);o.position.set(x,y,z);o.rotation.set(0,0,angle);o.updateMatrix();m.setMatrixAt(i,o.matrix);});m.castShadow=true;m.receiveShadow=true;g.add(m);}
 let dyn=new THREE.Group();sc.add(dyn);const walkers=[];let crane=null;let anims=[];
 function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h||(w===cw&&h===ch))return;cw=w;ch=h;r.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();}
 function place(){viewAz+=(az-viewAz)*.22;viewEl+=(el-viewEl)*.22;viewDist+=(dist-viewDist)*.22;cam.position.set(tgt.x+viewDist*Math.cos(viewEl)*Math.sin(viewAz),tgt.y+viewDist*Math.sin(viewEl),tgt.z+viewDist*Math.cos(viewAz));cam.lookAt(tgt);}
 function reset(){cinema=false;syncCamera();az=.76;el=.62;dist=defaultDist;}
 function framing(key,d){defaultDist=d;if(viewKey!==key){viewKey=key;reset();viewAz=az;viewEl=el;viewDist=dist;}}
 // orbit + pinch
 const pts=new Map();let pd=0;
 canvas.addEventListener('pointerdown',e=>{if(cinema){cinema=false;az=viewAz;el=viewEl;dist=viewDist;syncCamera();}canvas.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY});});
 let dn=null,onPick=null;canvas.addEventListener('pointerdown',e=>{dn=pts.size===1?{x:e.clientX,y:e.clientY,t:performance.now()}:null;});
 canvas.addEventListener('pointerup',e=>{pts.delete(e.pointerId);pd=0;if(dn&&onPick&&Math.hypot(e.clientX-dn.x,e.clientY-dn.y)<8&&performance.now()-dn.t<500){const rc=canvas.getBoundingClientRect();const v=new THREE.Vector2((e.clientX-rc.left)/rc.width*2-1,-(e.clientY-rc.top)/rc.height*2+1);const ray=new THREE.Raycaster();ray.setFromCamera(v,cam);const hit=ray.intersectObjects(dyn.userData.pick||[],false)[0];onPick(hit?hit.object.userData.pickKey:null);}dn=null;});canvas.addEventListener('pointercancel',e=>{pts.delete(e.pointerId);dn=null;pd=0;});
 canvas.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;if(pts.size===1){az-=(e.clientX-p.x)*.01;el=Math.max(.1,Math.min(1.4,el+(e.clientY-p.y)*.01));}
  p.x=e.clientX;p.y=e.clientY;if(pts.size===2){const [a,b]=[...pts.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);if(pd)dist=Math.max(8,Math.min(60,dist*(pd/d)));pd=d;}});
 canvas.addEventListener('wheel',e=>{e.preventDefault();dist=Math.max(8,Math.min(60,dist*(1+e.deltaY*.001)));},{passive:false});
 function clear(){sc.remove(dyn);dyn.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(o.isSprite)o.material.map?.dispose();o.material.dispose();}if(o.isInstancedMesh)o.dispose();});dyn=new THREE.Group();sc.add(dyn);walkers.length=0;anims=[];crane=null;}
 // ---- company growth: HQ by level, parked fleet by equipment, team by headcount
 function hq(g,ex,x0,z0,sector){
  if(!ex)return;const lv=ex.lv|0,eq=ex.equip||[],n=Math.min(12,ex.staff|0);
  const glass={metalness:.5,roughness:.15};
  if(sector==='c'){
   if(lv===0){g.add(box(5,2.4,2.4,0x3b82f6,x0,1.3,z0),box(5.2,.15,2.6,0xeeeeee,x0,2.55,z0),box(.9,1.7,.05,0xffffff,x0+1,1.1,z0+1.25),box(1.4,.5,.04,0xf5c518,x0,2.9,z0+1.25));}
   else if(lv===1){g.add(box(7,3,4.5,0xf3ead7,x0,1.5,z0),box(7.3,.25,4.8,0x8b2e2e,x0,3.1,z0));for(let k=-2;k<=2;k+=2)g.add(box(1.1,1.1,.05,0x4a90c2,x0+k,1.8,z0+2.28,glass));g.add(box(1,2,.06,0x5a3a20,x0+2.8,1,z0+2.28),box(3,.6,.1,0x16a34a,x0,3.6,z0+2.3));}
   else if(lv===2){g.add(box(8,6,5,0xe5e7eb,x0,3,z0));for(let r=0;r<2;r++)for(let k=-3;k<=3;k+=1.5)g.add(box(1.1,1.4,.05,0x4a90c2,x0+k,1.7+r*3,z0+2.55,glass));g.add(box(8.4,.3,5.4,0x374151,x0,6.15,z0),box(3.4,.7,.1,0x16a34a,x0,6.7,z0+2.6),box(3,.2,1.6,0x8b2e2e,x0,2.5,z0+3.2));}
   else{g.add(box(9,12,6,0xcbd5e1,x0,6,z0));for(let r=0;r<5;r++)for(let k=-3.5;k<=3.5;k+=1.4)g.add(box(1.1,1.5,.05,0x38bdf8,x0+k,1.6+r*2.2,z0+3.05,glass));g.add(box(9.4,.4,6.4,0x1f2937,x0,12.2,z0),box(4,1,.12,0x16a34a,x0,13.1,z0+3.1),box(3.4,.2,1.8,0x8b2e2e,x0,2.5,z0+3.9),cyl(.05,3,0x888,x0+4,13.7,z0+2),box(1.2,.6,.04,0x16a34a,x0+4.6,14.7,z0+2));}
   // Owned equipment only
   const veh=(x,z,c,w=2.4)=>{g.add(box(w,1,1.3,c,x,.7,z),box(1,.8,1.3,0x222,x+w/2+.3,.6,z),box(.4,.4,.4,0x111,x-.6,.25,z+.6),box(.4,.4,.4,0x111,x+.6,.25,z+.6));};
   const vz=z0+5;let vx=x0-3;
   if(eq.includes('mixer')){g.add(box(3.4,.6,1.5,0x2563eb,vx,.6,vz),box(1,1,1.4,0x1d4ed8,vx+1.9,.9,vz));const d=new THREE.Mesh(new THREE.CylinderGeometry(.7,.7,2,10),M(0xe5e7eb));d.rotation.z=Math.PI/2.4;d.position.set(vx-.3,1.5,vz);g.add(d);vx+=4.5;}
   if(eq.includes('scaffold'))for(let i=0;i<4;i++)g.add(box(.06,2,.06,0xd0a000,x0-5+i*.5,1,z0-4),box(.06,2,.06,0xd0a000,x0-5+i*.5,1,z0-3.4));
  } else {
   g.add(box(8,.05,2.4,0x9ca3af,x0,.05,z0));
   if(ex.delivery){g.add(box(1.3,.5,.45,0xdc2626,x0,.45,z0),cyl(.2,.06,0x111,x0-.5,.2,z0+.2),cyl(.2,.06,0x111,x0+.5,.2,z0+.2),box(.5,.5,.5,0xfbbf24,x0-.2,1,z0));}
  }
  const mods=Object.entries(ex.facilities||{}).filter(([k,v])=>k!=='office'&&v>0);
  const colors={yard:0xb18d46,wh:0x4f7897,plant:0x99a5af,wksh:0xb65d4a,house:0xbd9678};
  const names={yard:'ساحة',wh:'مخزن',plant:'خرسانة',wksh:'ورشة',house:'سكن'};
  mods.slice(0,5).forEach(([k,v],i)=>{const x=x0-4+i*2.15,z=z0-3.5,h=.55+Math.min(2.8,v*.15);g.add(box(1.85,h,1.65,colors[k]||0x8798a9,x,h/2,z),box(1.93,.12,1.73,0xc8cac9,x,h+.06,z),box(.53,h*.72,.05,0x263b4b,x,h*.36,z+.83));
   const cap=label(names[k]+' '+v,'#cfe6fa');cap.scale.set(2.1,.57,1);cap.position.set(x,h+.54,z);g.add(cap);});
  if(ex.facilityJob){const st=label('ترقية جارية','#facc15');st.scale.set(3,.8,1);st.position.set(x0,1.5,z0-5.2);g.add(st);}

 }
 // ---- contracting: building grows with progress (0..1) and stage index
  function site(ph,floors,hasCrane,stIdx,ex){
  const g=dyn;const c01=clamp01;
  let E_=c01(ph.exc||0),F=c01(ph.found||0),S_=c01(ph.struct||0),B=c01(ph.brick||0),P=c01(ph.fin||0),FA=c01(ph.facade!=null?ph.facade:P),H=c01(ph.handover||0);
  const any=E_+F+S_+B+P+FA+H;const fw=floors>3?9:8,fd=6,fh=2.4;const built=B>=1&&P>=1;
  // plot, fence, gate
  g.add(finish(28,.10,24,'sand',0,.05,0,0xe0d1b9));
  g.add(finish(70,.04,6.2,'concrete',0,.025,17,0x474b51),finish(40,.08,1.3,'concrete',0,.07,13.5,0xd1c9b9));
  batch(g,0xf3ead7,Array.from({length:11},(_,i)=>[2.15,.025,.10,-25+i*5,.058,17]));
  if(H<.5){
   const kerb=Array.from({length:18},(_,i)=>[1.5,.12,.24,-12.8+i*1.5,.12,12.65]);
   batch(g,0xe2b665,kerb.filter((_,i)=>i%2===0));batch(g,0x373c40,kerb.filter((_,i)=>i%2===1));
   const posts=[];for(let z of [-12.2,12.2])for(let x=-14;x<=14;x+=2){if(z>0&&Math.abs(x)<3)continue;posts.push([.12,1.3,.12,x,.67,z]);}
   batch(g,0x4c5959,posts);
   for(let z of [-12.2,12.2])for(let y of [.48,1.05]){if(z<0)g.add(box(28,.06,.05,0x777d74,0,y,z));else for(let x of [-8.5,8.5])g.add(box(11,.07,.05,0x9a6b32,x,y,z));}
   for(let x of [-3.1,3.1])g.add(box(.22,1.7,.22,0xb18a47,x,.87,12.2));
  }
  g.add(box(4,2.4,2.4,0x405f72,-12,1.3,7),box(4.25,.15,2.65,0xd4d0be,-12,2.55,7),box(.75,1.7,.05,0xd9d2b9,-11.25,.95,8.23),box(1.3,.7,.07,0x203846,-12.9,1.62,8.24),box(.08,.7,.04,0xc6c5b3,-12.9,1.62,8.28));
  for(const [x,z] of [[-19,-6],[-18,8],[19,-8],[20,6],[-23,0],[23,0]]){g.add(cyl(.25,2,0x6b4a2a,x,1,z),new THREE.Mesh(new THREE.SphereGeometry(1.4,10,8),M(0x2f7d32)).translateX(x).translateY(3).translateZ(z));}
  g.add(box(1.5,.1,5,0xf5c518,13.4,2.2,-3),box(.1,2.2,.1,0x666,13.4,1.1,-5.5),box(.1,2.2,.1,0x666,13.4,1.1,-.5));
  // delivery truck driving along the road (animated)
  if(ex?.orders>0){const tr=new THREE.Group();tr.add(box(3.2,1.3,1.6,0xdd3333,0,.9,0),box(1.1,1,1.6,0x333333,2,.7,0),box(.5,.5,.5,0x222,-1,.3,.9),box(.5,.5,.5,0x222,1.4,.3,.9));tr.position.set(-40,0,17.5);g.add(tr);anims.push(t=>{tr.position.x=((t/55)%90)-45;});}
  // 0) empty land: survey pegs and string lines
  if(E_<.4){for(const [x,z] of [[-fw/2-.6,-fd/2-.6],[fw/2+.6,-fd/2-.6],[-fw/2-.6,fd/2+.6],[fw/2+.6,fd/2+.6]])g.add(box(.1,.7,.1,0xb45309,x,.35,z),box(.2,.12,.2,0xdc2626,x,.72,z));
   g.add(box(fw+1.2,.03,.03,0xdc2626,0,.55,-fd/2-.6),box(fw+1.2,.03,.03,0xdc2626,0,.55,fd/2+.6),box(.03,.03,fd+1.2,0xdc2626,-fw/2-.6,.55,0),box(.03,.03,fd+1.2,0xdc2626,fw/2+.6,.55,0));}
  if(any===0){g.add(box(2.4,1.4,.1,0xffffff,0,1.6,fd/2+2),box(.1,1.6,.1,0x555,-1,.8,fd/2+2),box(.1,1.6,.1,0x555,1,.8,fd/2+2),box(2,1,.05,0x16a34a,0,1.6,fd/2+2.06));}
  // 1) excavation: pit, dirt mounds, excavator (animated) and dump truck
  if(E_>0&&F<1){g.add(finish(fw+2.3,.075,fd+2.1,'sand',0,.12,0,0x82684f));
   const mh=.25+E_*1.1;for(const [x,z,w,d] of [[-fw/2-2.6,-1,2.4,5],[fw/2+2.6,1.5,2.2,4],[0,-fd/2-2.4,6,1.8]]){
    const pile=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),M(0x9c7751,{flatShading:true,map:maps.sand}));pile.scale.set(w*.65,mh*.65,d*.53);pile.position.set(x,mh*.22,z);pile.castShadow=pile.receiveShadow=true;g.add(pile);}}

  if(ex?.working&&(E_>0&&E_<1||(E_>=1&&F<=0&&stIdx<=1))){const ex=new THREE.Group();ex.add(box(3,.5,1.4,0x222222,0,.3,0),box(2.2,.8,1.5,0xf5a300,0,.9,0),box(.9,.9,.9,0x333333,.5,1.6,0));
   const arm=new THREE.Group();arm.position.set(-1,1.3,0);arm.add(box(2.8,.25,.3,0xf5a300,-1.4,0,0),box(.8,.6,.8,0x666666,-3,-.3,0));ex.add(arm);ex.position.set(-fw/2-4.8,0,0);ex.rotation.y=0;g.add(ex);anims.push(t=>{arm.rotation.z=Math.sin(t/650)*.35+.25;});
   g.add(box(3.4,1.2,1.7,0xe8a317,fw/2+5.5,.9,-4),box(1,1,1.7,0x333,fw/2+7.4,.7,-4));}
  // 2) foundations: blinding, rebar mesh + formwork (prep), concrete pour, wet curing; element-driven
  const els=(ex&&ex.els)||[];const elOf=(k,fl)=>els.find(e=>e.kind===k&&(fl==null||e.fl===fl));
  const fe=elOf('found');const Ff=fe?fe.loc:F;
  const avg=k=>{const a=els.filter(e=>e.kind===k);return a.length?a.reduce((x,e)=>x+e.loc,0)/a.length:null;};
  {const b=avg('wall'),pl_=avg('plaster'),fa_=avg('facade'),h_=avg('handover');if(b!=null)B=b;if(pl_!=null)P=pl_;if(fa_!=null)FA=fa_;if(h_!=null)H=h_;}
  const wl=i=>{const e=elOf('wall',i);return e?e.loc:c01(B*floors-i);};const pll=i=>{const e=elOf('plaster',i);return e?e.loc:c01(P*floors-i);};
  if(F>0||fe&&fe.state!=='notstarted'||Ff>0){
   g.add(finish(fw+.7,.14,fd+.7,'concrete',0,.22,0,0xbab6a9));
   if(Ff<.65){const pr=Math.max(.1,c01(Ff/.45));const bars=[];
    for(let i=0;i<=13;i++)bars.push([fw*pr,.038,.045,-fw/2*(1-pr),.37,-fd/2+i*fd/13]);
    for(let i=0;i<=17;i++)bars.push([.045,.038,fd*pr,-fw/2+i*fw/17,.40,-fd/2*(1-pr)]);
    batch(g,0x754336,bars);
    if(Ff>.1){const stakes=[];for(let x=-fw/2-.35;x<=fw/2+.4;x+=.8)for(let z of [-fd/2-.45,fd/2+.45])stakes.push([.07,.38,.075,x,.34,z]);
     for(let z=-fd/2-.25;z<=fd/2+.3;z+=.8)for(let x of [-fw/2-.45,fw/2+.45])stakes.push([.075,.38,.07,x,.34,z]);batch(g,0x725138,stakes);
     for(const [w,d,x,z] of [[fw+.8,.08,0,-fd/2-.35],[fw+.8,.08,0,fd/2+.35],[.08,fd+.8,-fw/2-.35,0],[.08,fd+.8,fw/2+.35,0]])g.add(finish(w,.29,d,'wood',x,.35,z));}
   }
   if(Ff>=.45){const h=.08+.32*c01((Ff-.45)/.2);g.add(finish(fw+.5,h,fd+.5,'concrete',0,.29+h/2,0,Ff<.82?0x92979a:0xe1dcd1));}
  }
  if((Ff>.45&&Ff<.7)||(elOf('slab')&&els.some(e=>e.kind!=='found'&&e.state==='pouring'))){const mx=new THREE.Group();const drum=new THREE.Mesh(new THREE.CylinderGeometry(.8,.8,2.6,12),M(0xe5e7eb));drum.rotation.z=Math.PI/2.4;drum.position.set(-.3,1.7,0);mx.add(box(4.2,.6,1.8,0x2563eb,0,.7,0),box(1.2,1.2,1.7,0x1d4ed8,2.1,1.3,0),drum);mx.position.set(-fw/2-5.5,0,fd/2+2);g.add(mx);anims.push(t=>{drum.rotation.y=t/400;});}
  // 3) structure per floor: column cage + formwork -> pour -> cure; slab deck formwork + rebar -> pour -> cure
  for(let i=0;i<floors;i++){const ce=elOf('col',i),se=elOf('slab',i);
   const cl=ce?ce.loc:(()=>{const a=c01(S_*floors-i);return a;})(),sl=se?se.loc:(()=>{const a=c01(S_*floors-i);return a>=.99?1:0;})();
   if(cl<=0&&sl<=0)continue;const y0=.5+i*fh;const cp=[[-fw/2,-fd/2],[fw/2,-fd/2],[-fw/2,fd/2],[fw/2,fd/2],[0,-fd/2],[0,fd/2],[-fw/2,0],[fw/2,0]];
   if(cl>0&&cl<.45){const h=fh*c01(cl/.45),bars=[],ties=[];for(const [x,z] of cp){for(const dx of [-.115,.115])for(const dz of [-.115,.115])bars.push([.038,h,.038,x+dx,y0+h/2,z+dz]);
    for(let y=.17;y<h;y+=.26){for(const dz of [-.13,.13])ties.push([.29,.027,.025,x,y0+y,z+dz]);for(const dx of [-.13,.13])ties.push([.025,.027,.29,x+dx,y0+y,z]);}
    if(h>.4){g.add(finish(.42,h*.64,.045,'wood',x,y0+h*.32,z-.24));g.add(finish(.045,h*.64,.38,'wood',x-.23,y0+h*.32,z));}}
    batch(g,0x744b3d,bars.concat(ties));}
   else if(cl>0){const h=fh*(cl<.65?c01((cl-.45)/.2):1);if(h>.01)for(const [x,z] of cp)g.add(finish(.36,h,.36,'concrete',x,y0+h/2,z,cl<.86?0xa8aaa8:0xe3e1d8));}
   if(sl>0){const ty=y0+fh;if(sl<.45){g.add(finish(fw+.4,.12,fd+.4,'wood',0,ty-.08,0));const pr=c01(sl/.45),bars=[],props=[];
    for(let k=0;k<=10;k++)bars.push([fw*pr,.038,.038,-fw/2*(1-pr),ty+.03,-fd/2+k*fd/10]);for(let k=0;k<=13;k++)bars.push([.038,.038,fd*pr,-fw/2+k*fw/13,ty+.06,-fd/2*(1-pr)]);
    for(let x of [-2.9,-1.03,1.03,2.9])for(let z of [-2.2,0,2.2])props.push([.07,fh-.14,.07,x,y0+fh/2,z]);batch(g,0x785143,bars);batch(g,0xa4753e,props);}
    else{const th=.25*(sl<.65?c01((sl-.45)/.2):1);g.add(finish(fw+.4,th+.001,fd+.4,'concrete',0,ty-.10+th/2,0,sl<.83?0x9b9d9b:0xe5e2d8));}}}
  // 4) brick masonry rising, brick pallets
  if(B>0){for(let i=0;i<floors;i++){const a=wl(i);if(a<=0)continue;const y0=.5+i*fh;
    g.add(finish(fw,fh*a,.25,'brick',0,y0+fh*a/2,-fd/2),finish(fw,fh*a,.25,'brick',0,y0+fh*a/2,fd/2),finish(.25,fh*a,fd,'brick',-fw/2,y0+fh*a/2,0),finish(.25,fh*a,fd,'brick',fw/2,y0+fh*a/2,0));}}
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
  if(ex?.equip?.includes('scaffold')&&S_>0&&FA<.8){const top=Math.min(floors*fh+.5,.5+Math.max(S_,B)*floors*fh+fh);for(let x=-fw/2-.6;x<=fw/2+.6;x+=1.6)g.add(box(.06,top,.06,0xd0a000,x,top/2,fd/2+.9));for(let y=1;y<top;y+=1.8)g.add(box(fw+1.4,.06,.9,0xaa7a00,0,y,fd/2+.9));}
  // Inventory piles reflect units on hand, not merely the construction phase.
  const stk=ex?.inventory||{};for(const [id,x,color,per] of [['steel',-9,0x775143,3],['cement',-6.9,0xb8b4a0,10],['agg',-4.8,0x777777,12],['sand',-2.7,0xc9a24a,12],['bricks',-.6,0x9e5e4b,12]]){
   const n=Math.min(5,Math.ceil((stk[id]||0)/per));if(n>0)batch(g,color,Array.from({length:n},(_,j)=>[id==='steel'?1.8:1.25,.19,.82,x,.15+j*.19,-8.4]));}
  // tower crane while concrete/masonry work happens (needs the crane equipment); hook bobs
  if(hasCrane&&S_>0&&FA<.9){const cr=new THREE.Group(),height=floors*fh+4.5,legs=[],cross=[];
   for(const x of [-.24,.24])for(const z of [-.24,.24])legs.push([.065,height,.065,x,height/2,z]);
   for(let y=.42;y<height-.25;y+=.48)for(const z of [-.24,.24]){cross.push([.48,.052,.05,0,y,z]);cross.push([.64,.035,.042,0,y+.24,z,(Math.round(y/.48)%2?-1:1)*.74]);}
   batch(cr,0xcb941e,legs);batch(cr,0xb78219,cross);
   const arm=new THREE.Group();arm.position.y=height;const boom=[];for(const y of [-.12,.17])for(const z of [-.17,.17])boom.push([11,.052,.052,2,y,z]);
   for(let x=-3.1;x<7.5;x+=.56)for(let z of [-.17,.17])boom.push([.58,.031,.031,x,.015,z,.57]);batch(arm,0xe9b547,boom);
   arm.add(box(1.1,.48,.8,0x3f484e,-3.05,.38,0),box(.58,.66,.59,0x547889,.63,-.23,.47),box(.035,2.55,.035,0x404147,5.4,-1.4,0),box(.22,.16,.17,0x383e42,5.4,-2.76,0));
   cr.add(arm);cr.position.set(-8,0,6);g.add(cr);if(ex?.working)crane=arm;}

  // workers: crews by stage, painters in white during plaster
  const wk=ex?.working?Math.min(9,ex.staff|0):0;for(let i=0;i<wk;i++){const col=(P>0&&P<1)?(i%2?0xffffff:0x2b6cb0):[0xe35a00,0x2b6cb0,0x2f855a][i%3];const p=person(col,-6+(i*3.17)%12,-6+(i*5.19)%12);g.add(p);walkers.push(p);}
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
    const sp=label(txt,e.state==='ready'?'#facc15':e.state==='done'?'#4ade80':dim?'#94a3b8':'#e2e8f0');if(dim){sp.scale.set(3.0,.80,1);sp.material.opacity=.56;}else sp.scale.set(4.65,1.24,1);
    const pos=pm.position;sp.position.set(pos.x,pos.y+ly,pos.z);g.add(sp);if(!dim)anims.push(t=>{sp.position.y=pos.y+ly+Math.sin(t/400+e.c0*9)*.12;});else sp.position.y-=.5;}}
  // yard hotspots: equipment (site cabin), stock (material piles), payments board
  for(const [key,x,y,z,w,h,d,txt,col] of [['eq',-12,1.3,7,4.4,2.6,2.6,'المعدات','#93c5fd'],['stock',-6,.7,-8.5,9,1.6,2.6,'المخزن','#fcd34d'],['pay',13.4,1.3,-3,1.6,2.6,5.2,'المستخلصات','#86efac']]){
   const pm=box(w,h,d,0xffffff,x,y,z);const sel=ex&&ex.sel===key;pm.material=new THREE.MeshBasicMaterial({color:0x38bdf8,transparent:true,opacity:sel?.3:0,depthWrite:false});pm.castShadow=false;pm.userData.pickKey=key;g.add(pm);g.userData.pick.push(pm);
   const sp=label(txt,col);sp.scale.set(3.4,.92,1);sp.position.set(x,y+(key==='pay'?2.7:key==='stock'?1.9:2.5),z);g.add(sp);}
  hq(g,ex,-20,-3,'c');
  tgt.set(ex&&ex.lv>=1?-3:0,Math.max(2,floors*fh*.45)+(ex&&ex.lv>=3?2:0),0);framing('site:'+floors,(floors>3?36:29)+(ex?Math.min(5,ex.lv*1.3):0));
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
  const TT=ex?.tables??12;const nT=Math.min(18,TT);const seats=[];let k=0;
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
  const roles=ex?.roles||{};const people=[...Array(Math.min(4,(roles.chef||0)+(roles.cook||0))).fill(true),...Array(Math.min(4,roles.waiter||0)).fill(false)];
  people.forEach((chef,i)=>{const p=person(chef?0xffffff:0x222222,chef?-9+(i*1.8)%6:-6+(i*3.2)%12,chef?-6.5+(i*.55)%2:-2+(i*1.2)%6);g.add(p);walkers.push(p);});
  // Weekly covers are normalized by the theoretical turnover of the seats drawn on screen.
  const nC=Math.min(seats.length,Math.round(seats.length*occ));const order=[...seats.keys()].sort((a,b)=>(a*17%37)-(b*17%37));
  for(let i=0;i<nC;i++){const [x,z]=seats[order[i]];const p=person([0x3b82f6,0xe11d48,0x22c55e,0xf59e0b][i%4],x,z);p.scale.setScalar(.9);p.userData.walk=null;g.add(p);}
  // equipment: owned = real unit, not owned = translucent ghost you can tap to buy
  if(hasEq('oven')){g.add(box(1.9,2,1.6,0xb7bcc2,-11,1,-1,{metalness:.6,roughness:.3}),box(1.5,.8,.1,0x111827,-10.2,1.2,-1),box(1.2,.5,.1,0xf97316,-10.2,1.2,-.94,{emissive:0xf97316,emissiveIntensity:ex?.down==='oven'?.04:.7}));}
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
   const down=ex?.down===key;const sp=label((down?'! ':own?'':'+ ')+txt,down?'#fca5a5':own?'#86efac':'#facc15');sp.scale.set(3.4,.92,1);sp.position.set(x,y+ly,z);g.add(sp);}
  if(ex&&ex.pend){const sp=label('طاولة تحت الإنشاء',"#facc15");sp.scale.set(4,1.05,1);sp.position.set(0,3.4,4);g.add(sp);}
  hq(g,ex,-8,15.4,'r');
  if(ex&&ex.lv>=3){g.add(box(12,3.4,.3,0xf3ead7,19,1.7,-9),box(.3,3.4,8,0xf3ead7,13,1.7,-5),box(5,.8,.1,0xf59e0b,19,3.6,-8.8,{emissive:0xf59e0b,emissiveIntensity:.35}));}
  tgt.set(0,1.5,3);framing('restaurant',29+(ex&&ex.lv>=1?3:0));
 }
 const clamp01=x=>Math.max(0,Math.min(1,x));
 function render(t){if(lost)return;resize();if(cinema&&!reduced.matches){az+=.003;el=.43+Math.sin(t/2400)*.055;dist=defaultDist*1.05;}place();if(!lite&&!reduced.matches)for(const f of anims)f(t);if(crane&&!lite&&!reduced.matches)crane.rotation.y=Math.sin(t/3000)*.8;if(!lite&&!reduced.matches)for(const p of walkers){const w=p.userData.walk;w.t+=.02;p.position.x=w.x+Math.sin(w.t)*1.2;p.position.z=w.z+Math.cos(w.t*.8)*.8;p.rotation.y=w.t;}r.render(sc,cam);}
 let raf=0,last=0,active=false;
 function loop(t){if(!active)return;raf=requestAnimationFrame(loop);if(document.hidden||!canvas.isConnected||!canvas.getClientRects().length){last=0;return;}const b=canvas.getBoundingClientRect();if(b.bottom<0||b.top>innerHeight){last=0;return;}
  const gap=t-last;if(last&&gap<(mobile?30:15))return;last=t;if(!started)started=t;
  if(mobile&&!lite&&t-started>1800){slow=gap>51?slow+1:Math.max(0,slow-1);if(slow>=28){lite=true;fidelity();}}
  render(t);
 }
 let resetBtn, cameraBtn;
 const syncCamera=()=>{if(cameraBtn){cameraBtn.setAttribute('aria-pressed',String(cinema));cameraBtn.textContent=cinema?'إنهاء التصوير':'وضع تصوير';}};
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;canvas.hidden=true;if(resetBtn)resetBtn.hidden=true;if(cameraBtn)cameraBtn.hidden=true;const f=canvas.parentElement?.querySelector('.scene-fallback');if(f)f.hidden=false;});
 canvas.addEventListener('webglcontextrestored',()=>{lost=false;cw=ch=0;canvas.hidden=false;if(resetBtn)resetBtn.hidden=false;if(cameraBtn)cameraBtn.hidden=false;const f=canvas.parentElement?.querySelector('.scene-fallback');if(f)f.hidden=true;});
 function mountReset(){const parent=canvas.parentElement;if(!parent)return;
  if(!resetBtn){resetBtn=document.createElement('button');resetBtn.type='button';resetBtn.textContent='رجّع المنظر';resetBtn.setAttribute('aria-label','رجّع زاوية المجسم');resetBtn.style.cssText='position:absolute;bottom:9px;left:9px;z-index:2;min-height:44px;padding:6px 10px;background:#102539e8;color:#fff;font-size:12px;border:1px solid #9eb3be;border-radius:8px';resetBtn.onclick=reset;}
  let wrap=canvas.parentElement;
  if(!wrap.classList.contains('play-scene')&&!wrap.classList.contains('model-wrap')){wrap=document.createElement('div');wrap.className='model-wrap';wrap.style.position='relative';canvas.replaceWith(wrap);wrap.append(canvas);}
  if(resetBtn.parentNode!==wrap)wrap.append(resetBtn);
  if(!cameraBtn){cameraBtn=document.createElement('button');cameraBtn.type='button';cameraBtn.className='scene-camera';cameraBtn.style.cssText=resetBtn.style.cssText+';left:auto;right:9px;bottom:34px';cameraBtn.onclick=()=>{if(cinema)reset();else {if(reduced.matches){az=.96;el=.43;dist=defaultDist*1.05;}cinema=true;az=reduced.matches?az:viewAz;syncCamera();}};syncCamera();}
  if(cameraBtn.parentNode!==wrap)wrap.append(cameraBtn);if(lost){const f=wrap.querySelector('.scene-fallback');if(f)f.hidden=false;}

 }
 return {site:(...a)=>{clear();site(...a);},resto:(...a)=>{clear();resto(...a);},start(){mountReset();active=true;cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);},stop(){active=false;cancelAnimationFrame(raf);},shot(){render(0);return canvas.toDataURL('image/png');},setView(a,e,d){az=viewAz=a;el=viewEl=e;dist=viewDist=d;},stats(){return {calls:r.info.render.calls,triangles:r.info.render.triangles,scale:r.getPixelRatio(),shadows:r.shadowMap.enabled};},onPick(f){onPick=f;}};
    }
