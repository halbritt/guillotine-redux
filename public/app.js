import { createTutorial } from '/shared/tutorial.js?v=20261220u';
import { createGame, viewFor, previewCollection, scorePublicPile, playAction, endActionPhase, doCollect, resolveChoice } from '/shared/engine.js?v=20261220u';
import { botStep } from '/shared/ai.js?v=20261220u';
import { actingSeat, advanceBots } from './pace.js?v=20261220u';
import { CATEGORIES, NOBLE_BY_ID } from '/shared/cards.js?v=20261220u';

import { portraits } from '/shared/portraits.js';
import { createSounds, turnSounds } from './sounds.js?v=20261220u';
import { createTooltips } from './tooltips.js?v=20261220u';
import { chain, esc, glyph, icon, signed, symbols, NEED_PLAYER, trickType } from './ui.js?v=20261220u';
import { reviewMarkup } from './confirmation.js?v=20261220u';
import { daySummary, finalScores, scoreDetails } from './scores.js?v=20261220u';
import { deckPanel, renderDiscards } from './discards.js?v=20261220u';
import { openGuide } from './guide.js?v=20261220u';
import { eventText, handoffSummary, logPanel, renderLog, skippedMoves } from './log.js?v=20261220u';
import { figureLegal, handFor, handPanel, NEED_NOBLE, newTricks, playerLegal, renderHandList, spyMoves } from './hand.js?v=20261220u';
import { createSeatBar, playerName } from './players.js?v=20261220u';
import { inviteCode, joinNote, limitBots, renderLobby, roomCode, setupInvite, setupJoin } from './lobby.js?v=20261220u';
import { guideTarget, lessonStep, practiceCue, practiceSummary } from './lesson.js?v=20261220u';
import { createReader } from './reader.js?v=20261220u';
import { setupGallery } from './gallery.js?v=20261220u';

const $ = (s) => document.querySelector(s);
function preference(key) {
  try { return localStorage.getItem('gr-' + key); } catch { return null; }
}
function savePreference(key, value) {
  try { localStorage.setItem('gr-' + key, String(value)); } catch { /* Session only. */ }
}

const tips = createTooltips($('#tableTip'));
const sounds = createSounds();
const botDelays = { relaxed: 2000, normal: 1000, quick: 300, manual: null };
let botPace = preference('bot-pace');
if (!Object.hasOwn(botDelays, botPace)) botPace = 'normal';
let tipsEnabled = preference('tips') !== 'false';
let level = Math.min(100, Math.max(1, Number(preference('volume')) || 55));
let muted = preference('muted') === 'true' || !sounds.supported;
tips.setEnabled(tipsEnabled);
function syncSound() {
  sounds.setVolume(muted ? 0 : level);
  $('#soundBtn').setAttribute('aria-pressed', String(!muted));
  if ($('#effects')) {
    $('#effects').checked = !muted;
    $('#volume').value = muted ? 0 : level;
    $('#volumeLabel').textContent = $('#volume').value + '%';
    $('#sampleSound').disabled = muted;
  }
}
function changeVolume(value) {
  if (!sounds.supported) return;
  muted = value === 0;
  if (!muted) level = value;
  savePreference('muted', muted);
  savePreference('volume', level);
  syncSound();
  sounds.unlock();
}
function toggleSound() {
  changeVolume(muted ? level : 0);
  sounds.play('turn');
}
$('#soundBtn').disabled = !sounds.supported;
$('#soundBtn').onclick = toggleSound;
syncSound();
document.addEventListener('click', sounds.unlock, true);
document.addEventListener('keydown', e => {
  if (!e.repeat && !e.altKey && !e.metaKey && !e.ctrlKey && !e.target.matches('input, textarea, select')) sounds.unlock();
}, true);
document.addEventListener('visibilitychange', () => { if (document.hidden) sounds.silence(); });

const screens = { home: $('#screen-home'), lobby: $('#screen-lobby'), game: $('#screen-game') };
function show(name) {
  if (screens[name].hidden) window.scrollTo(0, 0);
  document.body.dataset.screen = name;
  $('#logBtn').hidden = name !== 'game';
  $('#handoff').hidden = true;
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== name;
  $('#homeBtn').hidden = name === 'home';
  if (name === 'home') selectMode(null);
}
let toastTimer = null;
function fail(msg) {
  tips.clear();
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 6000);
}
function clearToast() {
  clearTimeout(toastTimer);
  $('#toast').hidden = true;
  $('#toast').textContent = '';
}
document.addEventListener('pointerdown', clearToast, true);
function announce(msg) { $('#srLive').textContent = msg; }

// ---------------- drivers ----------------
// Both modes speak one vocabulary: takeMove({type, cardUid, payload}) and a
// stream of personalized views. Solo runs the engine in-page.

let driver = null;
let view = null;
let sel = null; // in-progress targeting {uid, effect, noble?, player?, mine?, order?}
let confirmation = null;
let moving = false;
let dayShown = 0;
let tutorial = false;
let lessonDone = false;
let returnRoom = null;
let returnLocal = null;
let protectUntil = 0;
let lastLog = [];
let actionNote = '';
let freshTricks = new Set();
let pinnedDraw;
const actionLine = () => view.actionLine || view.line;


function makeSoloDriver(name, botCount, { lesson = false, seats = [] } = {}) {
  const botNames = ['Madame Defarge-Bot', 'Sans-Culotte-Bot', 'Citoyen Bot', 'Robespierre-Bot'];
  const players = [{ id: 'you', name, type: 'human' }];
  for (const seat of seats) players.push({ id: 'seat' + players.length, name: seat, type: 'human' });
  for (let i = 0; i < botCount; i++) players.push({ id: 'bot' + i, name: botNames[i], type: 'bot' });
  const state = lesson ? createTutorial(name) : createGame({ players, seed: (Date.now() % 2147483647) >>> 0 });
  let revealed = null;
  const activeSeat = () => actingSeat(state);
  let timer = null;
  const d = {
    you: 0,
    rematch: lesson ? null : () => makeSoloDriver(name, botCount, { seats }),
    emit(skipped) {
      d.skippedAfter = skipped?.day === state.day ? skipped.id : null;
      const who = activeSeat();
      if (seats.length && state.phase !== 'gameover' && state.players[who].type === 'human' && revealed !== who) {
        revealed = null;
        // The next seat sees a cover instead of a rendered frame. Sound the
        // public move once, without looking at either private hand.
        const table = viewFor(state);
        if (view) sounds.play(...turnSounds(view, table));
        coverFor(table.players[who].name, table, () => { revealed = who; d.emit(); });
      } else {
        if (seats.length && (revealed !== who || state.phase === 'gameover')) revealed = null;
        $('#handoff').hidden = true;
        show('game');
        onView(viewFor(state, seats.length ? revealed : 0));
      }
      d.scheduleBots();
    },
    pause() { clearTimeout(timer); revealed = null; },
    cover() { if (seats.length && revealed !== null) { revealed = null; d.emit(); } },
    move(m) {
      applyMove(state, seats.length ? revealed : 0, m);
      d.emit();
    },
    botReady() {
      return driver === d && state.phase !== 'gameover' && state.players[activeSeat()].type === 'bot'
        && !(lesson && state.day > 1 && !lessonDone);
    },
    advanceBot() { d.advance(false); },
    skipWait: botCount > 1 && !lesson ? () => d.advance(true) : null,
    advance(skip) {
      if (!d.botReady() || !$('#modal').hidden || document.hidden) return;
      clearTimeout(timer);
      const who = activeSeat();
      const start = skip && state.logNotes.at(-1);
      try {
        if (lesson && state.day === 1) applyMove(state, who, { type: state.phase === 'action' ? 'pass' : 'collect' });
        else if (skip) advanceBots(state);
        else botStep(state, who);
      } catch (e) { console.error(e); return; }
      d.emit(start);
    },
    scheduleBots() {
      clearTimeout(timer);
      if (!d.botReady() || !$('#modal').hidden || document.hidden || botPace === 'manual') return;
      const delay = lesson && state.day === 1 && botPace === 'normal' ? 500 : botDelays[botPace];
      timer = setTimeout(d.advanceBot, delay);
    },
  };
  return d;
}

function applyMove(state, idx, m) {
  if (m.type === 'play') playAction(state, idx, m.cardUid, m.payload || {});
  else if (m.type === 'pass') endActionPhase(state, idx);
  else if (m.type === 'collect') doCollect(state, idx);
  else if (m.type === 'choice') resolveChoice(state, idx, m.payload || {});
}

