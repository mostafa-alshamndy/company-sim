import * as THREE from 'three';
const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.85,metalness:0,...o});
function box(w,h,d,c,x,y,z,o){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),M(c,o));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;}
function cyl(r,h,c,x,y,z,seg=16){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,seg),M(c));m.position.set(x,y,z);m.castShadow=true;return m;}
function person(col,x,z,skin=0xd9a77a){const g=new THREE.Group();g.add(cyl(.12,.5,col,0,.5,0),cyl(.09,.12,skin,0,.86,0),box(.1,.08,.1,0xf5c518,0,.97,0,{}));g.position.set(x,0,z);g.userData.walk={x,z,t:Math.random()*6};return g;}
export function createScene(canvas){
 const r=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power'});r.setPixelRatio(Math.min(devicePixelRatio,2));r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
 const sc=new THREE.Scene();sc.background=new THREE.Color(0xbfd9ef);sc.fog=new THREE.Fog(0xbfd9ef,40,90);
 const cam=new THREE.PerspectiveCamera(50,1,.1,200);let az=.8,el=.5,dist=26,tgt=new THREE.Vector3(0,3,0);
 const sun=new THREE.DirectionalLight(0xffffff,1.9);sun.position.set(14,22,10);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-25,right:25,top:25,bottom:-25,near:1,far:70});sc.add(sun,new THREE.HemisphereLight(0xdfeeff,0x8a7a5a,.9));
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(120,120),M(0xc9b98f));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;sc.add(ground);
 let dyn=new THREE.Group();sc.add(dyn);const walkers=[];let crane=null;let t0=0;
 function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;r.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();}
 function place(){cam.position.set(tgt.x+dist*Math.cos(el)*Math.sin(az),tgt.y+dist*Math.sin(el),tgt.z+dist*Math.cos(el)*Math.cos(az));cam.lookAt(tgt);}
 // orbit + pinch
 const pts=new Map();let pd=0;
 canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY});});
 canvas.addEventListener('pointerup',e=>{pts.delete(e.pointerId);pd=0;});canvas.addEventListener('pointercancel',e=>{pts.delete(e.pointerId);pd=0;});
 canvas.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;if(pts.size===1){az-=(e.clientX-p.x)*.01;el=Math.max(.1,Math.min(1.4,el+(e.clientY-p.y)*.01));}
  p.x=e.clientX;p.y=e.clientY;if(pts.size===2){const [a,b]=[...pts.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);if(pd)dist=Math.max(8,Math.min(60,dist*(pd/d)));pd=d;}});
 canvas.addEventListener('wheel',e=>{e.preventDefault();dist=Math.max(8,Math.min(60,dist*(1+e.deltaY*.001)));},{passive:false});
 function clear(){sc.remove(dyn);dyn.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});dyn=new THREE.Group();sc.add(dyn);walkers.length=0;crane=null;}
 // ---- contracting: building grows with progress (0..1) and stage index
 function site(prog,stage,stages,hasCrane){
  const g=dyn;g.add(box(26,.1,22,0xa89a72,0,.05,0));
  // fence
  for(let i=-13;i<=13;i+=2){g.add(box(.08,1.2,.08,0x555555,i,.6,11),box(.08,1.2,.08,0x555555,i,.6,-11));}
  g.add(box(26,.5,.05,0xe8a317,0,.9,11),box(26,.5,.05,0xe8a317,0,.9,-11));
  // stage mapping by fraction
  const f=prog;const floors=3;const fw=8,fd=6,fh=2.4;
  // excavation/foundation
  const found=Math.min(1,f/.2);if(f<.12){g.add(box(fw,.15,fd,0x6b5a3a,0,.05,0));}
  if(f>=.1)g.add(box(fw+.6,.4,fd+.6,0x888888,0,.2,0));
  // structure columns & slabs
  const structF=clamp01((f-.15)/.4);const lv=structF*floors;
  for(let i=0;i<floors;i++){const a=clamp01(lv-i);if(a<=0)continue;const y0=.4+i*fh;
   for(const [x,z] of [[-fw/2,-fd/2],[fw/2,-fd/2],[-fw/2,fd/2],[fw/2,fd/2],[0,-fd/2],[0,fd/2],[-fw/2,0],[fw/2,0]])g.add(box(.35,fh*a,.35,0x9b9b9b,x,y0+fh*a/2,z));
   if(a>=.99)g.add(box(fw+.4,.25,fd+.4,0xaaaaaa,0,y0+fh,0));}
  // brick walls
  const brickF=clamp01((f-.5)/.2);for(let i=0;i<floors;i++){const a=clamp01(brickF*floors-i);if(a<=0)continue;const y0=.4+i*fh;
   g.add(box(fw,fh*a,.25,0xb5651d,0,y0+fh*a/2,-fd/2),box(fw,fh*a,.25,0xb5651d,0,y0+fh*a/2,fd/2),box(.25,fh*a,fd,0xb5651d,-fw/2,y0+fh*a/2,0),box(.25,fh*a,fd,0xb5651d,fw/2,y0+fh*a/2,0));}
  // finishing: plaster/paint + windows + door
  const finF=clamp01((f-.68)/.2);if(finF>0){for(let i=0;i<floors;i++){const y0=.4+i*fh;if(finF*floors<i)continue;g.add(box(fw+.05,fh,.3,0xf1e6d0,0,y0+fh/2,fd/2+.02,{}),box(.3,fh,fd+.05,0xf1e6d0,fw/2+.02,y0+fh/2,0),box(.3,fh,fd+.05,0xf1e6d0,-fw/2-.02,y0+fh/2,0),box(fw+.05,fh,.3,0xf1e6d0,0,y0+fh/2,-fd/2-.02));
   for(let k=-2;k<=2;k++)g.add(box(.9,1,.05,0x4a90c2,k*1.5,y0+1.4,fd/2+.2,{metalness:.5,roughness:.2}));}
   g.add(box(1.2,2,.08,0x5a3a20,0,1.4,fd/2+.2));}
  if(f>.85){g.add(box(fw+.8,.35,fd+.8,0x8b2e2e,0,.4+floors*fh+.17,0));g.add(box(fw+.9,.2,.2,0xdddddd,0,.4+floors*fh,fd/2+.45));
   if(f>=.99){const ry=.4+floors*fh+.35;
    // rooftop: stair bulkhead, water tanks, satellite dish (typical Egyptian roof)
    g.add(box(2,1.4,1.6,0xd8cfc0,-fw/2+1.4,ry+.7,-fd/2+1.1),box(2.2,.18,1.8,0xbfb49e,-fw/2+1.4,ry+1.45,-fd/2+1.1));
    for(const [tx,tz] of [[1.6,-1.2],[3.4,.6],[.2,.9]])g.add(cyl(.5,.9,0xf5f5f5,tx,ry+.45,tz));
    g.add(cyl(.03,1.3,0x888888,fw/2-1.1,ry+.65,fd/2-1.1));const dish=new THREE.Mesh(new THREE.SphereGeometry(.5,12,8,0,Math.PI*2,0,Math.PI/2),M(0xeeeeee,{metalness:.3}));dish.position.set(fw/2-1.1,ry+1.35,fd/2-1.1);dish.rotation.x=Math.PI/2.6;g.add(dish);
    // balconies with railings on the front facade
    for(let i=1;i<floors;i++){const y0=.4+i*fh;for(const bx of [-2,2]){g.add(box(2.2,.12,.85,0xcfc4ae,bx,y0,fd/2+.45),box(2.2,.55,.06,0x334155,bx,y0+.42,fd/2+.85),box(.06,.55,.85,0x334155,bx-1.1,y0+.42,fd/2+.45),box(.06,.55,.85,0x334155,bx+1.1,y0+.42,fd/2+.45));}}
    // entrance canopy, steps, path and garden lights
    g.add(box(2.6,.16,1.3,0x8b2e2e,0,2.62,fd/2+.75),box(2,.18,.6,0xb9b9b9,0,.09,fd/2+.55),box(1.5,.18,.5,0xcbcbcb,0,.27,fd/2+.4));
    g.add(box(2.2,.06,4,0xd9d2c0,0,.08,fd/2+2.6));
    for(const lx of [-3,3]){g.add(box(.1,2.6,.1,0x3f3f46,lx,1.3,fd/2+2.4),box(.4,.25,.4,0xfde68a,lx,2.7,fd/2+2.4));}
    // small front garden
    for(const [x,z] of [[-fw/2-2,fd/2+2.5],[fw/2+2,fd/2+2.5]]){g.add(cyl(.16,1,0x6b4a2a,x,.5,z),new THREE.Mesh(new THREE.SphereGeometry(.9,10,8),M(0x2f7d32)).translateX(x).translateY(1.7).translateZ(z));}
    g.add(box(3,.5,.3,0x2f7d32,-fw/2-2,.3,fd/2+1),box(3,.5,.3,0x2f7d32,fw/2+2,.3,fd/2+1));
   }}
  // scaffold while building
  if(f>.15&&f<.95){const top=Math.min(floors*fh,.4+Math.max(structF,brickF)*floors*fh+fh);for(let x=-fw/2-.6;x<=fw/2+.6;x+=1.6){g.add(box(.06,top,.06,0xd0a000,x,top/2,fd/2+.7));}for(let y=1;y<top;y+=1.8)g.add(box(fw+1.4,.06,.9,0xaa7a00,0,y,fd/2+.7));}
  // materials piles
  if(f<.95)g.add(box(2,.6,1.5,0x777777,-10,.3,-8,{}),box(2,.5,1.4,0xc9a24a,-7.5,.25,-8),box(3,.4,1,0x555566,9,.2,-8));for(let i=0;i<5;i++)g.add(box(.5,.5,.5,0xb5651d,-10+i*.55,.8,-8));
  // crane
  if(hasCrane&&f<.99){const c=new THREE.Group();c.add(box(.5,14,.5,0xf5c518,0,7,0));const arm=new THREE.Group();arm.position.y=14;arm.add(box(12,.4,.4,0xf5c518,2,0,0),box(.3,2,.3,0x888888,6,-1,0));c.add(arm);c.position.set(-8,0,6);g.add(c);crane=arm;}
  // workers
  const wk=Math.min(8,2+Math.round(prog*6));for(let i=0;i<wk;i++){const p=person([0xe35a00,0x2b6cb0,0x2f855a][i%3],-6+Math.random()*12,-8+Math.random()*14);g.add(p);walkers.push(p);}
  // truck
  g.add(box(3,1.3,1.6,0xdd3333,10,.9,6),box(1.1,1,1.6,0x333333,11.9,.7,6));
  // surroundings: road, site cabin, trees, water tank, sign
  g.add(box(60,.05,6,0x3a3a3a,0,.03,16),box(60,.06,.2,0xffffff,0,.07,16));
  g.add(box(4,2.4,2.4,0x3b82f6,-11,1.3,6),box(4.2,.15,2.6,0xeeeeee,-11,2.55,6),box(.9,1.2,.05,0xffffff,-11,1.1,7.25));
  for(const [x,z] of [[-18,-6],[-17,8],[18,-8],[19,6],[-22,0],[22,0]]){g.add(cyl(.25,2,0x6b4a2a,x,1,z),new THREE.Mesh(new THREE.SphereGeometry(1.4,10,8),M(0x2f7d32)).translateX(x).translateY(3).translateZ(z));}
  g.add(box(1.5,.1,6,0xf5c518,12.4,2,-4),box(.1,2,.1,0x666,12.4,1,-6.8),box(.1,2,.1,0x666,12.4,1,-1.2));
  tgt.set(0,3.5,0);
 }
 // ---- restaurant: fit-out grows with progress; customers fill seats with occupancy
 function resto(prog,occ,staff){
  const g=dyn;const fit=clamp01(prog);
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
  if(fit>=.55){g.add(box(1.8,1.3,1,0xe2e8f0,9,.75,-6,{metalness:.4}),box(1.7,.9,.9,0x93c5fd,9,.85,-6,{transparent:true,opacity:.5}));
   for(let i=0;i<3;i++){const x=3+i*2;g.add(cyl(.22,.06,0x991b1b,x,.62,-4.9),cyl(.05,.6,0x333,x,.31,-4.9),cyl(.18,.03,0x333,x,.02,-4.9));}
   g.add(box(1.6,.9,.06,0x111827,5,2.5,-8.85),box(1.5,.8,.02,0x0ea5e9,5,2.5,-8.81));}
  // tables appear with fit-out; record seats for customers
  const nT=fit<.55?0:Math.round(4+clamp01((fit-.55)/.45)*10);const seats=[];let k=0;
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
  tgt.set(0,1.5,2);dist=24;
 }
 const clamp01=x=>Math.max(0,Math.min(1,x));
 function render(t){resize();place();if(crane)crane.rotation.y=Math.sin(t/3000)*.8;for(const p of walkers){const w=p.userData.walk;w.t+=.01;p.position.x=w.x+Math.sin(w.t)*1.2;p.position.z=w.z+Math.cos(w.t*.8)*.8;p.rotation.y=w.t;}r.render(sc,cam);}
 let raf=0;function loop(t){render(t);raf=requestAnimationFrame(loop);}
 return {site:(...a)=>{clear();site(...a);},resto:(...a)=>{clear();resto(...a);},start(){cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);},stop(){cancelAnimationFrame(raf);},shot(){render(0);return canvas.toDataURL('image/png');},setView(a,e,d){az=a;el=e;dist=d;}};
}
