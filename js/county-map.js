/* Work page map. Two jobs:
   1. Scroll story: as each step in .story-steps reaches the middle of the screen, the map glides
      (by animating the SVG viewBox) to that step's counties and highlights them.
   2. Exploring: hover or tap a county for its name; keyboard users focus the map (one tab stop)
      and move between counties with the arrow keys. */
(()=>{
const wrap=document.querySelector('.map-wrap');if(!wrap)return;
const svg=wrap.querySelector('svg'),tip=wrap.querySelector('.map-tip');
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const cs=[...svg.querySelectorAll('.county')].map(el=>({el,x:+el.dataset.cx,y:+el.dataset.cy,name:el.dataset.name,stops:(el.dataset.stops||'').split(' ')}));
/* a county is live (hover, tap, tab stop) when it's shaded in the current state */
const live=c=>c.el.classList.contains('hl')||c.el.classList.contains('part');
const full=svg.viewBox.baseVal,FULL=[full.x,full.y,full.width,full.height];
let vb=FULL.slice(),anim=0,cur=null; /* cur: the county whose label is showing */

/* ---- viewBox tweening ---- */
/* flags keep the same on-screen size at any zoom: scale each by the current zoom level */
const pins=[...svg.querySelectorAll('.pin')],outline=svg.querySelector('.county-outline');
function setVB(v){vb=v;svg.setAttribute('viewBox',v.map(n=>n.toFixed(1)).join(' '));
  const k=2.2*v[2]/FULL[2];for(const p of pins)p.setAttribute('transform',`translate(${p.dataset.x} ${p.dataset.y}) scale(${k.toFixed(4)})`);}
/* Changing stops is a state change, not a pan: the map fades out, jumps to the new framing and fades back in */
function goTo(target,apply){
  cancelAnimationFrame(anim);clearTimeout(goTo.t);
  const swap=()=>{setVB(typeof target==='function'?target():target);if(apply)apply();};
  if(reduce||!activeShown){swap();activeShown=true;return;}
  svg.classList.add('swap');
  goTo.t=setTimeout(()=>{swap();requestAnimationFrame(()=>svg.classList.remove('swap'));},220);
}
let activeShown=false;
/* frame a set of counties with padding, never zooming in tighter than MIN map units, and match the map's aspect */
function frameFor(stop){
  if(stop==='all'||stop==='intro'){
    /* the whole two-state map fits inside the clear middle of the map, inset past the 56px edge fade, so none of it blurs */
    const r=svg.getBoundingClientRect(),E=60,aw=Math.max(1,r.width-2*E),ah=Math.max(1,r.height-2*E);
    if(!r.width)return FULL.slice();
    const k=Math.max(FULL[2]/aw,FULL[3]/ah),w=r.width*k,h=r.height*k;
    return[FULL[0]+FULL[2]/2-w/2,FULL[1]+FULL[3]/2-h/2,w,h];
  }
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  /* a stop with several flags frames the flags (Twin Tiers: Jasper, Woodhull, Wellsboro); otherwise its counties */
  const ps=pins.filter(p=>p.dataset.stop.split(' ').includes(stop));
  if(ps.length>1){for(const p of ps){const x=+p.dataset.x,y=+p.dataset.y;x0=Math.min(x0,x);y0=Math.min(y0,y-22);x1=Math.max(x1,x);y1=Math.max(y1,y);}}
  else{const els=cs.filter(c=>c.stops.includes(stop)||c.stops.includes(stop+'-part')).map(c=>c.el);if(!els.length)return FULL.slice();
  for(const el of els){const b=el.getBBox();x0=Math.min(x0,b.x);y0=Math.min(y0,b.y);x1=Math.max(x1,b.x+b.width);y1=Math.max(y1,b.y+b.height);}}
  const MIN=260,pad=.35;let w=Math.max(MIN,(x1-x0)*(1+pad*2)),h=Math.max(MIN*FULL[3]/FULL[2],(y1-y0)*(1+pad*2));
  const r=svg.getBoundingClientRect(),aspect=r.width/r.height||FULL[2]/FULL[3];
  if(w/h<aspect)w=h*aspect;else h=w/aspect;
  return[(x0+x1)/2-w/2,(y0+y1)/2-h/2,w,h];
}
let activeStop=null;const mapBox=wrap.closest('.story-map')||wrap;
function activate(stop){
  if(stop===activeStop)return;activeStop=stop;
  /* on wide screens the opening map spans the whole story (nothing is in the text column yet),
     centred on the page; it moves into its column when the first place comes in. The width change
     happens while the map is faded out, and the framing is worked out after it. */
  const wide=false;
  const frame=()=>{mapBox.classList.toggle('wide',wide);return frameFor(stop);};
  /* highlights change while the map is faded out, together with the new framing */
  goTo(frame,()=>{
    svg.classList.toggle('focused',stop!=='intro');
    svg.dataset.stop=stop;
    /* on the last stop every story county lights up together */
    const all=stop==='all',main=c=>c.stops.some(t=>t&&!t.endsWith('-part')),side=c=>c.stops.some(t=>t.endsWith('-part'));
    for(const c of cs)c.el.classList.toggle('hl',all?main(c):c.stops.includes(stop));
    /* secondary shade: counties tagged "<stop>-part" (the Twin Tiers band) */
    /* the opening map shows the whole Twin Tiers band (Tioga included) in the warm gray */
    const tiers=c=>c.stops.includes('tiers')||c.stops.includes('tiers-part');
    for(const c of cs)c.el.classList.toggle('part',stop==='intro'?tiers(c):all?(!main(c)&&side(c)):c.stops.includes(stop+'-part'));
    for(const p of pins)p.classList.toggle('show',stop==='all'||p.dataset.stop.split(' ').includes(stop));
    if(cur&&!live(cur))show(null);
    /* rust counties draw above their neighbours; the state line stays on top of all counties,
       and only the hover/focus outline (drawn after it) sits above the state line */
    const base=svg.querySelector('.counties');for(const c of cs)if(c.el.classList.contains('hl'))base.appendChild(c.el);
    /* a ring pulses once around each newly shown dot */
    for(const p of pins){p.classList.remove('pulse');if(p.classList.contains('show')&&!reduce){void p.getBBox();p.classList.add('pulse');}}
  });
}
/* ---- Slideshow ----
   The story is a fixed window that starts on the overview map. Play steps through the five places
   on a timer (longer text stays up longer); Previous, Next and the left/right arrow keys move one
   place at a time and pause playback. Follows the WAI-ARIA carousel pattern: the slide region is
   announced politely when moved by hand, and kept quiet while it plays on its own. */
const phone=matchMedia('(max-width: 760px)');
const show_=document.querySelector('.story.slideshow');
const slides=[...document.querySelectorAll('.story-steps .step')];
if(show_&&slides.length){
  const region=show_.querySelector('.story-steps'),prevB=show_.querySelector('.story-prev'),nextB=show_.querySelector('.story-next'),
        playB=show_.querySelector('.story-play'),playL=show_.querySelector('.story-play-label'),count=show_.querySelector('.story-count'),
        bar=show_.querySelector('.story-progress span');
  const last=slides.length-1;let i=0,playing=false,timer=0;
  /* reading time: at least 6 seconds, about 60ms per character of text */
  const dwell=n=>Math.max(6000,slides[n].textContent.replace(/\s+/g,' ').trim().length*60);
  function render(){
    slides.forEach((s,n)=>s.classList.toggle('current',n===i));
    prevB.setAttribute('aria-disabled',i===0);
    nextB.setAttribute('aria-disabled',i===last);
    count.textContent=i===0?'':i+' of '+last;
    activate(slides[i].dataset.stop);
  }
  function setPlaying(p){
    playing=p;clearTimeout(timer);
    show_.classList.toggle('playing',p);
    region.setAttribute('aria-live',p?'off':'polite');
    playB.setAttribute('aria-label',p?'Pause':(i===last?'Play again':'Play'));
    playL.textContent=p?'Pause':(i===last?'Replay':'Play');
    bar.style.animation='none';
    if(p){void bar.offsetWidth;bar.style.animation=`story-progress ${dwell(i)}ms linear forwards`;
      timer=setTimeout(()=>{if(i<last){i++;render();setPlaying(true);}else setPlaying(false);},dwell(i));}
  }
  function go(n){if(n<0||n>last)return;i=n;render();setPlaying(false);}
  playB.addEventListener('click',()=>{
    if(playing){setPlaying(false);return;}
    if(i===0||i===last){i=1;render();}
    setPlaying(true);
  });
  prevB.addEventListener('click',()=>go(i-1));
  nextB.addEventListener('click',()=>go(i+1));
  /* left/right arrows anywhere in the slideshow, except on the map, where they move between counties */
  show_.addEventListener('keydown',e=>{
    if(e.target.closest('svg')||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==='ArrowRight'){e.preventDefault();go(i+1);}
    else if(e.key==='ArrowLeft'){e.preventDefault();go(i-1);}
  });
  /* stop the clock while the tab is hidden */
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)setPlaying(false);});
  addEventListener('resize',()=>{activeStop=null;activate(slides[i].dataset.stop);});
  render();setPlaying(false);
}

