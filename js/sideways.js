/* Larger screens: the page moves sideways. The pond fills the screen with the nav headings in a column
   on the left; scrolling down slides the page in from the right, over the pond, until it rests beside a
   strip of pond, and further scrolling carries the panels (intro, Projects, Contact, About) on from right
   to left. The page is a fixed track moved by the ordinary vertical scroll position (track's left edge =
   screen width - scrollY), so the wheel, trackpad, keyboard scrolling and the scrollbar all work as
   usual. Nav links, the skip link and keyboard focus scroll to the right place. Without JavaScript, or on
   phones or short windows, the normal up-and-down layout is used (styles in css/style.css under
   html.sideways). */
(function () {
    const mq = matchMedia('(min-width: 761px) and (min-height: 560px)');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const root = document.documentElement;
    const track = document.getElementById('main-content');
    const header = document.querySelector('.scene-header');
    if (!track || !header) return;
    let on = false, raf = 0;

    const num = (name, d) => parseFloat(getComputedStyle(root).getPropertyValue(name)) || d;
    const strip = () => num('--strip', 300);     /* width of the pond strip the page rests beside */
    const lead = () => num('--lead', 220);       /* room on the track before the page's edge, for the button */
    const ring = () => num('--btn', 250) / 2 + 28; /* the button's radius plus its ring and a little room */
    const FADE = 48;                             /* width of the fade, px */
    /* the page's leading edge sits at (screen width - scrollY); the track starts --lead before it.
       Panels passing to the left fade out at a line that follows the page: while the page slides in, the
       line stays just left of the button (so the button can straddle the page's edge over the pond); past
       the resting spot it slides right with the scroll to the strip's edge, swallowing the button as it
       goes, and stays there, so nothing drifts across the strip. (A mask on the track, moved to match.) */
    const place = () => {
        raf = 0;
        const seam = innerWidth - scrollY, S = strip(), R = ring(), x = seam - lead();
        const line = seam >= S ? seam - R : Math.min(S, S - R + (S - seam));
        track.style.transform = `translateX(${x}px)`;
        track.style.setProperty('--clip', (line - FADE - x) + 'px');
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(place); };
    /* the scroll position that puts x (a position along the track) at the strip's edge */
    const scrollFor = x => innerWidth - strip() - lead() + x;
    const go = (x, smooth) => scrollTo({ top: Math.max(0, scrollFor(x)), behavior: smooth && !still.matches ? 'smooth' : 'auto' });
    /* where along the track an element starts */
    const along = el => { let x = 0; for (let e = el; e && e !== track; e = e.offsetParent) x += e.offsetLeft; return x; };

    function size() {
        if (!on) return;
        /* enough page to scroll the whole track past: its full width, plus a screen */
        /* so the track's far end just reaches the right edge of the screen at the bottom of the scroll */
        document.body.style.height = (track.scrollWidth - lead() + innerHeight) + 'px';
        place();
    }
    function enable() {
        on = true; root.classList.add('sideways');
        size();
        dispatchEvent(new Event('sideways'));
        if (location.hash) { const t = document.querySelector(location.hash); if (t && track.contains(t)) go(along(t), false); }
    }
    function disable() {
        on = false; root.classList.remove('sideways');
        document.body.style.height = ''; track.style.transform = ''; track.style.removeProperty('--clip');
        dispatchEvent(new Event('sideways'));
    }
    function update() { mq.matches ? enable() : disable(); }

    addEventListener('scroll', () => { if (on) queue(); }, { passive: true });
    addEventListener('resize', () => { if (on) size(); });
    if ('ResizeObserver' in window) new ResizeObserver(() => size()).observe(track);
    mq.addEventListener('change', update);

    /* nav and skip links: scroll so the target panel sits at the strip's edge */
    document.addEventListener('click', e => {
        if (!on) return;
        const a = e.target.closest('a[href^="#"]');
        if (!a) return;
        const id = a.getAttribute('href');
        if (id === '#top') return;   /* back to the start: the browser's own jump to the top does it */
        const t = id === '#main-content' ? track : document.querySelector(id);
        if (!t || !track.contains(t)) return;
        e.preventDefault();
        go(t === track ? lead() : along(t.closest('#main-content > *') || t), true);
        history.replaceState(null, '', id);
        (t.matches('a, button, [tabindex]') ? t : (t.setAttribute('tabindex', '-1'), t)).focus({ preventScroll: true });
    });
    /* keyboard focus inside the track: bring it on screen if it's hidden off to either side */
    document.addEventListener('focusin', e => {
        if (!on || !track.contains(e.target)) return;
        const r = e.target.getBoundingClientRect();
        if (r.left < strip() || r.right > innerWidth) go(along(e.target.closest('#main-content > *') || e.target), false);
    });

    update();
    addEventListener('load', size);
})();
