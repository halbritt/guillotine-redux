import { portraits } from '../shared/portraits.js';
import { esc, icon } from './ui.js?v=20261220s';

const $ = selector => document.querySelector(selector);
const panel = `<div class="reader">
    <div id="inspectNav" role="group" aria-label="Browse cards">
      <button type="button" class="nav-btn prev"></button>
      <div id="inspectPosition"></div>
      <button type="button" class="nav-btn next"></button>
    </div>
    <div id="inspectStrip" role="group" aria-label="Nearby figures"></div>
    <div class="inspect-card"></div>
    <div class="reader-info">
      <strong id="inspectLabel"></strong>
      <p id="inspectTip"></p>
      <div class="reader-actions">
        <button type="button" class="nav-btn" id="inspectList">${icon('log')}List</button>
        <button type="button" class="btn" id="locateCard">${icon('target')}Find on table</button>
      </div>
    </div>
    <div class="visually-hidden" role="status" id="readStatus"></div>
  </div>`;

function preview(card, index) {
  if (card.kind === 'noble') return `<img width="36" height="36" alt="" src="${portraits[card.uid.slice(2)].src}">`;
  return `<span class="reader-key">${index + 1}</span>`;
}

// Match the physical row, with the frontmost figure on the right.
function nearby(cards, index, refresh) {
  const strip = $('#inspectStrip');
  const hadFocus = strip.contains(document.activeElement);
  const first = Math.max(0, Math.min(index - 2, cards.length - 5));
  strip.innerHTML = cards.slice(first, first + 5).map((card, i) => {
    const current = first + i === index;
    const place = cards.length - first - i;
    return `<button type="button" tabindex="${current ? 0 : -1}" aria-pressed="${current}"
        aria-label="${esc(card.name)}, position ${place} from the front">
      ${preview(card)}<span>${place}</span></button>`;
  }).join('');
  [...strip.children].forEach((b, i) => { b.onclick = () => refresh(first + i - index); });
  if (hadFocus) strip.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
}

// Read the current table on every step. An online move can change the
// order, remove a figure or take a card out of this player's hand.
export function createReader({ openModal, closeModal, locate, list, row, cardEl, cardTip }) {
  function refresh(step = 0) {
    const nav = $('#inspectNav');
    const { zone, uid, filter } = nav.dataset;
    const cards = row(zone, filter);
    const at = cards.findIndex(card => card.uid === uid);
    if (at < 0) return closeModal();
    const size = cards.length;
    const index = (at + step + size) % size;
    const card = cards[index];
    const source = [...$('#' + zone).children].find(el => el.dataset.card === card.uid);
    if (!source) return closeModal();
    nav.dataset.uid = card.uid;
    const line = zone === 'line';
    const position = line ? size - index : index + 1;
    // Hand shortcuts always use the original position, even in a filtered list.
    const hand = filter === 'playable' ? row(zone) : null;
    const handTitle = hand ? 'Card ' + (hand.indexOf(card) + 1) : 'Your hand';
    const place = !line ? handTitle : position === 1 ? 'Front of line' : 'In line';
    const count = (hand ? 'Playable ' : '') + `${position} of ${size}`;
    $('#inspectPosition').innerHTML = `<strong>${place}</strong>${count}`;
    for (const offset of [-1, 1]) {
      const left = offset === -1;
      const button = nav.querySelector(left ? '.prev' : '.next');
      const to = (index + offset + size) % size;
      const neighbor = cards[to];
      button.hidden = size === 1;
      button.setAttribute('aria-label', (left ? 'Previous card, ' : 'Next card, ') + neighbor.name);
      const slot = hand ? hand.indexOf(neighbor) : to;
      const peek = preview(neighbor, slot);
      button.innerHTML = left ? icon('left') + peek : peek + icon('right');
      button.onclick = () => refresh(offset);
    }
    const strip = line && size > 2;
    $('#inspectStrip').hidden = !strip;
    if (strip) nearby(cards, index, refresh);
    else $('#inspectStrip').replaceChildren();
    const face = cardEl(card);
    face.disabled = true;
    face.tabIndex = -1;
    $('.reader .inspect-card').replaceChildren(face);
    $('#modalTitle').textContent = card.name;
    const tip = cardTip(card, source);
    const label = line ? 'This turn' : card.persistent ? 'Stays face-up' : 'Discard after use';
    $('#inspectLabel').textContent = label;
    $('#inspectTip').textContent = tip.detail;
    $('#inspectList').onclick = () => list(zone, filter);
    $('#locateCard').onclick = () => locate(source);
    if (step) $('.modal-card').scrollTop = 0;
    $('#readStatus').textContent = step ? [place, count, card.name, tip.text, tip.detail].join('. ') : '';
  }
  function open(card, zone, filter = 'all') {
    openModal(panel, card.name, 'reader');
    const nav = $('#inspectNav');
    nav.dataset.zone = zone;
    nav.dataset.filter = filter;
    nav.dataset.uid = card.uid;
    refresh();
  }
  return { open, refresh };
}
