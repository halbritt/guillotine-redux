// The table, the hand list and the card tips share a single preview.
// Only the engine commits a move. Never use another player's private cards.
import { CATEGORIES, NOBLE_BY_ID } from '../shared/cards.js?v=20261220r';
import { esc, icon, NEED_PLAYER, symbols, trickType } from './ui.js?v=20261220r';

export const NEED_NOBLE = ['moveF', 'moveB', 'toFront', 'discardNoble', 'replaceNoble'];

function matchesFigure(card, figure) {
  if (card.match === 'marie') return figure.uid === 'n:marie';
  if (card.match === 'blue') return figure.color === 'blue';
  if (card.match === 'guard') return NOBLE_BY_ID[figure.uid.slice(2)].pts === 'guards';
  return !card.color || card.color === figure.color;
}

export function figureLegal(v, figure, card, tutorial) {
  if (!card) return false;
  if (tutorial && v.day === 1 && !v.players[0].pile.length && figure.uid !== 'n:duke') return false;
  const line = v.actionLine || v.line;
  const at = line.findIndex(x => x.uid === figure.uid);
  if (at < 0 || !matchesFigure(card, figure)) return false;
  if (card.effect === 'moveF' || card.effect === 'moveB') {
    const max = card.effect === 'moveF' ? at : line.length - 1 - at;
    return card.mode === 'exact' ? max >= card.dist : max >= 1;
  }
  return card.effect !== 'toFront' || at > 0;
}

export function playerLegal(v, i, effect) {
  if (effect === 'callous') return true; // May sit in front of anyone, including you.
  if (i === v.you) return false;
  const p = v.players[i];
  if (effect === 'missingHeads' || effect === 'missed') return p.pile.length > 0;
  if (effect === 'peekDiscard') return p.handCount > 0;
  return true;
}

export function spyMoves(v) {
  return !!v.actionLine?.some((c, i) => c.uid !== v.line[i].uid);
}

function blocked(label, reason) {
  return { label, reason };
}

function turnBlock(v, tutorial) {
  const front = v.line[0];
  if (v.phase === 'gameover') return blocked('Final hand', 'The game is over.');
  if (v.pendingChoice) return v.pendingChoice.yours
    ? blocked('Decide first', 'Finish your open decision before choosing a trick.')
    : blocked('Waiting', 'Waiting for another player to finish a decision.');
  if (v.current !== v.you) return blocked('Waiting', `It is ${v.players[v.current].name}'s turn. Check the Log for recent moves.`);
  if (v.phase === 'collect') return v.skipCollect || !front
    ? blocked('End turn', 'Your trick step is spent. Choose End turn to draw.')
    : blocked('Depose next', 'Your trick step is spent. Choose Depose to take the front figure.');
  if (v.actionsLeft <= 0) return blocked('Embargoed', 'Embargoed this turn. Choose Depose to take the front figure.');
  if (front?.uid.startsWith('n:judge')) return blocked('Judge first', `${front.name} (Unpopular Judge) is at the front — no Action cards may be played. Choose Depose instead.`);
  if (tutorial && v.day === 1 && v.players[0].pile.length) return blocked('Skip Action', 'Choose Skip Action (S) to keep your hand for later.');
  return null;
}

function cardBlock(v, c, tutorial) {
  if (c.line && v.players.some(p => p.faceups.some(f => f.effect === 'callous'))) {
    return blocked('Locked Replies', 'Locked Replies blocks tricks that change the line.');
  }
  if (tutorial && v.day === 1 && c.uid !== 'a:posted#0') {
    return blocked('Guided turn', 'Choose Posted Through It (2) to bring Larry Ellison forward.');
  }
  const line = v.actionLine || v.line;
  if (line.length < 2 && ['rearrange4', 'frontToBack', 'collectExtra', 'shuffleFirst5', 'shuffleLine', 'reverseLine', 'escape'].includes(c.effect)) {
    return blocked('Needs 2 figures', 'It needs at least two figures in the line.');
  }
  if (['replaceNoble', 'peekAdd', 'addNobles'].includes(c.effect) && !v.nobleDeck) {
    return blocked('Deck empty', 'The figure deck is empty.');
  }
  if (NEED_NOBLE.includes(c.effect) && !line.some(n => figureLegal(v, n, c, tutorial))) {
    if (!line.length) return blocked('Line empty', 'The line is empty.');
    const target = line.find(figure => matchesFigure(c, figure));
    if (!target) {
      if (c.match === 'marie') return blocked('No Jeff Bezos', 'Jeff Bezos is not in the line.');
      if (c.match === 'guard') return blocked('No Security', 'There is no Private Security in the line.');
      const color = c.color || c.match;
      return blocked(`No ${symbols[color][0]}`, `There is no ${color} (${CATEGORIES[color].label}) figure in the line.`);
    }
    const spy = spyMoves(v) ? 'Erik Prince slips to the back first. ' : '';
    if (c.mode === 'exact') {
      const distance = `${c.dist} ${c.dist === 1 ? 'place' : 'places'}`;
      return blocked(`Needs ${distance}`, `${spy}No figure can move exactly ${distance}.`);
    }
    const end = c.effect === 'moveB' ? 'back' : 'front';
    return blocked(`Already at ${end}`, `${spy}${target.name} is already at the ${end}.`);
  }
  if (NEED_PLAYER.includes(c.effect) && !v.players.some((_, i) => playerLegal(v, i, c.effect))) {
    return c.effect === 'peekDiscard' ? blocked('Hands empty', 'No rival has an Action card in hand.')
      : blocked('No rival pile', 'No rival has a figure in their pile.');
  }
  if (c.effect === 'twist' && !v.players.some(p => p.faceups.length)) {
    return blocked('No effects', 'There are no face-up effects to remove.');
  }
  if (c.effect === 'clerical' && (!v.players[v.you].pile.length || !v.players.some(p => !p.isYou && p.pile.length))) {
    return blocked('Needs two piles', 'You and a rival each need a figure in your piles.');
  }
  if (c.effect === 'takeDiscard' && !v.actionDiscard.length) return blocked('Discard empty', 'The Action discard is empty.');
  return null;
}

