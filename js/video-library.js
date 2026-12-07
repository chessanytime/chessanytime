(() => {
  'use strict';
  const root = document.querySelector('#videos.ca-video-library');
  if (!root) return;
  const cards = Array.from(root.querySelectorAll('.ca-v-card'));
  const topics = Array.from(root.querySelectorAll('[data-filter-topic]'));
  const creator = root.querySelector('#ca-v-creator');
  const search = root.querySelector('#ca-v-search');
  const count = root.querySelector('#ca-v-count');
  const empty = root.querySelector('#ca-v-empty');
  const dialog = root.querySelector('#ca-v-dialog');
  const player = root.querySelector('#ca-v-player');
  let topic = 'All';
  let lastCard = null;
  const normalize = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function filter() {
    const terms = normalize(search.value).split(/\s+/).filter(Boolean);
    let visible = 0;
    for (const card of cards) {
      const text = normalize(card.textContent);
      const matches = (topic === 'All' || card.dataset.topic === topic) &&
        (creator.value === 'All' || card.dataset.creator === creator.value) &&
        terms.every(term => text.includes(term));
      card.hidden = !matches;
      if (matches) visible++;
    }
    count.textContent = visible + (visible === 1 ? ' lesson' : ' lessons');
    empty.hidden = visible !== 0;
  }
  function setTopic(next) {
    topic = next;
    topics.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filterTopic === next)));
    filter();
  }
  topics.forEach(button => button.addEventListener('click', () => setTopic(button.dataset.filterTopic)));
  creator.addEventListener('change', filter);
  search.addEventListener('input', filter);
  root.querySelector('#ca-v-reset').addEventListener('click', () => {
    search.value = '';
    creator.value = 'All';
    setTopic('All');
    search.focus();
  });
  const closeButton = root.querySelector('#ca-v-close');
  for (const card of cards) {
    const image = card.querySelector('img');
    image.addEventListener('error', () => { image.hidden = true; image.style.display = 'none'; }, { once: true });
    card.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || typeof dialog.showModal !== 'function') return;
      const id = card.dataset.videoId;
      if (!/^[\w-]{11}$/.test(id)) return;
      event.preventDefault();
      lastCard = card;
      root.querySelector('#ca-v-dialog-title').textContent = card.querySelector('.ca-v-title').textContent;
      root.querySelector('#ca-v-dialog-source').textContent = card.dataset.creator;
      root.querySelector('#ca-v-dialog-description').textContent = card.querySelector('.ca-v-description').textContent;
      root.querySelector('#ca-v-original').href = card.href;
      const frame = document.createElement('iframe');
      frame.title = card.querySelector('.ca-v-title').textContent + ' — ' + card.dataset.creator;
      frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      frame.allowFullscreen = true;
      player.replaceChildren(frame);
      dialog.showModal();
      closeButton.focus();
    });
  }
  closeButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    player.replaceChildren();
    if (lastCard) lastCard.focus();
    lastCard = null;
  });
  filter();
})();
