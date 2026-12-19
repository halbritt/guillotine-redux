import { createTutorial } from '/shared/tutorial.js';
import { createGame, viewFor, previewCollection, playAction, endActionPhase, doCollect, resolveChoice } from '/shared/engine.js';
import { botStep } from '/shared/ai.js';
import { ACTIONS, CATEGORIES, NOBLE_BY_ID } from '/shared/cards.js';

import { portraits } from '/shared/portraits.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 6000);
}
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
let returnRoom = null;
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
        coverFor(state.players[who].name, () => { revealed = who; d.emit(); });
      } else {
        if (seats.length && revealed !== who) revealed = null;
        $('#handoff').hidden = true;
        screens.game.hidden = false;
        onView(viewFor(state, seats.length ? revealed : 0));
      }
      d.scheduleBots();
    },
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
  const d = {
    room,
    you: room.playerIdx,
    es: null,
    emit() {},
    async move(m) {
      await api(`/api/rooms/${room.code}/move`, { token: room.token, move: { ...m, version: view.version } });
    },
    async replaceSeat(idx) {
      await api(`/api/rooms/${room.code}/replace`, { token: room.token, playerIdx: idx });
    },
    isHost: !!room.isHost,
    connect() {
      d.es = new EventSource(`/api/rooms/${room.code}/events?token=${encodeURIComponent(room.token)}`);
      d.es.addEventListener('state', (ev) => {
        if (driver !== d) return;
        const snap = JSON.parse(ev.data);
        if (!snap.started) { renderLobby(room, snap); return; }
        show('game');
        onView(snap.view);
      });
      d.es.addEventListener('replaced', () => {
        if (driver !== d) return;
        $('#homeBtn').click();
        fail('The host handed this seat to a bot.');
      });
      d.es.onerror = () => { if (driver === d) $('#hintSub').textContent = 'Connection hiccup — the Tribunal is reconnecting…'; };
    },
  };
  return d;
}

async function takeMove(m) {
  if (moving || !driver) return;
  moving = true;
  try {
    await driver.move(m);
  } catch (e) {
    fail(e.message);
    sel = null;
    render(); // clear stale targeting in both drivers
  } finally { moving = false; }
}

// ---------------- rendering ----------------