// A new trick can come from a draw, a discard pile or another hand.
// Compare private snapshots of this seat only. Forget earlier marks when
// the player acts, and never carry a hand through a pass-and-play cover.
export function newTricks(previous, view, marked = new Set()) {
  const seat = view.you;
  const hand = view.players[seat]?.hand;
  if (!previous || previous.you !== seat || !hand || view.phase === 'gameover') return new Set();
  const before = previous.players[seat]?.hand;
  if (!before) return new Set();
  const known = new Set(before.map(c => c.uid));
  const acting = previous.current === seat && previous.phase === 'action' && !previous.pendingChoice;
  return new Set(hand.filter(c => !known.has(c.uid) || (!acting && marked.has(c.uid))).map(c => c.uid));
}

export function handFor(v, tutorial = false, fresh = new Set()) {
  const hand = v.players[v.you]?.hand || [];
  const discarding = !!v.pendingChoice?.yours && v.pendingChoice.type === 'discardAction';
  const hold = discarding || !hand.length ? null : turnBlock(v, tutorial);
  const cards = hand.map((card, index) => ({
    card, position: index + 1, fresh: fresh.has(card.uid), block: discarding ? null : hold || cardBlock(v, card, tutorial),
  }));
  const available = cards.filter(item => !item.block).length;
  return { cards, hold, discarding, available };
}

export const handPanel = `<div id="trickFilters" class="guide-nav" role="group" aria-label="Show tricks">
    <button type="button" data-show="all" aria-pressed="true"></button>
    <button type="button" data-show="playable" aria-pressed="false"></button>
  </div>
  <p id="handNote" role="status"></p>
  <ol id="trickIndex" aria-label="Cards in your hand" tabindex="0"></ol>`;

function trickRow({ card, position, block, fresh }, common, selected) {
  const [symbol, label] = trickType(card);
  const chosen = selected === card.uid;
  const heading = `<span class="trick-key">${position}</span>
    <span class="trick-copy">${fresh ? '<span class="fresh-tag">New</span>' : ''}<strong>${esc(card.name)}</strong>${esc(card.text)}
      ${block && !common ? `<span class="trick-reason">${icon('lock')}${esc(block.reason)}</span>` : ''}
      ${chosen ? '<span class="trick-chosen">Selected</span>' : ''}</span>`;
  if (block) return `<li><div class="trick-row inactive">${heading}</div></li>`;
  return `<li><button type="button" class="trick-row" data-pick="${esc(card.uid)}" data-symbol="${symbol}"
    ${chosen ? 'aria-current="true"' : ''}>${heading}
    <span class="trick-kind">${icon(symbol)}<span class="visually-hidden">${label}</span></span>
  </button></li>`;
}

export function renderHandList(hand, selected, focusElement) {
  const { cards, hold, discarding, available } = hand;
  const filters = document.querySelector('#trickFilters');
  const list = document.querySelector('#trickIndex');
  const [all, playable] = filters.children;
  const focused = document.activeElement;
  const current = focused.dataset.pick;
  filters.hidden = !available || discarding || available === cards.length;
  const filtered = !filters.hidden && playable.getAttribute('aria-pressed') === 'true';
  all.textContent = 'All · ' + cards.length;
  playable.textContent = 'Playable · ' + available;
  all.setAttribute('aria-pressed', String(!filtered));
  playable.setAttribute('aria-pressed', String(filtered));
  // A shared rule (for example, a guided turn) only needs to appear once.
  const reasons = new Set(cards.filter(item => item.block).map(item => item.block.reason));
  const common = hold?.reason || (reasons.size === 1 && cards.length - available > 1 ? [...reasons][0] : '');
  const note = filtered ? 'Choose a playable trick to review it.' : common || (discarding ? 'Choose a card to review for discard.'
    : !cards.length ? 'You have no tricks left.'
    : available ? 'Choose a trick to review it before playing.'
    : 'No trick is playable. Choose Skip Action or Depose.');
  document.querySelector('#handNote').textContent = note;
  const top = list.scrollTop;
  list.innerHTML = cards.filter(item => !filtered || !item.block)
    .map(item => trickRow(item, common, selected)).join('');
  list.scrollTop = top;
  if (current || (filters.hidden && filters.contains(focused))) {
    const buttons = [...list.querySelectorAll('button')];
    focusElement(buttons.find(b => b.dataset.pick === current) || buttons[0] || list);
  }
}
