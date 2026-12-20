// The engine has already valued each card. Group those public values for
// display so exchanges, returned cards and other players' piles agree.
import { CATEGORIES, NOBLE_BY_ID } from '../shared/cards.js?v=20261220t';
import { portraits } from '../shared/portraits.js';
import { chain, esc, glyph, icon, signed, symbols } from './ui.js?v=20261220t';

const info = c => NOBLE_BY_ID[c.uid.slice(2)];
const points = n => `${n} point${Math.abs(n) === 1 ? '' : 's'}`;
const count = n => `${n} figure${n === 1 ? '' : 's'}`;
const subtotal = rows => rows.reduce((sum, row) => sum + row.value, 0);

export function scoreGroups(player) {
  const groups = [];
  for (const color of ['purple', 'blue', 'red', 'green', 'grey']) {
    const cards = player.pile.filter(c => c.color === color);
    if (!cards.length) continue;
    const rows = [];
    let security, pair;
    for (const c of cards) {
      const d = info(c);
      if (d.pts === 'guards') {
        if (!security) {
          security = { cards: [c], name: c.name, value: 0 };
          rows.push(security);
        }
        security.value += c.pts;
        security.note = `${c.pts} in the set · ${c.pts} each`;
      } else if (d.effect === 'pair') {
        if (!pair) {
          pair = { cards: [c], name: c.name, note: c.fx, value: c.pts };
          rows.push(pair);
        } else {
          pair.cards.push(c);
          pair.name += ' & ' + c.name;
          pair.value += c.pts;
          pair.note = 'Pair bonus · +2 on each';
        }
      } else {
        let note;
        if (color === 'grey' && c.pts === 1) note = 'Numb Public · +1 per grey';
        else if (d.pts === 'tragic') note = `${cards.length} grey · −1 each`;
        rows.push({ cards: [c], name: c.name, note, value: c.pts });
      }
    }
    groups.push({ color, title: CATEGORIES[color].label, rows, total: subtotal(rows) });
  }
  // Figure rows come first. Only effects that add points or penalties
  // have rows of their own. Numb Public is included on each grey figure.
  const effects = player.breakdown.slice(player.pile.length).map(b => ({ name: b.label, value: b.value }));
  if (effects.length) groups.push({ color: 'effects', title: 'Face-up tricks', rows: effects, total: subtotal(effects) });
  return groups;
}

function entry({ cards, name, value, note }) {
  const faces = cards?.map(c => `<img src="${portraits[c.uid.slice(2)].src}" width="44" height="44" alt="">`).join('');
  return `<li class="score-entry">
    <span class="score-faces">${faces || icon('quill')}</span>
    <span>${esc(name)}${note ? `<small>${cards.length > 1 ? chain : ''}${esc(note)}</small>` : ''}</span>
    <span class="num">${signed(value)}</span>
  </li>`;
}

export function scoreDetails(v, seat) {
  const player = v.players[seat];
  const groups = scoreGroups(player).map(({ color, title, rows, total }) => `<section class="score-group c-${color}">
    <h3>${color === 'effects' ? icon('cards') : glyph(symbols[color][1])}
      ${esc(title)}<span class="num">${signed(total)}</span>
    </h3>
    <ul>${rows.map(entry).join('')}</ul>
  </section>`);
  const daily = v.dayResults.map(d => ({ day: d.day, value: d.deltas[seat] }));
  if (v.phase !== 'gameover') {
    const prior = v.dayResults.at(-1)?.totals[seat] ?? 0;
    daily.push({ day: v.day, value: player.score - prior });
  }
  const days = daily.map(d => `<span>Day ${d.day} <b class="num">${signed(d.value)}</b></span>`).join('');
  return `<div class="score-heading" aria-live="polite">
      <h2>${esc(player.name)} · ${points(player.score)}</h2>
      <span>${count(player.pile.length)} collected</span>
    </div>
    <div class="breakdown-body">
      ${daily.length > 1 ? `<div class="day-split">${days}</div>` : ''}
      ${groups.join('') || `<div class="empty-pile">${icon('cards')}<strong>No scoring cards yet</strong>
        Depose a figure or play a scoring trick to start this pile.</div>`}
    </div>`;
}

export function daySummary(v, day) {
  const standings = day.totals.map((total, i) => ({ total, i })).sort((a, b) => b.total - a.total);
  const totals = standings.map(({ total, i }) => `<li>
      <strong>${esc(v.players[i].name)}</strong>
      <span class="num">${total} total <small>${signed(day.deltas[i])} today</small></span>
    </li>`).join('');
  return `<div class="new-day">
    <ul class="standings">${totals}</ul>
    <h3>${icon('sun')} ${esc(v.players[v.current].name)} opens Day ${v.day}</h3>
    <p>${count(v.line.length)} in line. Keep your hand, face-up effects and score pile.</p>
    <button type="button" class="btn primary" id="continueDay">Back to the table ${icon('right')}</button>
  </div>`;
}

// Use the winners' own high cards as the ornament on the final certificate.
function award(v) {
  const cards = v.winners.flatMap(i => v.players[i].pile).sort((a, b) => b.pts - a.pts);
  const paths = [...new Set(cards.map(c => portraits[c.uid.slice(2)].src))];
  const face = i => paths.length < 2 ? '' : `<img src="${paths[i]}" width="64" height="64" alt="">`;
  return `<div class="award" aria-hidden="true">
    ${face(0)}<span class="victory-medal">${icon('crown')}</span>${face(1)}
  </div>`;
}

export function finalScores(v, rematch, exit) {
  const order = v.players.map((p, i) => ({ p, i }))
    .sort((a, b) => b.p.score - a.p.score || b.p.pile.length - a.p.pile.length);
  const winners = v.winners.map(i => esc(v.players[i].name)).join(' &amp; ');
  const best = order[0].p;
  const tied = best.score === order[1].p.score;
  const outcome = v.winners.length > 1 ? `${points(best.score)} and ${count(best.pile.length)} each`
    : tied ? `Tied at ${points(best.score)}. Figures collected break the tie, ${best.pile.length} to ${order[1].p.pile.length}.`
    : `${points(best.score)} · ${count(best.pile.length)} collected`;
  const rows = order.map(({ p, i }) => `<tr class="${v.winners.includes(i) ? 'winner' : ''}">
      <td><button type="button" data-pile="${i}" aria-label="View ${esc(p.name)}’s score pile">
        ${v.winners.includes(i) ? icon('crown') : ''}${esc(p.name)}${icon('right')}</button></td>
      <td class="num">${p.pile.length}</td><td class="num">${p.score}</td>
    </tr>`).join('');
  return `<div class="victory">
      ${award(v)}
      <h2>${winners} ${v.winners.length > 1 ? 'share the win' : 'wins the Revolution'}</h2>
      <p>${outcome}</p>
    </div>
    <table class="score-table">
      <thead><tr><th>Player</th><th>Deposed</th><th>Points</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="score-guide">Select a name for the daily breakdown.</p>
    <div class="result-actions">
      ${rematch ? `<button class="btn primary" type="button" id="rematchBtn" aria-label="Play again with the same players">${icon('repeat')}Play again</button>` : ''}
      <button class="btn${rematch ? '' : ' primary'}" type="button" id="againBtn">${esc(exit)}</button>
    </div>`;
}
