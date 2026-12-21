/* Sections slide up over the one before (css/style.css, .slide). Each sheet is sticky; this pins it by its
   bottom edge rather than its top: its top is set to (window height - sheet height) when the sheet is
   taller than the window, so the whole sheet scrolls into view before it stops and the next sheet
   covers it. Sheets shorter than the window pin at the top. Re-measured whenever a sheet or the window
   changes size (the About slideshow changes height as it steps). */
(function () {
    const sheets = [...document.querySelectorAll('#main-content > .slide')];
    if (!sheets.length) return;
    function place() {
        const vh = window.innerHeight;
        for (const el of sheets) el.style.top = Math.min(0, vh - el.offsetHeight) + 'px';
    }
    place();
    addEventListener('resize', place);
    addEventListener('load', place);
    if ('ResizeObserver' in window) {
        const ro = new ResizeObserver(place);
        sheets.forEach(el => ro.observe(el));
    }
})();