function onView(v) {
  const previousLog = view?.log || [];
  const changed = !view || view.version !== v.version || view.you !== v.you;
  view = v;
  if (!changed) return;
  sel = null;
  confirmation = null;
  render();
  let overlap = Math.min(previousLog.length, v.log.length);
  while (overlap && !previousLog.slice(-overlap).every((event, i) => event === v.log[i])) overlap--;
  const events = v.log.slice(overlap);
  if (events.length) announce([...events, $('#hint').textContent].join(' '));
  const day = v.dayResults?.at(-1);
  if (day && day.day > dayShown && v.phase !== 'gameover') {
    dayShown = day.day;
    const totals = day.totals.map((total, i) => `<li>${esc(v.players[i].name)}: ${total} total (${day.deltas[i] >= 0 ? '+' : ''}${day.deltas[i]} today)</li>`).join('');
    openModal(`<h2>Day ${day.day} complete</h2><ul>${totals}</ul><p>Day ${day.day + 1} begins. You keep your hand and score pile.</p>`, `Day ${day.day} results`);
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
function nobleLegal(c) {
  if (!sel) return false;
  if (tutorial && view.day === 1 && !view.players[0].pile.length && c.uid !== 'n:duke') return false;
  const card = sel.card;
  const at = actionLine().findIndex((x) => x.uid === c.uid);
  if (at < 0) return false;
  if (sel.effect === 'moveF' || sel.effect === 'moveB') {
    if (card.color && c.color !== card.color) return false;
    const max = sel.effect === 'moveF' ? at : actionLine().length - 1 - at;
    return card.mode === 'exact' ? max >= card.dist : max >= 1;
  }
  if (sel.effect === 'toFront') {
    if (at === 0) return false;
    if (card.match === 'marie') return c.name === 'Jeff Bezos';
    if (card.match === 'blue') return c.color === 'blue';
    if (card.match === 'guard') return c.name.startsWith('Private Security');
    return true;
  }
  return true;
}
function playerLegal(i) {
  const p = view.players[i];
  if (sel?.effect === 'callous') return true; // may sit in front of anyone, including you
  if (i === view.you) return false;
  if (sel?.effect === 'missingHeads' || sel?.effect === 'missed') return p.pile.length > 0;
  if (sel?.effect === 'peekDiscard') return p.handCount > 0;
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
    const linked = NOBLE_BY_ID[id].effect === 'pair' || NOBLE_BY_ID[id].pts === 'guards';
    el.dataset.card = c.uid;
    el.innerHTML = `<span class="crest">
        <span class="pts${/^[-−]/.test(c.pts) ? ' neg' : ''}">${esc(c.pts)}</span>
        ${linked && !mini ? chain : ''}${glyph(path)}
      </span>
      <img class="portrait" src="${esc(portrait.src)}" alt="${esc(portrait.alt)}" width="512" height="512">
      <span class="cname">${esc(c.name)}</span>
      <span class="cat">${short}</span>
      <span class="ctitle">${esc(c.title)}</span>
      ${c.fx ? `<span class="fx">${esc(c.fx)}</span>` : ''}`;
    el.setAttribute('aria-label', `${c.name}, ${c.title}, ${cat.label}, ${c.pts} points. ${c.fx || ''} ${portrait.alt}`);
  } else {
    el.dataset.card = c.uid;
    el.classList.add('action-card');
    el.innerHTML = `<span class="cname">${esc(c.name)}</span><span class="fx">${esc(c.text)}</span>
      <span class="cat">dirty trick${c.persistent ? ' · stays in play' : ''}</span>`;
    el.setAttribute('aria-label', `Action card ${c.name}: ${c.text}`);
  }
  el.addEventListener('contextmenu', e => { e.preventDefault(); inspect(c); });
  let hold = null;
  let held = false;
  el.addEventListener('pointerdown', e => {
    held = false;
    if (e.pointerType === 'touch' && !confirmation) hold = setTimeout(() => { held = true; inspect(c); }, 550);
  });
  for (const event of ['pointerup', 'pointercancel', 'pointerleave']) {
    el.addEventListener(event, () => { clearTimeout(hold); });
  }
  if (onClick) el.addEventListener('click', () => { if (!held && $('#modal').hidden && !confirmation) onClick(); });
  return el;
}

let renderedVersion;
function lineWasRendered(v) {
  const same = renderedVersion === v.version;
  renderedVersion = v.version;
  return same;
}

function render() {
  if (!view) return;
  const v = view;
  const steps = [...$('#turnSteps').children];
  steps.forEach(step => step.removeAttribute('aria-current'));
  if (v.phase !== 'gameover') steps[v.phase === 'action' ? 0 : 1].setAttribute('aria-current', 'step');
  const previous = document.activeElement;
  const group = previous.closest('#line, #hand, #players, #choice, #controls');
  const oldId = previous.dataset.card;
  const sameLine = lineWasRendered(v);
  const oldLineScroll = $('#line').scrollLeft;
  const oldHandScroll = $('#hand').scrollLeft;
  // players bar
  const bar = $('#players');
  bar.innerHTML = '';
  v.players.forEach((p, i) => {
    const chip = document.createElement('div');
    const canTarget = sel && NEED_PLAYER.includes(sel.effect) && playerLegal(i)
      || v.pendingChoice?.yours && v.pendingChoice.type === 'clown' && i !== v.you;
    chip.dataset.seat = i;
    chip.className = 'player-chip' + (i === v.current ? ' active' : '') + (p.isYou ? ' you' : '') + (canTarget ? ' targetable' : '');
    chip.innerHTML = `<span class="p-name">${esc(p.name)}${p.type === 'bot' ? ' <span class="bot">bot</span>' : ''}</span>
      <button type="button" class="p-score num scoreBtn" aria-label="${esc(p.name)}, ${p.score} points. View score breakdown.">${p.score}</button>
      <span class="counts">Hand ${p.handCount} · Pile ${p.pile.length}</span>`;
    chip.querySelector('.scoreBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openModal(`<h2>${esc(p.name)} — ${p.score} points</h2><div class="breakdown-body">${p.breakdown.map((b) => `<div>${esc(b.label)}: <span class="num">${b.value}</span></div>`).join('') || 'Nothing deposed yet.'}</div>`);
    });
    if (driver?.isHost && driver.replaceSeat && !p.isYou && p.type !== 'bot' && v.phase !== 'gameover') {
      const rb = document.createElement('button');
      rb.type = 'button';
      rb.className = 'badge';
      rb.textContent = 'replace with bot';
      rb.title = 'If this player has vanished, hand their seat to a bot';
      rb.addEventListener('click', async (e) => {
        e.stopPropagation();
        try { await driver.replaceSeat(i); } catch (err) { fail(err.message); }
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
        b.title = fc.text;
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
          onClick: () => {
            if (sel?.effect === 'clerical' && i === v.you && !sel.mine) { sel.mine = pc.uid; render(); }
            else if (sel?.effect === 'clerical' && i !== v.you && sel.mine) playSel({ player: i, mine: sel.mine, theirs: pc.uid });
            else inspect(pc);
          },
        }));
      }
      chip.append(row);
    }
    if (canTarget) {
      chip.prepend(btn(`Target ${p.name}`, 'targetable target-player', () => {
        if (v.pendingChoice?.yours && v.pendingChoice.type === 'clown') choose({ player: i }, `Give The Laid-Off Mascot (−2) to ${p.name}?`);
        else playSel({ player: i });
      }));
    }
    bar.append(chip);
  });

  // line (rendered back-to-front so the front sits by the guillotine)
  const lineEl = $('#line');
  lineEl.innerHTML = '';
  $('#lineMeta').textContent = `Day ${v.day}/3 · ${v.line.length} in line · ${v.nobleDeck} in deck`;
  if (!v.line.length) lineEl.innerHTML = '<span class="line-empty">The line is empty — the day turns over.</span>';
  const previewLine = sel ? actionLine() : v.line;
  const orderFirst4 = new Set(previewLine.slice(0, 4).map((c) => c.uid));
  [...previewLine].reverse().forEach((c) => {
    const isFront = c.uid === previewLine[0]?.uid;
    const targetable = sel && NEED_NOBLE.includes(sel.effect) && nobleLegal(c)
      || (sel?.effect === 'rearrange4' && orderFirst4.has(c.uid));
    const elx = cardEl(c, {
      targetable: !!targetable,
      selected: sel?.noble === c.uid || (sel?.order || []).includes(c.uid),
      onClick: () => nobleClicked(c),
    });
    const orderSlot = sel?.order?.indexOf(c.uid) ?? -1;
    if (orderSlot >= 0) {
      const marker = document.createElement('span');
      marker.className = 'order-slot';
      marker.textContent = String(orderSlot + 1);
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
    const stop = cards.find(b => b.dataset.card === oldId) || (row.id === 'line' ? cards.at(-1) : cards[0]);
    for (const button of cards) button.tabIndex = button === stop ? 0 : -1;
  }
  if (group && !previous.isConnected && $('#modal').hidden) {
    const buttons = [...group.querySelectorAll('button')];
    (buttons.find(b => b.dataset.card && b.dataset.card === oldId) || buttons.find(b => b.tabIndex === 0) || $('#helpBtn')).focus({ preventScroll: true });
  }
  if (v.phase === 'gameover') showGameOver(v);
  else if ($('#modal').hidden && v.pendingChoice?.yours && !confirmation && document.activeElement === document.body) {
    $('#choice button, #hand .targetable, .target-player')?.focus();
  }
}

function renderHand(v) {
  const hand = $('#hand');
  hand.innerHTML = '';
  const mine = v.players[v.you];
  if (!mine || !mine.hand) { hand.innerHTML = '<span class="hand-empty">Spectating.</span>'; return; }
  let number = 0;
  const discarding = v.pendingChoice?.yours && v.pendingChoice.type === 'discardAction';
  for (const c of mine.hand) {
    const judge = v.line[0]?.uid.startsWith('n:judge');
    const lock = c.line && v.players.some(p => p.faceups.some(f => f.effect === 'callous'));
    const playable = myTurn() && v.phase === 'action' && v.actionsLeft > 0 && !judge && !lock;
    const button = cardEl(c, {
      targetable: discarding || playable,
      selected: sel?.uid === c.uid,
      unplayable: !playable && !discarding,
      onClick: () => {
        if (discarding) { choose({ card: c.uid }, `Discard ${c.name} from your hand?`); return; }
        if (!playable) {
          const front = v.line[0];
          if (lock) { fail('Locked Replies blocks tricks that change the line. Choose another card or Skip Action.'); return; }
          if (v.current !== v.you) fail(`It is ${v.players[v.current].name}'s turn. You will be prompted when it is yours — the log has the play-by-play.`);
          else if (front && front.fx.startsWith('No Action')) fail(`${front.name} (Unpopular Judge) is at the front — no Action cards may be played. Click Depose instead.`);
          else if (v.phase === 'collect') fail('Your trick step is spent (one Action per turn). Click Depose to take the front figure.');
          else if (v.actionsLeft <= 0) fail('No Action card this turn — you were Embargoed, or your one trick is spent. Click Depose.');
          else inspect(c);
          return;
        }
        if (tutorial && v.day === 1 && mine.pile.length) {
          fail('Choose Skip Action (S) to keep your hand for later.');
          return;
        }
        if (tutorial && v.day === 1 && !mine.pile.length && c.uid !== 'a:posted#0') {
          fail('Choose Posted Through It (2) to bring Larry Ellison forward.');
          return;
        }
        sel = sel?.uid === c.uid ? null : { uid: c.uid, effect: c.effect, card: c, order: [] };
        if (sel && NEED_NOBLE.includes(sel.effect) && !actionLine().some(nobleLegal)) {
          sel = null;
          fail(`${c.name} has no legal target after any Spy move. Choose another trick or Skip Action.`);
        }
        render();
        if (sel) $('#screen-game .line .targetable, #screen-game .target-player')?.focus();
      },
    });
    button.querySelector(".cname").dataset.position = ++number;
    hand.append(button);
  }
  if (!mine.hand.length) hand.innerHTML = '<span class="hand-empty">No tricks left — the line decides.</span>';
}

function nobleClicked(c) {
  if (!sel) { if (myTurn() && c.uid === view.line[0]?.uid) offerCollect(); else inspect(c); return; }
  if (sel.effect === 'rearrange4') {
    const first = actionLine().slice(0, Math.min(4, view.line.length)).map((x) => x.uid);
    if (!first.includes(c.uid)) { fail('Opinionated Moderators only rearranges the first 4. Click the glowing four in their new order, front first.'); return; }
    if (sel.order.includes(c.uid)) sel.order = sel.order.filter((u) => u !== c.uid);
    else sel.order.push(c.uid);
    render();
    if (sel.order.length === first.length) playSel({ order: [...sel.order] });
    return;
  }
  if (NEED_NOBLE.includes(sel.effect)) {
    if (!nobleLegal(c)) { fail('Choose a highlighted figure or press Escape to cancel.'); return; }
    sel.noble = c.uid;
    render(); // distance picker / confirm appears in controls
    return;
  }
  inspect(c);
}

function confirmMove(description, commit) {
  confirmation = { description, commit, returnTo: document.activeElement };
  renderControls(view);
  renderCoach(view);
  $('#confirmMove').focus();
}

function playSel(payload) {
  if (confirmation) return;
  const { uid, card } = sel;
  const target = view.players[payload.player];
  const noble = actionLine().find(c => c.uid === payload.noble);
  let consequence = card.text;
  if (tutorial && view.day === 1 && !view.players[0].pile.length && payload.dist !== 2) {
    fail('Choose distance 2 so Larry Ellison reaches the front.');
    return;
  }
  if (card.effect === 'afterYou') {
    const front = actionLine()[0];
    consequence = `${target.name} receives ${front.name} (${front.pts} points). ${front.fx}`;
  } else if (card.effect === 'swapHands') {
    consequence = `Swap your ${view.players[view.you].handCount - 1} remaining cards for ${target.name}’s ${target.handCount} cards.`;
  } else if (payload.order) {
    consequence = 'New front-to-back order: ' + payload.order.map(id => actionLine().find(c => c.uid === id).name).join(', ') + '.';
  } else if (noble) {
    consequence = `${noble.name}${payload.dist ? `, ${payload.dist} place(s)` : ''}. ${card.text}`;
  } else if (target) {
    consequence = `${target.name}. ${card.text}`;
  }
  confirmMove(`Play ${card.name}? ${consequence}`, () => takeMove({ type: 'play', cardUid: uid, payload }));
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
      btn('Play Algorithm Update', '', () => choose({ play: true }, 'Play Algorithm Update and shuffle the entire line?')),
      btn('Pass interrupt', '', () => choose({ play: false }, 'Pass and let the active player resume?')),
    );
  } else if (c.type === 'clown') box.innerHTML = '<strong>The Laid-Off Mascot (−2)</strong> — click a rival above to hand him over. Nobody laughs.';
  else if (c.type === 'discardAction') box.innerHTML = '<strong>The Evicted Tenant</strong> — the paperwork demands a sacrifice. Click a card in your hand to discard it.';
  else if (c.type === 'peekAdd') {
    box.innerHTML = '<strong>Fashionably Late IPO</strong> — click 1 arrival to join the back of the line. (The others are discarded.)';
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

function btn(label, cls, fn) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn ' + cls;
  b.textContent = label;
  b.addEventListener('click', fn);
  return b;
}

