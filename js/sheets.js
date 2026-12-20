/* Phones: the page is a stack of torn sheets under the pinned header (styles in css/style.css). As you
   scroll down, each sheet slides up and then stays put with only its torn bottom edge showing, just
   below the edge of the sheet above, so the edges pile up under the header like a cascade. The next
   sheet slides up from underneath. Scrolling back up unstacks them.

   Each sheet is position: sticky; this sets its `top` so that its bottom edge (where its tear hangs)
   stops at the header's bottom plus one step per level. Sections that the nav jumps to leave room
   for the header and the edges above them. On larger screens nothing is pinned. */
(function () {
    const phone = matchMedia('(max-width: 760px)');
    const header = document.querySelector('.scene-header');
    const pick = sel => document.querySelector('#main-content > ' + sel);
    /* the sheets with a torn bottom edge, top to bottom: the intro (its last box), Projects, Contact */
    const sheets = [pick('.prose'), pick('.projects'), pick('.contact')].filter(Boolean);
    /* what the nav jumps to, and how many sheets are already stacked above each */
    const targets = [[pick('.projects'), 1], [pick('.contact'), 2], [pick('.story-heading'), 3]].filter(t => t[0]);
    /* sheets made of several boxes: the texture is shifted in the lower boxes so it runs on unbroken */
    const multi = [[document.querySelector('.header-polaroid'), pick('.intro'), pick('.prose')],
                   [pick('.story-heading'), pick('.story'), pick('.site-footer')]].map(g => g.filter(Boolean));
    if (!header || !sheets.length) return;
    const STEP = 26;    /* px between one stacked edge and the next */
    const TUCK = -6;    /* the first edge sits this far below the header box (negative: lower) */
    const TEAR = 30;    /* roughly how far a torn edge hangs below its sheet */

    function layout() {
        /* each sheet's height, so the texture on its torn edge continues from the sheet itself */
        sheets.forEach(el => el.style.setProperty('--h', el.offsetHeight + 'px'));
        multi.forEach(g => { let above = 0; g.forEach(el => { el.style.setProperty('--sy', -above + 'px'); above += el.offsetHeight; }); });
        if (!phone.matches) {
            sheets.forEach(el => el.style.removeProperty('top'));
            targets.forEach(([el]) => el.style.removeProperty('scroll-margin-top'));
            return;
        }
        const line = i => header.offsetHeight - TUCK + i * STEP;   /* where sheet i's bottom stops */
        sheets.forEach((el, i) => { el.style.top = (line(i) - el.offsetHeight) + 'px'; });
        targets.forEach(([el, above]) => { el.style.scrollMarginTop = (line(above - 1) + TEAR) + 'px'; });
    }
    layout();
    if ('ResizeObserver' in window) {
        const ro = new ResizeObserver(layout);
        ro.observe(header); sheets.concat(...multi).forEach(el => ro.observe(el));
    } else addEventListener('resize', layout);
    phone.addEventListener('change', layout);
    addEventListener('load', layout);
})();
