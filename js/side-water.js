/* Phone header: the pond seen from the side. Solid tan water whose surface sits just above the
   profile photo's ring, with rain.
   Same ripple physics as the pond header (js/pond-header.js), run along the surface line instead of
   across the pond: wave speed C2 = 0.5, damping 0.985 per step, two steps per frame, raindrops of
   radius 2.4-5.4 cells and strength 2.5-5.5 with a cosine profile, and the pond's rain density
   (16 drops a second across a 1280px-wide pond). Cells are 3.2px, the pond's cell size on desktop. */
(function(){
const header=document.querySelector('.scene-header'),photo=document.querySelector('.header-photo');
if(!header||!photo)return;
const cv=document.createElement('canvas');cv.className='side-water';cv.setAttribute('aria-hidden','true');
header.insertBefore(cv,header.firstChild);
const ctx=cv.getContext('2d');
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const SKY='#3f3d37',WATER='#d6c7b4',SURFACE='#e9e0d2',RAIN='rgba(239,237,233,.55)',SPRAY='rgba(214,199,180,.9)';
const CELL=3.2,PX=0.7; /* screen pixels of surface movement per unit of wave height (ripples along a line do not spread out and weaken the way they do across a pond, so this is kept small) */
let W=0,H=0,dpr=1,N=0,a,b,line=0,rainRate=0,rainAcc=0,last=performance.now(),running=true;
let drops=[],spray=[];


function size(){
  const r=header.getBoundingClientRect();dpr=Math.min(devicePixelRatio||1,2);
  W=r.width;H=r.height;cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);
  /* waterline: just above the top of the photo's ring (the header starts at the top of the page) */
  line=Math.max(40,photo.getBoundingClientRect().top+scrollY-12);
  const n=Math.ceil(W/CELL)+2;
  if(n!==N){N=n;a=new Float32Array(N);b=new Float32Array(N);}
  rainRate=reduce?0:16*W/1280;
}
function step(){
  for(let i=1;i<N-1;i++){const ai=a[i];b[i]=(2*ai-b[i]+0.5*(a[i-1]+a[i+1]-2*ai))*0.985;}
  const t=a;a=b;b=t;
}
function drop(cx,rad,st){
  const R=Math.ceil(rad);
  for(let dx=-R;dx<=R;dx++){const i=cx+dx;if(i<1||i>=N-1)continue;const d=Math.abs(dx);if(d<rad)a[i]+=st*Math.cos(d/rad*Math.PI/2);}
}
/* surface height in screen pixels at x (positive is down) */
function surf(x){const f=x/CELL,i=Math.max(0,Math.min(N-2,f|0)),t=f-i;return line+(a[i]*(1-t)+a[i+1]*t)*PX;}

function frame(now){
  if(!running){last=now;return;}
  const dt=Math.min(.1,(now-last)/1000);last=now;
  /* rain: drops fall from above the header and push the surface down where they land */
  rainAcc+=rainRate*dt;
  while(rainAcc>=1){rainAcc-=1;drops.push({x:Math.random()*W,y:-20-Math.random()*40,v:700+Math.random()*250});}
  for(const d of drops){d.y+=d.v*dt;const s=surf(d.x);
    if(d.y>=s){d.dead=true;drop(Math.round(d.x/CELL),2.4+Math.random()*3,2.5+Math.random()*3);
      for(let k=0;k<2;k++)spray.push({x:d.x,y:s,vx:(Math.random()-.5)*60,vy:-60-Math.random()*70,t:0});}}
  drops=drops.filter(d=>!d.dead);
  for(const p of spray){p.t+=dt;p.vy+=600*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.y>surf(p.x)&&p.vy>0)p.dead=true;}
  spray=spray.filter(p=>!p.dead&&p.t<1);
  step();step();
  draw();
  requestAnimationFrame(frame);
}
function draw(){
  ctx.setTransform(dpr,0,0,dpr,0,0);
  /* the sky is painted here rather than as the header's CSS background: iPhone Safari paints the strip
     around the Dynamic Island in the background colour of a header pinned to the top, which left a
     solid grey bar over the page as it scrolled. With no background colour to copy, it stays see-through. */
  ctx.fillStyle=SKY;ctx.fillRect(0,0,W,H);
  /* rain streaks */
  ctx.strokeStyle=RAIN;ctx.lineWidth=1;ctx.beginPath();
  for(const d of drops){ctx.moveTo(d.x,d.y-9);ctx.lineTo(d.x,d.y);}ctx.stroke();
  /* the water: solid tan below the moving surface */
  ctx.beginPath();ctx.moveTo(0,H);ctx.lineTo(0,surf(0));
  for(let i=1;i<N;i++)ctx.lineTo(i*CELL,line+a[i]*PX);
  ctx.lineTo(W,H);ctx.closePath();ctx.fillStyle=WATER;ctx.fill();
  /* a lighter line along the surface */
  ctx.beginPath();for(let i=0;i<N;i++){const y=line+a[i]*PX;i?ctx.lineTo(i*CELL,y):ctx.moveTo(0,y);}
  ctx.strokeStyle=SURFACE;ctx.lineWidth=1.5;ctx.stroke();
  /* spray from each landing drop */
  ctx.fillStyle=SPRAY;for(const p of spray){ctx.beginPath();ctx.arc(p.x,p.y,1.2,0,6.283);ctx.fill();}
}
size();addEventListener('resize',size);addEventListener('load',size);
/* stop drawing while the header is off screen or the tab is hidden */
if('IntersectionObserver' in window)new IntersectionObserver(es=>{const v=es[0].isIntersecting;if(v&&!running){running=true;last=performance.now();requestAnimationFrame(frame);}else if(!v)running=false;}).observe(header);
document.addEventListener('visibilitychange',()=>{if(document.hidden)running=false;else if(!running){running=true;last=performance.now();requestAnimationFrame(frame);}});
requestAnimationFrame(frame);
})();
