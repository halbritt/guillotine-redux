// The confirmation, keyboard description and hold tip all come from the
// same public forecast. Values include changes to earlier cards in a pile.
import { NOBLE_BY_ID } from '../shared/cards.js?v=20261220u';
import { previewCollection } from '../shared/engine.js?v=20261220u';
import { portraits } from '../shared/portraits.js';
import { esc, icon, signed, trickType } from './ui.js?v=20261220u';

function portrait(c) {
  return `<img class="c-${c.color}" src="${portraits[c.uid.slice(2)].src}" width="44" height="44" alt="">`;
}

function collectionEffect(c, player, pile, tricks) {
  const def = NOBLE_BY_ID[c.uid.slice(2)];
  const effects = [];
  function extraDraw(text) {
    if (!tricks.available) {
      if (!effects.length) effects.push('No bonus cards left to draw.');
      return;
    }
    tricks.available--;
    tricks.held++;
    effects.push(text);
  }
  if (c.color === 'purple' && player.faceups.some(f => f.effect === 'foreign')) extraDraw('Offshore Support draws a card.');
  if (def.effect === 'drawAction') extraDraw('Draw another Action card.');
  if (def.effect === 'discardAction' && tricks.held) {
    tricks.held--;
    tricks.available++;
    effects.push('Discard an Action card.');
  }
  if (def.effect === 'endDay') effects.push('End the day after this turn. No more figures are collected.');
  if (def.effect === 'collectNext') effects.push('Also take the next figure if present.');
  if (def.pts === 'guards') {
    const count = pile.filter(item => NOBLE_BY_ID[item.uid.slice(2)].pts === 'guards').length;
    effects.push(count === 1 ? 'First in the set. Two are worth 4 together.'
      : `Security set · ${count} × ${count} = ${count ** 2} points.`);
  }
  if (def.effect === 'pair' && pile.some(item => item.uid !== c.uid && NOBLE_BY_ID[item.uid.slice(2)].effect === 'pair')) {
    effects.push('Pair complete. Page and Brin now score 4 each.');
  }
  if (c.color === 'grey') {
    if (player.faceups.some(f => f.effect === 'indifferent')) effects.push('Numb Public makes it worth +1.');
    else if (def.pts === 'tragic') effects.push('Worth −1 for every grey figure, including this one.');
    else if (pile.some(item => item.uid === 'n:tragic')) effects.push('The Whistleblower also loses 1 point.');
  }
  for (const f of player.faceups) {
    if (f.effect === 'support' && f.color === c.color) effects.push(`${f.name} adds 1 point.`);
  }
  return effects.join(' ');
}

function collectionRows({ view, recipient = view.current, draw }, card) {
  const player = view.players[recipient];
  const { cards, total, gain, hiddenDraw } = previewCollection(view, recipient);
  const pile = [...player.pile];
  // Count cards only. A double collection happens after the trick
  // reaches the discard pile, but a gift resolves before that.
  const spent = card?.effect === 'collectExtra' ? 1 : 0;
  const tricks = { held: player.handCount - spent, available: view.actionDeck + view.actionDiscard.length + spent };
  const rows = cards.map(c => {
    if (!c.redirect) pile.push(c);
    const effect = c.redirect ? `${player.name} must pass it to a rival, whose pile determines its value.`
      : collectionEffect(c, player, pile, tricks);
    const price = c.redirect ? 'Pass on' : signed(c.gain);
    const item = `<strong>${esc(c.name)}</strong>` + (effect ? ` <span>${esc(effect)}</span>` : '');
    const grey = c.color === 'grey' && !c.redirect ? '<span class="visually-hidden">grey, </span>' : '';
    return `<span class="review-card">${portrait(c)}<span class="review-item">${item}</span> `
      + `<span class="review-points${c.gain < 0 ? ' loss' : ''}">${grey}${price}</span></span>`;
  });
  if (hiddenDraw) {
    rows.push(`<span class="review-card hidden-draw">${icon('cards')}<span>Also take the hidden top figure. Its value and effects are unknown.</span></span>`);
  }
  const result = [];
  if (!cards.length) rows.push('End the turn without taking a figure.');
  else {
    const score = `${esc(player.name)} goes from ${player.score} to ${total} (${signed(gain)}).`;
    result.push(`<strong class="review-score">${hiddenDraw ? 'Before the hidden draw · ' : ''}${score}</strong>`);
  }
  if (draw) {
    const after = hiddenDraw ? 'The draw step is automatic.' : tricks.available ? 'Draw automatically afterward.' : 'No tricks left to draw.';
    result.push(`<span class="review-after">${icon('cards')}${after}</span>`);
  }
  return `<span class="review-figures">${rows.join(' ')}</span> <span class="review-result">${result.join(' ')}</span>`;
}

export function reviewMarkup({ question, detail, collection, card, figure, order }) {
  const symbol = card ? trickType(card)[0] : null;
  const heading = `<strong class="review-question">${symbol ? icon(symbol) : ''}${esc(question)}</strong>`;
  const copy = detail ? `<span class="review-detail">${esc(detail)}</span>` : '';
  const art = figure ? portrait(figure) : '';
  const sequence = order ? `<span class="review-order" aria-hidden="true">${order.map((c, i) =>
    `<span>${portrait(c)}<b>${i === 0 ? 'Front' : i + 1}</b></span>`).join('')}</span>` : '';
  return `<span class="review-lead">${art}<span>${heading} ${copy}</span>${sequence}</span>`
    + (collection ? ' ' + collectionRows(collection, card) : '');
}
