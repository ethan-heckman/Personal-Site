/* Phones: Projects, Contact and About are sheets of paper stacked down the page (styles in
   css/style.css). A sheet that starts below the screen waits a little lower than its place, and slides
   up to rest just under the section above when it comes into view. It happens once per sheet. Nothing
   moves on larger screens or for people who ask for reduced motion. */
(function () {
    if (!('IntersectionObserver' in window)) return;
    const phone = matchMedia('(max-width: 760px)');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const pick = sel => document.querySelector('#main-content > ' + sel);
    /* each group moves together; the first box in a group is the one that is watched */
    const groups = [['.projects'], ['.contact'], ['.story-heading', '.story', '.site-footer']]
        .map(g => g.map(pick).filter(Boolean)).filter(g => g.length);
    let io = null;

    function release(group) { group.forEach(el => el.classList.remove('sheet-waiting')); }
    function teardown() { if (io) io.disconnect(); io = null; groups.forEach(release); }
    function setup() {
        teardown();
        if (!phone.matches || still.matches) return;
        io = new IntersectionObserver(entries => entries.forEach(e => {
            if (!e.isIntersecting) return;
            const g = groups.find(g => g[0] === e.target);
            if (g) release(g);
            io.unobserve(e.target);
        }), { rootMargin: '0px 0px -10% 0px' });
        groups.forEach(g => {
            /* sheets already on screen (or above it, after a jump) just stay put */
            if (g[0].getBoundingClientRect().top < innerHeight * .9) return;
            g.forEach(el => el.classList.add('sheet-waiting'));
            io.observe(g[0]);
        });
    }
    setup();
    phone.addEventListener('change', setup);
    still.addEventListener('change', setup);
})();
