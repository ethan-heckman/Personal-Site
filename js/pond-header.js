/* Cobble river pond header: scanned river bed under a live ripple simulation.
   Settings match the pond page: water level 100%, murkiness 10%, rain 16/s, water rgb(53,51,44), 48 leaves, no duckweed. */
(function(){
const cv=document.getElementById('pond');
if(!cv||!window.THREE)return;
const reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
/* The simulation covers the scan plus a strip on the near side: at high water the camera sees the
   surface a little past the scan's near edge, and the ripples, rain and leaves need to reach it too.
   Cells stay square (SZ/SH = W/SW). Water beyond the scan sits over deep, empty bed. */
const W=7.2,H=4.05,Z0=-H/2,SZ=H+0.3,SW=400,SH=242,N=SW*SH,CELL=W/SW;
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true});}catch(e){return;}
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(34,16/9,0.05,60);
const L=new THREE.Vector3(-0.45,0.66,-0.6).normalize(),WATER=new THREE.Color(53/255,51/255,44/255);
const LEVEL=100,DENS=0.25+20/40*0.75,WEED=0,SWAY=0.2,LEAVES=30;
let rainRate=reduce?0:16,rainAcc=0,yMin=0,yMax=1,Lw=0.25,last=performance.now(),ready=false,running=true,HM;
let a=new Float32Array(N),b=new Float32Array(N);const mask=new Uint8Array(N),weedBlock=new Uint8Array(N),C2=new Float32Array(N).fill(0.5),GX=new Float32Array(N),GY=new Float32Array(N);let T=0;
const hTex=new THREE.DataTexture(a,SW,SH,THREE.RedFormat,THREE.FloatType);
const fl=renderer.extensions.get('OES_texture_float_linear');hTex.magFilter=hTex.minFilter=fl?THREE.LinearFilter:THREE.NearestFilter;hTex.needsUpdate=true;
const rtOpts={minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat};
const rtA=new THREE.WebGLRenderTarget(4,4,rtOpts),rtB=new THREE.WebGLRenderTarget(4,4,rtOpts);
const rockMat=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{uMap:{value:null},uLw:{value:Lw},uMode:{value:0},uL:{value:L},uCam:{value:new THREE.Vector3()},uWater:{value:WATER},uDens:{value:DENS},uYmin:{value:0},uYmax:{value:1}},
vertexShader:`uniform float uLw;uniform int uMode;varying vec2 vUv;varying vec3 vN;varying float vY;varying vec3 vW;
void main(){vec4 w=modelMatrix*vec4(position,1.);vec3 n=normalize(mat3(modelMatrix)*normal);vY=w.y;
if(uMode==2){w.y=2.*uLw-w.y;n.y=-n.y;}vW=w.xyz;vN=n;vUv=uv;gl_Position=projectionMatrix*viewMatrix*w;}`,
fragmentShader:`uniform sampler2D uMap;uniform float uLw,uYmin,uYmax,uDens;uniform int uMode;uniform vec3 uL,uCam,uWater;varying vec2 vUv;varying vec3 vN;varying float vY;varying vec3 vW;
void main(){
if(uMode==3){float h=clamp((vY-uYmin)/(uYmax-uYmin),0.,1.)*255.;gl_FragColor=vec4(floor(h)/255.,fract(h),0.,1.);return;}
if(uMode==1&&vY>uLw+0.002)discard;if(uMode!=1&&vY<uLw-0.002)discard;
vec3 al=texture2D(uMap,vUv).rgb;vec3 n=normalize(vN);if(n.y<-0.2&&uMode!=2)n=-n;
float lit=max(dot(n,uL),0.);float sh=0.8+0.26*lit;vec3 V=normalize(uCam-vW);vec3 Hh=normalize(uL+V);float sp=pow(max(dot(n,Hh),0.),10.)*0.035;
vec3 c=al*sh+sp;
if(uMode==0){float wet=1.-smoothstep(0.,0.03,vY-uLw);c=c*(1.-0.32*wet)+sp*wet*2.;}
if(uMode==1){float d=uLw-vY;float wm=clamp((0.14+d*2.6)*uDens,0.,0.94);c=c*(0.9-min(0.3,d*0.9))*(1.-wm)+uWater*wm;}
if(uMode==2)c*=0.82;
gl_FragColor=vec4(c,1.);}`});
const waterMat=new THREE.ShaderMaterial({uniforms:{uH:{value:hTex},uRefr:{value:rtA.texture},uRefl:{value:rtB.texture},uRes:{value:new THREE.Vector2(1,1)},uTexel:{value:new THREE.Vector2(1/SW,1/SH)},uCam:{value:new THREE.Vector3()},uL:{value:L}},
vertexShader:`varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
fragmentShader:`uniform sampler2D uH,uRefr,uRefl;uniform vec2 uRes,uTexel;uniform vec3 uCam,uL;varying vec2 vUv;varying vec3 vW;
void main(){vec2 t=clamp(vec2(vW.x/7.2000+0.5,(vW.z-(-2.0250))/4.3500),0.001,0.999);
float hl=texture2D(uH,t-vec2(uTexel.x,0.)).r,hr=texture2D(uH,t+vec2(uTexel.x,0.)).r,hu=texture2D(uH,t-vec2(0.,uTexel.y)).r,hd=texture2D(uH,t+vec2(0.,uTexel.y)).r;
vec3 n=normalize(vec3(-(hr-hl)*0.07,1.,-(hd-hu)*0.07));
vec2 s=gl_FragCoord.xy/uRes;vec3 refr=texture2D(uRefr,clamp(s+n.xz*vec2(0.09,-0.09),0.001,0.999)).rgb;
vec3 V=normalize(uCam-vW);float fr=0.03+0.97*pow(1.-max(dot(V,n),0.),5.);
vec4 rf=texture2D(uRefl,clamp(s+n.xz*vec2(0.05,-0.05),0.001,0.999));
vec3 c=mix(refr,vec3(0.67,0.69,0.7),fr*0.45);c=mix(c,rf.rgb,rf.a*(0.28+0.5*fr));
c+=pow(max(dot(reflect(-uL,n),V),0.),18.)*0.06+max(0.,-(hr-hl)-(hd-hu))*0.02;
gl_FragColor=vec4(c,1.);}`});
const water=new THREE.Mesh(new THREE.PlaneGeometry(W*3,H*3),waterMat);water.rotation.x=-Math.PI/2;scene.add(water);
const ringMat=new THREE.MeshBasicMaterial({transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});
const rings=new THREE.InstancedMesh(new THREE.RingGeometry(0.85,1,40).rotateX(-Math.PI/2),ringMat,96);
rings.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(96*3),3);rings.count=0;rings.frustumCulled=false;scene.add(rings);
let splashes=[];const dummy=new THREE.Object3D();
scene.add(new THREE.AmbientLight(0xffffff,0.85));const sun=new THREE.DirectionalLight(0xffffff,0.32);sun.position.copy(L);scene.add(sun);
const greens=[[98,142,54],[112,154,62],[86,128,48],[124,162,72],[106,148,50],[92,136,60]];
function trefoil(){const pos=[],seg=14,base=Math.random()*6.283;
const disc=(cx,cz,rx,ry,an)=>{const c=Math.cos(an),s=Math.sin(an);for(let i=0;i<seg;i++){const t0=i/seg*6.283,t1=(i+1)/seg*6.283;
const p=t=>{const x=Math.cos(t)*rx,z=Math.sin(t)*ry;return[cx+x*c-z*s,0,cz+x*s+z*c];};pos.push(cx,0,cz,...p(t1),...p(t0));}};
for(let k=0;k<3;k++){const an=base+k*2.094+(Math.random()-0.5)*0.5,sz=k===2&&Math.random()<0.4?0.72:1,rx=(0.027+Math.random()*0.007)*sz,ry=(0.019+Math.random()*0.004)*sz,d=rx*0.72;
disc(Math.cos(an)*d,Math.sin(an)*d,rx,ry,an);}
const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();return g;}
const VAR=4,weedMat=new THREE.MeshLambertMaterial({side:THREE.DoubleSide}),weedMeshes=[];
for(let v=0;v<VAR;v++){const cap=Math.ceil(WEED/VAR),m=new THREE.InstancedMesh(trefoil(),weedMat,cap);m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(cap*3),3);m.count=0;m.frustumCulled=false;scene.add(m);weedMeshes.push(m);}
const hash=(x,y)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967295;};
function vnoise(x,y){const xi=Math.floor(x),yi=Math.floor(y);let fx=x-xi,fy=y-yi;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);
const p=hash(xi,yi),q=hash(xi+1,yi),r=hash(xi,yi+1),s=hash(xi+1,yi+1);return p+(q-p)*fx+(r-p)*fy+(p-q-r+s)*fx*fy;}
const sm=(e0,e1,x)=>{x=Math.min(1,Math.max(0,(x-e0)/(e1-e0)));return x*x*(3-2*x);};
let weed=[];const BAND=24,SEP=4.4,COH=6.1,GC=6,GWc=Math.ceil(SW/GC),GHc=Math.ceil(SH/GC),grid=new Array(GWc*GHc);
function wblocked(x,y){const xi=x|0,yi=y|0;if(xi<1||yi<1||xi>=SW-1||yi>=SH-1)return true;return weedBlock[yi*SW+xi]===1;}
function nudgeFree(w){for(let r=1;r<80;r++)for(let k=0;k<12;k++){const an=k/12*6.283,x=w.x+Math.cos(an)*r,y=w.y+Math.sin(an)*r;if(!wblocked(x,y)){w.x=x;w.y=y;return;}}}
function genWeed(n){weed=[];const o1=Math.random()*500,o2=Math.random()*500;let t=0;
const dens=(x,y)=>0.65*vnoise(x*0.0147+o1,y*0.0245+o2)+0.35*vnoise(x*0.045+o2,y*0.057+o1);
while(weed.length<n&&t<n*80){t++;const x=3+Math.random()*(SW-6),y=3+Math.random()*(SH-6);if(wblocked(x,y))continue;
const d=dens(x,y),ed=Math.min(x,SW-x,y,SH-y)+(vnoise(x*0.05+o1,y*0.05-o1)-0.5)*8,e=1-sm(3,BAND,ed),p=0.03+0.97*Math.max(sm(0.4,0.72,d)*0.75,Math.min(1,e*(0.8+0.4*d)));
if(Math.random()>p)continue;const c=greens[Math.random()*greens.length|0],l=0.9+Math.random()*0.18;
weed.push({x,y,vx:0,vy:0,rot:Math.random()*6.283,spin:(Math.random()-0.5)*0.003,ph:Math.random()*6.283,fq:0.012+Math.random()*0.01,v:weed.length%VAR,col:new THREE.Color(c[0]/255*l,c[1]/255*l,c[2]/255*l)});}
const cnt=new Array(VAR).fill(0);for(const w of weed){w.slot=cnt[w.v]++;weedMeshes[w.v].setColorAt(w.slot,w.col);}
weedMeshes.forEach((m,i)=>{m.count=cnt[i];m.instanceColor.needsUpdate=true;});}

/* Autumn leaves: individual floating leaves, one textured quad each, gently cupped */
/* seven scanned leaves (3D_Leaves.fbx): each is its own curled mesh, unit length along z, with its own texture */
const NTY=7,LEAF_W=[0.483,0.44,0.419,0.352,0.409,0.416,0.303],LEAF_K=1.3,USE3D=false;/* scanned leaves off: only the original atlas leaves are used */
const LEAF_CAP=Math.max(1,LEAVES),leafMats=[],shadowMats=[],leafMeshes=[],shadowMeshes=[];
const desat=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(0.299,0.587,0.114))),0.14);');};
/* how far down-light (toward the lower right) each shadow appears from its leaf, in world units */
const SHX=0.045,SHZ=0.055,LDIR=(cv.dataset.assets||'')+'images/leaves3d/';
const LEAF_RECTS=[[0.0508,0.7861,0.2598,0.9902,1.0239],[0.3887,0.7783,0.6182,0.9932,1.0682],[0.7432,0.7744,0.8818,0.9893,0.6455],[0.0303,0.542,0.3057,0.7549,1.2936],[0.4043,0.543,0.6289,0.7529,1.0698],[0.7588,0.5342,0.9102,0.7256,0.7908],[0.042,0.2734,0.1973,0.5039,0.6737],[0.4346,0.2656,0.583,0.5254,0.5714],[0.7725,0.2754,0.9023,0.5,0.5783],[0.0322,0.0166,0.2705,0.2236,1.1509],[0.418,0.0186,0.5605,0.2432,0.6348],[0.7656,0.0068,0.9092,0.2373,0.6229]];
/* the original flat leaves from the autumn atlas, mixed in with the scanned ones: types 0-11 flat, 12-18 scanned */
function leafGeo(r){const g=new THREE.PlaneGeometry(r[4],1,6,6);g.rotateX(-Math.PI/2);const p=g.attributes.position,uv=g.attributes.uv;
for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,0.07*(x*x+z*z));uv.setXY(i,r[0]+uv.getX(i)*(r[2]-r[0]),r[1]+uv.getY(i)*(r[3]-r[1]));}
g.computeVertexNormals();return g;}
{const lm=new THREE.MeshPhongMaterial({side:THREE.DoubleSide,alphaTest:0.5,shininess:10,specular:0x1c1c1c});lm.onBeforeCompile=desat;
const sm=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.2,alphaTest:0.5,depthTest:false,depthWrite:false,side:THREE.DoubleSide});
LEAF_RECTS.forEach(r=>{const g=leafGeo(r);
const s2=new THREE.InstancedMesh(g,sm,LEAF_CAP);s2.count=0;s2.frustumCulled=false;s2.visible=false;scene.add(s2);shadowMeshes.push(s2);
const m=new THREE.InstancedMesh(g,lm,LEAF_CAP);m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(LEAF_CAP*3),3);m.count=0;m.frustumCulled=false;scene.add(m);leafMeshes.push(m);});
new THREE.TextureLoader().load((cv.dataset.assets||'')+'images/leaves.webp',t=>{t.anisotropy=renderer.capabilities.getMaxAnisotropy();lm.map=t;lm.needsUpdate=true;sm.map=t;sm.needsUpdate=true;});}
const NOLD=LEAF_RECTS.length,TW=LEAF_RECTS.map(r=>r[4]).concat(LEAF_W),TK=LEAF_RECTS.map(()=>1).concat(LEAF_W.map(()=>LEAF_K)),NALL=TW.length;
for(let k=0;k<NTY;k++){
const lm=new THREE.MeshPhongMaterial({side:THREE.DoubleSide,alphaTest:0.5,shininess:10,specular:0x1c1c1c});lm.onBeforeCompile=desat;leafMats.push(lm);
const sm=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.2,alphaTest:0.5,depthTest:false,depthWrite:false,side:THREE.DoubleSide});shadowMats.push(sm);
const g=new THREE.BufferGeometry();
const s2=new THREE.InstancedMesh(g,sm,LEAF_CAP);s2.count=0;s2.frustumCulled=false;s2.visible=false;scene.add(s2);shadowMeshes.push(s2);
const m=new THREE.InstancedMesh(g,lm,LEAF_CAP);m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(LEAF_CAP*3),3);m.count=0;m.frustumCulled=false;scene.add(m);leafMeshes.push(m);
if(USE3D)new THREE.TextureLoader().load(LDIR+'leaf'+(k+1)+'.webp',t=>{t.anisotropy=renderer.capabilities.getMaxAnisotropy();lm.map=t;lm.needsUpdate=true;sm.map=t;sm.needsUpdate=true;});}
if(USE3D)fetch(LDIR+'leaves.json').then(r=>r.json()).then(L=>L.forEach((d,k)=>{const g=leafMeshes[NOLD+k].geometry;
g.setAttribute('position',new THREE.Float32BufferAttribute(d.p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(d.u,2));g.setIndex(d.i);g.computeVertexNormals();}));
let leaves=[];
function genLeaves(n){leaves=[];let t=0;
while(leaves.length<n&&t<n*200){t++;const ty=USE3D&&Math.random()<0.5?NOLD+(Math.random()*(NALL-NOLD)|0):Math.random()*NOLD|0,sz=(0.15+Math.random()*0.092)*TK[ty],rad=sz*Math.max(1,TW[ty])/2/CELL;
const x=rad+2+Math.random()*(SW-2*rad-4),y=rad+2+Math.random()*(SH-2*rad-4),i=(y|0)*SW+(x|0);if(DIST[i]<rad*0.8)continue;
if(leaves.some(o=>Math.hypot(o.x-x,o.y-y)<(o.rad+rad)*0.75))continue;
const l=0.85+Math.random()*0.25;leaves.push({x,y,vx:0,vy:0,ty,sz,rad,rot:Math.random()*6.283,spin:0,ph:Math.random()*6.283,col:new THREE.Color(l,l,l*0.97),lift:leaves.length*0.00004});}
const cnt=new Array(NALL).fill(0);for(const f of leaves){f.slot=cnt[f.ty]++;leafMeshes[f.ty].setColorAt(f.slot,f.col);}
leafMeshes.forEach((m,i)=>{m.count=cnt[i];m.instanceColor.needsUpdate=true;shadowMeshes[i].count=cnt[i];});}
function updateLeaves(){
/* Leaves ride the surface: each one samples the water at its center and four points across its own
   width and length, then springs toward that height and slope, so it lifts, rocks and settles with a
   little lag. Uneven pushes across the leaf turn it, and small ripples average out under big leaves. */
const HS=0.0025;
const ah=(x,y)=>{const xi=Math.min(SW-2,Math.max(1,x|0)),yi=Math.min(SH-2,Math.max(1,y|0));return yi*SW+xi;};
for(const f of leaves){const i=ah(f.x,f.y),c=Math.cos(f.rot),s=Math.sin(f.rot),L1=f.rad*0.6,L2=f.rad*0.45;
const ax=c,ay=s,bx=-s,by=c;
const iT=ah(f.x+ax*L1,f.y+ay*L1),iB=ah(f.x-ax*L1,f.y-ay*L1),iR=ah(f.x+bx*L2,f.y+by*L2),iL=ah(f.x-bx*L2,f.y-by*L2);
const gx=(GX[i]*2+GX[iT]+GX[iB]+GX[iR]+GX[iL])/6,gy=(GY[i]*2+GY[iT]+GY[iB]+GY[iR]+GY[iL])/6;
let fx=-gx*0.035+(vnoise(f.x*0.01+T*0.0012,f.y*0.014+5)-0.5)*0.004,fy=-gy*0.035+(vnoise(f.x*0.01+11,f.y*0.014-T*0.001)-0.5)*0.003;
for(const o of leaves){if(o===f)continue;const ex=f.x-o.x,ey=f.y-o.y,e=Math.hypot(ex,ey),md=(f.rad+o.rad)*0.8;if(e<md&&e>0.001){const k=(md-e)*0.01/e;fx+=ex*k;fy+=ey*k;}}
const d=DIST[i];if(d<f.rad+2){const gx2=DIST[i+1]-DIST[i-1],gy2=DIST[i+SW]-DIST[i-SW],gl=Math.hypot(gx2,gy2)||1,k=0.004*(f.rad+2-d);fx+=gx2/gl*k;fy+=gy2/gl*k;}
if(f.x<f.rad)fx+=0.01;if(f.x>SW-f.rad)fx-=0.01;if(f.y<f.rad)fy+=0.01;if(f.y>SH-f.rad)fy-=0.01;
f.vx=(f.vx+fx)*0.955;f.vy=(f.vy+fy)*0.955;const sp=Math.hypot(f.vx,f.vy);if(sp>0.35){f.vx*=0.35/sp;f.vy*=0.35/sp;}
const nx=f.x+f.vx,ny=f.y+f.vy;if(blocked(nx,ny)){f.vx*=-0.3;f.vy*=-0.3;}else{f.x=nx;f.y=ny;}
/* torque: the push on the tip and tail differ when a ripple crosses the leaf at an angle */
const tq=(ax*L1)*(-GY[iT])-(ay*L1)*(-GX[iT])-((ax*L1)*(-GY[iB])-(ay*L1)*(-GX[iB]));
f.spin=((f.spin||0)+tq*0.00035+(Math.random()-0.5)*0.0003)*0.95;f.rot+=f.spin;
/* height and slope under the leaf, in world units */
const hT=a[iT],hB=a[iB],hR=a[iR],hL=a[iL],h0=(a[i]*2+hT+hB+hR+hL)/6*HS;
const pitchT=Math.atan((hT-hB)*HS/(2*L1*CELL)),rollT=Math.atan((hR-hL)*HS/(2*L2*CELL));
f.hv=((f.hv||0)+(h0-(f.hy||0))*0.22)*0.72;f.hy=(f.hy||0)+f.hv;
f.pv=((f.pv||0)+(pitchT-(f.pt||0))*0.18)*0.74;f.pt=(f.pt||0)+f.pv;
f.rv=((f.rv||0)+(rollT-(f.rl||0))*0.18)*0.74;f.rl=(f.rl||0)+f.rv;
dummy.rotation.order='YXZ';
/* the water surface is drawn flat, so keep the tilted leaf's low edge just above it: rise by the dip
   of the tilt, and show only a gentle share of the bob */
const asp=TW[f.ty],dip=f.sz*asp/2*Math.abs(Math.sin(f.pt))+f.sz/2*Math.abs(Math.sin(f.rl));
dummy.position.set(simX(f.x),Lw+0.004+f.lift+dip+Math.max(-0.002,f.hy*0.35)+Math.sin(T*0.02+f.ph)*0.0006,simZ(f.y));
dummy.rotation.set(-f.rl,-f.rot,f.pt);dummy.scale.set(f.sz,f.sz,f.sz);dummy.updateMatrix();leafMeshes[f.ty].setMatrixAt(f.slot,dummy.matrix);
dummy.rotation.order='XYZ';
{/* Shadow on the riverbed: aim through a point just down-light of the leaf on the surface and drop it
    to the bed along the camera ray, so on screen it always sits right beside its leaf at any depth */
const by=HM?Math.min(Lw,HM[i]):yMin,cp=camera.position,px=simX(f.x)+SHX,pz=simZ(f.y)+SHZ,dx=px-cp.x,dy=Lw-cp.y,dz=pz-cp.z,t=(by-cp.y)/dy;
dummy.position.set(cp.x+dx*t,by+0.01,cp.z+dz*t);dummy.rotation.set(0,-f.rot,0);const ss=f.sz*1.15*t;dummy.scale.set(ss,ss,ss);dummy.updateMatrix();shadowMeshes[f.ty].setMatrixAt(f.slot,dummy.matrix);}}
dummy.scale.set(1,1,1);leafMeshes.forEach(m=>m.instanceMatrix.needsUpdate=true);shadowMeshes.forEach(m=>m.instanceMatrix.needsUpdate=true);}
function updateWeed(){grid.fill(null);
for(const w of weed){const gi=Math.min(GHc-1,Math.max(0,w.y/GC|0))*GWc+Math.min(GWc-1,Math.max(0,w.x/GC|0));w.nx=grid[gi];grid[gi]=w;}
const sw=Math.sin(T*0.011),sw2=Math.cos(T*0.0073);
for(const w of weed){const i=(w.y|0)*SW+(w.x|0);
let fx=-GX[i]*0.05+(Math.random()-0.5)*0.004*SWAY,fy=-GY[i]*0.05+(Math.random()-0.5)*0.004*SWAY,cx=0,cy=0,cn=0;
fx+=((vnoise(w.x*0.012+T*0.0016,w.y*0.016+3)-0.5)*0.009+Math.sin(T*0.011+w.y*0.028+w.x*0.006)*0.0016+sw*0.0006)*SWAY;
fy+=((vnoise(w.x*0.012+9,w.y*0.016-T*0.0014)-0.5)*0.006+Math.cos(T*0.009+w.x*0.024)*0.0009+sw2*0.0004)*SWAY;
const dl=w.x,dr=SW-w.x,dt=w.y,db=SH-w.y,ex=1-sm(2,BAND+5,Math.min(dl,dr)),ey=1-sm(2,BAND+5,Math.min(dt,db));
fx+=(dl<dr?-1:1)*ex*0.0011*(Math.min(dl,dr)>3?1:0);fy+=(dt<db?-1:1)*ey*0.0011*(Math.min(dt,db)>3?1:0);
const gx=w.x/GC|0,gy=w.y/GC|0;
for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){const X=gx+ox,Y=gy+oy;if(X<0||Y<0||X>=GWc||Y>=GHc)continue;
for(let o=grid[Y*GWc+X];o;o=o.nx){if(o===w)continue;const ex2=w.x-o.x,ey2=w.y-o.y,e=Math.hypot(ex2,ey2);
if(e<SEP&&e>0.001){const k=(SEP-e)*0.022/e;fx+=ex2*k;fy+=ey2*k;}if(e<COH){cx+=o.x;cy+=o.y;cn++;}}}
if(cn){fx+=(cx/cn-w.x)*0.0012;fy+=(cy/cn-w.y)*0.0012;}
{const xi=w.x|0,yi=w.y|0;if(xi>0&&yi>0&&xi<SW-1&&yi<SH-1){const j=yi*SW+xi,d=DIST[j];if(d<WEED_R+1.5){
/* ease away from emerged stones along the distance field instead of jumping */
const gx2=DIST[j+1]-DIST[j-1],gy2=DIST[j+SW]-DIST[j-SW],gl=Math.hypot(gx2,gy2)||1,k=0.006*(WEED_R+1.5-d);fx+=gx2/gl*k;fy+=gy2/gl*k;}}}
w.vx=(w.vx+fx)*0.9;w.vy=(w.vy+fy)*0.9;const sp=Math.hypot(w.vx,w.vy);if(sp>0.5){w.vx*=0.5/sp;w.vy*=0.5/sp;}
const nx=w.x+w.vx,ny=w.y+w.vy;
if(blocked(nx,ny)){if(!blocked(nx,w.y)){w.x=nx;w.vy*=-0.3;}else if(!blocked(w.x,ny)){w.y=ny;w.vx*=-0.3;}else{w.vx*=-0.3;w.vy*=-0.3;}}else{w.x=nx;w.y=ny;}
if(blocked(w.x,w.y))nudgeFree(w);
w.rot+=w.spin*SWAY;const tw=Math.sin(T*w.fq+w.ph)*SWAY;
dummy.position.set(simX(w.x),Lw+0.003+a[i]*0.0006+Math.sin(T*w.fq*1.7+w.ph)*0.0012*SWAY,simZ(w.y));
dummy.rotation.set(tw*0.04-GY[i]*0.02,-(w.rot+tw*0.09),GX[i]*0.02);dummy.scale.set(1,1,1);dummy.updateMatrix();weedMeshes[w.v].setMatrixAt(w.slot,dummy.matrix);}
weedMeshes.forEach(m=>m.instanceMatrix.needsUpdate=true);}
const simX=x=>(x/SW-0.5)*W,simZ=y=>Z0+y/SH*SZ;
function fitCamera(){const asp=cv.clientWidth/Math.max(1,cv.clientHeight);camera.aspect=asp;camera.updateProjectionMatrix();
/* Frame the scan so the screen corners land inside it on the riverbed. The water surface mesh is
   oversized (see below), so it always reaches past the frame and never shows an empty band at the bottom,
   which lets the camera stay further back for a sharper view of the stones */
const pitch=0.82,yt=(yMin+yMax)*0.35,dir=new THREE.Vector3(0,Math.sin(pitch),Math.cos(pitch)),ray=new THREE.Raycaster(),hit=new THREE.Vector3();
const planes=[new THREE.Plane(new THREE.Vector3(0,1,0),-(yMin+0.02)),new THREE.Plane(new THREE.Vector3(0,1,0),-yt)];
let zc=0;const fits=d=>{for(let it=0;it<3;it++){camera.position.set(0,yt,zc).addScaledVector(dir,d);camera.lookAt(0,yt,zc);camera.updateMatrixWorld();
let zmin=1e9,zmax=-1e9,xm=0;for(const pl of planes)for(const[u,v]of[[-1,-1],[1,-1],[-1,1],[1,1]]){ray.setFromCamera({x:u,y:v},camera);if(!ray.ray.intersectPlane(pl,hit))return false;zmin=Math.min(zmin,hit.z);zmax=Math.max(zmax,hit.z);xm=Math.max(xm,Math.abs(hit.x));}
zc-=(zmin+zmax)/2;if(it===2)return xm<=W/2-0.05&&zmax-zmin<=H-0.1;}};
let lo=0.5,hi=20;for(let i=0;i<30;i++){const m=(lo+hi)/2;if(fits(m))lo=m;else hi=m;}fits(lo);
rockMat.uniforms.uCam.value.copy(camera.position);waterMat.uniforms.uCam.value.copy(camera.position);}
/* SABR v3.0 by Joshua Street, portions from Hyllian's 5xBR v3.7c. GPL v2 or later.
   Ported from libretro/glsl-shaders sabr/shaders/sabr-v3.0.glsl. The scene is drawn small into sabrRT,
   then this pass scales it up, smoothing the blocky pixels along edges the way it does for pixel-art games. */
const sabrRT=new THREE.WebGLRenderTarget(4,4,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer:true});
const sabrMat=new THREE.ShaderMaterial({uniforms:{tDiffuse:{value:sabrRT.texture},uSize:{value:new THREE.Vector2(4,4)}},depthTest:false,depthWrite:false,
vertexShader:`uniform vec2 uSize;varying vec2 tc;varying vec4 xyp_1_2_3,xyp_5_10_15,xyp_6_7_8,xyp_9_14_9,xyp_11_12_13,xyp_16_17_18,xyp_21_22_23;
void main(){gl_Position=vec4(position.xy,0.,1.);float x=1./uSize.x,y=1./uSize.y;tc=uv*vec2(1.0004,1.0);
xyp_1_2_3=tc.xxxy+vec4(-x,0.,x,-2.*y);xyp_6_7_8=tc.xxxy+vec4(-x,0.,x,-y);xyp_11_12_13=tc.xxxy+vec4(-x,0.,x,0.);
xyp_16_17_18=tc.xxxy+vec4(-x,0.,x,y);xyp_21_22_23=tc.xxxy+vec4(-x,0.,x,2.*y);xyp_5_10_15=tc.xyyy+vec4(-2.*x,-y,0.,y);xyp_9_14_9=tc.xyyy+vec4(2.*x,-y,0.,y);}`,
fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 uSize;varying vec2 tc;varying vec4 xyp_1_2_3,xyp_5_10_15,xyp_6_7_8,xyp_9_14_9,xyp_11_12_13,xyp_16_17_18,xyp_21_22_23;
const vec4 Ai  = vec4( 1.0, -1.0, -1.0,  1.0);
const vec4 B45 = vec4( 1.0,  1.0, -1.0, -1.0);
const vec4 C45 = vec4( 1.5,  0.5, -0.5,  0.5);
const vec4 B30 = vec4( 0.5,  2.0, -0.5, -2.0);
const vec4 C30 = vec4( 1.0,  1.0, -0.5,  0.0);
const vec4 B60 = vec4( 2.0,  0.5, -2.0, -0.5);
const vec4 C60 = vec4( 2.0,  0.0, -1.0,  0.5);
const vec4 M45 = vec4(0.4, 0.4, 0.4, 0.4);
const vec4 M30 = vec4(0.2, 0.4, 0.2, 0.4);
const vec4 M60 = M30.yxwz;
const vec4 Mshift = vec4(0.2);
const float coef = 2.0;
const vec4 threshold = vec4(0.32);
const vec3 lum = vec3(0.21, 0.72, 0.07);
bvec4 _and_(bvec4 A, bvec4 B) {
return bvec4(A.x && B.x, A.y && B.y, A.z && B.z, A.w && B.w);
}
bvec4 _or_(bvec4 A, bvec4 B) {
return bvec4(A.x || B.x, A.y || B.y, A.z || B.z, A.w || B.w);
}
vec4 lum_to(vec3 v0, vec3 v1, vec3 v2, vec3 v3) {
return vec4(dot(lum, v0), dot(lum, v1), dot(lum, v2), dot(lum, v3));
}
vec4 lum_df(vec4 A, vec4 B) {
return abs(A - B);
}
bvec4 lum_eq(vec4 A, vec4 B) {
return lessThan(lum_df(A, B), threshold);
}
vec4 lum_wd(vec4 a, vec4 b, vec4 c, vec4 d, vec4 e, vec4 f, vec4 g, vec4 h) {
return lum_df(a, b) + lum_df(a, c) + lum_df(d, e) + lum_df(d, f) + 4.0 * lum_df(g, h);
}
float c_df(vec3 c1, vec3 c2) {
vec3 df = abs(c1 - c2);
return df.r + df.g + df.b;
}
void main()
{
vec3 P1  = texture2D(tDiffuse, xyp_1_2_3.xw   ).rgb;
vec3 P2  = texture2D(tDiffuse, xyp_1_2_3.yw   ).rgb;
vec3 P3  = texture2D(tDiffuse, xyp_1_2_3.zw   ).rgb;
vec3 P6  = texture2D(tDiffuse, xyp_6_7_8.xw   ).rgb;
vec3 P7  = texture2D(tDiffuse, xyp_6_7_8.yw   ).rgb;
vec3 P8  = texture2D(tDiffuse, xyp_6_7_8.zw   ).rgb;
vec3 P11 = texture2D(tDiffuse, xyp_11_12_13.xw).rgb;
vec3 P12 = texture2D(tDiffuse, xyp_11_12_13.yw).rgb;
vec3 P13 = texture2D(tDiffuse, xyp_11_12_13.zw).rgb;
vec3 P16 = texture2D(tDiffuse, xyp_16_17_18.xw).rgb;
vec3 P17 = texture2D(tDiffuse, xyp_16_17_18.yw).rgb;
vec3 P18 = texture2D(tDiffuse, xyp_16_17_18.zw).rgb;
vec3 P21 = texture2D(tDiffuse, xyp_21_22_23.xw).rgb;
vec3 P22 = texture2D(tDiffuse, xyp_21_22_23.yw).rgb;
vec3 P23 = texture2D(tDiffuse, xyp_21_22_23.zw).rgb;
vec3 P5  = texture2D(tDiffuse, xyp_5_10_15.xy ).rgb;
vec3 P10 = texture2D(tDiffuse, xyp_5_10_15.xz ).rgb;
vec3 P15 = texture2D(tDiffuse, xyp_5_10_15.xw ).rgb;
vec3 P9  = texture2D(tDiffuse, xyp_9_14_9.xy  ).rgb;
vec3 P14 = texture2D(tDiffuse, xyp_9_14_9.xz  ).rgb;
vec3 P19 = texture2D(tDiffuse, xyp_9_14_9.xw  ).rgb;
vec4 p7  = lum_to(P7,  P11, P17, P13);
vec4 p8  = lum_to(P8,  P6,  P16, P18);
vec4 p11 = p7.yzwx;                      
vec4 p12 = lum_to(P12, P12, P12, P12);
vec4 p13 = p7.wxyz;                      
vec4 p14 = lum_to(P14, P2,  P10, P22);
vec4 p16 = p8.zwxy;                      
vec4 p17 = p7.zwxy;                      
vec4 p18 = p8.wxyz;                      
vec4 p19 = lum_to(P19, P3,  P5,  P21);
vec4 p22 = p14.wxyz;                     
vec4 p23 = lum_to(P23, P9,  P1,  P15);
vec2 fp = fract(tc * uSize);
vec4 ma45 = smoothstep(C45 - M45, C45 + M45, Ai * fp.y + B45 * fp.x);
vec4 ma30 = smoothstep(C30 - M30, C30 + M30, Ai * fp.y + B30 * fp.x);
vec4 ma60 = smoothstep(C60 - M60, C60 + M60, Ai * fp.y + B60 * fp.x);
vec4 marn = smoothstep(C45 - M45 + Mshift, C45 + M45 + Mshift, Ai * fp.y + B45 * fp.x);
vec4 e45   = lum_wd(p12, p8, p16, p18, p22, p14, p17, p13);
vec4 econt = lum_wd(p17, p11, p23, p13, p7, p19, p12, p18);
vec4 e30   = lum_df(p13, p16);
vec4 e60   = lum_df(p8, p17);
bvec4 r45_1   = _and_(notEqual(p12, p13), notEqual(p12, p17));
bvec4 r45_2   = _and_(not(lum_eq(p13, p7)), not(lum_eq(p13, p8)));
bvec4 r45_3   = _and_(not(lum_eq(p17, p11)), not(lum_eq(p17, p16)));
bvec4 r45_4_1 = _and_(not(lum_eq(p13, p14)), not(lum_eq(p13, p19)));
bvec4 r45_4_2 = _and_(not(lum_eq(p17, p22)), not(lum_eq(p17, p23)));
bvec4 r45_4   = _and_(lum_eq(p12, p18), _or_(r45_4_1, r45_4_2));
bvec4 r45_5   = _or_(lum_eq(p12, p16), lum_eq(p12, p8));
bvec4 r45     = _and_(r45_1, _or_(_or_(_or_(r45_2, r45_3), r45_4), r45_5));
bvec4 r30 = _and_(notEqual(p12, p16), notEqual(p11, p16));
bvec4 r60 = _and_(notEqual(p12, p8), notEqual(p7, p8));
bvec4 edr45 = _and_(lessThan(e45, econt), r45);
bvec4 edrrn = lessThanEqual(e45, econt);
bvec4 edr30 = _and_(lessThanEqual(coef * e30, e60), r30);
bvec4 edr60 = _and_(lessThanEqual(coef * e60, e30), r60);
vec4 final45 = vec4(_and_(_and_(not(edr30), not(edr60)), edr45));
vec4 final30 = vec4(_and_(_and_(edr45, not(edr60)), edr30));
vec4 final60 = vec4(_and_(_and_(edr45, not(edr30)), edr60));
vec4 final36 = vec4(_and_(_and_(edr60, edr30), edr45));
vec4 finalrn = vec4(_and_(not(edr45), edrrn));
vec4 px = step(lum_df(p12, p17), lum_df(p12, p13));
vec4 mac = final36 * max(ma30, ma60) + final30 * ma30 + final60 * ma60 + final45 * ma45 + finalrn * marn;
vec3 res1 = P12;
res1 = mix(res1, mix(P13, P17, px.x), mac.x);
res1 = mix(res1, mix(P7, P13, px.y), mac.y);
res1 = mix(res1, mix(P11, P7, px.z), mac.z);
res1 = mix(res1, mix(P17, P11, px.w), mac.w);
vec3 res2 = P12;
res2 = mix(res2, mix(P17, P11, px.w), mac.w);
res2 = mix(res2, mix(P11, P7, px.z), mac.z);
res2 = mix(res2, mix(P7, P13, px.y), mac.y);
res2 = mix(res2, mix(P13, P17, px.x), mac.x);
gl_FragColor = vec4(mix(res1, res2, step(c_df(P12, res1), c_df(P12, res2))), 1.0);
} 
`});
const sabrScene=new THREE.Scene(),sabrCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),sabrQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),sabrMat);sabrQuad.frustumCulled=false;sabrScene.add(sabrQuad);

