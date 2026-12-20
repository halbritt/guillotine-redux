// Reference material uses only the printed deck. Looking up a card must
// work before the first deal and must never reveal another player's hand.
import { ACTIONS, CATEGORIES, NOBLES, NOBLE_BY_ID } from '../shared/cards.js?v=20261220u';
import { scorePublicPile } from '../shared/engine.js?v=20261220u';
import { portraits } from '../shared/portraits.js';
import { cast } from './gallery.js?v=20261220u';
import { chain, esc, glyph, icon, signed, symbols, trickType } from './ui.js?v=20261220u';

const security = NOBLES.filter(c => c.pts === 'guards');
const normalize = s => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9+]+/g, ' ').trim();
const index = [
  ...cast.map(c => ({
    card: c, type: 'figure',
    terms: normalize([c.name, c.title, c.fx, c.color, CATEGORIES[c.color].label, symbols[c.color][0]].join(' ')),
  })),
  ...ACTIONS.map(c => {
    const [symbol, label] = trickType({ ...c, effect: c.kind });
    return {
      card: c, type: 'trick', symbol, label,
      terms: normalize([c.name, c.text, label, c.persistent ? 'face-up' : ''].join(' ')),
    };
  }),
].sort((a, b) => a.card.name.localeCompare(b.card.name));

export function searchCards(query = '', filter = 'all') {
  const words = normalize(query).split(' ');
  return index.filter(({ card, type, terms }) => {
    if (filter === 'blocked' && !card.line) return false;
    if (filter === 'persistent' && !card.persistent) return false;
    if ((filter === 'figure' || filter === 'trick') && type !== filter) return false;
    return words.every(word => terms.includes(word));
  });
}

function portrait(id) {
  return `<img src="${portraits[id].src}" alt="" loading="lazy" width="52" height="52">`;
}

function entry({ card: c, type, symbol, label }, filter) {
  if (type === 'trick') {
    return `<li class="guide-trick">
      <span class="guide-symbol">${icon(symbol)}</span>
      <div><strong>${esc(c.name)}</strong>
      <span class="guide-meta">${label}${c.line && filter !== 'blocked' ? ' · Blocked by Locked Replies' : ''}</span>
      ${esc(c.text)}</div></li>`;
  }
  const [category, path] = symbols[c.color];
  const points = Number.isFinite(NOBLE_BY_ID[c.id].pts) ? signed(c.pts) : 'Variable';
  return `<li class="c-${c.color}">${portrait(c.id)}
    <div><strong>${esc(c.name)}</strong>
    <span class="guide-meta">${glyph(path)} ${category} · ${esc(c.title)}</span>
    ${esc(c.fx)}</div><span class="guide-value">${points}</span></li>`;
}

const rules = `<div class="guide-goal">${icon('crown')}<div><strong>Highest score after Day 3 wins.</strong>
  <span>More figures break a tie. Still tied? Share the win.</span></div></div>
  <ol class="guide-steps">
    <li><strong>Play a trick</strong>Choose an Action and any highlighted targets, or skip to save your cards.</li>
    <li><strong>Depose the front figure</strong>Take the card on the right. Review the points and effects, then confirm. Hidden draws may change the result.
      <div class="guide-line" role="img" aria-label="Example of a line with the front figure on the right">
        ${portrait('martyr')}${portrait('regent')}${portrait('duke')}<span>${icon('left')} Front</span>
      </div></li>
    <li><strong>Draw automatically</strong>Get one Action. No hand limit. When the line empties, keep your hand, pile and face-up cards for tomorrow.</li>
  </ol>
  <details class="breakdown"><summary>Timing and Locked Replies</summary>
    <p>An Unpopular Judge at the front blocks the Action step. Erik Prince moves to the back before an Action takes effect. The preview uses that order.</p>
    <p>After a rival’s Action and any required choices, the holder of Algorithm Update can shuffle or privately pass. A Judge allows this reply. The original player resumes.</p>
    <p>Locked Replies anywhere on the table blocks line changes for everyone, including Algorithm Update.</p>
    <button type="button" class="nav-btn" id="seeBlocked">${icon('lock')}See blocked tricks</button>
    <p>Peter Thiel takes the next figure with him. Sam Altman stops further collections and ends the day. Jamie Dimon and Ken Griffin add a figure to the back on entry.</p>
    <p>The player who gets the Mascot passes it to a rival, even the original giver. Fashionably Late IPO discards the unchosen arrivals.</p>
  </details>
  <div class="guide-foot"><button class="btn primary" id="replayTutorial">${icon('compass')}Replay tutorial</button>
    <button class="btn" id="seeTricks">Action glossary</button></div>`;

const scoring = `<p>The seal shows one figure’s value. <strong>Now</strong> shows how much the active player’s score would change, including sets and face-up bonuses, before other effects.</p>
  <div class="guide-key">${Object.values(symbols).map(([name, path]) => `<span>${glyph(path)}${name}</span>`).join('')}</div>
  <section class="guide-example">
    <div class="guide-pair">${portrait('guard')}<div><strong>Private Security</strong>Each card is worth the size of your set. Try changing the count.</div></div>
    <div role="group" aria-label="Private Security cards" id="securityCount">
      ${security.map((_, i) => `<button type="button" data-count="${i+1}">${i+1}</button>`).join('')}
    </div>
    <output id="securityTotal"></output>
  </section>
  <div class="guide-pair"><div>${portrait('count')}${portrait('countess')}</div>
    <div><strong>${chain} Larry Page &amp; Sergey Brin</strong>
    Worth 2 points alone, 4 each together. Look for the chain on figures that form a set.</div></div>
  <div class="guide-pair">${portrait('tragic')}<div><strong>The Whistleblower</strong>
    Lose 1 point per grey figure, including this one. Numb Public makes every grey worth +1 instead.</div></div>
  <p>Tap a player’s score to check the full breakdown.</p>`;