async function api(path, body) {
  const r = await fetch(path, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}

function makeOnlineDriver(room) {
  const base = `/api/rooms/${room.code}`;
  const query = `?token=${encodeURIComponent(room.token)}`;
  let retry;
  const d = {
    room,
    you: room.playerIdx,
    es: null,
    emit() {},
    pause() {
      clearTimeout(retry);
      d.es?.close();
      d.es = null;
    },
    async move(m) {
      await api(`/api/rooms/${room.code}/move`, { token: room.token, move: { ...m, version: view.version } });
    },
    async replaceSeat(idx) {
      await api(`/api/rooms/${room.code}/replace`, { token: room.token, playerIdx: idx });
    },
    isHost: !!room.isHost,
    connect() {
      const stream = new EventSource(base + '/events' + query);
      let baseline = true;
      d.es = stream;
      const current = () => driver === d && d.es === stream;
      stream.addEventListener('state', (ev) => {
        if (!current()) return;
        $('#roomStatus').hidden = true;
        const snap = JSON.parse(ev.data);
        if (!snap.started) { baseline = false; renderLobby(room, snap); return; }
        // The first snapshot after rejoining is a baseline. Only open
        // a day summary when play actually crosses into another day.
        if (!view) dayShown = snap.view.dayResults?.at(-1)?.day ?? 0;
        show('game');
        if (!baseline && !view) sounds.play('deal');
        onView(snap.view, baseline);
        baseline = false;
      });
      stream.addEventListener('replaced', () => {
        if (!current()) return;
        leaveTable();
        fail('The host handed this seat to a bot.');
      });
      stream.onerror = async () => {
        if (!current()) return;
        baseline = true;
        $('#roomStatus').textContent = 'Connection interrupted. Reconnecting to the room…';
        $('#roomStatus').hidden = false;
        // EventSource retries network drops itself. A terminal error
        // hides the HTTP status, so verify the seat before discarding it.
        if (stream.readyState !== EventSource.CLOSED) return;
        const response = await fetch(base + query, { signal: AbortSignal.timeout(8000) }).catch(() => null);
        if (!current()) return;
        if (response?.status === 403 || response?.status === 404) {
          leaveTable();
          $('#joinCode').value = '';
          fail(response.status === 403
            ? 'This seat is no longer available. The host may have handed it to a bot.'
            : 'This room has expired or closed. Start a new room or join another.');
          return;
        }
        retry = setTimeout(() => { if (current()) d.connect(); }, 2000);
      };
    },
  };
  return d;
}

async function takeMove(m) {
  if (moving || !driver) return;
  const active = driver;
  moving = true;
  try {
    if (m.type === 'collect' && view.phase === 'action') {
      const before = view.version;
      await active.move({ type: 'pass' });
      // Online, the personalized SSE event can arrive after the POST.
      for (let i = 0; i < 40 && driver === active && view?.version === before; i++) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      if (driver !== active || !myTurn()) return;
      if (view.phase !== 'collect' || view.version !== before + 1) {
        fail('The table changed. Check the front and choose Depose again.');
        return;
      }
    }
    await active.move(m);
  } catch (e) {
    if (driver !== active) return;
    fail(e.message);
    sel = null;
    render();
  } finally { moving = false; }
}

// ---------------- rendering ----------------

function onView(v, baseline = false) {
  const previousLog = lastLog;
  const previous = view;
  lastLog = v.log;
  const changed = !view || view.version !== v.version || view.you !== v.you;
  if (!baseline && changed) sounds.play(...turnSounds(view, v));
  view = v;
  if (!changed) return;
  const fresh = newTricks(baseline ? null : previous, v, freshTricks);
  const arrival = [...fresh].find(uid => !freshTricks.has(uid));
  if (arrival || !fresh.has(pinnedDraw)) pinnedDraw = arrival;
  freshTricks = fresh;
  clearToast();
  sel = null;
  confirmation = null;
  let overlap = Math.min(previousLog.length, v.log.length);
  while (overlap && !previousLog.slice(-overlap).every((event, i) => event === v.log[i])) overlap--;
  const events = v.log.slice(overlap);
  if (!previous || previous.current !== v.current || previous.day !== v.day) actionNote = '';
  else if (previous.phase === 'action') actionNote = events[0] || '';
  render();
  if (events.length) {
    const recent = events.slice(-6);
    const news = recent.map((_, i) => eventText(v, i - recent.length));
    const hint = $('#coachCue')?.innerText || $('#hint').textContent;
    if (!$('#coach .practice-pile') && !recent.includes(hint)) news.push(hint);
    announce(news.join(' '));
  }
  const day = v.dayResults?.at(-1);
  if (day && day.day > dayShown && v.phase !== 'gameover') {
    dayShown = day.day;
    openModal(daySummary(v, day), `Day ${day.day} results`, 'day');
    $('#continueDay').onclick = closeModal;
  } else if ($('#inspectNav')) {
    if (v.pendingChoice?.yours && !previous?.pendingChoice?.yours) closeModal();
    else reader.refresh();
  } else if ($('#scoreContents')) {
    renderScore(Number($('#scoreContents').dataset.player));
  } else if ($('#trickIndex')) {
    refreshHandList();
  } else if ($('#discardList')) {
    if ($('#discardList[data-choose]') || v.pendingChoice?.yours) closeModal();
    else renderDiscards(v);
  } else if ($('#figureIndex')) {
    renderLineIndex();
  } else if ($('.proceedings')) {
    renderLog(v);
  }
}

const myTurn = () => view && view.phase !== 'gameover' && view.you !== null && view.current === view.you && !view.pendingChoice;

const nobleLegal = figure => figureLegal(view, figure, sel?.card, tutorial);

function cardEl(c, { mini = false, targetable = false, selected = false, block = null, muted = false, onClick = null, onInspect = inspect, showTip = true } = {}) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'card' + (mini ? ' mini' : '') + (targetable ? ' targetable' : '')
    + (selected ? ' selected' : '') + (block ? ' unplayable' : '');
  if (c.kind === 'noble') {
    const cat = CATEGORIES[c.color];
    el.classList.add('c-' + c.color);
    const id = c.uid.slice(2);
    const portrait = portraits[id];
    const [short, path] = symbols[c.color];
    const points = c.value ?? c.pts;
    const quote = c.value != null && view ? view.players[view.current] : null;
    const transfer = id === 'clown';
    const effect = quote && !transfer && c.color === 'grey' && quote.faceups.some(f => f.effect === 'indifferent')
      ? 'Numb Public gives +1.'
      : c.fx;
    const total = quote ? (transfer ? 'Pass on' : signed(c.gain) + ' now') : '';
    const pointLabel = `${points} point${Math.abs(points) === 1 ? '' : 's'}`;
    const context = quote
      ? (transfer ? 'The collector scores zero. Pass it to a rival whose pile determines its value.'
        : `For ${quote.name}, ${pointLabel} on this figure, ${signed(c.gain)} total change before triggers.`)
      : '';
    const linked = NOBLE_BY_ID[id].effect === 'pair' || NOBLE_BY_ID[id].pts === 'guards';
    el.dataset.card = c.uid;
    el.innerHTML = `<span class="crest">
        <span class="pts${/^[-−]/.test(points) ? ' neg' : ''}">${esc(points)}</span>
        <span class="cat">${short}</span>
        ${linked && !mini && !quote ? chain : ''}${glyph(path)}
      </span>
      <img class="portrait" src="${esc(portrait.src)}" alt="${esc(portrait.alt)}" width="512" height="512">
      <span class="cname">${esc(c.name)}</span>
      <span class="ctitle">${esc(c.title)}</span>
      ${effect ? `<span class="fx">${esc(effect)}</span>` : ''}
      ${quote ? `<span class="valuation" data-context="${esc(context)}">${linked ? chain : ''}${esc(total)}</span>` : ''}`;
    if (c.name.split(' ').some(word => word.length > 10)) el.classList.add('wide-word');
    el.setAttribute('aria-label', `${c.name}, ${c.title}, ${cat.label}, ${pointLabel}. ${context} ${effect || ''} ${portrait.alt}`);
  } else {
    el.dataset.card = c.uid;
    el.classList.add('action-card');
    const [symbol, label] = trickType(c);
    el.dataset.symbol = symbol;
    el.innerHTML = `<span class="cat">${icon(symbol)}${label}</span>
      <span class="cname">${esc(c.name)}</span><span class="fx">${esc(c.text)}</span>
      ${block && !muted ? `<span class="locked">${icon('lock')}${esc(block.label)}</span>` : ''}`;
    if (block) el.setAttribute('aria-description', block.reason);
    el.setAttribute('aria-label', `Action card ${c.name}: ${c.text}${block ? ' Unavailable.' : ''}`);
  }
  if (onClick && showTip) tips.bind(el, () => cardTip(c, el));
  el.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (!confirmation && !el.disabled) { focusElement(el, false); onInspect(c, el); }
  });
  el.addEventListener('keydown', e => {
    if (!e.altKey && !e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      onInspect(c, el);
    }
  });
  let hold = null;
  let held = false;
  el.addEventListener('pointerdown', e => {
    held = false;
    if (e.pointerType === 'touch' && !confirmation) hold = setTimeout(() => {
      if (!el.isConnected || el.disabled || el.closest('[inert]') || !$('#handoff').hidden) return;
      held = true;
      focusElement(el, false);
      onInspect(c, el);
    }, 550);
  });
  // Touch ends on the original card, but its synthetic click can hit
  // the backdrop of the newly opened inspector and close it again.
  el.addEventListener('touchend', e => {
    if (held && e.cancelable) e.preventDefault();
  }, { passive: false });
  for (const event of ['pointerup', 'pointercancel', 'pointerleave']) {
    el.addEventListener(event, () => { clearTimeout(hold); });
  }
  if (onClick) el.addEventListener('click', e => {
    // A long press suppresses its own pointer click. A later key or list
    // selection must still work without requiring a second pointer press.
    if ((!held || !e.detail) && !confirmation && !el.closest('[inert]')) onClick(el);
  });
  return el;
}

// Renders replace the buttons. Keep both the element and a stable way
// to find its successor if a bot or an SSE update acts under a dialog.
const roving = new Map();
function markFocus(el = document.activeElement) {
  const group = el.closest('#line, #hand, #seatNav, #players, #choice, #controls, #coach');
  return { el, group, uid: el.dataset.card, seat: el.dataset.showSeat ?? el.closest('[data-seat]')?.dataset.seat,
    role: el.dataset.focus, text: el.matches('button') ? el.textContent : '' };
}

function focusElement(el, scroll = true) {
  if (!el || el.closest('[inert]')) return;
  const chip = el.closest('.player-chip');
  if (chip) seats.show(Number(chip.dataset.seat));
  if (el.closest('[hidden]')) return;
  el.focus({ preventScroll: true });
  if (!scroll) return;
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  if (el.closest('#line')) rememberLinePosition();
  const hand = el.closest('#hand');
  if (hand) trackDraw(hand);
}

function decisionTarget() {
  return view?.pendingChoice?.yours ? $('#choice button, #hand .targetable, .target-player') : null;
}

function restoreFocus(mark, scroll = true) {
  if (!mark) return;
  const { el, group, uid, seat, role, text } = mark;
  // The top shortcut disappears if the table widens while a list is open.
  if (el.id === 'quickHand' && !el.getClientRects().length) return focusElement($('#handIndex'), scroll);
  if (el.isConnected && el !== document.body && !el.closest('[hidden], [inert]')) {
    focusElement(el, scroll);
    return;
  }
  const candidates = [...(group?.querySelectorAll('button') || [])];
  const match = candidates.find(b => {
    if (b.dataset.showSeat != null) return b.dataset.showSeat === seat;
    if (seat !== b.closest('[data-seat]')?.dataset.seat) return false;
    if (uid) return b.dataset.card === uid;
    return role ? b.dataset.focus === role : b.textContent === text;
  });
  const fallback = decisionTarget() || $('#controls .primary, #line .front, #hand button') || $('#helpBtn');
  if (match?.dataset.showSeat != null) seats.show(Number(match.dataset.showSeat));
  focusElement(match || candidates.find(b => b.tabIndex === 0) || fallback, scroll);
}

document.addEventListener('focusin', ({ target }) => {
  const row = target.closest('#line, #hand');
  if (!row || !target.dataset.card) return;
  roving.set(row.id, target.dataset.card);
  for (const card of row.querySelectorAll('button')) card.tabIndex = card === target ? 0 : -1;
});

function focusTarget() {
  if (!sel) return;
  const targets = [...document.querySelectorAll('#line .targetable')];
  const target = targets.at(-1) || $('#players button.targetable') || $('#choice .card') || $('#controls button');
  focusElement(target);
}

function previewOrder() {
  if (!sel) return view.line;
  const line = actionLine();
  if (!sel.order) return line;
  return [...sel.order.map(uid => line.find(c => c.uid === uid)), ...line.slice(sel.order.length)];
}

function moveHeldCard(to) {
  const { order, lifted } = sel;
  if (to >= 0 && to < order.length) {
    order.splice(order.indexOf(lifted), 1);
    order.splice(to, 0, lifted);
  }
}

// The numbered portraits and the full line edit the same preview.
function focusOrder(uid, inStrip) {
  const row = $('#line');
  const card = [...row.children].find(el => el.dataset.card === uid);
  if (!inStrip) return focusElement(card);
  revealInRow(row, card);
  rememberLinePosition();
  focusElement($(`#orderStrip [data-place="${sel.order.indexOf(uid) + 1}"]`));
}

function placeFigure(uid, inStrip = false) {
  const at = sel.order.indexOf(uid);
  if (at < 0) { fail('Only numbered figures may change places. Choose one of those or press Escape.'); return; }
  const moving = sel.lifted || uid;
  if (sel.lifted) {
    moveHeldCard(at);
    sel.lifted = null;
  } else sel.lifted = uid;
  render();
  focusOrder(moving, inStrip);
}

function orderStrip() {
  const strip = document.createElement('div');
  strip.id = 'orderStrip';
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', 'Arrange figures, front on the right');
  const cards = previewOrder().slice(0, sel.order.length);
  const moving = cards.find(card => card.uid === sel.lifted);
  cards.forEach((card, i) => {
    const button = document.createElement('button');
    const number = i + 1;
    const position = i ? String(number) : '1, front';
    const prompt = moving
      ? `Place ${moving.name} at position ${position}.${moving === card ? '' : ' Currently ' + card.name + '.'}`
      : `Pick up ${card.name}, position ${position}.`;
    button.type = 'button';
    button.dataset.place = number;
    button.dataset.focus = card.uid;
    button.setAttribute('aria-label', prompt);
    button.setAttribute('aria-keyshortcuts', String(number));
    button.setAttribute('aria-pressed', String(moving === card));
    button.innerHTML = `<img width="44" height="44" alt="" src="${portraits[card.uid.slice(2)].src}">
      <span>${i ? '#' + number : '1 · Front'}</span>`;
    tips.bind(button, { title: card.name, text: prompt, detail: `${number} · Position from the front` });
    button.onclick = () => placeFigure(card.uid, true);
    strip.prepend(button);
  });
  return strip;
}

// A resize can arrive before the scroll event from a jump, an arrow key
// or the Front button. Record programmatic navigation immediately.
function rememberLinePosition() {
  const line = $('#line');
  $('#frontBtn').classList.toggle('away', line.scrollLeft < line.scrollWidth - line.clientWidth - 1);
}

function showFront() {
  const line = $('#line');
  line.scrollLeft = line.scrollWidth;
  rememberLinePosition();
}

function drawnCard(hand) {
  if (pinnedDraw) return [...hand.children].find(card => card.dataset.card === pinnedDraw);
}

// Keep a new trick visible on resize. A player who scrolls or jumps
// away from it keeps their place through the other turns.
function trackDraw(row, resized = false) {
  const draw = drawnCard(row);
  if (!draw) return;
  if (resized) revealInRow(row, draw);
  const box = row.getBoundingClientRect();
  const card = draw.getBoundingClientRect();
  if (card.left < box.left - 1 || card.right > box.right + 1) pinnedDraw = undefined;
}

// The line runs from back to front. Keep the front in view on resize
// unless the player has deliberately browsed toward the back.
const updateRows = [...document.querySelectorAll('.row-tools')].map(controls => {
  const row = $('#' + controls.dataset.row);
  const [back, forward] = controls.children;
  const line = row.id === 'line';
  let lastMax;
  function update(event) {
    const max = row.scrollWidth - row.clientWidth;
    // A scroll event can precede the observer. Two quick resizes can
    // also reset scrolling but report only the original dimensions.
    const resized = event?.type === 'resize' || max !== lastMax;
    if (line && resized && !$('#frontBtn').classList.contains('away')) showFront();
    if (!line) trackDraw(row, resized);
    lastMax = max;
    controls.hidden = max <= 1;
    back.disabled = row.scrollLeft <= 1;
    forward.disabled = row.scrollLeft >= max - 1;
    if (line) rememberLinePosition();
  }
  for (const button of controls.children) {
    button.onclick = () => {
      const stride = row.children.length > 1
        ? row.children[1].offsetLeft - row.children[0].offsetLeft : row.clientWidth;
      const count = Math.max(1, Math.floor(row.clientWidth / stride) - 1);
      row.scrollBy({ left: Number(button.dataset.direction) * count * stride });
      if (line) rememberLinePosition();
      else trackDraw(row);
    };
  }
  row.addEventListener('scroll', update);
  // A viewport can change both a card's width and the number in view.
  // Recheck on the resize event too, before the next layout is painted.
  window.addEventListener('resize', update);
  new ResizeObserver(update).observe(row);
  return update;
});
$('#frontBtn').onclick = () => {
  showFront();
  focusElement($('#line .front'));
};