async function collectNow() {
  if (view.phase === 'action') {
    try { await driver.move({ type: 'pass' }); } catch (e) { fail(e.message); return; }
    // Online views arrive over SSE; wait for the phase to flip.
    for (let i = 0; i < 30 && view?.phase !== 'collect' && !view?.pendingChoice; i++) {
      await new Promise((r) => setTimeout(r, 100));
    }
    if (view?.phase !== 'collect' || !myTurn()) return;
  }
  takeMove({ type: 'collect' });
}

function offerCollect() {
  const front = view.line[0];
  if (tutorial && view.day === 1 && !view.players[0].pile.length && front?.uid !== 'n:duke') {
    fail('Play Posted Through It (2) and bring Larry Ellison to the front first.');
    return;
  }
  if (tutorial && view.day === 1 && view.phase === 'action' && view.players[0].pile.length) {
    fail('Choose Skip Action (S), then depose the front figure.');
    return;
  }
  confirmMove(front && !view.skipCollect
    ? `Depose ${front.name} for ${front.gain ?? front.pts} points? ${front.fx} ${view.extraCollects ? 'An extra collection is queued. ' : ''}Draw automatically afterward.`
    : 'End your turn and draw without deposing a figure?', collectNow);
}

function renderControls(v) {
  const box = $('#controls');
  box.innerHTML = '';
  if (confirmation) {
    box.append(Object.assign(document.createElement('p'), { textContent: confirmation.description }));
    const confirm = btn('Confirm', 'primary', () => {
      const { commit } = confirmation;
      confirmation = null;
      sel = null;
      render();
      commit();
    });
    confirm.id = 'confirmMove';
    box.append(confirm, btn('Cancel (Esc)', 'ghost', cancelSelection));
    return;
  }
  if (v.phase === 'gameover' || v.pendingChoice) return;
  const front = v.line[0];
  if (sel) {
    const c = sel.card;
    if (NEED_NOBLE.includes(sel.effect) && sel.noble) {
      const line = actionLine();
      const at = line.findIndex((x) => x.uid === sel.noble);
      const isMove = sel.effect === 'moveF' || sel.effect === 'moveB';
      if (isMove) {
        const maxD = sel.effect === 'moveF' ? at : line.length - 1 - at;
        if (c.mode === 'exact') {
          box.append(btn(`Move ${line[at].name} exactly ${c.dist}`, 'primary', () => playSel({ noble: sel.noble, dist: c.dist })));
        } else {
          box.append(Object.assign(document.createElement('span'), { textContent: `Move ${line[at].name} by:` }));
          for (let d = 1; d <= Math.min(c.dist || 4, maxD); d++) {
            box.append(btn(String(d), 'primary', () => playSel({ noble: sel.noble, dist: d })));
          }
          if (maxD < 1) box.append(Object.assign(document.createElement('span'), { textContent: 'No legal move for that figure — pick another.' }));
        }
      } else {
        box.append(btn(`Play ${c.name} on ${line[at].name}`, 'primary', () => playSel({ noble: sel.noble })));
      }
    } else if (sel.effect === 'takeDiscard') {
      if (!v.actionDiscard.length) box.textContent = 'The discard pile is empty — nothing to leak yet.';
      for (const dc of v.actionDiscard) {
        box.append(btn('Take: ' + dc.name, '', () => playSel({ card: dc.uid })));
      }
    } else if (NEED_NOBLE.includes(sel.effect) && !v.line.some((n) => nobleLegal(n))) {
      box.append(Object.assign(document.createElement('span'), { textContent: `No legal target for ${c.name} in the line right now — Cancel and depose instead.` }));
    } else if (!NEED_NOBLE.includes(sel.effect) && !NEED_PLAYER.includes(sel.effect)
      && !['rearrange4', 'twist', 'clerical'].includes(sel.effect)) {
      box.append(btn(`Play ${c.name}`, 'primary', () => playSel({})));
    }
    box.append(btn('Cancel (Esc)', 'ghost', () => { sel = null; render(); }));
    return;
  }
  if (myTurn() && (v.phase === 'action' || v.phase === 'collect')) {
    let label = 'End turn';
    if (v.skipCollect) label = 'End turn (depose nobody)';
    else if (front) label = `${v.phase === 'action' ? 'No trick — d' : 'D'}epose ${front.name} (${front.gain ?? front.pts})`;
    if (v.phase === 'action') box.append(btn('Skip Action (S)', 'ghost', () => {
      if (tutorial && v.day === 1 && !v.players[0].pile.length) { fail('Choose Posted Through It (2) first.'); return; }
      takeMove({ type: 'pass' });
    }));
    box.append(btn(label, 'primary big', offerCollect));
  }
}

