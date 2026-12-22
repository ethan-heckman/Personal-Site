/* Opening a project: clicking a project circle grows a white disc from the circle until it covers the
   page, then loads that project's landing page, which is white, so the two meet seamlessly. A click
   with a modifier key (new tab or window) and the Braun link inside Big Clock's circle work as usual.
   For people who ask for reduced motion the page simply loads. Coming back with the browser's back
   button removes the white cover. */
(function () {
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    document.querySelectorAll('.project-grid .project-name a').forEach(link => {
        link.addEventListener('click', e => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const circle = link.closest('.project');
            if (!circle || still.matches || !('animate' in Element.prototype)) return;
            e.preventDefault();
            const r = circle.getBoundingClientRect();
            const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
            const far = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 2;
            const veil = document.createElement('div');
            veil.className = 'page-veil';
            document.body.appendChild(veil);
            const grow = veil.animate([
                { clipPath: `circle(${r.width / 2}px at ${cx}px ${cy}px)`, backgroundColor: '#f9f8f6' },
                { clipPath: `circle(${far}px at ${cx}px ${cy}px)`, backgroundColor: '#ffffff' }
            ], { duration: 650, easing: 'cubic-bezier(.55, 0, .25, 1)', fill: 'forwards' });
            grow.onfinish = () => { location.href = link.href; };
        });
    });
    /* back from the landing page (the page may be restored as it was left): lift the cover */
    addEventListener('pageshow', () => document.querySelectorAll('.page-veil').forEach(v => v.remove()));
})();