const controls = `<p>Scroll sideways through the line and your hand. On a small screen, tap Hand in the top bar to see all your tricks. Tap the day to see both decks and read discarded tricks, newest first. Search longer piles by name, type or effect. Tap a round score to see the math.</p>
  <p>If the scores appear in tabs, tap one or swipe across the player’s name to switch players. The triangle marks whose turn it is. A target marks an available choice. Switching players never commits a move.</p>
  <p>Hold a card to inspect it or a control to get a hint. On a computer, hover or focus for a tip and right-click a card to inspect it.</p>
  <dl class="guide-keys">
    ${[
      ['1–9', 'Choose a numbered option or a trick from your hand.'],
      ['A', 'Open your hand and see which tricks you can play.'],
      ['S', 'Skip the Action step.'],
      ['Q', 'See the line, front first. Pick a name to jump to it.'],
      ['I', 'Inspect a card. Use the arrows to compare nearby cards. Find on table brings one into view without playing it.'],
      ['Tab', 'Move between groups, scores and buttons.'],
      ['← →', 'Browse cards, legal targets or player scores.'],
      ['Enter', 'Activate a control, confirm a move or reveal a hand.'],
      ['Esc', 'Dismiss a tip, cancel a move or close a dialog.'],
      ['H or ?', 'Open Help.'],
      ['/', 'Search cards.'],
      ['L', 'Open the Log.'],
      ['Space', 'Activate the focused button. Next step advances one bot decision. Skip wait stops for a player or a new day.'],
      [',', 'Change card size, bot pace, sound, motion and tips.'],
      ['M', 'Mute or unmute sound effects.'],
    ].map(([key, text]) => `<div><dt><kbd>${key}</kbd></dt><dd>${text}</dd></div>`).join('')}
  </dl>
  <p><strong>Reorder</strong> with the numbered portraits. Tap a figure, then its new spot. You can also press its number, then the number of its new spot. Space picks up a figure, ← or → moves it and Space drops it. Review the order and confirm.</p>`;

const cards = `<div class="guide-search">
    <label>${icon('search')}<input type="search" id="guideSearch" placeholder="Name, title or effect" aria-label="Find a card" autocomplete="off" spellcheck="false"></label>
    <select id="guideFilter" aria-label="Card type">
      <option value="all">All cards</option>
      <option value="trick">Action tricks</option>
      <option value="figure">Figures</option>
      <option value="persistent">Stays face-up</option>
      <option value="blocked">Blocked by Locked Replies</option>
    </select>
  </div>
  <div class="guide-results"><span role="status" id="guideCount"></span>
    <button type="button" class="nav-btn" id="guideClear">Clear filters</button></div>
  <p id="guideEmpty" hidden>${icon('book')}Try fewer words or clear the filters to see the whole deck.</p>
  <ul id="guideList" tabindex="0" aria-label="Card reference"></ul>`;

function mountScoring() {
  const buttons = document.querySelectorAll('#securityCount button');
  function count(n) {
    const pile = security.slice(0, n).map(c => ({ uid: 'n:' + c.id }));
    const points = scorePublicPile({ pile, faceups: [] });
    for (const b of buttons) b.setAttribute('aria-pressed', String(+b.dataset.count === n));
    document.querySelector('#securityTotal').textContent =
      `${n} × ${n} = ${points} point${points === 1 ? '' : 's'}`;
  }
  for (const b of buttons) b.onclick = () => count(+b.dataset.count);
  count(3);
}

export function openGuide({ openModal, startTutorial }, initial = 'Rules') {
  const pages = { Rules: rules, Cards: cards, Scoring: scoring, Controls: controls };
  openModal(`<nav class="guide-nav" aria-label="Help topics">
    ${Object.keys(pages).map(page => `<button type="button" id="nav${page}">${page}</button>`).join('')}
    </nav><div id="guidePane"></div>`, 'How to play', 'guide');
  const pane = document.querySelector('#guidePane');
  const buttons = document.querySelectorAll('.guide-nav button');
  const field = sel => pane.querySelector(sel);
  let query = '', filter = 'all';

  function show(topic, preset) {
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.id === 'nav' + topic));
    pane.innerHTML = pages[topic];
    pane.dataset.topic = topic;
    pane.tabIndex = topic === 'Cards' ? -1 : 0;
    pane.scrollTop = 0;
    if (topic === 'Rules') {
      field('#replayTutorial').onclick = startTutorial;
      field('#seeBlocked').onclick = () => show('Cards', 'blocked');
      field('#seeTricks').onclick = () => show('Cards', 'trick');
    } else if (topic === 'Scoring') mountScoring();
    else if (topic === 'Cards') {
      const search = field('#guideSearch'), select = field('#guideFilter');
      const list = field('#guideList'), clear = field('#guideClear');
      function refresh() {
        query = search.value;
        filter = select.value;
        const matches = searchCards(query, filter);
        field('#guideCount').textContent = matches.length
          ? `${matches.length} entr${matches.length === 1 ? 'y' : 'ies'}`
          : 'No matching cards';
        field('#guideEmpty').hidden = !!matches.length;
        list.hidden = !matches.length;
        list.innerHTML = matches.map(match => entry(match, filter)).join('');
        list.scrollTop = 0;
        clear.hidden = !query && filter === 'all';
      }
      search.oninput = select.onchange = refresh;
      clear.onclick = () => show('Cards', 'all');
      select.value = preset || filter;
      search.value = preset ? '' : query;
      refresh();
      if (preset) search.focus();
    }
  }
  for (const b of buttons) b.onclick = () => show(b.textContent);
  show(initial, initial === 'Cards' ? 'all' : null);
}