function renderHints(v) {
  const hint = $('#hint');
  const sub = $('#hintSub');
  const cur = v.players[v.current];
  const front = v.line[0];
  let main = '';
  let extra = 'Click any card to inspect it. Front of the line is on the right, by the guillotine.';
  if (v.phase === 'gameover') {
    main = 'The Tribunal adjourns. Final scores below the fold.';
  } else if (v.pendingChoice) {
    main = v.pendingChoice.yours
      ? 'The Tribunal awaits your choice — see the amber panel.'
      : 'Waiting for another player to decide…';
  } else if (sel) {
    const c = sel.card;
    if (NEED_NOBLE.includes(sel.effect)) main = sel.noble
      ? ((sel.effect === 'moveF' || sel.effect === 'moveB') ? `${c.name}: choose the distance below.` : `${c.name}: press Play below to confirm.`)
      : `${c.name}: click a glowing figure in the line.`;
    else if (NEED_PLAYER.includes(sel.effect)) main = `${c.name}: click a glowing executioner above.`;
    else if (sel.effect === 'rearrange4') main = `${c.name}: click the first ${Math.min(4, v.line.length)} in their new order — ${sel.order.length} picked, front first.`;
    else if (sel.effect === 'twist') main = `${c.name}: click a gold face-up badge under any player to discard it.`;
    else if (sel.effect === 'clerical') main = sel.mine ? `${c.name}: now click a rival's deposed figure to take it.` : `${c.name}: click one of YOUR deposed figures to trade away.`;
    else if (sel.effect === 'takeDiscard') main = `${c.name}: pick a card from the discard buttons below.`;
    else main = `${c.name}: press Play below when ready.`;
    extra = c.text;
  } else if (v.current !== v.you) {
    main = `It's ${cur.name}'s turn. The proceedings log has the play-by-play.`;
  } else if (v.phase === 'action') {
    main = front
      ? `Your turn. ${front.name} (${front.pts}) is at the front. Click a dirty trick below to rearrange fate — or the big button to depose them as-is.`
      : 'Your turn, but the line is empty.';
    if (v.actionsLeft <= 0) main = `No tricks allowed this turn — click Depose ${front ? front.name : ''}.`;
  } else if (v.phase === 'collect') {
    main = front ? `Click Depose ${front.name} to take the front of the line.` : 'Click to end your turn.';
  }
  if (front?.fx && !sel && v.phase !== 'gameover') extra = `Front: ${front.name} — ${front.fx} ` + extra;
  hint.textContent = main;
  sub.textContent = extra;
  announce(main);
}