/* ---- county labels ---- */
function place(px,py){const r=wrap.getBoundingClientRect();tip.style.left=Math.min(Math.max(px-r.left,70),r.width-70)+'px';tip.style.top=(py-r.top)+'px';}
function centerOf(c){const m=svg.getScreenCTM();const p=svg.createSVGPoint();p.x=c.x;p.y=c.y;const q=p.matrixTransform(m);return[q.x,q.y];}
function show(c,px,py,announce){
  if(cur&&cur!==c)cur.el.classList.remove('on');cur=c;
  if(!c){tip.hidden=true;outline.classList.remove('show');return;}
  c.el.classList.add('on');outline.setAttribute('d',c.el.getAttribute('d'));outline.classList.add('show');
  tip.textContent=c.name;tip.hidden=false;
  if(px==null)[px,py]=centerOf(c);
  place(px,py);
}
/* only the counties shaded in the current state respond to hover, tap and arrow keys
   (on the opening map that's the Twin Tiers band) */
const find=t=>cs.find(c=>c.el===t&&live(c));
svg.addEventListener('pointermove',e=>{const c=find(e.target);if(c)show(c,e.clientX,e.clientY);else if(e.pointerType==='mouse')show(null);});
svg.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&!svg.contains(document.activeElement))show(null);});
svg.addEventListener('click',e=>{const c=find(e.target);if(c)show(c,e.clientX,e.clientY);});
addEventListener('scroll',()=>{if(cur&&!svg.contains(document.activeElement))show(null);},{passive:true});
/* keyboard: each shaded county is a tab stop; focusing one shows its label */
svg.addEventListener('focusin',e=>{const c=find(e.target);if(c)show(c);});
svg.addEventListener('focusout',e=>{if(!svg.contains(e.relatedTarget))show(null);});
const DIR={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
svg.addEventListener('keydown',e=>{
  if(e.key==='Escape'){show(null);return;}
  const d=DIR[e.key];if(!d||!cur)return;e.preventDefault();
  let best=null,bs=1e9;
  for(const c of cs){if(c===cur||!live(c))continue;const dx=c.x-cur.x,dy=c.y-cur.y,along=dx*d[0]+dy*d[1];if(along<=1)continue;
    const off=Math.abs(dx*d[1]-dy*d[0]),sc=along+off*2.2;if(sc<bs){bs=sc;best=c;}}
  if(best)best.el.focus();
});
})();
