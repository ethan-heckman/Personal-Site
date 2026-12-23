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

   Nothing moves on its own: the panels follow the scroll exactly (wheel, trackpad, keys, scroll bar), with
   the browser's own momentum. Instead of snapping, there's a pause: once Projects and Contact have come
   fully in (and scrolled through any extra height), each holds still for another half window of scrolling
   before the next one starts to rise, so it's easy to stop with a section fully in view.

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
    const PAUSE = 0.5;                   /* a panel's pause, as a share of the window height */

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
            /* the pause: half a window of scrolling with the panel at rest (not after the intro, so the first
               scroll answers at once, nor after the last panel) */
            const hold = i > 0 && i < sheets.length - 1 ? Math.round(vh * PAUSE) : 0;
            const extraEnd = s + enter + (h - vh);
            const p = { el, start: s, inEnd: s + enter, extraEnd, end: extraEnd + hold, dir: el.dataset.enter || 'up',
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
                extra = -Math.min(y - p.inEnd, p.extraEnd - p.inEnd);              /* through its extra height, then still through its pause */
            }
            if (p.inner) {
                /* only the content moves, and it stays attached to the top of the next panel: through this
                   panel's extra height and then all through the next one's entrance it scrolls up as one with
                   it, over the nav, while the nav and the backdrop stay put until the next panel covers them */
                const nx = plan[i + 1];
                const own = Math.max(0, Math.min(y, p.extraEnd) - p.inEnd);                   /* its extra height */
                const ride = nx ? Math.max(0, Math.min(y, nx.inEnd) - nx.start) : 0;          /* the next one's entrance */
                const off = -(own + ride);
                p.el.style.transform = `translate3d(${x.toFixed(1)}px, ${t.toFixed(1)}px, 0)`;
                for (const k of p.inner) k.style.transform = off ? `translate3d(0, ${off.toFixed(1)}px, 0)` : '';
            } else {
                p.el.style.transform = `translate3d(${x.toFixed(1)}px, ${(t + extra).toFixed(1)}px, 0)`;
            }
        });
    }
    const queue = () => { if (!raf) raf = requestAnimationFrame(render); };

    /* ---- following the scroll ---- */
    /* section links glide there quickly (driven here; the browser's own smooth scroll is slower); any new
       scroll, key or press stops the glide */
    let tw = 0;
    function glideTo(y, ms) {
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
    function onScroll() {
        if (!on) return;
        shown = scrollY; queue();
    }

    /* the scroll position that shows an element: its panel fully in, then far enough through the panel's
       extra height to bring the element near the top */
    function scrollFor(target) {
        const p = plan.find(q => q.el.contains(target));
        if (!p) return null;
        const into = target.getBoundingClientRect().top - p.el.getBoundingClientRect().top;
        return p.inEnd + Math.max(0, Math.min(into - 24, p.extraEnd - p.inEnd));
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
        glideTo(y, 450);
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
        let y0 = scrollY;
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
    for (const ev of ['wheel', 'keydown', 'pointerdown', 'touchstart']) addEventListener(ev, stopGlide, { passive: true });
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