// ---------------- modal: inspect / help / game over ----------------

let modalReturn;
function openModal(html, label = 'Tribunal details') {
  if ($('#modal').hidden) modalReturn = document.activeElement;
  $('#modalTitle').textContent = label;
  document.querySelector('main').inert = true;
  document.querySelector('header').inert = true;
  $('#modalBody').innerHTML = html;
  $('#modal').hidden = false;
  $('#modalClose').focus();
}
function closeModal() {
  if ($('#modal').hidden) return;
  $('#modal').hidden = true;
  $('#modalBody').replaceChildren();
  document.querySelector('main').inert = false;
  document.querySelector('header').inert = false;
  (modalReturn?.isConnected ? modalReturn : $('#helpBtn')).focus({ preventScroll: true });
}
$('#modalClose').addEventListener('click', closeModal);
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

function inspect(c) {
  const wrap = document.createElement('div');
  wrap.className = 'inspect-card';
  const card = cardEl(c);
  card.tabIndex = -1;
  wrap.append(card);
  openModal('', c.name);
  $('#modalBody').append(wrap);
  const p = document.createElement('p');
  p.textContent = c.kind === 'noble'
    ? `${c.name} — ${c.title}. ${CATEGORIES[c.color].label}. ${c.fx || 'No special effect; the points are the point.'}`
    : `${c.name}: ${c.text}${c.persistent ? ' (Stays face-up in play.)' : ''}`;
  $('#modalBody').append(p);
}

