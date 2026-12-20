// The same public history is available to each seat. Use the annotations
// from the move itself, even if the line or the value of a set has changed.
import { ACTION_BY_ID, NOBLE_BY_ID } from '../shared/cards.js?v=20261220u';
import { portraits } from '../shared/portraits.js';
import { esc, icon, signed, trickType } from './ui.js?v=20261220u';

export const logPanel = `<div class="guide-nav" id="logFilters" role="group" aria-label="Show events">
    <button type="button" data-filter="all" aria-pressed="true">All</button>
    <button type="button" data-filter="trick" aria-pressed="false">Tricks</button>
    <button type="button" data-filter="figure" aria-pressed="false">Collections</button>
  </div>
  <div class="log-caption">
    <span id="logCount" role="status"></span>
    <span id="logOrder">Latest first</span>
    <button type="button" id="logLatest" hidden>Back to latest ${icon('down')}</button>
  </div>
  <div class="proceedings public-events" role="region" aria-label="Recent public events" tabindex="0"></div>`;

function portrait(id) {
  return `<img src="${portraits[id].src}" alt="" loading="lazy" width="44" height="44" class="c-${NOBLE_BY_ID[id].color}">`;
}

// End-relative indices work for both a full local log and the recent
// window sent to a seat. The annotations are public in either case.
export function eventText({ log, logNotes }, index) {
  const note = logNotes?.at(index);
  const outcome = note?.outcomeLoggedSeparately ? '' : note?.outcome;
  return [log.at(index), outcome].filter(Boolean).join(' ');
}

function entry(text, note, filter) {
  const trick = ACTION_BY_ID[note.trick];
  if (trick) {
    const [symbol] = trickType({ ...trick, effect: trick.kind });
    const print = filter === 'trick';
    const summary = print ? note.outcome : note.outcomeLoggedSeparately ? '' : note.outcome || trick.text;
    return `<span class="log-trick">${note.subject ? portrait(note.subject) : ''}${icon(symbol)}</span>
      <div><strong>${esc(text)}</strong>
        ${summary ? `<span class="log-effect">${esc(summary)}</span>` : ''}
        ${print ? `<span class="log-rule">${icon('cards')}${esc(trick.text)}</span>` : ''}</div>`;
  }
  if (note.figure) {
    const points = Number.isInteger(note.gain) ? signed(note.gain) : '';
    // Move only the engine's trailing score into the badge. A player name
    // can contain parentheses, digits and even the same score.
    const label = points ? text.replace(/ \([+-]?\d+ pts\)\.( Nobody laughs\.)?$/, '.$1') : text;
    return `${portrait(note.figure)}<strong>${esc(label)}</strong>
      ${points ? `<span class="log-points${note.gain < 0 ? ' loss' : ''}">${points}<span class="visually-hidden"> points</span></span>` : ''}`;
  }
  const message = note.opening ? text.slice(`Day ${note.day}. `.length) : text;
  return `${icon(note.draw ? 'cards' : 'quill')}<span>${esc(message)}</span>`;
}

// Only use public events. Passing on the Mascot adds a second entry for
// the same figure. Count it once, when a player finally scores it.
export function skippedMoves(notes, after) {
  const events = notes.filter(note => note.id > after);
  const figures = events.filter(note => note.figure && Number.isInteger(note.gain));
  const tricks = events.filter(note => note.trick).length;
  if (figures.length < 2) return '';
  const faces = figures.slice(-4).map(note => portrait(note.figure)).join('');
  return `<li class="skip-recap"><span>${faces}</span>
    ${figures.length} collected · ${tricks} trick${tricks === 1 ? '' : 's'}</li>`;
}

// A shared screen uses only the public front and the same events a
// spectator can see. Never display the reason for a private handoff.
export function handoffSummary({ line, day, log, logNotes }) {
  const front = line[0];
  const header = `<div class="pass-label">
    <span>${icon('lock')}Hands hidden</span><span>${icon('sun')}Day ${day} / 3</span></div>`;
  const figure = front ? `<div class="pass-front">${portrait(front.uid.slice(2))}
    <div><small>Front of the line</small><strong>${esc(front.name)}</strong></div></div>` : '';
  const events = log.slice(-3).reverse().map((text, index) => {
    const note = logNotes?.at(-1 - index) || {};
    return `<li>${entry(text, note, 'all')}</li>`;
  });
  return header + figure + `<h3>Recent moves</h3>
    <ol class="public-events" aria-label="Public events, newest first">${events.join('')}</ol>`;
}

export function logEvents({ log, logNotes, day }, filter) {
  let html = '', section, count = 0;
  for (let i = log.length - 1; i >= 0; i--) {
    const note = logNotes?.[i] || { id: i + 1, day };
    if (filter !== 'all' && !note[filter]) continue;
    if (section !== note.day) {
      section = note.day;
      html += `${count ? '</ol>' : ''}<h3>${icon('sun')} Day ${section}</h3><ol>`;
    }
    html += `<li data-event="${note.id}">${entry(log[i], note, filter)}</li>`;
    count++;
  }
  const empty = filter === 'figure' ? 'No collections in recent moves.' : 'No tricks in recent moves.';
  return { count, html: count ? html + '</ol>' : `<p class="log-empty">${empty}</p>` };
}

export function renderLog(view, filter) {
  const list = document.querySelector('.proceedings');
  const buttons = document.querySelectorAll('#logFilters button');
  const top = list.getBoundingClientRect().top;
  // Keep an older entry at the same height while another player moves.
  // The fixed region and controls retain keyboard focus during a refresh.
  const anchor = !filter && list.scrollTop > 1 &&
    [...list.querySelectorAll('li')].find(el => el.getBoundingClientRect().bottom > top);
  const offset = anchor && anchor.getBoundingClientRect().top - top;
  filter ||= document.querySelector('#logFilters [aria-pressed="true"]').dataset.filter;
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    button.onclick = () => renderLog(view, button.dataset.filter);
  }
  const { html, count } = logEvents(view, filter);
  const total = view.log.length;
  document.querySelector('#logCount').textContent =
    `${filter === 'all' ? '' : count + ' of '}${total} recent event${total === 1 ? '' : 's'}`;
  // A shorter filtered result should not move the buttons under a thumb.
  if (filter === 'all') list.style.height = '';
  else if (!list.style.height) list.style.height = list.clientHeight + 'px';
  list.innerHTML = html;
  const kept = anchor && list.querySelector(`[data-event="${anchor.dataset.event}"]`);
  if (kept) list.scrollTop += kept.getBoundingClientRect().top - list.getBoundingClientRect().top - offset;
  else list.scrollTop = anchor ? list.scrollHeight : 0;
  const latest = document.querySelector('#logLatest');
  const order = document.querySelector('#logOrder');
  latest.onclick = () => {
    list.scrollTop = 0;
    list.focus({ preventScroll: true });
  };
  list.onscroll = () => {
    latest.hidden = list.scrollTop <= 1;
    order.hidden = !latest.hidden;
  };
  list.onscroll();
}
