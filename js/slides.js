/* The home page as four full-window panels (css/style.css, html.panels): the photo and intro, Projects,
   Contact and About. The page holds still while you scroll and the panels move instead: Projects rises
   over the intro, Contact rises over Projects, and About rises over Contact (a panel's direction is its
   data-enter: "up", the default, or "left"). A panel taller than the window scrolls up through its
   extra height before the next one comes in; a panel marked data-scroll="content" (the intro) keeps its
   nav and backdrop (the dunes) in place and moves only its content, which rides up over the nav attached
   to the top of the next panel as that one comes in.

   How: #main-content is pinned to the window (sticky, one window tall, clipping what's outside it) and a
   spacer after it gives the page its scroll length. Each panel's part of that length is its entrance
   (one window height) plus its extra height; scrollY is mapped onto those parts and each panel is moved
   with a transform. The header (nav) moves into the first panel, so the panels that follow cover it.

   Follow, then settle: the panels move with the scroll (wheel, trackpad, keys, scroll bar), and when the
   scrolling stops part way through a panel's entrance the page glides to the nearer resting place, that
   panel fully in or the one before it, so it never rests with a panel half in. Inside a panel taller than
   the window, scrolling through its extra height stays free.

   Links to a section (#projects, #contact, #about) scroll to the point where that panel has fully come in,
   and keyboard focus inside a panel brings that panel in. Panels are for larger screens only: on phones,
   and for people who ask for reduced motion, the page scrolls normally, with each section pinned as a
   sticky sheet that the next one slides up over. */