let renderedVersion;
const seats = createSeatBar($('#players'), $('#seatNav'), () => {
  if (view && !confirmation && NEED_PLAYER.includes(sel?.effect)) renderHints(view);
});

function render() {
  if (!view) return;
  tips.clear();
  const v = view;
  const steps = [...$('#turnSteps').children];
  // Both tricks and collections can pause for a decision. Draw is automatic.
  const collecting = v.phase === 'collect' || ['clown', 'discardAction'].includes(v.pendingChoice?.type);
  const current = v.phase === 'gameover' ? steps.length : collecting ? 1 : 0;
  steps.forEach((step, i) => {
    step.classList.toggle('done', i < current);
    if (i === current) step.setAttribute('aria-current', 'step');
    else step.removeAttribute('aria-current');
    const label = ['Action', 'Depose', 'Draw automatically'][i];
    step.setAttribute('aria-label', i < current ? label + ', complete' : label);
  });
  const previous = markFocus();
  const sameLine = renderedVersion === v.version;
  renderedVersion = v.version;
  const oldLineScroll = $('#line').scrollLeft;
  const oldHandScroll = $('#hand').scrollLeft;
  const oldPiles = new Map([...$('#players').children].map(chip =>
    [chip.dataset.seat, chip.querySelector('.pile-row')?.scrollLeft || 0]));
  // players bar
  const bar = $('#players');
  bar.innerHTML = '';
  v.players.forEach((p, i) => {
    const chip = document.createElement('div');
    const canTarget = sel && NEED_PLAYER.includes(sel.effect) && playerLegal(v, i, sel.effect)
      || v.pendingChoice?.yours && v.pendingChoice.type === 'clown' && i !== v.you;
    chip.dataset.seat = i;
    chip.className = 'player-chip' + (i === v.current ? ' active' : '') + (p.isYou ? ' you' : '') + (canTarget ? ' targetable' : '');
    chip.innerHTML = `<div class="seat-info">
      <span class="p-name">${esc(playerName(p))}</span>
      ${p.type === 'bot' ? '<span class="bot">' + icon('bot') + 'Bot</span>' : p.isYou ? '<span class="me">You</span>' : ''}
      ${i === v.current ? '<span class="visually-hidden">Current player</span>' : ''}
      </div>
      <button type="button" data-focus="score" class="p-score num scoreBtn" aria-label="${esc(p.name)}, ${p.score} points. View score breakdown.">${p.score}</button>
      <span class="counts">Hand ${p.handCount} · Pile ${p.pile.length}</span>`;
    const score = tips.bind(chip.querySelector('.scoreBtn'), () => ({
      label: 'Score pile · ' + p.pile.length + ' collected',
      title: p.name + ' · ' + p.score + (Math.abs(p.score) === 1 ? ' point' : ' points'),
      text: p.breakdown.slice(-4).map(b => b.label + '  ' + signed(b.value)).join('\n') || 'Nothing deposed yet.',
      detail: p.breakdown.length > 4 ? 'Showing the last four entries. Open for the full breakdown.' : 'Open the score breakdown',
    }));
    score.addEventListener('click', (e) => {
      e.stopPropagation();
      openScore(i);
    });
    if (driver?.isHost && driver.replaceSeat && !p.isYou && p.type !== 'bot' && v.phase !== 'gameover') {
      const rb = document.createElement('button');
      rb.type = 'button';
      rb.className = 'badge';
      rb.textContent = 'replace with bot';
      rb.dataset.focus = 'rescue';
      tips.bind(rb, { title: 'Replace ' + p.name, text: 'Give this seat to a bot. The player cannot rejoin after you confirm.' });
      rb.addEventListener('click', async (e) => {
        e.stopPropagation();
        confirmMove({ question: `Replace ${p.name} with a bot?`, detail: 'They will lose this seat permanently.' }, async () => {
          try { await driver.replaceSeat(i); } catch (err) { fail(err.message); }
        });
      });
      chip.append(rb);
    }
    if (p.faceups.length) {
      const f = document.createElement('div');
      f.className = 'faceups';
      for (const fc of p.faceups) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'badge' + (sel?.effect === 'twist' ? ' targetable' : '');
        b.textContent = fc.name;
        tips.bind(b, { label: 'Face-up effect · ' + p.name, title: fc.name, text: fc.text,
          detail: sel?.effect === 'twist' ? 'Choose this effect to remove it.' : 'Stays in play until removed.' });
        b.dataset.card = fc.uid;
        b.setAttribute('aria-label', `${fc.name}. ${fc.text}`);
        b.addEventListener('click', () => {
          if (sel?.effect === 'twist') playSel({ player: i, card: fc.uid });
          else inspect(fc);
        });
        f.append(b);
      }
      chip.append(f);
    }
    // piles (public). Clicking serves Accounting Error targeting / inspect.
    if (p.pile.length) {
      const row = document.createElement('div');
      row.className = 'pile-row';
      row.setAttribute('aria-label', p.name + '’s score pile');
      row.setAttribute('role', 'group');
      for (const pc of p.pile) {
        const canPick = sel?.effect === 'clerical'
          && ((i === v.you && !sel.mine) || (i !== v.you && sel.mine));
        row.append(cardEl(pc, {
          mini: true, targetable: !!canPick, selected: sel?.mine === pc.uid,
          onClick: el => {
            if (sel?.effect === 'clerical' && i === v.you && !sel.mine) { sel.mine = pc.uid; render(); focusTarget(); }
            else if (sel?.effect === 'clerical' && i !== v.you && sel.mine) playSel({ player: i, mine: sel.mine, theirs: pc.uid });
            else inspect(pc, el);
          },
        }));
      }
      chip.append(row);
    }
    if (canTarget) {
      const transfer = v.pendingChoice?.yours && v.pendingChoice.type === 'clown';
      const pile = transfer ? [...p.pile, { uid: 'n:clown' }] : null;
      const change = transfer ? signed(scorePublicPile({ ...p, pile }) - p.score) : '';
      const label = transfer ? `Give to ${p.name} (${change})` : `Target ${p.name}`;
      chip.prepend(btn(label, 'targetable target-player', () => {
        if (transfer) {
          const owner = v.players[v.you];
          choose({ player: i }, `Give The Laid-Off Mascot to ${p.name}?`, {
            figure: { uid: 'n:clown', color: 'grey' },
            detail: `${scoreChange(p, { pile })} ${owner.name} stays at ${owner.score}.`,
          });
        } else playSel({ player: i });
      }, () => ({
        title: label,
        text: transfer ? 'Pass the Mascot to this player.' : sel.card.text,
        detail: transfer ? scoreChange(p, { pile })
          : sel.effect === 'afterYou' ? collectionTip(v.actionLine, i)
          : sel.effect === 'swapHands' ? `Give ${v.players[v.you].handCount - 1} cards and receive ${p.handCount}.`
          : 'Review this choice before confirming.',
      })));
    }
    bar.append(chip);
    const pile = chip.querySelector('.pile-row');
    if (pile) pile.scrollLeft = oldPiles.get(chip.dataset.seat) || 0;
  });

  seats.render(v, !sameLine);
  // line (rendered back-to-front so the front sits by the guillotine)
  const lineEl = $('#line');
  lineEl.innerHTML = '';
  $('#lineMeta').innerHTML = `${icon('sun')}<strong>Day ${v.day} / 3</strong><span>${v.nobleDeck} in deck</span>${icon('down')}`;
  $('#lineIndex').hidden = !v.line.length;
  $('#lineCount').textContent = `${v.line.length} in line`;
  $('#figuresLeft').textContent = `${v.nobleDeck} figure${v.nobleDeck === 1 ? '' : 's'}`;
  $('#tricksLeft').textContent = `${v.actionDeck} trick${v.actionDeck === 1 ? '' : 's'}`;
  $('#frontBtn').hidden = !v.line.length;
  if (!v.line.length) lineEl.innerHTML = '<span class="line-empty">The line is empty — the day turns over.</span>';
  const previewLine = previewOrder();
  const orderFirst4 = new Set(previewLine.slice(0, 4).map((c) => c.uid));
  [...previewLine].reverse().forEach((c) => {
    const isFront = c.uid === previewLine[0]?.uid;
    const targetable = sel && NEED_NOBLE.includes(sel.effect) && nobleLegal(c)
      || (sel?.effect === 'rearrange4' && orderFirst4.has(c.uid));
    const elx = cardEl(c, {
      targetable: !!targetable,
      selected: sel?.noble === c.uid || sel?.lifted === c.uid,
      onClick: el => nobleClicked(c, el),
    });
    const orderSlot = sel?.order?.indexOf(c.uid) ?? -1;
    if (orderSlot >= 0) {
      const marker = document.createElement('span');
      marker.className = 'order-slot';
      marker.textContent = `#${orderSlot + 1}`;
      elx.append(marker);
      elx.setAttribute('aria-pressed', String(sel.lifted === c.uid));
      elx.setAttribute('aria-label', elx.getAttribute('aria-label') + ` New position ${orderSlot + 1}.`);
    }
    if (isFront) {
      elx.classList.add('front');
      elx.setAttribute('aria-label', elx.getAttribute('aria-label') + ' Front of line, collected next.');
    }
    lineEl.append(elx);
  });

  renderHand(v);
  renderChoice(v);
  renderControls(v);
  renderHints(v);

  // Prefer the last play or collection to the routine end-of-turn draw.
  const index = v.log.findLastIndex(m => !m.endsWith(' draws an Action card.'));
  const recent = eventText(v, index);
  const recap = myTurn() && driver.skippedAfter ? skippedMoves(v.logNotes, driver.skippedAfter) : '';
  $('#log').innerHTML = recap || (recent ? `<li>${esc(recent)}</li>` : '');
  renderCoach(v);
  lineEl.scrollLeft = sameLine ? oldLineScroll : lineEl.scrollWidth;
  const hand = $('#hand');
  hand.scrollLeft = oldHandScroll;
  if (!sameLine) {
    const first = freshTricks.size ? drawnCard(hand) : hand.querySelector('.targetable');
    if (first) {
      revealInRow(hand, first);
      roving.set('hand', first.dataset.card);
    }
  }
  for (const update of updateRows) update();
  for (const row of [$('#line'), $('#hand')]) {
    const cards = [...row.querySelectorAll('button')];
    const stop = cards.find(b => b.dataset.card === roving.get(row.id)) || (row.id === 'line' ? cards.at(-1) : cards[0]);
    for (const button of cards) button.tabIndex = button === stop ? 0 : -1;
  }
  if (v.phase === 'gameover') showGameOver(v);
  else if ($('#modal').hidden && !confirmation) {
    if (v.pendingChoice?.yours && !sameLine) focusElement(decisionTarget());
    else if (!sameLine && botPace === 'manual' && $('#botNext')) focusElement($('#botNext'));
    else if (!sameLine && myTurn() && v.phase === 'collect') focusElement($('#controls .primary'));
    else if (previous.group && !previous.el.isConnected) restoreFocus(previous, sameLine);
    else if (!sameLine && myTurn() && document.activeElement === document.body) {
      focusElement($('#line .front') || $('#controls .primary'), false);
    }
  }
}

// Scroll only this row. Scrolling the document on a deal or handoff
// would push the front figure off the screen.
function revealInRow(row, card) {
  if (!card || row.scrollWidth <= row.clientWidth) return;
  const { left, right } = card.getBoundingClientRect();
  const box = row.getBoundingClientRect();
  if (left < box.left || right > box.right) {
    row.scrollLeft += left - box.left - 8;
  }
}