let gameOverShownFor = -1;
function showGameOver(v) {
  if (gameOverShownFor === v.version) return;
  gameOverShownFor = v.version;
  const rows = v.players.map((p, i) => ({ ...p, win: v.winners.includes(i) }))
    .sort((a, b) => b.score - a.score);
  let html = `<h2>${rows.filter((r) => r.win).map((r) => esc(r.name)).join(' & ')} win${v.winners.length > 1 ? '' : 's'} the Revolution</h2>
    <p>${esc(v.resultText || '')}</p><table class="score-table"><thead><tr><th>Executioner</th><th>Deposed</th><th>Points</th></tr></thead><tbody>`;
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
<p>You are a rival liquidator at a very public Tribunal. Over <strong>three days</strong>, figures queue in a line. Each turn is three steps:</p>
<ol>
<li><strong>Dirty trick (optional, at most one).</strong> Click an Action card in your hand, then click its glowing target(s). Tricks shove figures around the line, summon favorites to the front, sabotage rivals, or install lasting bonuses (gold badges under a player).</li>
<li><strong>Depose.</strong> Click the big button to take the figure at the <em>front</em> of the line into your pile. No choosing — that is what step 1 is for.</li>
<li><strong>Draw</strong> one Action card. Automatic. No hand limit.</li>
</ol>
<p><strong>Scoring.</strong> The medallion is the points. Private Security scores as a set (1/4/9/16/25). Larry Page and Sergey Brin are worth +2 each when held together. Grey figures — The People — are <em>negative</em>: use tricks to dodge them or wish them on rivals. Sam Altman ends the day early, Peter Thiel deposes two, an Unpopular Judge at the front bans tricks outright, and Erik Prince slips to the back whenever any trick is played.</p>
<p><strong>Winning.</strong> Most points after Day 3. Ties go to whoever deposed the most figures.</p>
<p><strong>House rulings</strong> (from the design notes): Algorithm Update can interrupt after another player’s Action. The Judge only blocks regular Action plays; Locked Replies also blocks interrupts; while Locked Replies is face-up, <em>nobody</em> may play a trick that moves, adds, removes, or reorders figures in line (that includes Double Indictment Feature and The Mysterious Benefactor); with Numb Public, every grey figure is worth +1; the player who receives The Laid-Off Mascot chooses where he goes next, even straight back to the giver; Fashionably Late IPO discards the arrivals you did not pick. Jamie Dimon and Ken Griffin summon a reinforcement when they <em>enter</em> the line. Bots never read your hand.</p>
<p>Keys: <strong>1–9</strong> select a trick, <strong>←/→</strong> browse cards or targets, <strong>Space</strong> picks cards for a reorder, <strong>S</strong> skips Action, <strong>Enter</strong> activates the focused control, <strong>Esc</strong> cancels or closes, <strong>H / ?</strong> opens Help, <strong>L</strong> opens the Log, and <strong>,</strong> opens Settings.</p>
<p><button class="btn primary" id="replayTutorial">Replay tutorial</button></p>`;

function help() {
  openModal(HELP, 'How to play');
  $('#replayTutorial').onclick = startTutorial;
}
$('#helpBtn').addEventListener('click', help);

function startLocal(next, preserveRoom = false) {
  driver?.es?.close();
  if (!preserveRoom) {
    try { sessionStorage.removeItem('gr-room'); } catch { /* private mode */ }
    const localUrl = new URL(location.href);
    localUrl.searchParams.delete('room');
    history.replaceState(null, '', localUrl);
  }
  driver = next;
  view = null;
  sel = null;
  closeModal();
  dayShown = 0;
  gameOverShownFor = -1;
  renderedVersion = null;
  show('game');
  window.scrollTo(0, 0);
  driver.emit();
}
function startTutorial() {
  returnRoom = driver?.room || returnRoom;
  tutorial = true;
  startLocal(makeSoloDriver(myName(), 1, { lesson: true }), !!returnRoom);
  if (returnRoom) $('#homeBtn').textContent = 'Return to room';
}

function renderCoach(v) {
  const coach = $('#coach');
  coach.hidden = !tutorial;
  if (!tutorial) return;
  const count = v.players[0].pile.length;
  let cue = 'Practice day · 6 figures. Regular days start with 12.';
  if (v.day > 1) cue = 'Practice complete. You moved a figure, confirmed a collection, drew automatically and started a new day. Keep playing or start a fresh game.';
  else if (confirmation) cue += ' Review the consequence, then choose Confirm or Cancel.';
  else if (v.current !== 0) cue += ' Citizen Bot now takes its turn. See each draw and collection in the Log.';
  else if (count === 0 && sel?.noble) cue += ' Choose distance 2, then Confirm to move Larry Ellison to the front.';
  else if (count === 0 && sel) cue += ' Choose Larry Ellison in the line.';
  else if (count === 0 && v.line[0]?.uid === 'n:duke') cue += ' Depose Larry Ellison for +3, then Confirm. The draw is automatic.';
  else if (count === 0) cue += ' The front card costs −1. Choose Posted Through It in your hand (2).';
  else if (count === 1) cue += v.phase === 'action'
    ? ' Larry joined your pile and you drew a card. Choose Skip Action (S).'
    : ' Choose Depose Mark Zuckerberg for +4, then Confirm.';
  else if (v.phase === 'action') cue += ' Choose Skip Action (S) and keep your tricks for later.';
  else cue += ' Depose Peter Thiel. His effect also collects the next Private Security card. Open your score to see how Private Security scores.';
  coach.replaceChildren(cue, btn(v.day > 1 ? 'Start a fresh game' : 'Skip tutorial', 'ghost', () => $('#homeBtn').click()));
}

function coverFor(name, reveal) {
  closeModal();
  confirmation = null;
  sel = null;
  view = null;
  for (const id of ['hand', 'choice', 'controls', 'log', 'players', 'line', 'hint', 'hintSub', 'srLive']) $(`#${id}`).replaceChildren();
  $('#toast').hidden = true;
  $('#toast').textContent = '';
  screens.game.hidden = true;
  $('#logBtn').hidden = true;
  $('#handoff').hidden = false;
  $('#handoffTitle').textContent = `Pass the device to ${name}`;
  const button = $('#revealSeat');
  button.textContent = `I’m ${name} — show my hand`;
  button.onclick = () => {
    button.onclick = null;
    $('#logBtn').hidden = false;
    reveal();
  };
  button.focus();
  window.scrollTo(0, 0);
}
window.addEventListener('blur', () => driver?.cover?.());
document.addEventListener('visibilitychange', () => { if (document.hidden) driver?.cover?.(); });

