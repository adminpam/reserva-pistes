/* Escena procedimental del archivo Reserva-Pistes-3D.zip. Se conserva el diseño
   y la trayectoria; el montaje añade cancelación, errores y liberación de GPU. */
export function createServePlayer(T) {
return function playServe(host, done=()=>{}, {env=globalThis,onError=()=>{},onFrame=()=>{}}={}) {
 let renderer,world,canvas,id,start,closed=false,lastWidth=0,lastHeight=0;
 const mats=new Map();
 const safely=action=>{try{action();}catch{/* La página debe poder abrirse aunque falle una liberación. */}};
 const stop=()=>{
  if(closed)return;closed=true;env.cancelAnimationFrame(id);
  canvas?.removeEventListener('webglcontextlost',lost);
  const geometries=new Set();world?.traverse(o=>{if(o.geometry)geometries.add(o.geometry);});
  for(const geometry of geometries)safely(()=>geometry.dispose());
  mats.forEach(material=>safely(()=>material.dispose()));
  world?.traverse(o=>safely(()=>o.shadow?.dispose?.()));
  if(renderer){safely(()=>renderer.dispose());safely(()=>renderer.forceContextLoss?.());}
  canvas?.remove();
 };
 const fail=error=>{if(closed)return;stop();onError(error);};
 const lost=event=>{event.preventDefault();fail(new Error('Contexto WebGL perdido.'));};
 if(env.matchMedia('(prefers-reduced-motion: reduce)').matches){env.queueMicrotask(()=>{if(!closed){closed=true;done();}});return stop;}
 try {
 renderer=new T.WebGLRenderer({antialias:true,alpha:false});
 canvas=renderer.domElement;
 canvas.addEventListener('webglcontextlost',lost);
 canvas.style.cssText='width:100%;height:100%;display:block';host.append(canvas);
 renderer.setPixelRatio(Math.min(env.devicePixelRatio||1,1.5));
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 world=new T.Scene();const camera=new T.PerspectiveCamera(66,1,.001,80);
 world.background=new T.Color(0x12191a);world.fog=new T.FogExp2(0x172021,.041);
 const V=(x,y,z)=>new T.Vector3(x,y,z);
 function group(parent){let g=new T.Group();parent.add(g);return g}
 function mesh(parent,geo,color,x,y,z){if(!mats.has(color))mats.set(color,new T.MeshStandardMaterial({color,roughness:.71}));let m=new T.Mesh(geo,mats.get(color));parent.add(m);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;return m}
 const sphere=new T.SphereGeometry(1,28,20),cube=new T.BoxGeometry(1,1,1);
 function oval(p,c,x,y,z,a,b,d){let m=mesh(p,sphere,c,x,y,z);m.scale.set(a,b,d);return m}
 function box(p,c,x,y,z,a,b,d){let m=mesh(p,cube,c,x,y,z);m.scale.set(a,b,d);return m}
 function limb(p,c,a,b,r,s=r){let delta=b.clone().sub(a),mid=a.clone().lerp(b,.5);let m=mesh(p,new T.CylinderGeometry(s,r,delta.length(),18),c,...mid.toArray());m.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize());return m}
 const green=0x174d3b,cream=0xe4d4af,skin=0xb77853,hair=0x34251f,white=0xf0e8ce,black=0x202629;
 box(world,0x225642,0,-.06,-10,18,.1,36);
 for(let x of [-5.485,-4.115,0,4.115,5.485])box(world,cream,x,.001,-10,.045,.006,x===0?12.8:23.77);
 for(let z of [1.885,-21.885,-3.6,-16.4])box(world,cream,0,.001,z,z===1.885||z===-21.885?10.97:8.23,.006,.045);
 for(let x of [-9,9])box(world,black,x,3,-10,.2,6,36);
 box(world,black,0,3,-27,18,6,.2);
 for(let z=-26;z<8;z+=4){for(let x of [-8.87,8.87]){box(world,0x44423a,x,3,z,.18,6,.15);let lamp=box(world,0xffce82,x*.99,3,z,.12,.12,1.3);lamp.material.emissive.setHex(0xffa949)}box(world,0x363f3f,0,6,z,18,.18,.18)}
 for(let x=-5.6;x<=5.6;x+=.15)box(world,black,x,.47,-10,.009,.94,.009);
 for(let y=.05;y<1;y+=.12)box(world,black,0,y,-10,11.3,.008,.008);
 box(world,white,0,1,-10,11.3,.04,.025);
 world.add(new T.HemisphereLight(0xffebce,0x758c87,1.65));
 let light=new T.DirectionalLight(0xffcc94,3);light.position.set(-3,6,3);light.castShadow=true;light.shadow.mapSize.set(1024,1024);world.add(light);
 const body=group(world);
 oval(body,green,0,1.29,0,.239,.326,.145);oval(body,cream,0,.988,0,.197,.15,.15);
 for(let side of [-1,1]){let x=side*.122;limb(body,cream,V(x,1,0),V(x*1.23,.76,.02),.124,.108);limb(body,skin,V(x*1.23,.77,.02),V(x*1.7,.53,.058),.092,.07);limb(body,skin,V(x*1.7,.53,.058),V(x*2,.15,-.05),.073,.043);limb(body,white,V(x*2,.22,-.035),V(x*2,.087,-.05),.055);oval(body,white,x*2,.075,.004,.072,.068,.144)}
 const head=group(body);head.position.y=1.694;head.rotation.x=-.53;
 oval(head,skin,0,0,0,.112,.15,.105);oval(head,hair,0,.09,-.01,.117,.084,.106);
 oval(head,skin,0,-.012,.099,.021,.035,.026);
 for(let s of [-1,1]){oval(head,skin,s*.109,0,0,.02,.034,.017);oval(head,white,s*.044,.026,.089,.024,.009,.01);oval(head,hair,s*.044,.029,.098,.008,.008,.005);oval(head,hair,s*.044,.044,.088,.029,.006,.01)}
 oval(head,0x864a3c,0,-.061,.093,.032,.004,.005);
 function arm(side){let shoulder=group(body);shoulder.position.set(side*.207,1.48,0);let elbow=group(shoulder);elbow.position.y=.30;let wrist=group(elbow);wrist.position.y=.29;
 limb(shoulder,skin,V(0,0,0),V(0,.30,0),.076,.052);oval(shoulder,green,0,.034,0,.092,.112,.09);oval(elbow,skin,0,0,0,.054,.054,.054);limb(elbow,skin,V(0,0,0),V(0,.29,0),.059,.037);limb(elbow,white,V(0,.207,0),V(0,.26,0),.047);oval(wrist,skin,0,.035,0,.049,.064,.028);
 for(let i=0;i<4;i++)oval(wrist,skin,(i-1.5)*.021,.093,.004,.011,.044-Math.abs(i-1)*.004,.012);oval(wrist,skin,side*.046,.049,.01,.019,.04,.016);return {shoulder,elbow,wrist}}
 const left=arm(1),right=arm(-1),bat=group(right.wrist);
 limb(bat,white,V(0,-.032,0),V(0,.16,0),.019);for(let s of [-1,1])limb(bat,black,V(0,.15,0),V(.085*s,.286,0),.012);
 const center=V(0,.446,0);let hoop=mesh(bat,new T.TorusGeometry(1,.045,10,90),black,0,.446,0);hoop.scale.set(.135,.181,.17);
 for(let i=-8;i<=8;i++){let u=i/9,h=Math.sqrt(1-u*u);limb(bat,cream,V(u*.135,.446-h*.181,0),V(u*.135,.446+h*.181,0),.00085)}
 for(let i=-10;i<=10;i++){let u=i/11,h=Math.sqrt(1-u*u);limb(bat,cream,V(-h*.135,.446+u*.181,0),V(h*.135,.446+u*.181,0),.00085)}
 function ease(x){x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)}
 function pose(t){let load=ease(t/2.5),hit=ease((t-2.75)/1.95);body.position.y=-.09*Math.sin(load*Math.PI/2)*(1-hit)+.13*hit;left.shoulder.rotation.z=-.24-2.39*ease(t/1.6);left.shoulder.rotation.x=.28;right.shoulder.rotation.z=2.61-1.69*load-.78*hit;right.shoulder.rotation.x=-.45*load+.72*hit;right.elbow.rotation.x=-1.84*load+1.91*hit;bat.rotation.x=-.45*load+.64*hit;world.updateMatrixWorld(true)}
 pose(0);const release=left.wrist.localToWorld(V(-.02,.14,.08));pose(4.7);const contact=bat.localToWorld(center.clone());
 // El centro de la pelota coincide con el centro óptico de la cámara.
 const ball=oval(world,0xc4d638,0,0,0,.0335,.0335,.0335);ball.layers.set(1);ball.castShadow=false;
 function frame(now){if(closed)return;try{start??=now;let t=(now-start)/1000;if(t>=5){stop();done();return}
 let w=host.clientWidth||1,h=host.clientHeight||1;if(w!==lastWidth||h!==lastHeight){const scale=Math.min(1,1600/w,1000/h);renderer.setSize(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)),false);camera.aspect=w/h;camera.fov=w/h<1?86:66;camera.updateProjectionMatrix();lastWidth=w;lastHeight=h;}pose(t);
 let u=Math.min(t/4.7,1);camera.position.lerpVectors(release,contact,u);camera.position.y+=4*u*(1-u)*1.02;camera.position.z+=Math.sin(Math.PI*u)*.48;
 ball.position.copy(camera.position);
 let target=V(0,1.42,0);target.lerp(bat.localToWorld(center.clone()),ease((t-3.4)/1.15));camera.lookAt(target);camera.rotateZ(.49*Math.sin(Math.PI*u));
 if(t<4.69)renderer.render(world,camera);else{renderer.setClearColor(0);renderer.clear()}onFrame(t);if(!closed)id=env.requestAnimationFrame(frame);
 }catch(error){fail(error);}}
 id=env.requestAnimationFrame(frame);
 }catch(error){fail(error);}
 return stop;
};
}