function renderHand(v) {
  const hand = $('#hand');
  hand.innerHTML = '';
  const mine = v.players[v.you];
  $('#handCount').textContent = mine?.hand?.length ?? '';
  $('#handCue').textContent = '';
  $('#handIndex').disabled = !mine?.hand?.length;
  if (!mine || !mine.hand) {
    hand.innerHTML = '<span class="hand-empty">Hands are private.</span>';
    return;
  }
  const { cards, hold, discarding, available } = handFor(v, tutorial, freshTricks);
  const shortcuts = !sel?.order && sel?.effect !== 'takeDiscard';
  for (const { card: c, block, position, fresh } of cards) {
    const button = cardEl(c, {
      targetable: !block,
      selected: sel?.uid === c.uid,
      block, muted: !!hold,
      onClick: el => {
        if (discarding) { choose({ card: c.uid }, `Discard ${c.name} from your hand?`, { card: c }); return; }
        if (v.phase === 'gameover') { inspect(c, el); return; }
        if (block) { fail(block.reason); return; }
        if (sel?.uid === c.uid) { cancelSelection(); return; }
        sounds.play('pick');
        sel = { uid: c.uid, effect: c.effect, card: c };
        if (sel.effect === 'rearrange4') {
          sel.order = actionLine().slice(0, 4).map(card => card.uid);
        }
        render();
        showFront();
        focusTarget();
      },
    });
    if (position <= 9 && shortcuts) button.querySelector('.cat').dataset.position = position;
    if (fresh) {
      button.insertAdjacentHTML('beforeend', '<span class="fresh-tag">New</span>');
      button.setAttribute('aria-label', 'New. ' + button.getAttribute('aria-label'));
    }
    hand.append(button);
  }
  if (!mine.hand.length) hand.innerHTML = '<span class="hand-empty">No tricks left — the line decides.</span>';
  else if (hold) $('#handCue').innerHTML = icon('lock') + esc(hold.label);
  else if (discarding) $('#handCue').textContent = 'Discard 1';
  else {
    const shortcut = available && shortcuts ? '<span> · Press 1–9 to select</span>' : '';
    $('#handCue').innerHTML = `${available} playable${shortcut}`;
  }
  if (freshTricks.size) {
    $('#handCue').insertAdjacentHTML('afterbegin', `<strong>${freshTricks.size} new</strong> `);
  }
}

function nobleClicked(c, el) {
  if (!sel) { if (myTurn() && c.uid === view.line[0]?.uid) offerCollect(); else inspect(c, el); return; }
  if (sel.order) { placeFigure(c.uid); return; }
  if (NEED_NOBLE.includes(sel.effect)) {
    if (!nobleLegal(c)) { fail('Choose a highlighted figure or press Escape to cancel.'); return; }
    sounds.play('pick');
    sel.noble = c.uid;
    render();
    focusElement($('#controls button'));
    return;
  }
  inspect(c, el);
}

// Keep the order shown on a distance button identical to the confirmation.
function movedLine(card, figure, distance) {
  const next = [...actionLine()];
  const from = next.findIndex(c => c.uid === figure.uid);
  const to = card.effect === 'toFront' ? 0 : from + (card.effect === 'moveF' ? -distance : distance);
  next.splice(from, 1);
  next.splice(to, 0, figure);
  return { next, from, to };
}

function collectionTip(line, recipient = view.current, onFigure = false) {
  const p = view.players[recipient];
  const { cards, gain, total, hiddenDraw } = previewCollection({ ...view, line }, recipient);
  if (!cards.length) return 'No collection this turn.';
  const names = cards.map((c, i) => {
    if (c.redirect) return 'Pass on the Mascot';
    if (onFigure && i === 0) return cards.length === 1 ? 'If deposed now' : 'This figure';
    return c.name;
  }).join(' + ');
  return `${names}\n${p.name} · ${p.score} → ${total} (${signed(gain)})` +
    (hiddenDraw ? ' plus a hidden draw.' : '');
}

function movementTip(card, figure, distance) {
  const { next, from, to } = movedLine(card, figure, distance);
  return `Position ${from + 1} → ${to + 1}\nNext up · ${collectionTip(next)}`;
}

function figureTip(c, el) {
  const seat = el.closest('[data-seat]');
  if (seat) {
    const p = view.players[seat.dataset.seat];
    const row = p.breakdown[p.pile.findIndex(card => card.uid === c.uid)];
    return `${p.name}’s pile · ${signed(row.value)}${row.label.slice(c.name.length)}`;
  }
  if (c.value == null) return 'Open the portrait for a closer look.';
  const active = view.players[view.current];
  const def = NOBLE_BY_ID[c.uid.slice(2)];
  if (sel && el.closest('#line') && NEED_NOBLE.includes(sel.effect)) {
    if (!nobleLegal(c)) return 'This trick needs a highlighted figure.';
    if (['moveF', 'moveB', 'toFront'].includes(sel.effect)) {
      const at = actionLine().findIndex(n => n.uid === c.uid);
      const limit = sel.effect === 'moveF' ? at : actionLine().length - 1 - at;
      const distance = Math.min(limit, sel.card.dist || 0);
      const label = sel.card.mode === 'upto' && distance > 1 ? 'Furthest move · ' : '';
      return label + movementTip(sel.card, c, distance);
    }
    return sel.effect === 'replaceNoble' ? 'Replace this figure with a hidden draw.' : 'Remove this figure without scoring it.';
  }
  const front = el.classList.contains('front') && !view.pendingChoice && view.phase !== 'gameover';
  const set = def.pts === 'guards' ? `Security set · ${c.value} × ${c.value} = ${c.value ** 2}\n` : '';
  if (front && (!sel || sel.order)) return set + collectionTip(previewOrder(), view.current, true);
  if (def.effect === 'clown') return 'The collector gets 0 and must pass the Mascot to a rival.';
  return set + `For ${active.name} · ${signed(c.gain)} total change before triggers.`;
}

function cardTip(c, el) {
  if (c.kind === 'noble') {
    const points = c.value ?? c.pts;
    return {
      label: `${CATEGORIES[c.color].label} · ${points} point${Math.abs(points) === 1 ? '' : 's'}`,
      title: c.name,
      text: [c.title, el.querySelector('.fx')?.textContent].filter(Boolean).join('\n'),
      detail: figureTip(c, el),
    };
  }
  let detail;
  if (el.closest('#choice')) detail = sel?.effect === 'takeDiscard'
    ? 'Add this discarded trick to your hand.' : 'Choose this card to remove it from the rival’s hand.';
  else if (view.pendingChoice?.yours && view.pendingChoice.type === 'discardAction') detail = 'Choose this card to discard it.';
  else if (sel?.uid === c.uid) detail = 'Selected. Choose it again to cancel.';
  else detail = handFor(view, tutorial).cards.find(item => item.card.uid === c.uid)?.block?.reason || (NEED_NOBLE.includes(c.effect) ? 'Choose a highlighted figure in the line.'
    : NEED_PLAYER.includes(c.effect) ? 'Choose a highlighted player.'
    : 'Select to review this trick before playing.');
  return { label: c.persistent ? 'Action · stays face-up' : 'Action · discard after use', title: c.name, text: c.text, detail };
}

function scoreChange(player, change) {
  const total = scorePublicPile({ ...player, ...change });
  return `${player.name} goes from ${player.score} to ${total} (${signed(total - player.score)}).`;
}

function confirmMove(review, commit) {
  if (confirmation || moving) return;
  tips.clear();
  const from = markFocus();
  clearToast();
  const panel = document.createElement('div');
  panel.id = 'consequence';
  panel.innerHTML = reviewMarkup(review);
  confirmation = { panel, commit, from, follow: true };
  renderControls(view);
  renderCoach(view);
  showFront();
  focusElement($('#confirmMove'), false);
  keepReviewInView();
}

function keepReviewInView() {
  if (!confirmation) return;
  confirmation.width = innerWidth;
  confirmation.height = innerHeight;
  const controls = $('#controls');
  if (!confirmation.follow || !controls.contains(document.activeElement)) return;
  const bar = controls.closest('.turn-bar');
  const target = bar.offsetHeight <= innerHeight ? bar
    : controls.offsetHeight <= innerHeight ? controls : document.activeElement;
  target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  // Use spare height below the review to bring the chosen card back
  // into view. Keep both buttons visible even on a short screen.
  const choice = $('#choice');
  if (target === bar && choice.querySelector('.selected')) {
    const room = innerHeight - bar.getBoundingClientRect().bottom;
    const hidden = -choice.getBoundingClientRect().top;
    if (room > 0 && hidden > 0) window.scrollBy({ top: -Math.min(room, hidden), behavior: 'instant' });
  }
}

// Follow a focused review through rotation, unless the player has
// scrolled away to look at the table. Scroll can arrive before resize.
window.addEventListener('scroll', () => {
  if (!confirmation || confirmation.width !== innerWidth || confirmation.height !== innerHeight) return;
  const button = document.activeElement;
  if (!$('#controls').contains(button)) return;
  const { top, bottom } = button.getBoundingClientRect();
  confirmation.follow = top >= -1 && bottom <= innerHeight + 1;
});
window.addEventListener('resize', keepReviewInView);

function lessonMoveBlock(distance) {
  return tutorial && view.day === 1 && !view.players[0].pile.length && distance !== 2
    ? 'Choose distance 2 so Larry Ellison reaches the front.' : '';
}

function playSel(payload) {
  if (confirmation || !sel) return;
  const { uid, card } = sel;
  const me = view.players[view.you];
  const target = view.players[payload.player];
  const line = actionLine();
  const noble = line.find(c => c.uid === payload.noble);
  const review = { question: `Play ${card.name}?`, card };
  let consequence = card.text;
  const block = lessonMoveBlock(payload.dist);
  if (block) { fail(block); return; }
  if (card.effect === 'afterYou') {
    consequence = `Hand the front to ${target.name}.`;
    review.collection = { view, recipient: payload.player };
  } else if (card.effect === 'collectExtra') {
    consequence = 'Take an extra figure when you depose. These are the current front figures.';
    review.collection = { view: { ...view, line, extraCollects: view.extraCollects + 1 } };
  } else if (card.effect === 'swapHands') {
    consequence = `Swap your ${me.handCount - 1} remaining cards for ${target.name}’s ${target.handCount} cards.`;
  } else if (card.effect === 'clerical') {
    const mine = me.pile.find(c => c.uid === payload.mine);
    const theirs = target.pile.find(c => c.uid === payload.theirs);
    review.figure = theirs;
    consequence = `Trade ${mine.name} for ${target.name}’s ${theirs.name}. ` +
      scoreChange(me, { pile: me.pile.map(c => c === mine ? theirs : c) }) + ' ' +
      scoreChange(target, { pile: target.pile.map(c => c === theirs ? mine : c) });
  } else if (card.effect === 'twist') {
    const removed = target.faceups.find(c => c.uid === payload.card);
    consequence = `Discard ${target.name}’s ${removed.name}. ` +
      scoreChange(target, { faceups: target.faceups.filter(c => c !== removed) });
  } else if (card.effect === 'takeDiscard') {
    const chosen = view.actionDiscard.find(c => c.uid === payload.card);
    consequence = `Add ${chosen.name} to your hand for later. Its effect won’t play now.`;
  } else if (card.effect === 'missed') {
    const last = target.pile.find(c => c.uid === target.lastCollected);
    review.figure = last;
    consequence = `Return ${target.name}’s ${last.name} to the back. ` +
      scoreChange(target, { pile: target.pile.filter(c => c !== last) });
  } else if (card.persistent) {
    const player = target || me;
    consequence = `Leave ${card.name} with ${player.name}. ${card.text} ` +
      scoreChange(player, { faceups: [...player.faceups, card] });
  } else if (payload.order) {
    review.order = payload.order.map(id => line.find(c => c.uid === id));
    consequence = 'New order from the front — ' + review.order.map(c => c.name).join(', ') + '.';
  } else if (noble) {
    review.figure = noble;
    if (payload.dist || card.effect === 'toFront') {
      const { from, to, next } = movedLine(card, noble, payload.dist);
      consequence = to === 0 ? `Move ${noble.name} from position ${from + 1} to the front.`
        : `Move ${noble.name} from position ${from + 1} to ${to + 1}. ${next[0].name} will be at the front.`;
      if (card.uid.startsWith('a:redcarpet#')) consequence += ' You get another Action.';
    } else consequence = `Discard ${noble.name} from the line.` +
      (card.effect === 'replaceNoble' ? ' Replace this figure with a hidden card from the deck.' : '');
  } else if (target) {
    if (card.effect === 'rush') consequence = `${target.name} skips their next Action step.`;
    else if (card.effect === 'missingHeads') consequence = `${target.name} loses a random figure from their pile.`;
    else consequence = `Target ${target.name}. ${card.text}`;
  } else if (card.effect === 'frontToBack') {
    review.figure = line[1];
    consequence = `Move ${line[0].name} to the back. ${line[1].name} moves to the front.`;
  } else if (card.effect === 'reverseLine') {
    review.figure = line.at(-1);
    consequence = `Reverse the line. ${line.at(-1).name} moves to the front.`;
  } else if (card.effect === 'peekAdd') consequence = 'Look at up to three arrivals. Keep one in line and discard the others.';
  if (spyMoves(view)) consequence = 'Erik Prince slips to the back first. ' + consequence;
  review.detail = consequence;
  confirmMove(review, () => takeMove({ type: 'play', cardUid: uid, payload }));
}