/* pixel size the scene is drawn at before SABR scales it up (1 = off) */
const sabrK=6;
function sizeSabr(){const s=new THREE.Vector2();renderer.getDrawingBufferSize(s);const w=Math.max(1,Math.round(s.x/sabrK)),h=Math.max(1,Math.round(s.y/sabrK));sabrRT.setSize(w,h);sabrMat.uniforms.uSize.value.set(w,h);}
function resize(){const w=cv.clientWidth,h=cv.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);const s=new THREE.Vector2();renderer.getDrawingBufferSize(s);
rtA.setSize(s.x,s.y);rtB.setSize(s.x,s.y);waterMat.uniforms.uRes.value.copy(s);sizeSabr();fitCamera();}
function buildMask(){const rt=new THREE.WebGLRenderTarget(SW,SH,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
const oc=new THREE.OrthographicCamera(-W/2,W/2,SZ/2,-SZ/2,0.01,10);oc.position.set(0,5,Z0+SZ/2);oc.up.set(0,0,-1);oc.lookAt(0,0,Z0+SZ/2);
rockMat.uniforms.uMode.value=3;water.visible=false;rings.visible=false;weedMeshes.forEach(m=>m.visible=false);leafMeshes.forEach(m=>m.visible=false);
renderer.setRenderTarget(rt);renderer.setClearColor(0x000000,1);renderer.clear();renderer.render(scene,oc);
const buf=new Uint8Array(SW*SH*4);renderer.readRenderTargetPixels(rt,0,0,SW,SH,buf);renderer.setRenderTarget(null);rt.dispose();
const hm=new Float32Array(N);for(let r=0;r<SH;r++)for(let x=0;x<SW;x++){const o=(r*SW+x)*4;hm[(SH-1-r)*SW+x]=yMin+(buf[o]+buf[o+1]/255)/255*(yMax-yMin);}
return hm;}
/* Water depth sets the wave speed: shallow water over submerged stones slows ripples (c ~ sqrt(depth)),
   so waves bend and bunch over the bed. C2 is the per-cell squared speed, capped at 0.5 for stability. */
const DREF=0.12,WEED_R=3.2,DIST=new Float32Array(N);
function applyLevel(){Lw=yMin+(yMax-yMin)*LEVEL/100;rockMat.uniforms.uLw.value=Lw;water.position.y=Lw;
for(let i=0;i<N;i++){mask[i]=HM[i]>Lw?1:0;if(mask[i]){a[i]=0;b[i]=0;C2[i]=0;}else{const d=Lw-HM[i];C2[i]=0.5*Math.min(1,Math.max(0.18,Math.sqrt(Math.max(d,0)/DREF)));}}
/* Keep duckweed a frond's width away from emerged stones so leaves never tuck under them */
const dist=DIST;for(let i=0;i<N;i++)dist[i]=mask[i]?0:1e9;
const D1=1,D2=1.414;
for(let y=0;y<SH;y++)for(let x=0;x<SW;x++){const i=y*SW+x;let v=dist[i];
if(x>0)v=Math.min(v,dist[i-1]+D1);if(y>0){v=Math.min(v,dist[i-SW]+D1);if(x>0)v=Math.min(v,dist[i-SW-1]+D2);if(x<SW-1)v=Math.min(v,dist[i-SW+1]+D2);}dist[i]=v;}
for(let y=SH-1;y>=0;y--)for(let x=SW-1;x>=0;x--){const i=y*SW+x;let v=dist[i];
if(x<SW-1)v=Math.min(v,dist[i+1]+D1);if(y<SH-1){v=Math.min(v,dist[i+SW]+D1);if(x<SW-1)v=Math.min(v,dist[i+SW+1]+D2);if(x>0)v=Math.min(v,dist[i+SW-1]+D2);}dist[i]=v;}
for(let i=0;i<N;i++)weedBlock[i]=dist[i]<WEED_R?1:0;}
function blocked(x,y){const xi=x|0,yi=y|0;if(xi<1||yi<1||xi>=SW-1||yi>=SH-1)return true;return mask[yi*SW+xi]===1;}
function updateRings(now){splashes=splashes.filter(s=>now-s.t<560);let n=0;const col=new THREE.Color();
for(const s of splashes){if(n>=96)break;const t=(now-s.t)/560,r=(0.6+t*s.r)*CELL,al=(1-t)*(1-t)*0.5;
dummy.position.set(simX(s.x),Lw+0.004,simZ(s.y));dummy.rotation.set(0,0,0);dummy.scale.set(r,1,r);dummy.updateMatrix();rings.setMatrixAt(n,dummy.matrix);col.setRGB(al*0.9,al,al*0.95);rings.setColorAt(n,col);n++;}
rings.count=n;rings.instanceMatrix.needsUpdate=true;rings.instanceColor.needsUpdate=true;}
function drop(cx,cy,rad,st){cx|=0;cy|=0;const R=Math.ceil(rad);
for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const x=cx+dx,y=cy+dy;if(x<1||y<1||x>=SW-1||y>=SH-1)continue;const i=y*SW+x;if(mask[i])continue;
const d=Math.hypot(dx,dy);if(d<rad)a[i]+=st*Math.cos(d/rad*Math.PI/2);}}
function rainDrop(now){const x=2+Math.random()*(SW-4),y=2+Math.random()*(SH-4);if(blocked(x,y))return;drop(x,y,2.4+Math.random()*3,2.5+Math.random()*3);splashes.push({x,y,t:now,r:3+Math.random()*2.5});}
function step(){for(let y=1;y<SH-1;y++){let i=y*SW+1;for(let x=1;x<SW-1;x++,i++){if(mask[i]){b[i]=0;continue;}const ai=a[i];b[i]=(2*ai-b[i]+C2[i]*(a[i-1]+a[i+1]+a[i-SW]+a[i+SW]-4*ai))*0.985;}}const t=a;a=b;b=t;}
function frame(now){if(!running){last=now;return;}
const dtS=Math.min(0.1,(now-last)/1000);last=now;
rainAcc+=rainRate*dtS;while(rainAcc>=1){rainAcc-=1;rainDrop(now);}
step();step();hTex.image.data=a;hTex.needsUpdate=true;T++;
for(let y=1;y<SH-1;y++)for(let x=1;x<SW-1;x++){const i=y*SW+x;GX[i]=a[i+1]-a[i-1];GY[i]=a[i+SW]-a[i-SW];}
updateWeed();updateLeaves();updateRings(now);
water.visible=false;rings.visible=false;weedMeshes.forEach(m=>m.visible=false);leafMeshes.forEach(m=>m.visible=false);
rockMat.uniforms.uMode.value=1;shadowMeshes.forEach(m=>m.visible=true);renderer.setRenderTarget(rtA);renderer.setClearColor(WATER,1);renderer.clear();renderer.render(scene,camera);shadowMeshes.forEach(m=>m.visible=false);
rockMat.uniforms.uMode.value=2;renderer.setRenderTarget(rtB);renderer.setClearColor(0x000000,0);renderer.clear();renderer.render(scene,camera);
rockMat.uniforms.uMode.value=0;water.visible=true;rings.visible=true;weedMeshes.forEach(m=>m.visible=true);leafMeshes.forEach(m=>m.visible=true);
if(sabrK>1){const fr=waterMat.uniforms.uRes.value,full=fr.clone();fr.set(sabrRT.width,sabrRT.height);
renderer.setRenderTarget(sabrRT);renderer.setClearColor(WATER,1);renderer.clear();renderer.render(scene,camera);fr.copy(full);
renderer.setRenderTarget(null);renderer.render(sabrScene,sabrCam);}
else{renderer.setRenderTarget(null);renderer.setClearColor(WATER,1);renderer.clear();renderer.render(scene,camera);}
requestAnimationFrame(frame);}
const ray=new THREE.Raycaster(),wp=new THREE.Vector3(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
function toSim(e){const r=cv.getBoundingClientRect();ray.setFromCamera({x:(e.clientX-r.left)/r.width*2-1,y:-((e.clientY-r.top)/r.height*2-1)},camera);
plane.constant=-Lw;if(!ray.ray.intersectPlane(plane,wp))return null;return[(wp.x/W+0.5)*SW,((wp.z-Z0)/SZ)*SH];}
const host=cv.parentElement;
host.addEventListener('pointermove',e=>{if(!ready)return;const p=toSim(e);if(p)drop(p[0],p[1],3,1.1);});
/* hovering or focusing a header link drops a stone in the water right where the word sits on screen */
host.querySelectorAll('nav a').forEach(el=>{const plop=()=>{if(!ready)return;const r=el.getBoundingClientRect(),p=toSim({clientX:r.left+r.width/2,clientY:r.top+r.height/2});
if(!p||blocked(p[0],p[1]))return;drop(p[0],p[1],6,7);splashes.push({x:p[0],y:p[1],t:performance.now(),r:6});};
el.addEventListener('mouseenter',plop);el.addEventListener('focus',plop);});
host.addEventListener('pointerdown',e=>{if(!ready||e.target.closest('a,button'))return;const p=toSim(e);if(!p||blocked(p[0],p[1]))return;drop(p[0],p[1],7,8);splashes.push({x:p[0],y:p[1],t:performance.now(),r:7});});
new ResizeObserver(resize).observe(cv);
/* The header stays pinned while the page body slides up over it, so it never leaves the viewport;
   pause once the body's top edge has covered it */
const bodyEl=document.getElementById('main-content');
const setVis=vis=>{if(vis&&!running&&ready){running=true;last=performance.now();requestAnimationFrame(frame);}running=vis;};
const checkVis=()=>setVis(document.documentElement.classList.contains('sideways')||!bodyEl||bodyEl.getBoundingClientRect().top>0); /* sideways layout: a strip of pond always shows */
addEventListener('scroll',checkVis,{passive:true});addEventListener('resize',checkVis);
const base=cv.dataset.assets||'';
Promise.all([fetch(base+'js/stones.txt').then(r=>{if(!r.ok)throw 0;return r.text();}),new Promise((res,rej)=>new THREE.TextureLoader().load(base+'images/stones.jpg',res,undefined,rej))]).then(([txt,tex])=>{
const bin=atob(txt.trim()),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);const buf=u8.buffer;
const hd=new Uint32Array(buf,0,2),nv=hd[0],ni=hd[1],rg=new Float32Array(buf,8,6),qp=new Uint16Array(buf,32,nv*3),qu=new Uint16Array(buf,32+nv*6,nv*2);
const io=32+nv*10,idx=new Uint32Array(buf.slice(io,io+ni*4)),pos=new Float32Array(nv*3),uv=new Float32Array(nv*2);
for(let i=0;i<nv*3;i++){const k=i%3;pos[i]=rg[k]+qp[i]/65535*(rg[k+3]-rg[k]);}for(let i=0;i<nv*2;i++)uv[i]=qu[i]/65535;
const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setIndex(new THREE.BufferAttribute(idx,1));g.computeVertexNormals();g.computeBoundingBox();
yMin=g.boundingBox.min.y;yMax=g.boundingBox.max.y;
tex.anisotropy=renderer.capabilities.getMaxAnisotropy();rockMat.uniforms.uMap.value=tex;rockMat.uniforms.uYmin.value=yMin;rockMat.uniforms.uYmax.value=yMax;
scene.add(new THREE.Mesh(g,rockMat));resize();HM=buildMask();applyLevel();genWeed(WEED);genLeaves(LEAVES);
ready=true;cv.classList.add('ready');requestAnimationFrame(frame);
}).catch(()=>{});
})();
