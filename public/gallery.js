// The gallery represents distinct illustrations. The five Security cards
// share a portrait. Show variable values as if collected into an empty pile.
import { NOBLES, CATEGORIES } from '../shared/cards.js?v=20261220k';
import { portraits } from '../shared/portraits.js';

const seen = new Set();
export const cast = NOBLES.filter(({ id }) => {
  const { src } = portraits[id];
  if (seen.has(src)) return false;
  seen.add(src);
  return true;
}).map(c => ({
  ...c, kind: 'noble', uid: 'n:' + c.id,
  pts: c.pts === 'guards' ? 1 : c.pts === 'tragic' ? -1 : c.pts,
}));

export function setupGallery({ cardEl, openModal, icon, announce }) {
  const cover = document.querySelector('#showcase');
  const sample = ids => cover.replaceChildren(...ids.map(id => {
    const figure = cast.find(c => c.id === id);
    const open = () => browse(figure);
    const card = cardEl(figure, { onClick: open, onInspect: open });
    if (figure.name.length > 19) card.classList.add('longest-name');
    else if (figure.name.length > 14) card.classList.add('long-name');
    return card;
  }));
  sample(['king', 'archbishop', 'general']);
  document.querySelector('#shuffleBtn').onclick = () => {
    const cards = [];
    for (const color of ['purple', 'blue', 'green', 'red', 'grey']) {
      const choices = cast.filter(c => c.color === color && !cover.querySelector(`[data-card="${c.uid}"]`));
      cards.push(choices[Math.floor(Math.random() * choices.length)]);
    }
    const trio = Array.from({ length: 3 }, () => cards.splice(Math.floor(Math.random() * cards.length), 1)[0]);
    sample(trio.map(c => c.id));
    announce(trio.map(c => c.name).join(', '));
  };
  document.querySelector('#galleryBtn').onclick = () => browse();

  function browse(initial) {
    const body = document.querySelector('#modalBody');
    const dialog = document.querySelector('.modal-card');
    const label = document.querySelector('#modalTitle');
    const gallery = document.createElement('div');
    gallery.className = 'gallery';
    gallery.innerHTML = `
      <div class="filters">
        <label>${icon('search')}<input type="search" placeholder="Find a figure" aria-label="Find a figure" autocomplete="off"></label>
        <select aria-label="Category"><option value="">All categories</option></select>
      </div>
      <div class="filter-summary">
        <p class="result-count" role="status"></p>
        <button class="nav-btn" type="button" hidden>Clear filters</button>
      </div>
      <div class="gallery-grid"></div>`;
    const search = gallery.querySelector('input');
    const filter = gallery.querySelector('select');
    const grid = gallery.querySelector('.gallery-grid');
    const clear = gallery.querySelector('.filter-summary button');
    for (const [value, { label }] of Object.entries(CATEGORIES)) filter.add(new Option(label, value));
    let shown = cast;
    let listScroll = 0;

    function list() {
      const query = search.value.trim().toLowerCase();
      clear.hidden = !query && !filter.value;
      shown = cast.filter(c => (!filter.value || filter.value === c.color)
        && (c.name + ' ' + c.title).toLowerCase().includes(query));
      gallery.querySelector('.result-count').textContent = shown.length
        ? `${shown.length} of ${cast.length} portraits · Values assume an empty pile.`
        : 'No matching figures. Try another name or category.';
      grid.replaceChildren(...shown.map(c => {
        const open = () => {
          listScroll = dialog.scrollTop;
          detail(c);
        };
        return cardEl(c, { onClick: open, onInspect: open, showTip: false });
      }));
      dialog.scrollTop = 0;
    }

    function detail(c) {
      const index = shown.indexOf(c);
      const next = offset => detail(shown[(index + offset + shown.length) % shown.length]);
      const focus = body.querySelector('.gallery-nav :focus')?.className;
      const face = cardEl(c);
      face.disabled = true;
      label.textContent = c.name;
      dialog.dataset.panel = 'portrait';
      body.innerHTML = `<div class="inspect-card"></div>
        <div class="gallery-nav">
          <button class="nav-btn prev" type="button" aria-label="Previous portrait">${icon('left')}</button>
          <button class="nav-btn all" type="button">${icon('cards')}Card gallery</button>
          <button class="nav-btn next" type="button" aria-label="Next portrait">${icon('right')}</button>
        </div>
        <p class="result-count" role="status"></p>`;
      body.querySelector('.inspect-card').append(face);
      const nav = body.querySelector('.gallery-nav');
      nav.querySelector('.all').onclick = () => {
        label.textContent = 'Card gallery';
        dialog.dataset.panel = 'gallery';
        body.replaceChildren(gallery);
        if (!grid.children.length) list();
        dialog.scrollTop = listScroll;
        grid.children[index].focus();
      };
      nav.querySelector('.prev').onclick = () => next(-1);
      nav.querySelector('.next').onclick = () => next(1);
      for (const button of nav.querySelectorAll('.prev, .next')) button.disabled = shown.length === 1;
      body.querySelector('.result-count').textContent = `${index + 1} of ${shown.length} · ${CATEGORIES[c.color].label}`;
      dialog.scrollTop = 0;
      (Array.from(nav.children).find(b => b.className === focus) || nav.querySelector('.all')).focus({ preventScroll: true });
    }

    openModal('', 'Card gallery', 'gallery');
    if (initial) detail(initial);
    else {
      body.append(gallery);
      list();
    }
    search.oninput = filter.onchange = list;
    clear.onclick = () => {
      search.value = filter.value = '';
      list();
      search.focus();
    };
  }
}