function choose(payload, question, extra = {}) {
  if (confirmation) return;
  confirmMove({ question, ...extra }, () => takeMove({ type: 'choice', payload }));
}

// Only a choice owner receives options. Keep paging controls inside that
// decision so the same handoff or confirmation hides or disables them all.
let choiceSize;
function revealChoice() {
  const row = $('#choice .pile-row');
  if (row) revealInRow(row, row.querySelector('.selected, :focus'));
}
// A wide layout may reset the scroll position before back-to-back resize
// events settle. Restore the pick at resize and when the row itself reflows.
window.addEventListener('resize', revealChoice);

function showChoiceRow(box, title, instruction, options, pick) {
  box.innerHTML = `<p><strong>${esc(title)}</strong> ${esc(instruction)}</p>`;
  const row = document.createElement('div');
  row.className = 'pile-row';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', title);
  for (const [index, option] of options.entries()) {
    const badge = document.createElement('span');
    badge.className = 'choice-key';
    badge.setAttribute('aria-hidden', 'true');
    const card = cardEl(option, {
      targetable: true,
      onClick: button => {
        if (moving) return;
        focusElement(button, false);
        revealInRow(row, button);
        button.classList.add('selected');
        badge.textContent = 'Selected';
        pick(option);
      },
    });
    badge.textContent = index + 1;
    card.setAttribute('aria-description', `Choice ${index + 1} of ${options.length}.`);
    if (index < 9) card.setAttribute('aria-keyshortcuts', badge.textContent);
    card.append(badge);
    row.append(card);
  }
  const nav = document.createElement('div');
  nav.className = 'choice-tools';
  nav.innerHTML = `<button class="row-arrow" type="button" aria-label="Earlier choices">${icon('left')}</button>
    <span role="status"></span>
    <button class="row-arrow" type="button" aria-label="Later choices">${icon('right')}</button>`;
  box.append(row, nav);
  const [prev, label, next] = nav.children;
  const cards = [...row.children];
  function show(card) {
    revealInRow(row, card);
    update();
  }
  function update() {
    nav.hidden = row.scrollWidth <= row.clientWidth + 1;
    if (nav.hidden) return;
    const bounds = row.getBoundingClientRect();
    const faces = cards.map(card => card.getBoundingClientRect());
    const behind = faces.findLastIndex(r => r.left < bounds.left - 1);
    const ahead = faces.findIndex(r => r.right > bounds.right + 1);
    const first = behind + 2;
    const last = ahead === -1 ? cards.length : ahead;
    // Two clipped cards can straddle the viewport while a player swipes.
    const range = first === last ? first : `${Math.min(first, last)}–${Math.max(first, last)}`;
    const count = `${first === last ? 'Choice' : 'Choices'} ${range} of ${cards.length}`;
    if (label.textContent !== count) label.textContent = count;
    prev.disabled = behind < 0;
    next.disabled = ahead < 0;
    prev.onclick = () => show(cards[behind]);
    next.onclick = () => show(cards[ahead]);
  }
  row.onscroll = update;
  choiceSize = new ResizeObserver(() => {
    revealChoice();
    update();
    // The paging arrows can add another row above Confirm.
    keepReviewInView();
  });
  choiceSize.observe(row);
  if (cards.length) choiceSize.observe(cards[0]);
  update();
}

function renderChoice(v) {
  choiceSize?.disconnect();
  choiceSize = null;
  const box = $('#choice');
  const c = v.pendingChoice;
  box.innerHTML = '';
  if (!c && sel?.effect === 'takeDiscard') {
    box.hidden = false;
    const prompt = 'Choose a trick to keep for later.' + (v.actionDiscard.length > 1 ? ' Newest first.' : '');
    showChoiceRow(box, sel.card.name, prompt, [...v.actionDiscard].reverse(), card => playSel({ card: card.uid }));
    return;
  }
  if (!c) { box.hidden = true; return; }
  box.hidden = false;
  const who = v.players[c.player]?.name;
  if (!c.yours) { box.textContent = who ? `Waiting for ${who} to decide…` : 'Waiting for a private decision…'; return; }
  if (c.type === 'interrupt') {
    box.innerHTML = '<p><strong>Algorithm Update</strong> · Shuffle the line before the active player resumes, or let play continue.</p>';
    box.append(
      btn('Play Algorithm Update', '', () => choose({ play: true }, 'Play Algorithm Update and shuffle the entire line?'),
        { title: 'Interrupt', text: 'Shuffle now. You keep your normal Action next turn.' }),
      btn('Pass interrupt', '', () => choose({ play: false }, 'Pass and let the active player resume?'),
        { title: 'Pass privately', text: 'Keep the card and let the active player continue.' }),
    );
  } else if (c.type === 'clown') box.innerHTML = '<p><strong>The Laid-Off Mascot</strong> · Choose a rival above. Each button shows the change to that rival’s score.</p>';
  else if (c.type === 'discardAction') box.innerHTML = '<p><strong>The Evicted Tenant</strong> · The paperwork demands a sacrifice. Choose a card in your hand to discard it.</p>';
  else if (c.type === 'peekAdd') {
    const count = c.options.length;
    const prompt = count === 1 ? 'Add the last figure to the back of the line.'
      : 'Choose one for the back of the line. Discard the rest. Points show what you would score now.';
    const discard = count === 1 ? '' : count === 2 ? ' and discard the other arrival' : ' and discard the other arrivals';
    showChoiceRow(box, 'Fashionably Late IPO', prompt,
      c.options, o => choose({ noble: o.uid }, `Add ${o.name} to the back${discard}?`, { figure: o }));
  } else if (c.type === 'peekDiscard') {
    const rival = v.players[c.target].name;
    const prompt = c.remaining > 1 ? `Remove ${c.remaining} cards, one at a time.` : 'Choose one card to remove.';
    showChoiceRow(box, `${rival}’s hand`, prompt,
      c.cards, o => choose({ card: o.uid }, `Remove ${o.name} from ${rival}’s hand?`, { card: o }));
  }
}

function btn(label, cls, fn, tip) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn ' + cls;
  const shortcut = label.match(/^(.+) \((S|Esc)\)$/);
  if (shortcut) {
    b.setAttribute('aria-label', label);
    b.innerHTML = `${esc(shortcut[1])}<kbd>${shortcut[2]}</kbd>`;
  } else b.textContent = label;
  b.addEventListener('click', fn);
  if (tip) tips.bind(b, tip);
  return b;
}

function guardedInput() {
  if (performance.now() >= protectUntil) return false;
  fail('Hand just revealed. Check your choice, then press again.');
  return true;
}

function collectionBlock(v) {
  if (!tutorial || v.day !== 1) return '';
  if (!v.players[0].pile.length && v.line[0]?.uid !== 'n:duke') {
    return 'Play Posted Through It (2) and bring Larry Ellison to the front first.';
  }
  if (v.phase === 'action' && v.players[0].pile.length) {
    return 'Choose Skip Action (S), then depose the front figure.';
  }
  return '';
}

function offerCollect() {
  if (guardedInput() || !myTurn()) return;
  const block = collectionBlock(view);
  if (block) { fail(block); return; }
  const front = view.line[0];
  const skip = view.phase === 'action' ? 'Skip the Action step and depose?' : 'Depose now?';
  const question = front && !view.skipCollect ? skip : 'End your turn?';
  confirmMove({ question, collection: { view, draw: true } }, () => takeMove({ type: 'collect' }));
}

function renderControls(v) {
  const box = $('#controls');
  $('#quickHand').disabled = !!confirmation || $('#handIndex').disabled;
  for (const id of ['choice', 'hand', 'seatNav', 'players', 'line']) $('#' + id).inert = !!confirmation;
  for (const el of document.querySelectorAll('.row-tools, #frontBtn, #lineIndex, #handIndex')) el.inert = !!confirmation;
  box.innerHTML = '';
  if (confirmation) {
    box.append(confirmation.panel);
    const confirm = btn('Confirm', 'primary', () => {
      if (guardedInput() || !confirmation) return;
      const { commit } = confirmation;
      confirmation = null;
      sel = null;
      render();
      commit();
    });
    confirm.id = 'confirmMove';
    confirm.setAttribute('aria-describedby', 'consequence');
    // Focus lands here automatically. Keep the full consequence visible
    // and let a deliberate touch hold repeat it without committing.
    tips.bind(confirm, { title: 'Confirm move', text: confirmation.panel.textContent.replace(/\s+/g, ' ').trim(),
      detail: 'Tap Confirm to commit, or Cancel to go back.' }, { holdOnly: true });
    box.append(confirm, btn('Cancel (Esc)', 'ghost', cancelSelection,
      { title: 'Cancel', text: 'Review a different choice without committing this move.', detail: 'Esc · Cancel' }));
    return;
  }
  if (v.phase === 'gameover') {
    box.append(btn('Final scores', 'primary', () => showGameOver(v, true),
      { title: 'Final scores', text: v.resultText }));
    return;
  }
  if (driver?.botReady?.()) {
    const next = btn('Next step', 'advance', driver.advanceBot, {
      title: 'Next step', text: 'Advance one decision. Change the pace for local games in Settings.',
    });
    next.id = 'botNext';
    next.insertAdjacentHTML('afterbegin', icon('play'));
    box.append(next);
    if (driver.skipWait) {
      const skip = btn('Skip wait', 'ghost', driver.skipWait, {
        title: 'Skip wait', text: 'Let the bots play until someone needs to act or the day ends. See each move in the Log.',
      });
      skip.id = 'botSkip';
      skip.insertAdjacentHTML('afterbegin', glyph('M3 5l8 7-8 7zM12 5l8 7-8 7z'));
      box.append(skip);
    }
    return;
  }
  if (v.pendingChoice) return;
  const front = v.line[0];
  if (sel) {
    const c = sel.card;
    if (NEED_NOBLE.includes(sel.effect) && sel.noble) {
      const line = actionLine();
      const at = line.findIndex((x) => x.uid === sel.noble);
      const isMove = sel.effect === 'moveF' || sel.effect === 'moveB';
      if (isMove) {
        const maxD = sel.effect === 'moveF' ? at : line.length - 1 - at;
        const distanceButton = (label, dist) => btn(label, 'primary', () => playSel({ noble: sel.noble, dist }),
          () => ({ title: line[at].name, label: c.name, text: lessonMoveBlock(dist),
            detail: movementTip(c, line[at], dist) }));
        if (c.mode === 'exact') {
          box.append(distanceButton(`Move ${line[at].name} exactly ${c.dist}`, c.dist));
        } else {
          box.append(Object.assign(document.createElement('span'), { textContent: `Move ${line[at].name} by:` }));
          for (let d = 1; d <= Math.min(c.dist || 4, maxD); d++) {
            box.append(distanceButton(String(d), d));
          }
          if (maxD < 1) box.append(Object.assign(document.createElement('span'), { textContent: 'No legal move for that figure — pick another.' }));
        }
      } else {
        box.append(btn(`Play ${c.name} on ${line[at].name}`, 'primary', () => playSel({ noble: sel.noble }),
          () => ({ title: c.name, text: c.text, detail: c.effect === 'toFront' ? movementTip(c, line[at]) : '' })));
      }
    } else if (sel.effect === 'rearrange4') {
      const review = btn('Review order', 'primary', () => playSel({ order: [...sel.order] }),
        () => ({ title: 'Review order', text: 'Check the new line before confirming.', detail: collectionTip(previewOrder()) }));
      review.disabled = !!sel.lifted;
      box.append(orderStrip(), review);
    } else if (sel.effect === 'takeDiscard') {
      const browse = btn(`All discards · ${v.actionDiscard.length}`, 'primary', () => openDecks(true),
        { title: 'All discards', text: 'Read every discarded trick in a list and choose one to review.' });
      browse.setAttribute('aria-haspopup', 'dialog');
      browse.id = 'allDiscards';
      box.append(browse);
    } else if (NEED_NOBLE.includes(sel.effect) && !v.line.some((n) => nobleLegal(n))) {
      box.append(Object.assign(document.createElement('span'), { textContent: `No legal target for ${c.name} in the line right now — Cancel and depose instead.` }));
    } else if (!NEED_NOBLE.includes(sel.effect) && !NEED_PLAYER.includes(sel.effect)
      && !['rearrange4', 'twist', 'clerical'].includes(sel.effect)) {
      box.append(btn(`Play ${c.name}`, 'primary', () => playSel({}), { title: c.name, text: c.text, detail: 'Review before confirming.' }));
    }
    box.append(btn('Cancel (Esc)', 'ghost', cancelSelection,
      { title: 'Cancel', text: 'Clear your selection and keep this trick.', detail: 'Esc · Cancel' }));
    return;
  }
  if (myTurn() && (v.phase === 'action' || v.phase === 'collect')) {
    let label = 'End turn';
    if (v.skipCollect) label = 'End turn (depose nobody)';
    else if (front) {
      const preview = previewCollection(v);
      label = `Depose ${front.name} (${signed(preview.gain)}${preview.hiddenDraw ? ' + ?' : ''})`;
    }
    if (v.phase === 'action') {
      const block = tutorial && v.day === 1 && !v.players[0].pile.length ? 'Choose Posted Through It (2) first.' : '';
      box.append(btn('Skip Action (S)', 'ghost', () => {
        if (block) { fail(block); return; }
        takeMove({ type: 'pass' });
      }, { title: 'Skip Action', text: block || 'Keep your tricks and move to the Depose step.', detail: 'S · Skip Action' }));
    }
    box.append(btn(label, 'primary big', offerCollect, () => ({
      title: v.skipCollect || !front ? 'End turn' : 'Depose the front',
      text: collectionBlock(v) || (v.phase === 'action' && !v.skipCollect && front
        ? 'Skip your trick and collect. Draw automatically afterward.' : 'Draw automatically afterward.'),
      detail: collectionTip(v.line),
    })));
  }
}

