/* The home page as four full-window panels (css/style.css, html.panels): the photo and intro, Projects,
   Contact and About. The page holds still while you scroll and the panels move instead: Projects rises
   over the intro, Contact wipes in from the right over Projects, and About rises over Contact (a panel's
   direction is its data-enter: "up" or "left"). A panel taller than the window scrolls up through its
   extra height before the next one comes in; a panel marked data-scroll="content" (the intro) keeps its
   nav and backdrop (the dunes) in place and moves only its content, which passes beneath the nav.

   How: #main-content is pinned to the window (sticky, one window tall, clipping what's outside it) and a
   spacer after it gives the page its scroll length. Each panel's part of that length is its entrance
   (one window height) plus its extra height; scrollY is mapped onto those parts and each panel is moved
   with a transform. The header (nav) moves into the first panel, so the panels that follow cover it.

   Section changes are all or nothing: the page never rests with a panel part of the way in. Any scroll
   that crosses into a panel's entrance (wheel, trackpad, keys, the scroll bar) jumps the scroll position
   to the next resting place at once, and the panels play the whole slide there as an animation; input is
   held until it ends, and a trackpad's leftover momentum is swallowed, so one flick moves one section.
   Inside a panel taller than the window, scrolling through its extra height stays free.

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
    /* shown: the scroll position the panels are drawn at (it lags scrollY while a slide plays) */
    let shown = 0, anim = null, rest = 0, streamLocked = false, lastWheel = 0;
    const DURATION = 650, ease = t => 1 - Math.pow(1 - t, 3);   /* starts at once, settles gently */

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
        for (const p of plan) {
            let x = 0, t = 0, extra = 0;
            if (y < p.inEnd) {
                const left = 1 - Math.max(0, y - p.start) / (p.inEnd - p.start);   /* share still to come in */
                if (p.dir === 'left') x = vw * left; else t = vh * left;
            } else {
                extra = -Math.min(y - p.inEnd, p.end - p.inEnd);                   /* scrolling through its extra height */
            }
            if (p.inner) {                                                         /* only the content moves */
                p.el.style.transform = `translate3d(${x.toFixed(1)}px, ${t.toFixed(1)}px, 0)`;
                for (const k of p.inner) k.style.transform = extra ? `translate3d(0, ${extra.toFixed(1)}px, 0)` : '';
            } else {
                p.el.style.transform = `translate3d(${x.toFixed(1)}px, ${(t + extra).toFixed(1)}px, 0)`;
            }
        }
    }
    const queue = () => { if (!raf) raf = requestAnimationFrame(render); };

    /* ---- all-or-nothing section changes ---- */
    const jump = y => scrollTo({ top: y, left: 0, behavior: 'instant' });
    const atPanel = y => { for (let i = plan.length - 1; i >= 0; i--) if (y > plan[i].start || i === 0) return i; return 0; };
    /* where the page may rest for a scroll position y, coming from the resting position `from`: inside a
       panel's free zone (fully in, or part way through its extra height) it stays; inside an entrance it
       goes to that panel fully in when moving forward, or back to the previous panel when moving back */
    function restFor(y, from) {
        const last = plan[plan.length - 1];
        y = Math.max(0, Math.min(y, last.end));
        const p = plan[atPanel(y)];
        if (y >= p.inEnd) return y;
        return y > from ? p.inEnd : p.start;
    }
    function play(to) {
        if (anim) cancelAnimationFrame(anim.raf);
        const from = shown;
        rest = to; jump(to);
        if (Math.abs(to - from) < 1) { shown = to; anim = null; queue(); return; }
        streamLocked = true;
        anim = { t0: performance.now(), from, to, raf: 0 };
        const step = now => {
            const k = Math.min(1, (now - anim.t0) / DURATION);
            shown = anim.from + (anim.to - anim.from) * ease(k);
            render();
            if (k < 1) anim.raf = requestAnimationFrame(step);
            else { anim = null; settle(); }
        };
        anim.raf = requestAnimationFrame(step);
    }
    /* called on scroll (and after a slide ends): follow free scrolling, snap anything else */
    function settle() {
        if (!on || anim) return;
        const y = scrollY;
        if (Math.abs(y - rest) < 0.5) return;
        const to = restFor(y, rest);
        const fromP = plan[atPanel(rest)], free = to >= fromP.inEnd && to <= fromP.end && y >= fromP.inEnd && y <= fromP.end;
        if (free) { rest = shown = y; queue(); return; }       /* scrolling inside a tall panel's extra height */
        play(to);
    }
    function onWheel(e) {
        if (!on) return;
        const now = performance.now();
        /* while a slide plays, and for the rest of that gesture (until the wheel pauses), hold the wheel */
        if (streamLocked && !anim && now - lastWheel > 180) streamLocked = false;
        lastWheel = now;
        if (anim || streamLocked) e.preventDefault();
    }
    const KEYS = new Set([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End']);
    function onKey(e) {
        if (!on || !anim || !KEYS.has(e.key)) return;
        if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
        e.preventDefault();
    }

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
        play(y);
        history.replaceState(null, '', '#' + id);
    }

    function onFocus(e) {
        if (!on) return;
        const p = plan.find(q => q.el.contains(e.target));
        if (!p) return;
        const r = e.target.getBoundingClientRect();
        if (r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.left + 1, r.top + 1) && p.el.contains(document.elementFromPoint(r.left + 1, r.top + 1))) return;
        const y = scrollFor(e.target);
        if (y !== null) play(y);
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
        let y0 = restFor(scrollY, scrollY);
        if (location.hash) {
            const t = document.getElementById(location.hash.slice(1));
            const y = t && scrollFor(t);
            if (y !== null && y !== undefined) y0 = y;
        }
        rest = shown = y0; jump(y0); render();
    }
    function disable() {
        on = false;
        if (anim) { cancelAnimationFrame(anim.raf); anim = null; }
        streamLocked = false;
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
    addEventListener('scroll', settle, { passive: true });
    addEventListener('wheel', onWheel, { passive: false });
    addEventListener('keydown', onKey);
    /* after a re-layout, keep the page on the same panel, at rest */
    const relayout = () => { if (!on) { sticky(); return; } const i = atPanel(rest), into = rest - plan[i].inEnd; build();
        if (!anim) { const p = plan[Math.min(i, plan.length - 1)]; rest = shown = Math.max(p.inEnd, Math.min(p.inEnd + Math.max(0, into), p.end)); jump(rest); } render(); };
    addEventListener('resize', relayout);
    addEventListener('load', relayout);
    if ('ResizeObserver' in window) {
        const ro = new ResizeObserver(relayout);
        sheets.forEach(el => ro.observe(el));
    }
    document.addEventListener('click', onClick);
    document.addEventListener('focusin', onFocus);
})();
