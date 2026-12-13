/* Exact tangent-tangent-radius fillets where the profile photo's ring meets the header edge.
   See the "Fillets" comment in css/style.css for the geometry. */
(function(){
const el=document.querySelector('.header-photo');if(!el)return;
function fit(){const R=el.offsetWidth/2,f=parseFloat(getComputedStyle(el).getPropertyValue('--fillet'))||18;
const xc=Math.sqrt((R+f)*(R+f)-f*f),k=R/(R+f);
el.style.setProperty('--xc',xc+'px');el.style.setProperty('--xt',xc*k+'px');el.style.setProperty('--yt',f*k+'px');
/* the body's top edge is drawn snapped to a whole device pixel, but the fillet circles aren't: nudge them
   by the same amount so their curve lands exactly on the edge instead of a fraction of a pixel off it */
const main=document.getElementById('main-content');if(main){const d=devicePixelRatio||1,t=main.getBoundingClientRect().top+scrollY;
el.style.setProperty('--snap',(Math.round(t*d)/d-t)+'px');}}
fit();if('ResizeObserver' in window)new ResizeObserver(fit).observe(el);addEventListener('resize',fit);addEventListener('load',fit);
})();