function renderHints(v) {
  const front = v.line[0];
  const current = v.players[v.current].name;
  let main = '';
  let extra = '';
  if (v.phase === 'gameover') main = v.resultText;
  else if (v.pendingChoice) main = v.pendingChoice.yours
    ? 'Your decision. Choose an option to review it.'
    : 'Waiting for another player to decide…';
  else if (sel) {
    const c = sel.card;
    if (NEED_NOBLE.includes(sel.effect)) main = sel.noble
      ? `${c.name} · ${c.mode === 'upto' ? 'Choose a distance.' : 'Review your target.'}`
      : `${c.name} · Choose a highlighted figure.`;
    else if (NEED_PLAYER.includes(sel.effect)) main = $('#seatNav').hidden
      ? `${c.name} · Choose a highlighted player.`
      : `${c.name} · Pick a marked score, then choose Target.`;
    else if (sel.order) {
      const moving = actionLine().find(card => card.uid === sel.lifted);
      main = moving ? `Place ${moving.name}` : `Arrange the first ${sel.order.length} figures`;
      extra = moving ? `Tap a spot, press 1–${sel.order.length} or use ← → and Space.`
        : `Tap a portrait or press 1–${sel.order.length} to pick it up.`;
    } else if (sel.effect === 'twist') main = 'Choose a gold face-up badge to discard it.';
    else if (sel.effect === 'clerical') main = sel.mine ? 'Pick a rival’s figure to receive.' : 'Pick a figure from your own pile to trade.';
    else if (sel.effect === 'takeDiscard') {
      main = 'Pick a discard to review.';
      extra = v.actionDiscard.length > 3 ? 'Search All discards by name or effect.' : 'The trick goes into your hand.';
    }
    else main = `${c.name} · Choose Play to review.`;
    extra = (spyMoves(view) ? 'Preview after Erik Prince slips to the back. ' : '') + (extra || c.text);
  } else if (v.current !== v.you) main = `${current}’s turn`;
  else if (v.phase === 'action' && v.actionsLeft <= 0) main = 'Embargoed. Skip the Action step and depose.';
  else if (v.phase === 'action' && front?.uid.startsWith('n:judge')) main = 'Unpopular Judge blocks the Action step. Depose the Judge.';
  else if (v.phase === 'action') main = 'Your turn · Play a trick or depose.';
  else main = v.skipCollect || !front ? 'End your turn and draw.' : `Depose ${front.name}. You draw automatically.`;
  if (!sel && !v.pendingChoice && v.phase !== 'gameover') {
    if (v.players.some(p => p.faceups.some(c => c.effect === 'callous'))) extra = 'Locked Replies blocks line changes for everyone.';
    else if (front?.uid === 'n:robespierre') extra = 'Deposing Sam Altman ends this day.';
    else if (front?.color === 'grey') extra = 'Grey figures can cost points. Check the preview.';
    else if (matchMedia('(hover: none)').matches) extra = 'Hold a card for details. Tap a score for the breakdown.';
    else extra = tipsEnabled ? 'Hover for a tip. Right-click or press I to inspect.' : 'Right-click or press I on a card to inspect.';
  }
  // Use only events visible at this seat. A private reply must not
  // disclose who holds the interrupt or whether they passed.
  if (driver?.botReady?.() && !v.pendingChoice) {
    if (v.phase === 'collect') {
      main = actionNote || `${current} · Depose step`;
      extra = front && !v.skipCollect ? `Next at the front · ${front.name}` : 'End turn without collecting.';
    } else {
      main = actionNote || `${current} · Action step`;
      extra = botPace === 'manual' ? 'Choose Next step to advance one decision.' : 'Use Next step to skip the wait.';
      if (driver.skipWait) extra = 'Skip wait stops for a player or a new day.';
    }
  }
  $('#hint').textContent = main;
  $('#hintSub').textContent = extra;
  announce(main);
}

// ---------------- modal: inspect / help / game over ----------------

let modalReturn;
function openModal(html, label = 'Tribunal details', panel = 'standard') {
  tips.clear();
  if ($('#modal').hidden) modalReturn = markFocus();
  clearToast();
  $('#modalTitle').textContent = label;
  $('.modal-card').dataset.panel = panel;
  $('#inspectFirst').hidden = !['line', 'hand'].includes(panel);
  document.querySelector('main').inert = true;
  document.querySelector('header').inert = true;
  $('#modalBody').innerHTML = html;
  $('#modal').hidden = false;
  driver?.scheduleBots?.();
  $('.modal-card').scrollTop = 0;
  $('#modalClose').focus();
}
function closeModal() {
  if ($('#modal').hidden) return;
  // The practice recap is ready only after the day results have been read.
  const resume = $('#continueDay') && $('#coach .primary');
  $('#modal').hidden = true;
  driver?.scheduleBots?.();
  $('#modalBody').replaceChildren();
  $('#modalTitle').textContent = '';
  $('#inspectFirst').hidden = true;
  document.querySelector('main').inert = false;
  document.querySelector('header').inert = false;
  if (resume) focusElement(resume);
  else if (decisionTarget() && !modalReturn?.el?.isConnected) focusElement(decisionTarget());
  else restoreFocus(modalReturn);
  modalReturn = null;
}
$('#modalClose').addEventListener('click', closeModal);
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

function cardsInRow(zone, filter) {
  if (zone === 'line') return [...previewOrder()].reverse();
  if (filter === 'playable') return handFor(view, tutorial).cards.filter(item => !item.block).map(item => item.card);
  return view.players[view.you]?.hand ?? [];
}

const reader = createReader({
  openModal, closeModal, cardEl, cardTip, locate: locateCard, row: cardsInRow,
  list: (zone, filter) => zone === 'line' ? openLineIndex() : openHandList(filter),
});

$('#inspectFirst').onclick = () => {
  const zone = $('.modal-card').dataset.panel;
  if (zone === 'line') return reader.open(previewOrder()[0], zone);
  const filter = $('#trickFilters [aria-pressed=true]').dataset.show;
  const hand = cardsInRow(zone, filter);
  const card = hand.find(c => c.uid === sel?.uid) || hand[0];
  if (card) reader.open(card, zone, filter);
};

function inspect(c, source) {
  const row = source?.parentElement;
  if (row?.matches('#line, #hand')) return reader.open(c, row.id);
  const wrap = document.createElement('div');
  wrap.className = 'inspect-card';
  const card = cardEl(c);
  card.disabled = true;
  card.tabIndex = -1;
  wrap.append(card);
  openModal('', c.name, 'inspect');
  $('#modalBody').append(wrap);
  const p = document.createElement('p');
  p.textContent = c.kind === 'noble'
    ? `${CATEGORIES[c.color].label}. ${card.querySelector('.valuation')?.dataset.context || 'The seal shows the value of this figure.'}`
    : c.persistent ? 'Stays face-up in play.' : 'Discard after use.';
  $('#modalBody').append(p);
  if (source && view) {
    const detail = document.createElement('p');
    detail.className = 'inspect-tip';
    detail.textContent = cardTip(c, source).detail;
    $('#modalBody').append(detail);
  }
}

function renderScore(seat) {
  const content = $('#scoreContents');
  const size = view.players.length;
  content.dataset.player = seat;
  $('#pileIndex').textContent = `Player ${seat + 1} of ${size}`;
  content.innerHTML = scoreDetails(view, seat);
}

function openScore(seat, fromResults = false) {
  openModal(`<div class="score-pages">
      <button class="nav-btn prev" type="button" aria-label="Previous player">${icon('left')}</button>
      ${fromResults ? '<button class="nav-btn" type="button" id="returnResults">Final scores</button>' : ''}
      <span id="pileIndex"></span>
      <button class="nav-btn next" type="button" aria-label="Next player">${icon('right')}</button>
    </div>
    <div id="scoreContents"></div>`, 'Score pile', 'score');
  renderScore(seat);
  if (fromResults) $('#returnResults').onclick = () => {
    showGameOver(view, true);
    focusElement($(`[data-pile="${seat}"]`));
  };
  const move = offset => {
    seat = (seat + offset + view.players.length) % view.players.length;
    renderScore(seat);
    $('.modal-card').scrollTop = 0;
  };
  $('.score-pages .prev').onclick = () => move(-1);
  $('.score-pages .next').onclick = () => move(1);
}

let gameOverShownFor = -1;
function showGameOver(v, reopen = false) {
  if (!reopen && gameOverShownFor === v.version) return;
  gameOverShownFor = v.version;
  const exit = returnRoom ? 'Return to room' : returnLocal ? 'Return to game' : 'Main menu';
  openModal(finalScores(v, !!driver.rematch, exit), 'Final scores', 'results');
  for (const button of document.querySelectorAll('[data-pile]')) {
    button.onclick = () => openScore(Number(button.dataset.pile), true);
  }
  $('#againBtn').onclick = leaveTable;
  if (driver.rematch) $('#rematchBtn').onclick = () => startLocal(driver.rematch());
}

function help() {
  openGuide({ openModal, startTutorial });
}
$('#helpBtn').addEventListener('click', help);

function clearBoard() {
  freshTricks.clear();
  pinnedDraw = undefined;
  choiceSize?.disconnect();
  choiceSize = null;
  for (const id of ['hand', 'handCue', 'handCount', 'choice', 'controls', 'log', 'seatNav', 'players', 'line',
    'lineMeta', 'lineCount', 'figuresLeft', 'tricksLeft', 'hint', 'hintSub', 'srLive', 'coach', 'handoffSummary']) {
    $('#' + id).replaceChildren();
  }
}
function resetTable() {
  tips.clear();
  sounds.silence();
  closeModal();
  clearToast();
  $('#roomStatus').hidden = true;
  $('#memberList').replaceChildren();
  view = null;
  sel = null;
  lastLog = [];
  actionNote = '';
  confirmation = null;
  protectUntil = 0;
  dayShown = 0;
  gameOverShownFor = -1;
  renderedVersion = null;
  roving.clear();
  modalReturn = null;
  $('#homeBtn').textContent = 'Leave game';
  clearBoard();
}

function startLocal(next, preserveRoom = false) {
  driver?.pause?.();
  if (!preserveRoom) {
    try { sessionStorage.removeItem('gr-room'); } catch { /* private mode */ }
    const localUrl = new URL(location.href);
    localUrl.searchParams.delete('room');
    history.replaceState(null, '', localUrl);
  }
  driver = next;
  resetTable();
  sounds.play('deal');
  show('game');
  window.scrollTo(0, 0);
  driver.emit();
}
function startTutorial() {
  if (!tutorial && driver) {
    if (driver.room) returnRoom = driver.room;
    else returnLocal = { driver, dayShown };
  }
  tutorial = true;
  lessonDone = false;
  startLocal(makeSoloDriver(myName(), 1, { lesson: true }), !!returnRoom);
  if (returnRoom || returnLocal) $('#homeBtn').textContent = returnRoom ? 'Return to room' : 'Return to game';
}

