/* The home page as four full-window panels (css/style.css, html.panels): the photo and intro, Projects,
   Contact and About. The page holds still while you scroll and the panels move instead: Projects rises
   over the intro, Contact rises over Projects, and About rises over Contact (a panel's direction is its
   data-enter: "up", the default, or "left"). A panel taller than the window scrolls up through its
   extra height before the next one comes in; a panel marked data-scroll="content" (the intro) keeps its
   nav and backdrop (the dunes) in place and moves only its content, which passes beneath the nav.

   How: #main-content is pinned to the window (sticky, one window tall, clipping what's outside it) and a
   spacer after it gives the page its scroll length. Each panel's part of that length is its entrance
   (one window height) plus its extra height; scrollY is mapped onto those parts and each panel is moved
   with a transform. The header (nav) moves into the first panel, so the panels that follow cover it.

   Section changes are all or nothing: the page never rests with a panel part of the way in. A wheel
   notch, a trackpad swipe or a key plays the whole slide to the next or previous panel; input is held
   until it ends, and a trackpad's leftover momentum is swallowed, so one flick moves one section. Wherever
   the scroll bar is let go, the page goes to that part's panel, fully in. Inside a panel taller than the
   window, scrolling through its extra height stays free.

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
    /* The page drives its own scrolling while the panels are on: the wheel, the trackpad and the scrolling
       keys never scroll it natively (a native scroll keeps gliding after a jump and fights it). The resting
       states are each panel fully in; inside a panel taller than the window, the wheel and keys move through
       its extra height, and a push past either end plays the next or previous panel in whole. Anything else
       that scrolls the page (dragging the scroll bar) is followed while it moves, and when it stops the page
       goes to the state for wherever it stopped: anywhere in a panel's entrance means that panel fully in. */
    let ownY = -1, over = 0, overT = 0, glideRaf = 0, glideT = 0, extT = 0;
    const jump = y => { ownY = Math.round(y); scrollTo({ top: y, left: 0, behavior: 'instant' }); };
    const atPanel = y => { for (let i = plan.length - 1; i >= 0; i--) if (y > plan[i].start || i === 0) return i; return 0; };
    const lastY = () => plan[plan.length - 1].end;
    function stateFor(y) {
        y = Math.max(0, Math.min(y, lastY()));
        const p = plan[atPanel(y)];
        return y >= p.inEnd ? y : p.inEnd;
    }
    function play(to) {
        if (anim) cancelAnimationFrame(anim.raf);
        cancelAnimationFrame(glideRaf); glideRaf = 0;
        const from = shown;
        rest = to; jump(to); over = 0;
        if (Math.abs(to - from) < 1) { shown = to; anim = null; queue(); return; }
        streamLocked = true;
        anim = { t0: performance.now(), from, to, raf: 0 };
        const step = now => {
            const k = Math.min(1, (now - anim.t0) / DURATION);
            shown = anim.from + (anim.to - anim.from) * ease(k);
            render();
            if (k < 1) anim.raf = requestAnimationFrame(step);
            else anim = null;
        };
        anim.raf = requestAnimationFrame(step);
    }
    /* moving inside a tall panel: the scroll position goes there at once and the drawing glides after it */
    function glideTo(y) {
        rest = y; jump(y);
        if (anim) return;
        if (!glideRaf) { glideT = performance.now(); glideRaf = requestAnimationFrame(glide); }
    }
    function glide(now) {
        const dt = Math.min(50, now - glideT); glideT = now;
        shown += (rest - shown) * (1 - Math.exp(-dt / 70));
        if (Math.abs(rest - shown) < 0.5) shown = rest;
        render();
        glideRaf = shown === rest ? 0 : requestAnimationFrame(glide);
    }
    function stepPanel(dir) {
        const i = atPanel(rest);
        if (dir > 0) { if (i < plan.length - 1) play(plan[i + 1].inEnd); }
        else if (i > 0) play(plan[i].start);                     /* the previous panel, at its end */
    }
    /* a scroll of dy: through a tall panel's extra height first; at its edge, a push of PUSH or more (or
       any key press) changes panel, so a stray trackpad nudge doesn't */
    const PUSH = 40;
    function move(dy, now, firm) {
        const p = plan[atPanel(rest)], lo = p.inEnd, hi = p.end;
        if (hi > lo) {
            const y = Math.max(lo, Math.min(hi, rest + dy));
            if (Math.abs(y - rest) > 0.5) { over = 0; glideTo(y); return; }
        }
        if (now - overT > 250 || Math.sign(over) !== Math.sign(dy)) over = 0;
        overT = now; over += dy;
        if (!firm && Math.abs(over) < PUSH) return;
        over = 0; stepPanel(dy > 0 ? 1 : -1);
    }
    function onWheel(e) {
        if (!on || e.ctrlKey) return;                          /* ctrl + wheel is zoom */
        e.preventDefault();
        const now = performance.now();
        const dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1);
        /* while a slide plays, and for the rest of that gesture (until the wheel pauses), hold the wheel */
        if (streamLocked) { const quiet = now - lastWheel > 180; lastWheel = now; if (anim || !quiet) return; streamLocked = false; }
        lastWheel = now;
        if (dy) move(dy, now, false);
    }
    const KEYS = new Set([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End']);
    function onKey(e) {
        if (!on || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !KEYS.has(e.key)) return;
        if (e.target.closest && e.target.closest('input, textarea, select, button, [contenteditable]')) return;
        e.preventDefault();
        if (anim) return;
        if (e.key === 'Home') { play(0); return; }
        if (e.key === 'End') { play(lastY()); return; }
        const page = innerHeight * 0.85;
        const dy = { ArrowDown: 80, ArrowUp: -80, PageDown: page, PageUp: -page, ' ': e.shiftKey ? -page : page }[e.key];
        move(dy, performance.now(), true);
    }
    /* any other scrolling (the scroll bar): follow it, then go to the state for where it stopped */
    function snap() {
        if (!on || anim) return;
        const y = scrollY, to = stateFor(y);
        rest = shown = y;
        if (Math.abs(to - y) > 0.5) play(to); else { rest = shown = to; ownY = Math.round(to); render(); }
    }
    const hasScrollEnd = 'onscrollend' in window;
    function onScroll() {
        if (!on) return;
        const y = Math.round(scrollY);
        if (Math.abs(y - ownY) <= 1) return;                   /* our own scroll */
        if (anim) { cancelAnimationFrame(anim.raf); anim = null; }
        cancelAnimationFrame(glideRaf); glideRaf = 0;
        shown = rest = y; queue();
        if (!hasScrollEnd) { clearTimeout(extT); extT = setTimeout(snap, 160); }
    }
    function onScrollEnd() { if (on && Math.abs(Math.round(scrollY) - ownY) > 1) snap(); }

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
        let y0 = stateFor(scrollY);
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
        cancelAnimationFrame(glideRaf); glideRaf = 0; streamLocked = false;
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
    if (hasScrollEnd) addEventListener('scrollend', onScrollEnd);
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