function cancelSelection() {
  if (confirmation) {
    const returnTo = confirmation.returnTo;
    confirmation = null;
    if (sel?.effect === 'rearrange4') sel.order = [];
    if (returnTo?.isConnected) {
      renderControls(view);
      renderCoach(view);
      if (returnTo.isConnected) returnTo.focus();
      else $('#controls button')?.focus();
      return;
    }
  } else sel = null;
  render();
}
function openLog() {
  if (!view) return;
  openModal(`<h2>Proceedings</h2><ol>${view.log.map(text => `<li>${esc(text)}</li>`).join('')}</ol>`, 'Proceedings log');
}
$('#logBtn').onclick = openLog;
function settings() {
  openModal('<h2>Settings</h2><label><input type="checkbox" id="reduceMotion"> Reduce motion</label>', 'Settings');
  const checkbox = $('#reduceMotion');
  checkbox.checked = document.body.classList.contains('reduce-motion');
  checkbox.onchange = () => {
    document.body.classList.toggle('reduce-motion', checkbox.checked);
    localStorage.setItem('gr-reduce-motion', String(checkbox.checked));
  };
}
document.body.classList.toggle('reduce-motion', localStorage.getItem('gr-reduce-motion') === 'true');
$('#settingsBtn').onclick = settings;


