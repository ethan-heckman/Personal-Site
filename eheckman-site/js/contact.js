/* Build the contact email link at runtime from its two halves, so the full address isn't in the HTML.
   Without JavaScript the link shows no address at all, so nothing readable is left in the HTML. */
(()=>{
for(const a of document.querySelectorAll('a.contact-email[data-u]')){
  const rev=t=>[...t].reverse().join(''); /* both halves are stored backwards in the HTML */
  const addr=rev(a.dataset.u)+String.fromCharCode(64)+rev(a.dataset.d);
  a.href='mai'+'lto:'+addr;a.textContent=addr;
}
})();
