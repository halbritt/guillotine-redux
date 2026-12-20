import { esc, icon, trickType } from './ui.js?v=20261220s';
import { searchCards } from './guide.js?v=20261220s';

export function deckPanel(choosing) {
  return `${choosing ? '<p>Choose a trick to review before adding it to your hand.</p>'
    : `<p id="stockLeft"></p><p id="shuffleNote">When the trick deck runs out, the discards get shuffled back in.</p>`}
    <div class="discard-heading">
      <strong>Discarded tricks</strong>
      <span id="discardCount" role="status"></span>
    </div>
    <div id="discardFilters">
      <label>${icon('search')}<input id="discardSearch" type="search" placeholder="Name, type or effect"
        aria-label="Search discarded tricks" autocomplete="off" spellcheck="false" aria-controls="discardList"></label>
      <button id="clearDiscard" type="button" class="nav-btn">Clear</button>
    </div>
    <p id="discardEmpty" hidden></p>
    <ol id="discardList" aria-label="Discarded tricks, newest first" ${choosing ? 'data-choose' : 'tabindex="0"'}></ol>`;
}

function discardRow(card, position, choosing, searching) {
  const [symbol, label] = trickType(card);
  const type = label + (card.persistent ? ' · Face-up' : '');
  const meta = searching ? `<span class="guide-meta">${type}</span>` : '';
  const tag = choosing ? 'button' : 'div';
  const pick = choosing ? `type="button" data-discard="${esc(card.uid)}"` : '';
  return `<li><${tag} class="trick-row" data-symbol="${symbol}" ${pick}>
      <span class="trick-key">${position}</span>
      <span class="trick-copy"><strong>${esc(card.name)}</strong>${meta}${esc(card.text)}</span>
      <span class="trick-kind">${icon(symbol)}${searching ? '' : `<span class="visually-hidden">${label}</span>`}</span>
    </${tag}></li>`;
}

export function renderDiscards(view) {
  const stock = document.querySelector('#stockLeft');
  if (stock) {
    stock.innerHTML = `<strong>${icon('crown')}${view.nobleDeck} ${view.nobleDeck === 1 ? 'figure' : 'figures'}</strong>
      <strong>${icon('quill')}${view.actionDeck} ${view.actionDeck === 1 ? 'trick' : 'tricks'}</strong> left<span> to draw</span>`;
  }
  const list = document.querySelector('#discardList');
  const choosing = list.hasAttribute('data-choose');
  const input = document.querySelector('#discardSearch');
  const query = input.value.trim();
  const matches = query && new Set(searchCards(query, 'trick').map(({ card }) => card.name));
  const cards = [...view.actionDiscard].reverse();
  // Preserve each copy and its original number when narrowing the pile.
  list.innerHTML = cards.map((card, index) => matches && !matches.has(card.name)
    ? '' : discardRow(card, index + 1, choosing, !!query)).join('');
  const total = cards.length;
  const shown = list.childElementCount;
  const count = query ? `${shown} of ${total}` : String(total);
  document.querySelector('#discardCount').textContent = count + (total > 1 ? ' · Newest first' : '');
  document.querySelector('#discardFilters').hidden = total < 4 && !input.value;
  document.querySelector('#clearDiscard').disabled = !input.value;
  const empty = document.querySelector('#discardEmpty');
  list.hidden = !shown;
  empty.hidden = shown > 0;
  if (!shown) empty.textContent = total
    ? 'No tricks match. Try a different name or effect.' : 'The discard pile is empty.';
}
