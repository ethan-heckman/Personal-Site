/* Larger screens: the photo button sits in a ring of page colour that curves into the page's top edge
   with fillets, as the round photo did before. Drawn as one small SVG shape behind the button (it doesn't
   tilt with it), only above the page's edge, sized from the button's real radius:
     ring outer radius  Ro = R + RING
     fillet circles     radius F, tangent to the page edge and to the ring:
                        centres at (+-xc, -F) with xc = sqrt((Ro + F)^2 - F^2)
   The shape is the ring's circle plus the strip between the two fillet centres with the fillet circles
   cut out of it, which leaves exactly the concave corners between ring, fillet and edge. */
(function () {
    const holder = document.querySelector('.header-polaroid'), face = document.querySelector('.polaroid .top');
    if (!holder || !face) return;
    const wide = matchMedia('(min-width: 761px)');
    const RING = 20, F = 18, PAGE = '#efede9', NS = 'http://www.w3.org/2000/svg';
    let svg = null;

    function draw() {
        if (!wide.matches) { if (svg) { svg.remove(); svg = null; } return; }
        const R = face.offsetWidth / 2;
        if (!R) return;
        const Ro = R + RING, xc = Math.sqrt((Ro + F) ** 2 - F ** 2);
        if (!svg) {
            svg = document.createElementNS(NS, 'svg');
            svg.setAttribute('class', 'button-fillet');
            svg.setAttribute('aria-hidden', 'true');
            svg.setAttribute('focusable', 'false');
            holder.prepend(svg);
        }
        /* from the top of the ring down to 1px past the page's edge, so it overlaps the page by a pixel */
        svg.setAttribute('viewBox', `${-xc} ${-Ro} ${2 * xc} ${Ro + 1}`);
        svg.style.width = 2 * xc + 'px';
        svg.style.height = Ro + 1 + 'px';
        svg.style.left = `calc(50% - ${xc}px)`;
        svg.style.top = R - Ro + 'px';
        /* sideways layout: the page's edge is vertical, with the pond to its left, so the shape turns a
           quarter to the left around the circle's centre */
        const side = document.documentElement.classList.contains('sideways');
        svg.style.transformOrigin = `${xc}px ${Ro}px`;
        svg.style.transform = side ? 'rotate(-90deg)' : '';
        svg.innerHTML = `
            <defs><mask id="fillet-cut" maskUnits="userSpaceOnUse" x="${-xc}" y="${-F}" width="${2 * xc}" height="${F + 1}">
                <rect x="${-xc}" y="${-F}" width="${2 * xc}" height="${F + 1}" fill="#fff"/>
                <circle cx="${-xc}" cy="${-F}" r="${F}" fill="#000"/>
                <circle cx="${xc}" cy="${-F}" r="${F}" fill="#000"/>
            </mask></defs>
            <circle r="${Ro}" fill="${PAGE}"/>
            <rect x="${-xc}" y="${-F}" width="${2 * xc}" height="${F + 1}" fill="${PAGE}" mask="url(#fillet-cut)"/>`;
    }
    draw();
    if ('ResizeObserver' in window) new ResizeObserver(draw).observe(face);
    wide.addEventListener('change', draw);
    addEventListener('sideways', draw);
    addEventListener('load', draw);
})();