function renderCoach(v) {
  const coach = $('#coach');
  coach.hidden = !tutorial || lessonDone;
  for (const old of document.querySelectorAll('.lesson-next')) {
    old.classList.remove('lesson-next');
    old.removeAttribute('aria-describedby');
    old.querySelector('.next-label')?.remove();
  }
  if (coach.hidden) { coach.replaceChildren(); return; }
  const step = lessonStep(v, sel, !!confirmation, botPace === 'manual');
  if (step.complete) {
    const resume = btn('Keep playing', 'primary', () => {
      lessonDone = true;
      render();
      driver?.scheduleBots?.();
      focusElement($('#line .front'));
    });
    coach.innerHTML = practiceSummary(v.players[0]);
    resume.setAttribute('aria-describedby', 'coachCue');
    coach.append(resume);
  } else {
    coach.innerHTML = practiceCue(step);
    if (step.target) guideTarget(coach, step.target, focusElement);
    const exit = returnRoom || returnLocal ? 'End lesson' : 'Skip tutorial';
    coach.append(btn(exit, 'ghost', skipLesson, { title: exit,
      text: returnRoom || returnLocal ? 'Return to your previous game.' : 'Leave practice and start a solo game.' }));
    announce($('#coachCue').innerText);
  }
}

function skipLesson() {
  if (returnRoom || returnLocal) $('#homeBtn').click();
  else { driver.pause(); startSolo(); }
}

function coverFor(name, table, reveal) {
  closeModal();
  tips.clear();
  confirmation = null;
  sel = null;
  view = null;
  clearBoard();
  clearToast();
  screens.game.hidden = true;
  document.body.dataset.screen = 'handoff';
  $('#logBtn').hidden = true;
  $('#handoff').hidden = false;
  $('#seatName').textContent = name;
  $('#handoffSummary').innerHTML = handoffSummary(table);
  const button = $('#revealSeat');
  button.setAttribute('aria-label', `Show my hand as ${name}`);
  button.onclick = () => {
    button.onclick = null;
    $('#handoffSummary').replaceChildren();
    protectUntil = performance.now() + 600;
    $('#logBtn').hidden = false;
    reveal();
  };
  button.focus();
  renderedVersion = null;
  window.scrollTo(0, 0);
}
window.addEventListener('blur', () => driver?.cover?.());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) driver?.cover?.();
  driver?.scheduleBots?.();
});

function cancelSelection() {
  const from = confirmation?.from;
  const cardId = sel?.uid;
  if (confirmation) confirmation = null;
  else sel = null;
  render();
  if (from) restoreFocus(from);
  else {
    showFront();
    const button = [...$('#hand').children].find(b => b.dataset.card === cardId);
    focusElement(button || $('#controls .primary'));
  }
}
function openLog() {
  if (!view) return;
  openModal(logPanel, 'Proceedings log', 'log');
  renderLog(view, 'all');
}
$('#logBtn').onclick = openLog;
$('#recentBtn').onclick = openLog;
// The row and its overview must use the same order, including a pending
// rearrangement or a Spy moving to the back. Jumping never selects a target.
function renderLineIndex() {
  const list = $('#figureIndex');
  const line = previewOrder();
  if (!line.length) { closeModal(); return; }
  const current = document.activeElement.dataset.jump;
  const targets = new Set([...document.querySelectorAll('#line .targetable')].map(el => el.dataset.card));
  const whose = view.players[view.current].name;
  $('#indexNote').textContent = targets.size
    ? 'Marked figures are legal targets. Choose one to find it on the table.'
    : `Choose a figure to find it on the table. Values show ${whose}’s gain or loss before effects.`;
  list.innerHTML = line.map((c, i) => {
    const legal = targets.has(c.uid);
    const value = c.uid === 'n:clown' ? 'Pass on' : signed(c.gain);
    const [category, path] = symbols[c.color];
    return `<li><button type="button" class="index-row c-${c.color}${legal ? ' legal' : ''}" data-jump="${esc(c.uid)}">
      <span class="index-place num">${i + 1}${i ? '' : '<span class="visually-hidden">, front</span>'}</span>
      <img src="${portraits[c.uid.slice(2)].src}" width="40" height="40" alt="">
      <span class="index-name">${esc(c.name)}</span>
      ${legal ? icon('target') + '<span class="visually-hidden">Legal target</span>' : ''}
      <span class="index-gain num">${glyph(path)}<span class="visually-hidden">${category}</span>${value}</span>
    </button></li>`;
  }).join('');
  if (current) {
    const buttons = [...list.querySelectorAll('button')];
    focusElement(buttons.find(el => el.dataset.jump === current) || buttons[0] || $('#modalClose'));
  }
}

function browseList(e) {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const buttons = [...e.currentTarget.querySelectorAll('button')];
  const i = buttons.indexOf(e.target);
  if (!buttons.length) return;
  const destination = { ArrowDown: i + 1, ArrowUp: i < 0 ? buttons.length - 1 : i - 1, Home: 0, End: buttons.length - 1 }[e.key];
  if (destination === undefined) return;
  e.preventDefault();
  focusElement(buttons[destination]);
}

function refreshHandList() {
  $('#inspectFirst').hidden = !view.players[view.you]?.hand?.length;
  renderHandList(handFor(view, tutorial, freshTricks), sel?.uid, focusElement);
}

function openHandList(filter) {
  if (!view?.players[view.you]?.hand?.length || confirmation) return;
  openModal(handPanel, 'Your hand', 'hand');
  if (filter === 'playable') $('#trickFilters [data-show="playable"]').setAttribute('aria-pressed', 'true');
  refreshHandList();
  const list = $('#trickIndex');
  const start = list.querySelector('[aria-current]') || list.querySelector('.fresh-tag')?.closest('li');
  start?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  list.onkeydown = browseList;
  $('#trickFilters').onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    $('#trickFilters [data-show="playable"]').setAttribute('aria-pressed', String(button.dataset.show === 'playable'));
    list.scrollTop = 0;
    refreshHandList();
  };
  list.onclick = e => {
    const button = e.target.closest('[data-pick]');
    if (!button) return;
    const card = [...$('#hand').children].find(el => el.dataset.card === button.dataset.pick);
    if (!card?.classList.contains('targetable')) return;
    closeModal();
    focusElement(card);
    if (card.classList.contains('selected')) focusTarget();
    else card.click();
  };
}
for (const button of [$('#handIndex'), $('#quickHand')]) {
  button.onclick = () => openHandList();
  tips.bind(button, {
    title: 'See your whole hand', text: 'Check what you can play and why a trick is blocked.', detail: 'A · Action cards',
  });
}

function locateCard(card) {
  closeModal();
  card.classList.add('located');
  card.addEventListener('blur', () => card.classList.remove('located'), { once: true });
  focusElement(card);
}

function openLineIndex() {
  if (!view?.line.length || confirmation) return;
  openModal(`<p id="indexNote"></p><ol id="figureIndex" aria-label="Front to back"></ol>`, 'Line · front first', 'line');
  renderLineIndex();
  $('#figureIndex').onkeydown = browseList;
  $('#figureIndex').onclick = e => {
    const button = e.target.closest('[data-jump]');
    if (!button) return;
    const card = [...$('#line').children].find(el => el.dataset.card === button.dataset.jump);
    if (card) locateCard(card);
  };
}
$('#lineIndex').onclick = openLineIndex;
tips.bind($('#lineIndex'), {
  title: 'See the whole line', text: 'Browse from the front and jump to a figure without playing a move.', detail: 'Q · View line',
});

function openDecks(choosing = false) {
  if (!view) return;
  openModal(deckPanel(choosing), choosing ? 'Choose a discard' : 'Decks and discards', 'discards');
  const list = $('#discardList');
  const input = $('#discardSearch');
  renderDiscards(view);
  input.oninput = () => {
    renderDiscards(view);
    list.scrollTop = 0;
  };
  $('#clearDiscard').onclick = () => {
    input.value = '';
    input.oninput();
    input.focus();
  };
  if (!choosing) return;
  input.onkeydown = e => {
    if (e.key !== 'ArrowDown' || e.altKey || e.ctrlKey || e.metaKey) return;
    const first = list.querySelector('button');
    if (!first) return;
    e.preventDefault();
    focusElement(first);
  };
  list.onkeydown = browseList;
  list.onclick = e => {
    const pick = e.target.closest('[data-discard]');
    if (!pick || sel?.effect !== 'takeDiscard' || confirmation) return;
    const card = [...$('#choice .pile-row').children].find(el => el.dataset.card === pick.dataset.discard);
    if (!card) return;
    closeModal();
    card.click();
  };
}
for (const id of ['lineMeta', 'decks']) {
  const button = $('#' + id);
  button.onclick = () => openDecks();
  tips.bind(button, { title: 'Decks and discards', text: 'Check both decks and read the discarded tricks.' });
}
function resizeCards(large) {
  // Preserve the player's place when a wider card changes the scroll range.
  const anchors = [$('#line'), $('#hand')].map(row => {
    const box = row.getBoundingClientRect();
    const focus = modalReturn?.el;
    if (focus?.dataset.card && row.contains(focus)) return [row, focus];
    if (row.id === 'line' && !$('#frontBtn').classList.contains('away')) return [row, row.querySelector('.front')];
    return [row, [...row.children].find(card => card.getBoundingClientRect().left >= box.left)];
  });
  document.body.classList.toggle('large-cards', large);
  for (const [row, card] of anchors) revealInRow(row, card);
  for (const update of updateRows) update();
}

function settings() {
  openModal(`<div class="preferences">
      <div class="display-controls">
        <label><input type="checkbox" id="largeCards" aria-describedby="cardNote"> Larger cards</label>
        <p id="cardNote" class="note">Enlarge the portraits and text on the table.</p>
        <label><input type="checkbox" id="showTips"> Show tooltips</label>
        <label><input type="checkbox" id="reduceMotion"> Reduce motion</label>
      </div>
      <div class="pace-controls">
        <label for="botPace">Local bot pace
          <select id="botPace" aria-describedby="paceNote">
            <option value="relaxed">Relaxed</option>
            <option value="normal">Normal</option>
            <option value="quick">Quick</option>
            <option value="manual">Step by step</option>
          </select>
        </label>
        <p id="paceNote" class="note"></p>
      </div>
      <div class="audio-controls">
        <div class="sound-row">
          <label><input type="checkbox" id="effects"> Sound effects</label>
          <button class="btn" id="sampleSound" type="button">Preview sound</button>
        </div>
        <label for="volume">Volume <input type="range" id="volume" min="0" max="100">
          <output id="volumeLabel" for="volume" aria-hidden="true"></output></label>
        <p class="note">${sounds.supported ? 'Use the speaker button or press M to mute the table.' : 'Sound effects are unavailable in this browser.'}</p>
      </div>
    </div>`, 'Settings', 'settings');
  syncSound();
  $('#effects').disabled = $('#volume').disabled = !sounds.supported;
  $('#effects').onchange = toggleSound;
  $('#volume').oninput = e => changeVolume(e.target.valueAsNumber);
  $('#sampleSound').onclick = () => sounds.play('cut');
  function describePace() {
    $('#paceNote').textContent = botPace === 'manual'
      ? 'In solo and pass & play, choose Next step for each bot decision.'
      : 'Solo and pass & play only. Bots pause while you read a dialog.';
  }
  $('#botPace').value = botPace;
  describePace();
  $('#botPace').onchange = e => {
    botPace = e.target.value;
    savePreference('bot-pace', botPace);
    describePace();
    if (driver?.botReady?.()) {
      renderHints(view);
      renderCoach(view);
    }
  };
  $('#showTips').checked = tipsEnabled;
  $('#showTips').onchange = e => {
    tipsEnabled = e.target.checked;
    tips.setEnabled(tipsEnabled);
    savePreference('tips', tipsEnabled);
    if (view) renderHints(view);
  };
  $('#largeCards').checked = document.body.classList.contains('large-cards');
  $('#largeCards').onchange = e => {
    resizeCards(e.target.checked);
    savePreference('large-cards', e.target.checked);
  };
  const checkbox = $('#reduceMotion');
  checkbox.checked = document.body.classList.contains('reduce-motion');
  checkbox.onchange = () => {
    document.body.classList.toggle('reduce-motion', checkbox.checked);
    savePreference('reduce-motion', checkbox.checked);
  };
}
document.body.classList.toggle('large-cards', preference('large-cards') === 'true');
document.body.classList.toggle('reduce-motion', preference('reduce-motion') === 'true');
$('#settingsBtn').onclick = settings;

