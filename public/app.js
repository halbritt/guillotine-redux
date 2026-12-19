import { createTutorial } from '/shared/tutorial.js?v=20261219b';
import { createGame, viewFor, previewCollection, scorePublicPile, playAction, endActionPhase, doCollect, resolveChoice } from '/shared/engine.js?v=20261219b';
import { botStep } from '/shared/ai.js?v=20261219b';
import { ACTIONS, CATEGORIES, NOBLE_BY_ID } from '/shared/cards.js?v=20261219b';

import { portraits } from '/shared/portraits.js';
import { createSounds, turnSounds } from './sounds.js?v=20261219b';
import { createTooltips } from './tooltips.js?v=20261219b';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function preference(key) {
  try { return localStorage.getItem('gr-' + key); } catch { return null; }
}
function savePreference(key, value) {
  try { localStorage.setItem('gr-' + key, String(value)); } catch { /* Session only. */ }
}

const tips = createTooltips($('#tableTip'));
const sounds = createSounds();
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
  $('#logBtn').hidden = name !== 'game';
  $('#handoff').hidden = true;
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== name;
  $('#homeBtn').hidden = name === 'home';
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
const actionLine = () => view.actionLine || view.line;


function makeSoloDriver(name, botCount, { lesson = false, seats = [] } = {}) {
  const botNames = ['Madame Defarge-Bot', 'Sans-Culotte-Bot', 'Citoyen Bot', 'Robespierre-Bot'];
  const players = [{ id: 'you', name, type: 'human' }];
  for (const seat of seats) players.push({ id: 'seat' + players.length, name: seat, type: 'human' });
  for (let i = 0; i < botCount; i++) players.push({ id: 'bot' + i, name: botNames[i], type: 'bot' });
  const state = lesson ? createTutorial(name) : createGame({ players, seed: (Date.now() % 2147483647) >>> 0 });
  let revealed = null;
  const activeSeat = () => state.pendingChoice?.player ?? state.current;
  let timer = null;
  const d = {
    you: 0,
    emit() {
      const who = activeSeat();
      if (seats.length && state.phase !== 'gameover' && state.players[who].type === 'human' && revealed !== who) {
        revealed = null;
        // The next seat sees a cover instead of a rendered frame. Sound the
        // public move once, without looking at either private hand.
        if (view) sounds.play(...turnSounds(view, viewFor(state, null)));
        coverFor(state.players[who].name, state.log.slice(-3), () => { revealed = who; d.emit(); });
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
    scheduleBots() {
      clearTimeout(timer);
      const step = () => {
        if (driver !== d || state.phase === 'gameover') return;
        const who = state.pendingChoice ? state.pendingChoice.player : state.current;
        if (state.players[who].type !== 'bot') return;
        try {
          if (lesson && state.day === 1) applyMove(state, who, { type: state.phase === 'action' ? 'pass' : 'collect' });
          else botStep(state, who);
        } catch (e) { console.error(e); return; }
        d.emit();
      };
      timer = setTimeout(step, 500);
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
  lastLog = v.log;
  const changed = !view || view.version !== v.version || view.you !== v.you;
  if (!baseline && changed) sounds.play(...turnSounds(view, v));
  view = v;
  if (!changed) return;
  clearToast();
  sel = null;
  confirmation = null;
  render();
  let overlap = Math.min(previousLog.length, v.log.length);
  while (overlap && !previousLog.slice(-overlap).every((event, i) => event === v.log[i])) overlap--;
  const events = v.log.slice(overlap).slice(-6);
  if (events.length) announce([...events, $('#hint').textContent].join(' '));
  const day = v.dayResults?.at(-1);
  if (day && day.day > dayShown && v.phase !== 'gameover') {
    dayShown = day.day;
    const totals = day.totals.map((total, i) => `<li>${esc(v.players[i].name)}: ${total} total (${day.deltas[i] >= 0 ? '+' : ''}${day.deltas[i]} today)</li>`).join('');
    openModal(`<h2>Day ${day.day} complete</h2><ul>${totals}</ul><p>${esc(v.players[v.current].name)} is up on Day ${v.day}. You keep your hand, face-up effects and score pile.</p>`, `Day ${day.day} results`);
  }
}

const myTurn = () => view && view.phase !== 'gameover' && view.you !== null && view.current === view.you && !view.pendingChoice;

// Distinct silhouettes keep the categories legible without color or emoji fonts.
const symbols = {
  purple: ['Tech', 'M3 6l5 5 4-8 4 8 5-5-3 11H6zM6 21h12'],
  blue: ['Media', 'M8 20l4-11 4 11M9 17h6M8 5q-4 4 0 8M16 5q4 4 0 8M5 2q-7 7 0 14M19 2q7 7 0 14M12 8v1'],
  green: ['Politics', 'M2 12h20M3 20h18M6 15v3m4-3v3m4-3v3m4-3v3M5 12a7 7 0 0 1 14 0M12 4V2'],
  red: ['Finance', 'M3 3h18v18H3zM7 12a5 5 0 1 1 10 0 5 5 0 1 1-10 0M12 12V8m0 4 4 2m-4-2-4 2'],
  grey: ['People', 'M2 12 12 3l10 9M5 10v11h5v-7h4v7h5V10'],
};
const glyph = path => `<svg viewBox="0 0 24 24" class="glyph" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>`;
const chain = glyph('M10 8l4-4a4 4 0 0 1 6 6l-4 4M8 10l-4 4a4 4 0 0 0 6 6l4-4M8 16l8-8');
const NEED_NOBLE = ['moveF', 'moveB', 'toFront', 'discardNoble', 'replaceNoble'];
const NEED_PLAYER = ['afterYou', 'tough', 'callous', 'rush', 'swapHands', 'missingHeads', 'missed', 'peekDiscard'];

// Mirror of engine legality so only real targets glow (engine still judges).
function matchesFigure(card, figure) {
  if (card.match === 'marie') return figure.uid === 'n:marie';
  if (card.match === 'blue') return figure.color === 'blue';
  if (card.match === 'guard') return NOBLE_BY_ID[figure.uid.slice(2)].pts === 'guards';
  return !card.color || card.color === figure.color;
}

function nobleLegal(c, card = sel?.card) {
  if (!card) return false;
  if (tutorial && view.day === 1 && !view.players[0].pile.length && c.uid !== 'n:duke') return false;
  const at = actionLine().findIndex((x) => x.uid === c.uid);
  if (at < 0 || !matchesFigure(card, c)) return false;
  if (card.effect === 'moveF' || card.effect === 'moveB') {
    const max = card.effect === 'moveF' ? at : actionLine().length - 1 - at;
    return card.mode === 'exact' ? max >= card.dist : max >= 1;
  }
  return card.effect !== 'toFront' || at > 0;
}
function playerLegal(i, effect = sel?.effect) {
  const p = view.players[i];
  if (effect === 'callous') return true; // may sit in front of anyone, including you
  if (i === view.you) return false;
  if (effect === 'missingHeads' || effect === 'missed') return p.pile.length > 0;
  if (effect === 'peekDiscard') return p.handCount > 0;
  return true;
}

function cardEl(c, { mini = false, targetable = false, selected = false, unplayable = false, onClick = null } = {}) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'card' + (mini ? ' mini' : '') + (targetable ? ' targetable' : '')
    + (selected ? ' selected' : '') + (unplayable ? ' unplayable' : '');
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
        ${linked && !mini ? chain : ''}${glyph(path)}
      </span>
      <img class="portrait" src="${esc(portrait.src)}" alt="${esc(portrait.alt)}" width="512" height="512">
      <span class="cname">${esc(c.name)}</span>
      <span class="cat">${short}</span>
      <span class="ctitle">${esc(c.title)}</span>
      ${effect ? `<span class="fx">${esc(effect)}</span>` : ''}
      ${quote ? `<span class="valuation" data-context="${esc(context)}">${esc(total)}</span>` : ''}`;
    el.setAttribute('aria-label', `${c.name}, ${c.title}, ${cat.label}, ${pointLabel}. ${context} ${effect || ''} ${portrait.alt}`);
  } else {
    el.dataset.card = c.uid;
    el.classList.add('action-card');
    el.innerHTML = `<span class="cname">${esc(c.name)}</span><span class="fx">${esc(c.text)}</span>
      <span class="cat">dirty trick${c.persistent ? ' · stays in play' : ''}</span>`;
    el.setAttribute('aria-label', `Action card ${c.name}: ${c.text}`);
  }
  if (onClick) tips.bind(el, () => cardTip(c, el));
  el.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (!confirmation && $('#modal').hidden) { focusElement(el, false); inspect(c, el); }
  });
  el.addEventListener('keydown', e => {
    if (!e.altKey && !e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 'i' && $('#modal').hidden) {
      e.preventDefault();
      inspect(c, el);
    }
  });
  let hold = null;
  let held = false;
  el.addEventListener('pointerdown', e => {
    held = false;
    if (e.pointerType === 'touch' && !confirmation) hold = setTimeout(() => {
      if (!el.isConnected || !$('#modal').hidden || !$('#handoff').hidden) return;
      held = true;
      focusElement(el, false);
      inspect(c, el);
    }, 550);
  });
  for (const event of ['pointerup', 'pointercancel', 'pointerleave']) {
    el.addEventListener(event, () => { clearTimeout(hold); });
  }
  if (onClick) el.addEventListener('click', () => { if (!held && $('#modal').hidden && !confirmation) onClick(el); });
  return el;
}

// Renders replace the buttons. Keep both the element and a stable way
// to find its successor if a bot or an SSE update acts under a dialog.
const roving = new Map();
function markFocus(el = document.activeElement) {
  const group = el.closest('#line, #hand, #players, #choice, #controls, #coach');
  return { el, group, uid: el.dataset.card, seat: el.closest('[data-seat]')?.dataset.seat,
    role: el.dataset.focus, text: el.matches('button') ? el.textContent : '' };
}

function focusElement(el, scroll = true) {
  if (!el || el.closest('[hidden], [inert]')) return;
  el.focus({ preventScroll: true });
  if (scroll) el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
}

function decisionTarget() {
  return view?.pendingChoice?.yours ? $('#choice button, #hand .targetable, .target-player') : null;
}

function restoreFocus(mark, scroll = true) {
  if (!mark) return;
  const { el, group, uid, seat, role, text } = mark;
  if (el.isConnected && el !== document.body && !el.closest('[hidden], [inert]')) {
    focusElement(el, scroll);
    return;
  }
  const candidates = [...(group?.querySelectorAll('button') || [])];
  const match = candidates.find(b => {
    if (seat !== b.closest('[data-seat]')?.dataset.seat) return false;
    if (uid) return b.dataset.card === uid;
    return role ? b.dataset.focus === role : b.textContent === text;
  });
  const fallback = decisionTarget() || $('#controls .primary, #line .front, #hand button') || $('#helpBtn');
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
  const target = targets.at(-1) || $('#players button.targetable') || $('#controls button');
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

function showFront() {
  const line = $('#line');
  line.scrollLeft = line.scrollWidth;
}

let renderedVersion;

function render() {
  if (!view) return;
  tips.clear();
  const v = view;
  const steps = [...$('#turnSteps').children];
  steps.forEach(step => step.removeAttribute('aria-current'));
  if (v.phase !== 'gameover') steps[v.phase === 'action' ? 0 : 1].setAttribute('aria-current', 'step');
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
    const canTarget = sel && NEED_PLAYER.includes(sel.effect) && playerLegal(i)
      || v.pendingChoice?.yours && v.pendingChoice.type === 'clown' && i !== v.you;
    chip.dataset.seat = i;
    chip.className = 'player-chip' + (i === v.current ? ' active' : '') + (p.isYou ? ' you' : '') + (canTarget ? ' targetable' : '');
    chip.innerHTML = `<span class="p-name">${esc(p.type === 'bot' ? p.name.replace(/[ -]bot$/i, '') : p.name)}${p.type === 'bot' ? ' <span class="bot">Bot</span>' : ''}</span>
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
      openModal(`<h2>${esc(p.name)} — ${p.score} points</h2><div class="breakdown-body">${p.breakdown.map((b) => `<div>${esc(b.label)}: <span class="num">${b.value}</span></div>`).join('') || 'Nothing deposed yet.'}</div>`);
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
        confirmMove(`Replace ${p.name} with a bot? They will lose this seat permanently.`, async () => {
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
          choose({ player: i }, `Give The Laid-Off Mascot to ${p.name}? ${scoreChange(p, { pile })} ${owner.name} stays at ${owner.score}.`);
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

  // line (rendered back-to-front so the front sits by the guillotine)
  const lineEl = $('#line');
  lineEl.innerHTML = '';
  $('#lineMeta').textContent = `Day ${v.day}/3 · ${v.line.length} in line · ${v.nobleDeck} in deck`;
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

  const logEl = $('#log');
  logEl.innerHTML = v.log.map((m) => `<li>${esc(m)}</li>`).join('');
  logEl.scrollTop = logEl.scrollHeight;
  renderCoach(v);
  lineEl.scrollLeft = sameLine ? oldLineScroll : lineEl.scrollWidth;
  $('#handCue').textContent = $('#hand').scrollWidth > $('#hand').clientWidth ? 'Scroll for more ↔' : '';
  $('#hand').scrollLeft = oldHandScroll;
  for (const row of [$('#line'), $('#hand')]) {
    const cards = [...row.querySelectorAll('button')];
    const stop = cards.find(b => b.dataset.card === roving.get(row.id)) || (row.id === 'line' ? cards.at(-1) : cards[0]);
    for (const button of cards) button.tabIndex = button === stop ? 0 : -1;
  }
  if (v.phase === 'gameover') showGameOver(v);
  else if ($('#modal').hidden && !confirmation) {
    if (v.pendingChoice?.yours && !sameLine) focusElement(decisionTarget());
    else if (!sameLine && myTurn() && v.phase === 'collect') focusElement($('#controls .primary'));
    else if (previous.group && !previous.el.isConnected) restoreFocus(previous, sameLine);
    else if (!sameLine && myTurn() && document.activeElement === document.body) {
      focusElement($('#line .front') || $('#controls .primary'), false);
    }
  }
}

function unavailable(c) {
  const line = actionLine();
  if (line.length < 2 && ['rearrange4', 'frontToBack', 'collectExtra', 'shuffleFirst5', 'shuffleLine', 'reverseLine', 'escape'].includes(c.effect)) {
    return 'It needs at least two figures in the line.';
  }
  if (['replaceNoble', 'peekAdd', 'addNobles'].includes(c.effect) && !view.nobleDeck) return 'The figure deck is empty.';
  if (NEED_NOBLE.includes(c.effect) && !line.some(n => nobleLegal(n, c))) {
    if (!line.length) return 'The line is empty.';
    const target = line.find(figure => matchesFigure(c, figure));
    if (!target) {
      if (c.match === 'marie') return 'Jeff Bezos is not in the line.';
      if (c.match === 'guard') return 'There is no Private Security in the line.';
      const color = c.color || c.match;
      return `There is no ${color} (${CATEGORIES[color].label}) figure in the line.`;
    }
    const spy = spyMoves() ? 'Erik Prince slips to the back first. ' : '';
    if (c.mode === 'exact') return `${spy}No figure can move exactly ${c.dist} ${c.dist === 1 ? 'place' : 'places'}.`;
    return `${spy}${target.name} is already at the ${c.effect === 'moveB' ? 'back' : 'front'}.`;
  }
  if (NEED_PLAYER.includes(c.effect) && !view.players.some((_, i) => playerLegal(i, c.effect))) return 'No rival has a card you can target.';
  if (c.effect === 'twist' && !view.players.some(p => p.faceups.length)) return 'There are no face-up effects to remove.';
  if (c.effect === 'clerical' && (!view.players[view.you].pile.length || !view.players.some(p => !p.isYou && p.pile.length))) {
    return 'You and a rival each need a figure in your piles.';
  }
  if (c.effect === 'takeDiscard' && !view.actionDiscard.length) return 'The Action discard is empty.';
  return '';
}

// Previews and clicks share one ruling. Evaluating a card must never
// select it, spend it or change which targets are highlighted.
function handBlock(c, v) {
  const front = v.line[0];
  if (v.phase === 'gameover') return 'The game is over.';
  if (v.pendingChoice) return v.pendingChoice.yours
    ? 'Finish your open decision before choosing a trick.'
    : 'Waiting for another player to finish a decision.';
  if (v.current !== v.you) return `It is ${v.players[v.current].name}'s turn. You will be prompted when it is yours — the log has the play-by-play.`;
  if (v.phase === 'collect') return v.skipCollect || !front
    ? 'Your trick step is spent. Choose End turn to draw.'
    : 'Your trick step is spent. Choose Depose to take the front figure.';
  if (v.actionsLeft <= 0) return 'Embargoed this turn. Choose Depose to take the front figure.';
  if (front?.uid.startsWith('n:judge')) return `${front.name} (Unpopular Judge) is at the front — no Action cards may be played. Choose Depose instead.`;
  if (c.line && v.players.some(p => p.faceups.some(f => f.effect === 'callous'))) {
    return 'Locked Replies blocks tricks that change the line. Choose another card or Skip Action.';
  }
  if (tutorial && v.day === 1) {
    if (v.players[0].pile.length) return 'Choose Skip Action (S) to keep your hand for later.';
    if (c.uid !== 'a:posted#0') return 'Choose Posted Through It (2) to bring Larry Ellison forward.';
  }
  const reason = unavailable(c);
  return reason ? `${c.name}. ${reason} Choose another trick or Skip Action.` : '';
}

function renderHand(v) {
  const hand = $('#hand');
  hand.innerHTML = '';
  const mine = v.players[v.you];
  if (!mine || !mine.hand) {
    hand.innerHTML = '<span class="hand-empty">Hands are private.</span>';
    return;
  }
  let number = 0;
  const discarding = v.pendingChoice?.yours && v.pendingChoice.type === 'discardAction';
  for (const c of mine.hand) {
    const block = discarding ? '' : handBlock(c, v);
    const button = cardEl(c, {
      targetable: !block,
      selected: sel?.uid === c.uid,
      unplayable: !!block,
      onClick: el => {
        if (discarding) { choose({ card: c.uid }, `Discard ${c.name} from your hand?`); return; }
        if (v.phase === 'gameover') { inspect(c, el); return; }
        if (block) { fail(block); return; }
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
    button.querySelector('.cname').dataset.position = ++number;
    hand.append(button);
  }
  if (!mine.hand.length) hand.innerHTML = '<span class="hand-empty">No tricks left — the line decides.</span>';
}

function nobleClicked(c, el) {
  if (!sel) { if (myTurn() && c.uid === view.line[0]?.uid) offerCollect(); else inspect(c, el); return; }
  if (sel.effect === 'rearrange4') {
    const at = sel.order.indexOf(c.uid);
    if (at < 0) { fail('Only numbered figures may change places. Choose one of those or press Escape.'); return; }
    if (sel.lifted) {
      const dropped = sel.lifted;
      moveHeldCard(at);
      sel.lifted = null;
      render();
      focusElement([...$('#line').children].find(b => b.dataset.card === dropped));
    } else {
      sel.lifted = c.uid;
      render();
    }
    return;
  }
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

const signed = n => n > 0 ? '+' + n : String(n);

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
  if (el.closest('#choice')) detail = 'Choose this card to remove it from the rival’s hand.';
  else if (view.pendingChoice?.yours && view.pendingChoice.type === 'discardAction') detail = 'Choose this card to discard it.';
  else if (sel?.uid === c.uid) detail = 'Selected. Choose it again to cancel.';
  else detail = handBlock(c, view) || (NEED_NOBLE.includes(c.effect) ? 'Choose a highlighted figure in the line.'
    : NEED_PLAYER.includes(c.effect) ? 'Choose a highlighted player.'
    : 'Select to review this trick before playing.');
  return { label: c.persistent ? 'Action · stays face-up' : 'Action · discard after use', title: c.name, text: c.text, detail };
}

function scoreChange(player, change) {
  const total = scorePublicPile({ ...player, ...change });
  return `${player.name} goes from ${player.score} to ${total} (${signed(total - player.score)}).`;
}

function describeCollection(v, recipient = v.current) {
  const player = v.players[recipient];
  const { cards, total, gain, hiddenDraw } = previewCollection(v, recipient);
  if (!cards.length) return 'End the turn without taking a figure.';
  const numb = player.faceups.some(c => c.effect === 'indifferent');
  const details = cards.map(c => {
    if (c.redirect) return `${c.name} is grey. ${player.name} must pass it to a rival, whose pile determines its value.`;
    let effect = '';
    const def = NOBLE_BY_ID[c.uid.slice(2)];
    if (def.effect === 'discardAction' && player.handCount) effect = ' Discard an Action card.';
    if (def.effect === 'drawAction') effect = ' Draw another Action card.';
    if (def.effect === 'endDay') effect = ' End the day now. No further figures are collected.';
    if (def.effect === 'collectNext') effect = ' Also take the next figure if present.';
    if (def.pts === 'guards') effect = ' All Security values update.';
    if (c.color === 'grey' && numb) effect += ' Numb Public applies.';
    if (c.color === 'purple' && player.faceups.some(f => f.effect === 'foreign')) effect += ' Offshore Support draws a card.';
    return `${c.name} (${c.color === 'grey' ? 'grey, ' : ''}${signed(c.gain)}).${effect}`;
  });
  details.push(`${player.name} goes from ${player.score} to ${total} (${signed(gain)}).`);
  if (hiddenDraw) details.push('Also take the hidden top figure. Its value and effects are unknown.');
  return details.join(' ');
}

function confirmMove(description, commit) {
  if (confirmation || moving) return;
  tips.clear();
  const from = markFocus();
  clearToast();
  confirmation = { description, commit, from };
  renderControls(view);
  renderCoach(view);
  showFront();
  focusElement($('#confirmMove'));
}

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
  let consequence = card.text;
  const block = lessonMoveBlock(payload.dist);
  if (block) { fail(block); return; }
  if (card.effect === 'afterYou') {
    consequence = `Hand the front to ${target.name}. ${describeCollection(view, payload.player)}`;
  } else if (card.effect === 'collectExtra') {
    consequence = `Take an extra figure when you depose. Current forecast — ${describeCollection({ ...view, line, extraCollects: view.extraCollects + 1 })}`;
  } else if (card.effect === 'swapHands') {
    consequence = `Swap your ${me.handCount - 1} remaining cards for ${target.name}’s ${target.handCount} cards.`;
  } else if (card.effect === 'clerical') {
    const mine = me.pile.find(c => c.uid === payload.mine);
    const theirs = target.pile.find(c => c.uid === payload.theirs);
    consequence = `Trade ${mine.name} for ${target.name}’s ${theirs.name}. ` +
      scoreChange(me, { pile: me.pile.map(c => c === mine ? theirs : c) }) + ' ' +
      scoreChange(target, { pile: target.pile.map(c => c === theirs ? mine : c) });
  } else if (card.effect === 'twist') {
    const removed = target.faceups.find(c => c.uid === payload.card);
    consequence = `Discard ${target.name}’s ${removed.name}. ` +
      scoreChange(target, { faceups: target.faceups.filter(c => c !== removed) });
  } else if (card.effect === 'takeDiscard') {
    consequence = `Take ${view.actionDiscard.find(c => c.uid === payload.card).name} from the discard pile.`;
  } else if (card.effect === 'missed') {
    const last = target.pile.find(c => c.uid === target.lastCollected);
    consequence = `Return ${target.name}’s ${last.name} to the back. ` +
      scoreChange(target, { pile: target.pile.filter(c => c !== last) });
  } else if (card.persistent) {
    const player = target || me;
    consequence = `Leave ${card.name} with ${player.name}. ${card.text} ` +
      scoreChange(player, { faceups: [...player.faceups, card] });
  } else if (payload.order) {
    consequence = 'New order from the front — ' + payload.order.map(id => line.find(c => c.uid === id).name).join(', ') + '.';
  } else if (noble) {
    if (payload.dist || card.effect === 'toFront') {
      const { from, to, next } = movedLine(card, noble, payload.dist);
      consequence = `Move ${noble.name} from position ${from + 1} to ${to + 1}. ${next[0].name} will be at the front.`;
      if (card.uid.startsWith('a:redcarpet#')) consequence += ' You get another Action.';
    } else consequence = `Discard ${noble.name} from the line.` +
      (card.effect === 'replaceNoble' ? ' Replace this figure with a hidden card from the deck.' : '');
  } else if (target) {
    consequence = `Target ${target.name}. ${card.text}`;
  } else if (card.effect === 'frontToBack') consequence = `Move ${line[0].name} to the back. ${line[1].name} moves to the front.`;
  else if (card.effect === 'reverseLine') consequence = `Reverse the line. ${line.at(-1).name} moves to the front.`;
  else if (card.effect === 'peekAdd') consequence = 'Look at up to three arrivals. Keep one in line and discard the others.';
  if (spyMoves()) consequence = 'Erik Prince slips to the back first. ' + consequence;
  confirmMove(`Play ${card.name}? ${consequence}`, () => takeMove({ type: 'play', cardUid: uid, payload }));
}

function spyMoves() {
  return actionLine().some((c, i) => c.uid !== view.line[i].uid);
}

function choose(payload, description) {
  if (confirmation) return;
  confirmMove(description, () => takeMove({ type: 'choice', payload }));
}

function renderChoice(v) {
  const box = $('#choice');
  const c = v.pendingChoice;
  box.innerHTML = '';
  if (!c) { box.hidden = true; return; }
  box.hidden = false;
  const who = v.players[c.player]?.name;
  if (!c.yours) { box.textContent = who ? `Waiting for ${who} to decide…` : 'Waiting for a private decision…'; return; }
  if (c.type === 'interrupt') {
    box.textContent = 'Algorithm Update: shuffle the line before the active player resumes, or let play continue.';
    box.append(
      btn('Play Algorithm Update', '', () => choose({ play: true }, 'Play Algorithm Update and shuffle the entire line?'),
        { title: 'Interrupt', text: 'Shuffle now. You keep your normal Action next turn.' }),
      btn('Pass interrupt', '', () => choose({ play: false }, 'Pass and let the active player resume?'),
        { title: 'Pass privately', text: 'Keep the card and let the active player continue.' }),
    );
  } else if (c.type === 'clown') box.innerHTML = '<strong>The Laid-Off Mascot</strong> — choose a rival above. Each button shows the change to that rival’s score.';
  else if (c.type === 'discardAction') box.innerHTML = '<strong>The Evicted Tenant</strong> — the paperwork demands a sacrifice. Click a card in your hand to discard it.';
  else if (c.type === 'peekAdd') {
    box.innerHTML = '<strong>Fashionably Late IPO</strong> — choose one arrival for the back. Values show what you would score now. The others are discarded.';
    const row = document.createElement('div');
    row.className = 'pile-row';
    for (const o of c.options || []) row.append(cardEl(o, { targetable: true, onClick: () => choose({ noble: o.uid }, `Add ${o.name} to the back and discard the other arrivals?`) }));
    box.append(row);
  } else if (c.type === 'peekDiscard') {
    box.innerHTML = `<strong>Their hand, exposed</strong> — click ${c.remaining} card(s) to remove from ${esc(v.players[c.target].name)}.`;
    const row = document.createElement('div');
    row.className = 'pile-row';
    for (const o of c.cards || []) row.append(cardEl(o, { targetable: true, onClick: () => choose({ card: o.uid }, `Remove ${o.name} from ${v.players[c.target].name}’s hand?`) }));
    box.append(row);
  }
}

function btn(label, cls, fn, tip) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn ' + cls;
  b.textContent = label;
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
  confirmMove(`${question} ${describeCollection(view)} Draw automatically afterward.`, () => takeMove({ type: 'collect' }));
}

function renderControls(v) {
  const box = $('#controls');
  for (const id of ['choice', 'hand', 'players', 'line']) $('#' + id).inert = !!confirmation;
  box.innerHTML = '';
  if (confirmation) {
    box.append(Object.assign(document.createElement('p'), { id: 'consequence', textContent: confirmation.description }));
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
    tips.bind(confirm, { title: 'Confirm move', text: confirmation.description,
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
      if (!sel.lifted) box.append(btn('Review order', 'primary', () => playSel({ order: [...sel.order] }),
        () => ({ title: 'Review order', text: 'Check the new line before confirming.', detail: collectionTip(previewOrder()) })));
      else box.append(Object.assign(document.createElement('span'), { textContent: 'Choose a position to drop the card.' }));
    } else if (sel.effect === 'takeDiscard') {
      if (!v.actionDiscard.length) box.textContent = 'The discard pile is empty — nothing to leak yet.';
      for (const dc of v.actionDiscard) {
        box.append(btn('Take: ' + dc.name, '', () => playSel({ card: dc.uid }), { title: dc.name, text: dc.text }));
      }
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
    ? 'Your decision. Review it below before confirming.'
    : 'Waiting for another player to decide…';
  else if (sel) {
    const c = sel.card;
    if (NEED_NOBLE.includes(sel.effect)) main = sel.noble
      ? `${c.name} — ${c.dist ? 'choose the distance' : 'review the target'} below.`
      : `${c.name} — choose a highlighted figure. Scroll the line or use ← →.`;
    else if (NEED_PLAYER.includes(sel.effect)) main = `${c.name} — choose a highlighted player above.`;
    else if (sel.order) main = sel.lifted
      ? 'Choose a numbered position, or move with ← → and press Space to drop.'
      : 'Pick up a numbered figure with a tap or Space. Review order when ready.';
    else if (sel.effect === 'twist') main = 'Choose a gold face-up badge to discard it.';
    else if (sel.effect === 'clerical') main = sel.mine ? 'Pick a rival’s figure to receive.' : 'Pick a figure from your own pile to trade.';
    else if (sel.effect === 'takeDiscard') main = 'Pick a discarded Action card below.';
    else main = `Choose Play ${c.name} below to review.`;
    extra = (spyMoves() ? 'Preview after Erik Prince slips to the back. ' : '') + c.text;
  } else if (v.current !== v.you) main = `${current}’s turn. Open the Log for recent moves.`;
  else if (v.phase === 'action' && v.actionsLeft <= 0) main = 'Embargoed. Skip the Action step and depose.';
  else if (v.phase === 'action' && front?.uid.startsWith('n:judge')) main = 'Unpopular Judge blocks the Action step. Depose the Judge.';
  else if (v.phase === 'action') main = 'Your turn. Choose a trick or depose the front figure.';
  else main = v.skipCollect || !front ? 'End your turn and draw.' : `Depose ${front.name} next. Draw is automatic.`;
  if (!sel && !v.pendingChoice && v.phase !== 'gameover') {
    if (v.players.some(p => p.faceups.some(c => c.effect === 'callous'))) extra = 'Locked Replies blocks line changes for everyone.';
    else if (front?.uid === 'n:robespierre') extra = 'Deposing Sam Altman ends this day.';
    else if (front?.color === 'grey') extra = 'Grey figures can cost points. Check the preview.';
    else if (matchMedia('(hover: none)').matches) extra = 'Long-press a card for details. Tap a score for the breakdown.';
    else extra = tipsEnabled ? 'Hover for a tip. Right-click or press I to inspect.' : 'Right-click or press I on a card to inspect.';
  }
  $('#hint').textContent = main;
  $('#hintSub').textContent = extra;
  announce(main);
}

// ---------------- modal: inspect / help / game over ----------------

let modalReturn;
function openModal(html, label = 'Tribunal details') {
  tips.clear();
  if ($('#modal').hidden) modalReturn = markFocus();
  clearToast();
  $('#modalTitle').textContent = label;
  document.querySelector('main').inert = true;
  document.querySelector('header').inert = true;
  $('#modalBody').innerHTML = html;
  $('#modal').hidden = false;
  $('.modal-card').scrollTop = 0;
  $('#modalClose').focus();
}
function closeModal() {
  if ($('#modal').hidden) return;
  $('#modal').hidden = true;
  $('#modalBody').replaceChildren();
  $('#modalTitle').textContent = '';
  document.querySelector('main').inert = false;
  document.querySelector('header').inert = false;
  if (decisionTarget() && !modalReturn?.el?.isConnected) focusElement(decisionTarget());
  else restoreFocus(modalReturn);
  modalReturn = null;
}
$('#modalClose').addEventListener('click', closeModal);
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

function inspect(c, source) {
  const wrap = document.createElement('div');
  wrap.className = 'inspect-card';
  const card = cardEl(c);
  card.disabled = true;
  card.tabIndex = -1;
  wrap.append(card);
  openModal('', c.name);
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

let gameOverShownFor = -1;
function showGameOver(v, reopen = false) {
  if (!reopen && gameOverShownFor === v.version) return;
  gameOverShownFor = v.version;
  const rows = v.players.map((p, i) => ({ ...p, win: v.winners.includes(i) }))
    .sort((a, b) => b.score - a.score || b.pile.length - a.pile.length);
  let html = `<h2>${rows.filter((r) => r.win).map((r) => esc(r.name)).join(' & ')} win${v.winners.length > 1 ? '' : 's'} the Revolution</h2>
    <p>${esc(v.resultText || '')}</p><table class="score-table"><thead><tr><th>Player</th><th>Deposed</th><th>Points</th></tr></thead><tbody>`;
  for (const r of rows) html += `<tr><td>${esc(r.name)}${r.win ? ' 👑' : ''}</td><td class="num">${r.pile.length}</td><td class="num">${r.score}</td></tr>`;
  html += '</tbody></table>';
  for (const r of rows) {
    html += `<details class="breakdown"><summary>${esc(r.name)} — how ${r.score} happened</summary><div class="breakdown-body">${r.breakdown.map((b) => `<div>${esc(b.label)}: <span class="num">${b.value}</span></div>`).join('') || 'Nothing but fresh air.'}</div></details>`;
  }
  html += '<p><button class="btn primary" id="againBtn">Another Tribunal</button></p>';
  openModal(html, 'Final scores');
  $('#againBtn')?.addEventListener('click', () => $('#homeBtn').click());
}

const HELP = `<h2>How to play</h2>
<p>Three days at a satirical Tribunal. The highest score wins. Ties go to the most figures collected. If those counts tie too, share the win.</p>
<h3>On your turn</h3>
<ol>
<li><strong>Action.</strong> Choose a trick, then its highlighted targets. Review the result and Confirm, or Cancel to change it. You normally get one trick. Skip to keep it.</li>
<li><strong>Depose.</strong> Take the rightmost figure. Select the front or the Depose button, then Confirm. Your preview includes visible chains and score changes. Hidden draws can change the result.</li>
<li><strong>Draw.</strong> Take one Action automatically, with no hand limit. The line running out ends a day. Hands, piles and face-up effects carry over.</li>
</ol>
<h3>Controls</h3>
<p>Tap or click to choose. Scroll the line, players and hand sideways. Pause over a card or focus it with the keyboard for a tip. On touch, hold a card for details or hold a button for its hint. Select a score to see its breakdown.</p>
<ul>
<li><strong>1–9</strong> select a trick from left to right. <strong>S</strong> skips the Action step.</li>
<li><strong>Tab</strong> moves between groups, scores and buttons. <strong>← →</strong> browse cards or legal targets. Press <strong>I</strong> to inspect a focused card.</li>
<li><strong>Enter</strong> activates the focused control, including Depose, Confirm and private hand reveal. <strong>Escape</strong> dismisses a tip, cancels a move or closes a dialog.</li>
<li><strong>Reorder</strong> the numbered figures by tapping to pick up and drop, or use <strong>Space</strong> to pick up, <strong>← →</strong> to move and <strong>Space</strong> to drop. Then Review order and Confirm.</li>
<li><strong>H</strong> or <strong>?</strong> opens Help, <strong>L</strong> opens the Log, <strong>,</strong> opens Settings.</li>
<li><strong>M</strong> toggles sound effects. Adjust the volume or turn off tooltips in Settings. All moves are also shown on the table or in the Log.</li>
</ul>
<details class="breakdown"><summary>Scoring and symbols</summary>
<p>The seal shows this figure’s individual value. The “now” figure is the active player’s full score change before triggers. It includes sets and face-up bonuses. Crown, tower, dome, vault and house mark Tech, Media, Politics, Finance and The People. Grey figures usually cost points.</p>
<p>A chain links set cards. Private Security is worth the number you hold on each card, so the set scores 1, 4, 9, 16 or 25. Larry Page and Sergey Brin earn two extra points each together. The Whistleblower loses one point per grey card including itself. Numb Public replaces each grey value with +1.</p></details>
<details class="breakdown"><summary>Timing and Locked Replies</summary>
<p>An Unpopular Judge at the front blocks the Action step. Erik Prince moves to the back before an Action takes effect. The preview uses that order.</p>
<p>After a rival’s Action and any required choices, the holder of Algorithm Update may shuffle or privately pass. A Judge permits this interrupt. The original player resumes. Locked Replies anywhere on the table blocks line-changing tricks for everyone, including this interrupt.</p>
<p><strong>Complete blocked list</strong> — ${ACTIONS.filter(c => c.line).map(c => esc(c.name)).join(', ')}.</p>
<p>Peter Thiel also takes the next figure. Sam Altman ends the day and stops collections. Jamie Dimon and Ken Griffin summon reinforcements on entry. The recipient of the Mascot chooses a rival, even the original giver. Fashionably Late IPO discards unchosen arrivals.</p>
</details>
<details class="breakdown"><summary>Action glossary</summary>
${[...ACTIONS].sort((a, b) => a.name.localeCompare(b.name)).map(c => `<p><strong>${esc(c.name)}</strong> ${esc(c.text)}</p>`).join('')}
</details>
<p><button class="btn primary" id="replayTutorial">Replay tutorial</button></p>`;

function help() {
  openModal(HELP, 'How to play');
  $('#replayTutorial').onclick = startTutorial;
}
$('#helpBtn').addEventListener('click', help);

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
  confirmation = null;
  protectUntil = 0;
  dayShown = 0;
  gameOverShownFor = -1;
  renderedVersion = null;
  roving.clear();
  modalReturn = null;
  $('#homeBtn').textContent = 'Leave game';
  for (const id of ['hand', 'choice', 'controls', 'log', 'players', 'line', 'hint', 'hintSub', 'srLive', 'coach', 'handoffSummary']) {
    $('#' + id).replaceChildren();
  }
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
  if (coach.hidden) return;
  const count = v.players[0].pile.length;
  let cue = '';
  if (v.day > 1) {
    cue = 'Practice complete. You moved, collected and drew. Security scores one point each for every Security card you hold. Highest score after Day 3 wins.';
    const resume = btn('Keep playing', 'primary', () => {
      lessonDone = true;
      render();
      focusElement($('#line .front'));
    });
    coach.replaceChildren(cue, resume);
    announce(cue);
    return;
  }
  else if (confirmation) cue += 'Check the result. Confirm or Cancel.';
  else if (v.current !== 0) cue += ' Citizen Bot now takes its turn. See each draw and collection in the Log.';
  else if (count === 0 && sel?.noble) cue += ' Choose distance 2, then Confirm to move Larry Ellison to the front.';
  else if (count === 0 && sel) cue += ' Choose Larry Ellison in the line.';
  else if (count === 0 && v.line[0]?.uid === 'n:duke') cue += ' Depose Larry Ellison for +3, then Confirm. The draw is automatic.';
  else if (count === 0) cue = 'Practice day · 6 figures instead of 12. Avoid −1. Choose Posted Through It (2) in your hand.';
  else if (count === 1) cue += v.phase === 'action'
    ? 'Larry joined your pile. You drew a card. Choose Skip Action (S).'
    : ' Choose Depose Mark Zuckerberg for +4, then Confirm.';
  else if (v.phase === 'action') cue += ' Choose Skip Action (S) and keep your tricks for later.';
  else cue += ' Depose Peter Thiel. His effect also collects the next Private Security card. Open your score to see how Private Security scores.';
  const text = Object.assign(document.createElement('span'), { id: 'coachCue', textContent: cue.trim() });
  const exit = returnRoom || returnLocal ? 'End lesson' : 'Skip tutorial';
  coach.replaceChildren(text, btn(exit, 'ghost', skipLesson, { title: exit,
    text: returnRoom || returnLocal ? 'Return to your previous game.' : 'Leave practice and start a solo game.' }));
  announce(cue);
  if (v.current !== 0) return;
  let next;
  if (confirmation) next = $('#confirmMove');
  else if (v.phase === 'collect') next = $('#controls .primary');
  else if (count) next = $('#controls .ghost');
  else if (sel?.noble) next = [...$('#controls').children].find(b => b.textContent === '2');
  else if (sel) next = $('#line [data-card="n:duke"]');
  else next = $('#hand [data-card="a:posted#0"]');
  if (!next) return;
  next.classList.add('lesson-next');
  next.setAttribute('aria-describedby', confirmation ? 'consequence coachCue' : 'coachCue');
  const marker = document.createElement('span');
  marker.className = 'next-label';
  marker.setAttribute('aria-hidden', 'true');
  marker.textContent = 'Next';
  next.prepend(marker);
}

function skipLesson() {
  if (returnRoom || returnLocal) $('#homeBtn').click();
  else { driver.pause(); startSolo(); }
}

function coverFor(name, events, reveal) {
  closeModal();
  tips.clear();
  confirmation = null;
  sel = null;
  view = null;
  for (const id of ['handCue', 'hand', 'choice', 'controls', 'log', 'players', 'line', 'hint', 'hintSub', 'srLive']) $(`#${id}`).replaceChildren();
  clearToast();
  screens.game.hidden = true;
  $('#logBtn').hidden = true;
  $('#handoff').hidden = false;
  $('#handoffTitle').textContent = `Pass the device to ${name}`;
  $('#handoffSummary').textContent = events.join('\n');
  const button = $('#revealSeat');
  button.textContent = `I’m ${name} — show my hand`;
  button.onclick = () => {
    button.onclick = null;
    protectUntil = performance.now() + 600;
    $('#logBtn').hidden = false;
    reveal();
  };
  button.focus();
  renderedVersion = null;
  window.scrollTo(0, 0);
}
window.addEventListener('blur', () => driver?.cover?.());
document.addEventListener('visibilitychange', () => { if (document.hidden) driver?.cover?.(); });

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
  openModal(`<h2>Proceedings</h2><ol>${view.log.map(text => `<li>${esc(text)}</li>`).join('')}</ol>`, 'Proceedings log');
}
$('#logBtn').onclick = openLog;
function settings() {
  openModal(`<h2>Settings</h2>
    <div class="preferences">
      <div class="audio-controls">
        <label><input type="checkbox" id="effects"> Sound effects</label>
        <label for="volume">Volume <input type="range" id="volume" min="0" max="100">
          <output id="volumeLabel" for="volume" aria-hidden="true"></output></label>
        <button class="btn" id="sampleSound" type="button">Preview sound</button>
        <p class="note">${sounds.supported ? 'Use the speaker button or press M to mute the table.' : 'Sound effects are unavailable in this browser.'}</p>
      </div>
      <label><input type="checkbox" id="showTips"> Show tooltips</label>
      <label><input type="checkbox" id="reduceMotion"> Reduce motion</label>
    </div>`, 'Settings');
  syncSound();
  $('#effects').disabled = $('#volume').disabled = !sounds.supported;
  $('#effects').onchange = toggleSound;
  $('#volume').oninput = e => changeVolume(e.target.valueAsNumber);
  $('#sampleSound').onclick = () => sounds.play('cut');
  $('#showTips').checked = tipsEnabled;
  $('#showTips').onchange = e => {
    tipsEnabled = e.target.checked;
    tips.setEnabled(tipsEnabled);
    savePreference('tips', tipsEnabled);
    if (view) renderHints(view);
  };
  const checkbox = $('#reduceMotion');
  checkbox.checked = document.body.classList.contains('reduce-motion');
  checkbox.onchange = () => {
    document.body.classList.toggle('reduce-motion', checkbox.checked);
    savePreference('reduce-motion', checkbox.checked);
  };
}
document.body.classList.toggle('reduce-motion', preference('reduce-motion') === 'true');
$('#settingsBtn').onclick = settings;

tips.bind($('#soundBtn'), () => ({ title: muted ? 'Unmute sound' : 'Mute sound', detail: 'M · Change volume in Settings' }));
tips.bind($('#helpBtn'), { title: 'How to play', text: 'Read the rules, look up a trick or replay the tutorial.', detail: 'H or ?' });
tips.bind($('#logBtn'), { title: 'Proceedings', text: 'Review recent tricks, collections and draws.', detail: 'L · Open log' });
tips.bind($('#settingsBtn'), { title: 'Settings', text: 'Adjust sound, tooltips and motion.', detail: 'Press comma to open' });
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
tips.bind($('#localSetup button'), { title: 'Pass and play', text: 'The table covers each private hand before you pass the device.' });
tips.bind($('#copyLinkBtn'), { title: 'Copy the invite', text: 'Share this room’s link with another player.' });
tips.bind($('#startBtn'), { title: 'Start the game', text: 'Deal to the people here and the bots you selected. Joining then closes.' });
tips.bind($('#revealSeat'), { title: 'Reveal your hand', text: 'Check that the right player has the device before showing private cards.' });

// ---------------- menus & lobby ----------------

function myName() {
  const n = $('#nameInput').value.trim() || 'Citoyen Anonyme';
  savePreference('name', n);
  return n;
}
$('#nameInput').value = preference('name') || '';

function startSolo() {
  tutorial = false;
  startLocal(makeSoloDriver(myName(), Number($('#botCount').value)));
}

async function createRoom() {
  const r = await api('/api/rooms', { name: myName() }).catch((e) => { fail(e.message); return null; });
  if (!r) return;
  enterLobby({ code: r.code, token: r.token, playerIdx: r.playerIdx, isHost: true });
}
async function joinRoom(code) {
  const r = await api(`/api/rooms/${code.toUpperCase()}/join`, { name: myName() }).catch((e) => { fail(e.message); return null; });
  if (!r) return;
  enterLobby({ code: code.toUpperCase(), token: r.token, playerIdx: r.playerIdx, isHost: false });
}

function enterLobby(room) {
  resetTable();
  returnRoom = null;
  tutorial = false;
  try { sessionStorage.setItem('gr-room', JSON.stringify(room)); } catch { /* private mode */ }
  $('#roomCode').textContent = room.code;
  const url = new URL(location.href);
  url.searchParams.set('room', room.code);
  $('#shareLink').value = url.href;
  history.replaceState(null, '', url);
  $('#hostControls').hidden = !room.isHost;
  $('#lobbyWaiting').hidden = room.isHost;
  $('#startBtn').onclick = async () => {
    await api(`/api/rooms/${room.code}/start`, { token: room.token, bots: Number($('#roomBots').value) })
      .catch((e) => fail(e.message));
  };
  driver = makeOnlineDriver(room);
  show('lobby');
  driver.connect();
}

function renderLobby(room, snap) {
  show('lobby');
  $('#memberList').innerHTML = snap.members.map((m) => `<li>${esc(m.name)}${m.isHost ? ' — host' : ''}</li>`).join('');
}

$('#tutorialBtn').onclick = startTutorial;
$('#localSetup').onsubmit = (e) => {
  e.preventDefault();
  const seats = $('#localNames').value.split(',').map(name => name.trim().slice(0, 24)).filter(Boolean);
  const bots = Number($('#localBots').value);
  if (!seats.length || seats.length + bots > 4) { fail('Enter at least one other player, with up to five seats total.'); return; }
  const name = myName();
  if (new Set([name, ...seats].map(n => n.toLowerCase())).size !== seats.length + 1) { fail('Give each human seat a different name.'); return; }
  tutorial = false;
  startLocal(makeSoloDriver(name, bots, { seats }));
};
for (const id of ['king', 'archbishop', 'general']) {
  const c = NOBLE_BY_ID[id];
  $('#showcase').append(cardEl({ ...c, uid: 'n:' + id, kind: 'noble', pts: c.pts }, {
    onClick: () => inspect({ ...c, uid: 'n:' + id, kind: 'noble', pts: c.pts }),
  }));
}
$('#soloBtn').addEventListener('click', startSolo);
$('#createBtn').addEventListener('click', () => createRoom());
$('#joinBtn').addEventListener('click', () => {
  const code = $('#joinCode').value.trim();
  if (code.length !== 4) { fail('Room codes are 4 characters — check the link your host sent.'); return; }
  joinRoom(code);
});
$('#copyLinkBtn').addEventListener('click', async () => {
  await navigator.clipboard.writeText($('#shareLink').value).catch(() => {});
  $('#copyLinkBtn').textContent = 'Copied';
});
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
  const url = new URL(location.href);
  url.searchParams.delete('room');
  history.replaceState(null, '', url);
  show('home');
}
$('#homeBtn').addEventListener('click', leaveTable);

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
    if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
    if (e.key === 'Tab') {
      const focusable = [...$('#modal').querySelectorAll('button, input, summary, a[href]')].filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
      const end = e.shiftKey ? focusable[0] : focusable.at(-1);
      if (document.activeElement === end) {
        e.preventDefault();
        (e.shiftKey ? focusable.at(-1) : focusable[0]).focus();
      }
    }
    return;
  }
  clearToast();
  if (e.altKey || e.ctrlKey || e.metaKey || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const key = e.key.toLowerCase();
  if (key === 'h' || key === '?') { e.preventDefault(); help(); return; }
  if (key === ',') { e.preventDefault(); settings(); return; }
  if (key === 'l' && view) { e.preventDefault(); openLog(); return; }
  if (!view || screens.game.hidden) return;
  if (key === 'escape') {
    if (sel || confirmation) cancelSelection();
    else if (tutorial && view.day === 1) skipLesson();
    return;
  }
  if (confirmation) return;
  if (/^[1-9]$/.test(key)) {
    const selected = $('#hand').querySelectorAll('button')[Number(key) - 1];
    focusElement(selected);
    selected?.click();
    return;
  }
  if (key === 's' && myTurn() && view.phase === 'action' && !sel) { $('#controls button')?.click(); return; }
  if (key === 'arrowleft' || key === 'arrowright') {
    const group = e.target.closest('#hand, #line, #players, #choice, #controls');
    if (!group) return;
    const legal = [...group.querySelectorAll('.targetable')].filter(x => x.matches('button, [role="button"]'));
    const cards = (sel || view.pendingChoice?.yours) && legal.length ? legal : [...group.querySelectorAll('button')];
    if (!cards.length) return;
    const offset = key === 'arrowleft' ? -1 : 1;
    const index = cards.indexOf(e.target);
    e.preventDefault();
    if (sel?.lifted && group.id === 'line') {
      const idx = sel.order.indexOf(sel.lifted);
      moveHeldCard(idx - offset); // the front is on the right
      render();
      focusElement([...$('#line').children].find(b => b.dataset.card === sel.lifted));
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

const prefill = new URLSearchParams(location.search).get('room');
if (prefill) $('#joinCode').value = prefill.toUpperCase();
show('home');
// Refresh recovery: if this tab held a seat in the URL's room, reattach.
try {
  const saved = JSON.parse(sessionStorage.getItem('gr-room') || 'null');
  if (saved && prefill && saved.code === prefill.toUpperCase()) enterLobby(saved);
} catch { /* private mode */ }
