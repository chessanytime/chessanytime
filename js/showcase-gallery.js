(() => {
  if (!window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return;
  const galleries = [...document.querySelectorAll('#community :is(.album-grid,.meetup-photo-grid,.ca-meetup-cover) a, #tournaments .event-photos figure > a')].filter(a => a.querySelector('img'));
  if (!galleries.length) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'ca-gallery-dialog';
  dialog.setAttribute('aria-label','Full-size photograph');
  dialog.innerHTML = '<div class="ca-gallery-toolbar"><button type="button" data-prev aria-label="Previous photograph">←</button><span data-count></span><button type="button" data-next aria-label="Next photograph">→</button><button type="button" data-close aria-label="Close photographs">Close ×</button></div><img alt=""><p data-caption></p><p><a target="_blank" rel="noopener" data-original>Open original image ↗</a></p>';
  document.body.append(dialog);
  const $ = s => dialog.querySelector(s);
  let index = 0, group = [], trigger;
  function paint() {
    const a = group[index], img = a.querySelector('img');
    $('img').src = a.href;
    $('img').alt = img.alt;
    $('[data-caption]').textContent = a.closest('figure')?.querySelector('figcaption')?.textContent || img.alt;
    $('[data-original]').href = a.href;
    $('[data-count]').textContent = (index + 1) + ' / ' + group.length;
    $('[data-prev]').disabled = index === 0;
    $('[data-next]').disabled = index === group.length - 1;
  }
  function move(delta) { if (group[index + delta]) { index += delta; paint(); } }
  for (const a of galleries) a.addEventListener('click', e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    trigger = a;
    const container = a.closest('.meetup-entry,.community-album,#event-gallery');
    group = galleries.filter(link => container?.contains(link));
    if (!group.length) group = [a];
    index = group.indexOf(a);
    paint(); dialog.showModal(); $('[data-close]').focus();
  });
  $('[data-prev]').addEventListener('click', () => move(-1));
  $('[data-next]').addEventListener('click', () => move(1));
  $('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); move(1); } });
  dialog.addEventListener('click', e => { if(e.target === dialog) { const r = dialog.getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close(); } });
  dialog.addEventListener('close', () => { $('img').removeAttribute('src'); trigger?.focus(); });
})();