tips.bind($('#soundBtn'), () => ({ title: muted ? 'Unmute sound' : 'Mute sound', detail: 'M · Change volume in Settings' }));
tips.bind($('#helpBtn'), { title: 'How to play', text: 'Read the rules, look up a card or replay the tutorial.', detail: 'H or ? · Help   / · Find a card' });
tips.bind($('#logBtn'), { title: 'Proceedings', text: 'Review recent tricks, collections and draws.', detail: 'L · Open log' });
tips.bind($('#settingsBtn'), { title: 'Settings', text: 'Change card size, local bot pace, sound, tooltips and motion.', detail: 'Press comma to open' });
tips.bind($('#homeBtn'), () => ({
  title: $('#homeBtn').textContent,
  text: returnRoom || returnLocal ? 'End practice and return to your table.'
    : driver?.room ? 'Leave this device’s seat. The room stays open for the other players.'
    : 'Return to the menu. This local game will end.',
}));
tips.bind($('#tutorialBtn'), { title: 'Practice day', text: 'Try a guided turn with six figures. Continue playing or start a fresh game.' });
tips.bind($('#soloBtn'), { title: 'Solo game', text: 'Play three days against the selected number of bots in this tab.' });
tips.bind($('#createBtn'), { title: 'Host a table', text: 'Get a four-character room code and a link to share with friends.' });
tips.bind($('#joinBtn'), { title: 'Join a table', text: 'Enter the four-character code from the host.' });
tips.bind($('#localSetup [type="submit"]'), { title: 'Pass and play', text: 'The table covers each private hand before you pass the device.' });
tips.bind($('#shuffleBtn'), { title: 'New faces', text: 'Show three other portraits from the deck.' });
tips.bind($('#copyCodeBtn'), { title: 'Copy the room code', text: 'Friends can enter this code under Play online.' });
tips.bind($('#copyLinkBtn'), { title: 'Copy the invite', text: 'Share this room’s link with another player.' });
tips.bind($('#startBtn'), { title: 'Start the game', text: 'Deal to the people here and the bots you selected. Joining then closes.' });
tips.bind($('#revealSeat'), { title: 'Reveal your hand', text: 'Check that the right player has the device before showing private cards.' });

// ---------------- menus & lobby ----------------

function myName() {
  const n = $('#nameInput').value.trim();
  savePreference('name', n);
  return n || 'Citoyen Anonyme';
}
$('#nameInput').value = preference('name') || '';

function selectMode(mode) {
  const online = mode === 'online';
  const profile = $('#profile');
  if (mode) $('#seat').append(profile);
  else $('.top-inner').prepend(profile);
  $('#nameInput').placeholder = mode ? 'Citoyen Anonyme' : 'Your name';
  $('#playMenu').hidden = !!mode;
  $('#setup').hidden = !mode;
  $('#onlineSetup').hidden = !online;
  joinNote();
  const invited = online && !!roomCode($('#joinCode').value);
  $('#onlineSetup').classList.toggle('invited', invited);
  $('#onlineSetup').prepend(invited ? $('#joinSetup') : $('.host-room'));
  $('#localSetup').hidden = mode !== 'local';
  $('#setupTitle').textContent = invited ? 'Join a room' : online ? 'Play online' : 'Pass & play';
  window.scrollTo(0, 0);
  if (mode) focusElement($('#setupTitle'), false);
}
$('#onlineMode').onclick = () => selectMode('online');
$('#passMode').onclick = () => selectMode('local');
$('#backBtn').onclick = () => {
  const opener = $('#onlineSetup').hidden ? $('#passMode') : $('#onlineMode');
  const url = new URL(location.href);
  url.searchParams.delete('room');
  history.replaceState(null, '', url);
  selectMode(null);
  focusElement(opener);
};

function updateSeats() {
  const seats = $('#otherSeats').querySelectorAll('input');
  seats.forEach((input, i) => {
    input.placeholder = 'Player ' + (i + 2);
    input.setAttribute('aria-label', input.placeholder);
    if (i > 0) input.nextElementSibling.setAttribute('aria-label', 'Remove player ' + (i + 2));
  });
  const count = limitBots($('#localBots'), seats.length + 1);
  $('#addSeat').disabled = count >= 5;
  $('#seatCount').textContent = count + ' of 5 seats';
}
$('#localBots').onchange = updateSeats;
$('#addSeat').onclick = () => {
  const row = document.createElement('div');
  row.className = 'field-row';
  const input = $('#localNames').cloneNode();
  input.removeAttribute('id');
  input.value = '';
  const remove = btn('', 'ghost', () => {
    row.remove();
    updateSeats();
    focusElement($('#addSeat'));
  });
  remove.innerHTML = icon('close');
  row.append(input, remove);
  $('#otherSeats').append(row);
  updateSeats();
  focusElement(input);
};
updateSeats();

function startSolo() {
  tutorial = false;
  startLocal(makeSoloDriver(myName(), Number($('#botCount').value)));
}

async function requestSeat(code = '') {
  const action = $(code ? '#joinBtn' : '#createBtn');
  if (action.disabled) return;
  const label = action.textContent;
  const fields = $('#setup').querySelectorAll('#backBtn, #nameInput, #onlineSetup button, #joinCode');
  fields.forEach(field => { field.disabled = true; });
  action.textContent = code ? 'Joining…' : 'Creating…';
  try {
    const path = code ? `/api/rooms/${code}/join` : '/api/rooms';
    const r = await api(path, { name: myName() });
    if (screens.home.hidden) return;
    enterLobby({ code: code || r.code, token: r.token, playerIdx: r.playerIdx, isHost: !code });
  } catch (err) {
    if (code) joinNote(err.message === 'Room not found' ? 'Room not found. Check the code with your host.' : err.message);
    else fail(err.message);
  } finally {
    fields.forEach(field => { field.disabled = false; });
    action.textContent = label;
    if (!screens.home.hidden) focusElement(code ? $('#joinCode') : action);
  }
}

function enterLobby(room) {
  resetTable();
  returnRoom = null;
  tutorial = false;
  try { sessionStorage.setItem('gr-room', JSON.stringify(room)); } catch { /* private mode */ }
  setupInvite(room, announce);
  $('#startBtn').onclick = async () => {
    $('#startBtn').disabled = true;
    try {
      await api(`/api/rooms/${room.code}/start`, { token: room.token, bots: Number($('#roomBots').value) });
    } catch (err) {
      if (driver?.room !== room) return;
      $('#startBtn').disabled = false;
      fail(err.message);
    }
  };
  driver = makeOnlineDriver(room);
  show('lobby');
  focusElement($('#roomTitle'), false);
  driver.connect();
}

$('#tutorialBtn').onclick = startTutorial;
$('#localSetup').onsubmit = (e) => {
  e.preventDefault();
  const seats = Array.from($('#otherSeats').querySelectorAll('input'), input => input.value.trim());
  const bots = Number($('#localBots').value);
  if (seats.some(name => !name) || seats.length + bots > 4) { fail('Name each player, with up to five seats total.'); return; }
  const name = myName();
  if (new Set([name, ...seats].map(n => n.toLowerCase())).size !== seats.length + 1) { fail('Give each human seat a different name.'); return; }
  tutorial = false;
  startLocal(makeSoloDriver(name, bots, { seats }));
};
setupGallery({ cardEl, openModal, icon, announce });
$('#soloBtn').addEventListener('click', startSolo);
$('#createBtn').addEventListener('click', () => requestSeat());
setupJoin(requestSeat);

function leaveTable() {
  driver?.pause?.();
  tutorial = false;
  if (returnRoom) { enterLobby(returnRoom); return; }
  if (returnLocal) {
    resetTable();
    ({ driver, dayShown } = returnLocal);
    returnLocal = null;
    show('game');
    driver.emit();
    return;
  }
  try { sessionStorage.removeItem('gr-room'); } catch { /* private mode */ }
  driver = null;
  resetTable();
  $('#joinCode').value = '';
  const url = new URL(location.href);
  url.searchParams.delete('room');
  history.replaceState(null, '', url);
  show('home');
  focusElement($('#soloBtn'), false);
}
$('#homeBtn').addEventListener('click', () => {
  if (returnRoom || returnLocal || (tutorial && !lessonDone) || view?.phase === 'gameover') {
    leaveTable();
    return;
  }
  const online = !!driver?.room;
  openModal(`<p>${online
    ? 'This tab will forget your seat. The room link can’t restore it.'
    : 'This game is stored on this page. Leaving ends it for everyone on this device.'}</p>
    <div class="leave-options">
      <button class="btn" type="button" id="stayBtn">Stay</button>
      <button class="btn primary" type="button" id="leaveConfirm">Leave game</button>
    </div>`, online ? 'Leave the room?' : 'End this game?');
  $('#stayBtn').onclick = closeModal;
  $('#leaveConfirm').onclick = leaveTable;
  $('#stayBtn').focus();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && tips.clear()) { e.preventDefault(); return; }
  if (e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return; }
  if (e.key.toLowerCase() === 'm' && !e.altKey && !e.ctrlKey && !e.metaKey &&
      !e.target.matches('input:not([type=range], [type=checkbox]), textarea, select, [contenteditable]')) {
    e.preventDefault();
    if (!e.repeat) {
      tips.clear();
      toggleSound();
    }
    return;
  }
  if (!$('#modal').hidden) {
    if (e.key === 'Escape') {
      e.preventDefault();
      if ($('#returnResults')) $('#returnResults').click();
      else closeModal();
    }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const direction = e.key === 'ArrowLeft' ? '.prev' : '.next';
      const browse = $(':is(.gallery-nav, .score-pages, #inspectNav) ' + direction);
      if (browse) { e.preventDefault(); browse.click(); }
    }
    if (e.key === 'Tab') {
      const focusable = [...$('#modal').querySelectorAll('button, input, select, summary, a[href], [tabindex="0"]')].filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
      const end = e.shiftKey ? focusable[0] : focusable.at(-1);
      if (document.activeElement === end) {
        e.preventDefault();
        (e.shiftKey ? focusable.at(-1) : focusable[0]).focus();
      }
    }
    return;
  }
  clearToast();
  if (e.key === 'Escape' && !screens.home.hidden && !$('#setup').hidden) {
    $('#backBtn').click();
    return;
  }
  if (e.altKey || e.ctrlKey || e.metaKey || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const key = e.key.toLowerCase();
  if (key === 'h' || key === '?') { e.preventDefault(); help(); return; }
  if (key === '/') { e.preventDefault(); openGuide({ openModal, startTutorial }, 'Cards'); return; }
  if (key === ',') { e.preventDefault(); settings(); return; }
  if (key === 'l' && view) { e.preventDefault(); openLog(); return; }
  if (!view || screens.game.hidden) return;
  if (key === 'escape') {
    if (sel || confirmation) cancelSelection();
    else if (tutorial && view.day === 1) skipLesson();
    return;
  }
  if (confirmation) return;
  if (key === ' ' && $('#botNext') && (e.target === document.body || e.target === $('#botNext'))) {
    e.preventDefault();
    $('#botNext').click();
    return;
  }
  if (key === 'a') { e.preventDefault(); openHandList(); return; }
  if (key === 'q') { e.preventDefault(); openLineIndex(); return; }
  if (/^[1-9]$/.test(key)) {
    if (sel?.order) {
      e.preventDefault();
      if (!e.repeat) $(`#orderStrip [data-place="${key}"]`)?.click();
      return;
    }
    const row = $('#choice .pile-row') || $('#hand');
    const selected = row.querySelectorAll('button')[Number(key) - 1];
    focusElement(selected);
    selected?.click();
    return;
  }
  if (key === 's' && myTurn() && view.phase === 'action' && !sel) { $('#controls button')?.click(); return; }
  if (key === 'arrowleft' || key === 'arrowright') {
    const group = e.target.closest('#hand, #line, #players, #choice, #orderStrip, #controls');
    if (!group) return;
    const legal = [...group.querySelectorAll('.targetable')].filter(x => x.matches('button, [role="button"]'));
    const cards = (sel || view.pendingChoice?.yours) && legal.length ? legal : [...group.querySelectorAll('button:enabled')];
    if (!cards.length) return;
    const offset = key === 'arrowleft' ? -1 : 1;
    const index = cards.indexOf(e.target);
    e.preventDefault();
    if (sel?.lifted && (group.id === 'line' || group.id === 'orderStrip')) {
      const idx = sel.order.indexOf(sel.lifted);
      moveHeldCard(idx - offset); // the front is on the right
      render();
      focusOrder(sel.lifted, group.id === 'orderStrip');
      announce(`Position ${sel.order.indexOf(sel.lifted) + 1} from front. Space to drop.`);
      return;
    }
    const next = cards[index < 0 ? 0 : (index + offset + cards.length) % cards.length];
    if (group.matches('#line, #hand')) {
      for (const button of group.querySelectorAll('button')) button.tabIndex = button === next ? 0 : -1;
    }
    focusElement(next);
  }
});

const prefill = inviteCode(location.href, location);
show('home');
if (new URLSearchParams(location.search).has('room')) {
  $('#joinCode').value = prefill;
  selectMode('online');
  if (!prefill) joinNote('This invite needs a four-character room code. Check the link with your host.');
}
// Refresh recovery: if this tab held a seat in the URL's room, reattach.
try {
  const saved = JSON.parse(sessionStorage.getItem('gr-room') || 'null');
  if (saved && prefill && saved.code === prefill) enterLobby(saved);
} catch { /* private mode */ }