(function () {
    const root = document.documentElement, main = document.getElementById('main-content');
    if (!main) return;
    const sheets = [...main.querySelectorAll(':scope > .slide')];
    if (!sheets.length) return;
    const header = document.querySelector('.scene-header');
    const headerParent = header && header.parentNode, headerNext = header && header.nextSibling;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width: 761px)');
    let on = false, spacer = null, plan = [], raf = 0;
    let shown = 0;                       /* the scroll position the panels are drawn at */

    /* reduced motion: sticky sheets pinned by their bottom edge, so a tall one scrolls through first */
    function sticky() {
        const vh = innerHeight;
        for (const el of sheets) el.style.top = Math.min(0, vh - el.offsetHeight) + 'px';
    }

    /* centre a panel's content in the window: --pad is half of what's left once the content and the
       panel's own padding are taken out (0 when the content fills the window or more) */
    function centre(el) {
        el.style.setProperty('--pad', '0px');
        const k = el.children;
        if (!k.length) return;
        const cs = getComputedStyle(el), f = k[0], l = k[k.length - 1];
        const top = f.offsetTop - parseFloat(getComputedStyle(f).marginTop);
        const bottom = l.offsetTop + l.offsetHeight + parseFloat(getComputedStyle(l).marginBottom);
        const free = innerHeight - (bottom - top) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        el.style.setProperty('--pad', Math.max(0, free / 2) + 'px');
    }

    function build() {
        const vh = innerHeight;
        root.style.setProperty('--vh', vh + 'px');
        sheets.slice(1).forEach(centre);
        let s = 0;
        plan = sheets.map((el, i) => {
            const h = el.offsetHeight > vh + 2 ? el.offsetHeight : vh, enter = i === 0 ? 0 : vh;   /* a pixel or two over is rounding, not extra height */
            const p = { el, start: s, inEnd: s + enter, end: s + enter + (h - vh), dir: el.dataset.enter || 'up',
                        inner: el.dataset.scroll === 'content' ? [...el.children].filter(k => !k.matches('.scene-header, .dunes')) : null };
            s = p.end;
            return p;
        });
        spacer.style.height = s + 'px';
    }

    function render() {
        raf = 0;
        const y = shown, vw = innerWidth, vh = innerHeight;
        plan.forEach((p, i) => {
            let x = 0, t = 0, extra = 0;
            if (y < p.inEnd) {
                const left = 1 - Math.max(0, y - p.start) / (p.inEnd - p.start);   /* share still to come in */
                if (p.dir === 'left') x = vw * left; else t = vh * left;
            } else {
                extra = -Math.min(y - p.inEnd, p.end - p.inEnd);                   /* scrolling through its extra height */
            }
            if (p.inner) {
                /* only the content moves, and it stays attached to the top of the next panel: through this
                   panel's extra height and then all through the next one's entrance it scrolls up as one with
                   it, over the nav, while the nav and the backdrop stay put until the next panel covers them */
                const nx = plan[i + 1], lim = nx ? nx.inEnd : p.end;
                const off = -Math.max(0, Math.min(y, lim) - p.inEnd);
                p.el.style.transform = `translate3d(${x.toFixed(1)}px, ${t.toFixed(1)}px, 0)`;
                for (const k of p.inner) k.style.transform = off ? `translate3d(0, ${off.toFixed(1)}px, 0)` : '';
            } else {
                p.el.style.transform = `translate3d(${x.toFixed(1)}px, ${(t + extra).toFixed(1)}px, 0)`;
            }
        });
    }
    const queue = () => { if (!raf) raf = requestAnimationFrame(render); };

    /* ---- follow, then settle ---- */
    const atPanel = y => { for (let i = plan.length - 1; i >= 0; i--) if (y > plan[i].start || i === 0) return i; return 0; };
    const lastY = () => plan[plan.length - 1].end;
    /* the nearer resting place to y: inside a panel's entrance, that panel fully in or the one before it,
       whichever is closer; inside a panel's extra height, y itself */
    function nearest(y) {
        y = Math.max(0, Math.min(y, lastY()));
        const p = plan[atPanel(y)];
        if (y >= p.inEnd) return y;
        return y - p.start >= (p.inEnd - p.start) / 2 ? p.inEnd : p.start;
    }
    /* the glide: a quick ease-out driven here (the browser's own smooth scroll is slower); any new scroll,
       key or press stops it */
    const SETTLE_MS = 150, SETTLE_DELAY = 10;
    let tw = 0;
    function glideTo(y, ms = SETTLE_MS) {
        cancelAnimationFrame(tw); tw = 0;
        const from = scrollY, d = y - from, t0 = performance.now();
        if (Math.abs(d) < 1) return;
        const step = now => {
            const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
            scrollTo({ top: from + d * e, left: 0, behavior: 'instant' });
            tw = k < 1 ? requestAnimationFrame(step) : 0;
        };
        tw = requestAnimationFrame(step);
    }
    const stopGlide = () => { cancelAnimationFrame(tw); tw = 0; };
    function settle() {
        if (!on || tw) return;
        const y = scrollY, to = nearest(y);
        if (Math.abs(to - y) > 1) glideTo(to);
    }
    const hasScrollEnd = 'onscrollend' in window;
    let settleT = 0;
    /* settle only once the scrolling has really stopped: a short pause after the browser's scrollend (rapid
       wheel ticks or a trackpad can report an end between events), or after the last scroll if there's no
       scrollend */
    function onScroll() {
        if (!on) return;
        shown = scrollY; queue();
        clearTimeout(settleT);
        if (!hasScrollEnd) settleT = setTimeout(settle, 80);
    }
    const settleSoon = () => { clearTimeout(settleT); settleT = setTimeout(settle, SETTLE_DELAY); };

    /* the scroll position that shows an element: its panel fully in, then far enough through the panel's
       extra height to bring the element near the top */
    function scrollFor(target) {
        const p = plan.find(q => q.el.contains(target));
        if (!p) return null;
        const into = target.getBoundingClientRect().top - p.el.getBoundingClientRect().top;
        return p.inEnd + Math.max(0, Math.min(into - 24, p.end - p.inEnd));
    }

    function onClick(e) {
        const a = e.target.closest('a[href^="#"]');
        if (!a || !on) return;
        const id = a.getAttribute('href').slice(1);
        const target = id && document.getElementById(id);
        if (!target || !main.contains(target) || target === main) return;
        const y = scrollFor(target);
        if (y === null) return;
        e.preventDefault();
        glideTo(y, 300);                 /* a section link can cross several panels: a little longer */
        history.replaceState(null, '', '#' + id);
    }

    function onFocus(e) {
        if (!on) return;
        const p = plan.find(q => q.el.contains(e.target));
        if (!p) return;
        const r = e.target.getBoundingClientRect();
        if (r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.left + 1, r.top + 1) && p.el.contains(document.elementFromPoint(r.left + 1, r.top + 1))) return;
        const y = scrollFor(e.target);
        if (y !== null) scrollTo({ top: y, left: 0, behavior: 'instant' });
    }

    function enable() {
        on = true;
        root.classList.add('panels');
        if (header) sheets[0].prepend(header);
        sheets.forEach(el => { el.style.top = ''; });
        spacer = document.createElement('div');
        spacer.className = 'panel-spacer';
        spacer.setAttribute('aria-hidden', 'true');
        main.after(spacer);
        build();
        let y0 = nearest(scrollY);
        if (location.hash) {
            const t = document.getElementById(location.hash.slice(1));
            const y = t && scrollFor(t);
            if (y !== null && y !== undefined) y0 = y;
        }
        shown = y0; scrollTo({ top: y0, left: 0, behavior: 'instant' }); render();
    }
    function disable() {
        on = false;
        root.classList.remove('panels');
        if (header) headerParent.insertBefore(header, headerNext);
        if (spacer) { spacer.remove(); spacer = null; }
        sheets.forEach(el => { el.style.transform = ''; el.style.removeProperty('--pad'); for (const k of el.children) k.style.transform = ''; });
        sticky();
    }
    function mode() { if (reduce.matches || !wide.matches) { if (on) disable(); else sticky(); } else if (!on) enable(); }

    mode();
    reduce.addEventListener('change', mode);
    wide.addEventListener('change', mode);
    addEventListener('scroll', onScroll, { passive: true });
    if (hasScrollEnd) addEventListener('scrollend', settleSoon);
    addEventListener('wheel', () => { clearTimeout(settleT); stopGlide(); }, { passive: true });
    for (const ev of ['keydown', 'pointerdown', 'touchstart']) addEventListener(ev, stopGlide, { passive: true });
    const relayout = () => { if (!on) { sticky(); return; } build(); shown = scrollY; render(); };
    addEventListener('resize', relayout);
    addEventListener('load', relayout);
    if ('ResizeObserver' in window) {
        const ro = new ResizeObserver(relayout);
        sheets.forEach(el => ro.observe(el));
    }
    document.addEventListener('click', onClick);
    document.addEventListener('focusin', onFocus);
})();
