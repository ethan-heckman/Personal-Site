/* Tilts the profile Polaroid toward the pointer, eased each frame, and lets it settle flat again.
   The reflection slides about twice as far as the card turns, the opposite way to the tilt, the way a
   fixed window's reflection moves across a glossy print; the laminate reflects more at steeper angles.
   The shadow moves with the tilt. It only follows a pointer on or right next to the card, stops when the card is off
   screen, and stays still for people who ask for reduced motion. On touch screens, dragging sideways
   across the card tilts it. */
(function () {
    const card = document.getElementById('polaroid');
    if (!card || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const MAX_X = 15, MAX_Y = 18, NEAR = 24; /* NEAR: px beyond the edge that still count */
    let tx = 0, ty = 0, tl = 0, cx = 0, cy = 0, cl = 0, raf = 0, visible = true;
    /* on larger screens the card is a round button (css/style.css); its face is the photo's circle */
    const round = matchMedia('(min-width: 761px)'), face = card.querySelector('.top') || card;

    const clamp = v => Math.max(-1, Math.min(1, v));
    function aim(e) {
        if (!visible) return;
        if (round.matches) {
            /* larger screens: the photo is a round button, so it answers to a circle, not its square box:
               a pointer within the circle (or a small margin around it) tilts it, by its distance from
               the centre */
            const r = face.getBoundingClientRect(), R = r.width / 2;
            const dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R), d = Math.hypot(dx, dy);
            if (d > R + NEAR) { rest(); return; }
            ty = clamp(dx / R) * MAX_Y;
            tx = -clamp(dy / R) * MAX_X;
            tl = d <= R ? 1 : 0;
            run();
            return;
        }
        const r = card.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        /* only a pointer on the card, or within a small margin of its edge, moves it */
        if (Math.abs(dx) > r.width / 2 + NEAR || Math.abs(dy) > r.height / 2 + NEAR) { rest(); return; }
        ty = clamp(dx / (r.width / 2)) * MAX_Y;
        tx = -clamp(dy / (r.height / 2)) * MAX_X;
        tl = (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) ? 1 : 0;
        run();
    }
    function rest() { tx = 0; ty = 0; tl = 0; run(); }
    function run() { if (!raf) raf = requestAnimationFrame(tick); }
    function tick() {
        raf = 0;
        cx += (tx - cx) * .1; cy += (ty - cy) * .1; cl += (tl - cl) * .08;
        const s = card.style, W = card.offsetWidth;
        s.setProperty('--rx', cx.toFixed(2) + 'deg');
        s.setProperty('--ry', cy.toFixed(2) + 'deg');
        s.setProperty('--lift', cl.toFixed(3));
        /* the reflection moves in pixels measured from the card's width, up to about 40% of it */
        s.setProperty('--ex', (-cy / MAX_Y * .4 * W).toFixed(1) + 'px');
        s.setProperty('--ey', (cx / MAX_X * .4 * W).toFixed(1) + 'px');
        const angle = Math.hypot(cx, cy) / Math.hypot(MAX_X, MAX_Y);
        s.setProperty('--gloss', (.1 + angle * .22).toFixed(3));
        const layer = (k, base, blur, col) => (-cy * k).toFixed(1) + 'px ' + (cx * k + base).toFixed(1) + 'px ' + blur + 'px ' + col;
        /* a short, soft shadow that shifts only a little with the tilt */
        s.boxShadow = [layer(.1, 1, 2, 'rgba(50,32,16,.16)'), layer(.2, 4, 10, 'rgba(50,32,16,.1)'),
            layer(.35, 10, 22, 'rgba(50,32,16,' + (.08 + cl * .04).toFixed(3) + ')')].join(',');
        if (Math.abs(tx - cx) > .01 || Math.abs(ty - cy) > .01 || Math.abs(tl - cl) > .002) run();
    }
    addEventListener('pointermove', aim, { passive: true });
    document.addEventListener('pointerleave', rest);
    addEventListener('blur', rest);
    card.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') rest(); });
    card.addEventListener('pointercancel', rest);
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; if (!visible) rest(); }).observe(card);
    /* start with a slight lean so the gloss shows before anyone moves */
    ty = -6; tx = 3; run();
})();