// ---------------- menus & lobby ----------------

function myName() {
  const n = $('#nameInput').value.trim() || 'Citoyen Anonyme';
  localStorage.setItem('gr-name', n);
  return n;
}
$('#nameInput').value = localStorage.getItem('gr-name') || '';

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
  $('#homeBtn').textContent = 'Leave game';
  returnRoom = null;
  tutorial = false;
  view = null;
  dayShown = 0;
  gameOverShownFor = -1;
  renderedVersion = null;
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
$('#homeBtn').addEventListener('click', () => {
  if (returnRoom) { closeModal(); enterLobby(returnRoom); return; }
  try { sessionStorage.removeItem('gr-room'); } catch { /* private mode */ }
  if (driver?.es) driver.es.close();
  driver = null;
  view = null;
  sel = null;
  closeModal();
  const url = new URL(location.href);
  url.searchParams.delete('room');
  history.replaceState(null, '', url);
  show('home');
});

document.addEventListener('keydown', (e) => {
  if (!$('#modal').hidden) {
    if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
    if (e.key === 'Tab') {
      const focusable = [...$('#modal').querySelectorAll('button, input, summary, a[href]')].filter(el => el.tabIndex >= 0 && el.getClientRects().length);
      const end = e.shiftKey ? focusable[0] : focusable.at(-1);
      if (document.activeElement === end) {
        e.preventDefault();
        (e.shiftKey ? focusable.at(-1) : focusable[0]).focus();
      }
    }
    return;
  }
  if (e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return; }
  if (e.altKey || e.ctrlKey || e.metaKey || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const key = e.key.toLowerCase();
  if (key === 'h' || key === '?') { e.preventDefault(); help(); return; }
  if (key === ',') { e.preventDefault(); settings(); return; }
  if (key === 'l' && view) { e.preventDefault(); openLog(); return; }
  if (!view || screens.game.hidden) return;
  if (key === 'escape') {
    if (sel || confirmation) cancelSelection();
    else if (tutorial) $('#homeBtn').click();
    return;
  }
  if (confirmation) return;
  if (/^[1-9]$/.test(key)) { $('#hand').querySelectorAll('button')[Number(key) - 1]?.click(); return; }
  if (key === 's' && myTurn() && view.phase === 'action' && !sel) { $('#controls button')?.click(); return; }
  if (key === 'arrowleft' || key === 'arrowright') {
    const group = e.target.closest('#hand, #line, #players, #choice');
    if (!group) return;
    const legal = [...group.querySelectorAll('.targetable')].filter(x => x.matches('button, [role="button"]'));
    const cards = sel && legal.length ? legal : [...group.querySelectorAll('button, [role="button"]')];
    if (!cards.length) return;
    const offset = key === 'arrowleft' ? -1 : 1;
    const index = cards.indexOf(e.target);
    e.preventDefault();
    const next = cards[index < 0 ? 0 : (index + offset + cards.length) % cards.length];
    if (group.matches('#line, #hand')) {
      for (const button of group.querySelectorAll('button')) button.tabIndex = button === next ? 0 : -1;
    }
    next.focus();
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
