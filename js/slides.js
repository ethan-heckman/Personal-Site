/* The home page as four full-window panels (css/style.css, html.panels): the photo and intro, Projects,
   Contact and About. The page holds still while you scroll and the panels move instead: Projects rises
   over the intro, Contact wipes in from the right over Projects, and About rises over Contact (a panel's
   direction is its data-enter: "up" or "left"). A panel taller than the window scrolls up through its
   extra height before the next one comes in.

   How: #main-content is pinned to the window (sticky, one window tall, clipping what's outside it) and a
   spacer after it gives the page its scroll length. Each panel's part of that length is its entrance
   (one window height) plus its extra height; scrollY is mapped onto those parts and each panel is moved
   with a transform. The header (nav) moves into the first panel, so the panels that follow cover it.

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
            const h = Math.max(vh, el.offsetHeight), enter = i === 0 ? 0 : vh;
            const p = { el, start: s, inEnd: s + enter, end: s + enter + (h - vh), dir: el.dataset.enter || 'up' };
            s = p.end;
            return p;
        });
        spacer.style.height = s + 'px';
    }

    function render() {
        raf = 0;
        const y = scrollY, vw = innerWidth, vh = innerHeight;
        for (const p of plan) {
            let x = 0, t = 0;
            if (y < p.inEnd) {
                const left = 1 - Math.max(0, y - p.start) / (p.inEnd - p.start);   /* share still to come in */
                if (p.dir === 'left') x = vw * left; else t = vh * left;
            } else {
                t = -Math.min(y - p.inEnd, p.end - p.inEnd);                       /* scrolling through its extra height */
            }
            p.el.style.transform = `translate3d(${x.toFixed(1)}px, ${t.toFixed(1)}px, 0)`;
        }
    }
    const queue = () => { if (!raf) raf = requestAnimationFrame(render); };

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
        scrollTo({ top: y, behavior: 'smooth' });
        history.replaceState(null, '', '#' + id);
    }

    function onFocus(e) {
        if (!on) return;
        const p = plan.find(q => q.el.contains(e.target));
        if (!p) return;
        const r = e.target.getBoundingClientRect();
        if (r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.left + 1, r.top + 1) && p.el.contains(document.elementFromPoint(r.left + 1, r.top + 1))) return;
        const y = scrollFor(e.target);
        if (y !== null) scrollTo(0, y);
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
        build(); render();
        if (location.hash) {
            const t = document.getElementById(location.hash.slice(1));
            const y = t && scrollFor(t);
            if (y !== null && y !== undefined) scrollTo(0, y);
        }
    }
    function disable() {
        on = false;
        root.classList.remove('panels');
        if (header) headerParent.insertBefore(header, headerNext);
        if (spacer) { spacer.remove(); spacer = null; }
        sheets.forEach(el => { el.style.transform = ''; el.style.removeProperty('--pad'); });
        sticky();
    }
    function mode() { if (reduce.matches || !wide.matches) { if (on) disable(); else sticky(); } else if (!on) enable(); }

    mode();
    reduce.addEventListener('change', mode);
    wide.addEventListener('change', mode);
    addEventListener('scroll', () => { if (on) queue(); }, { passive: true });
    addEventListener('resize', () => { if (on) { build(); render(); } else sticky(); });
    addEventListener('load', () => { if (on) { build(); render(); } else sticky(); });
    if ('ResizeObserver' in window) {
        const ro = new ResizeObserver(() => { if (on) { build(); queue(); } else sticky(); });
        sheets.forEach(el => ro.observe(el));
    }
    document.addEventListener('click', onClick);
    document.addEventListener('focusin', onFocus);
})();
