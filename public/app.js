import { createGame, viewFor, playAction, endActionPhase, doCollect, resolveChoice } from '/shared/engine.js';
import { botStep } from '/shared/ai.js';
import { CATEGORIES } from '/shared/cards.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const screens = { home: $('#screen-home'), lobby: $('#screen-lobby'), game: $('#screen-game') };
function show(name) {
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
let lastPileCount = 0;

function makeSoloDriver(name, botCount) {
  const botNames = ['Madame Defarge-Bot', 'Sans-Culotte-Bot', 'Citoyen Bot', 'Robespierre-Bot'];
  const players = [{ id: 'you', name, type: 'human' }];
  for (let i = 0; i < botCount; i++) players.push({ id: 'bot' + i, name: botNames[i], type: 'bot' });
  const state = createGame({ players, seed: (Date.now() % 2147483647) >>> 0 });
  let timer = null;
  const d = {
    you: 0,
    emit() { onView(viewFor(state, 0)); d.scheduleBots(); },
    move(m) {
      applyMove(state, 0, m);
      d.emit();
    },
    scheduleBots() {
      clearTimeout(timer);
      const step = () => {
        if (driver !== d || state.phase === 'gameover') return;
        const who = state.pendingChoice ? state.pendingChoice.player : state.current;
        if (state.players[who].type !== 'bot') return;
        try { botStep(state, who); } catch (e) { console.error(e); return; }
        onView(viewFor(state, 0));
        timer = setTimeout(step, 850);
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
    you: room.playerIdx,
    es: null,
    emit() {},
    async move(m) {
      await api(`/api/rooms/${room.code}/move`, { token: room.token, move: m });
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
      d.es.onerror = () => { if (driver === d) $('#hintSub').textContent = 'Connection hiccup — the Tribunal is reconnecting…'; };
    },
  };
  return d;
}

async function takeMove(m) {
  try {
    await driver.move(m);
  } catch (e) {
    fail(e.message);
    sel = null;
    render(); // clear stale targeting in both drivers
  }
}

// ---------------- rendering ----------------

function onView(v) {
  view = v;
  sel = null;
  requestAnimationFrame(() => {
    const l = $('#line');
    if (l) l.scrollLeft = l.scrollWidth; // front of the line sits by the guillotine
  });
  const piles = v.players.reduce((n, p) => n + p.pile.length, 0);
  if (piles > lastPileCount && lastPileCount > 0) {
    const g = $('#guillotine');
    g.classList.add('drop');
    setTimeout(() => g.classList.remove('drop'), 600);
  }
  lastPileCount = piles;
  render();
}

const myTurn = () => view && view.you !== null && view.current === view.you && !view.pendingChoice;
const EMBLEMS = {
  king: '🚀', marie: '📦', regent: '🥽', robespierre: '🤖', duke: '⛵', baron: '🪟',
  count: '🔎', countess: '🔍', lord: '🧥', lady: '📈', fast: '🏝️', waiting: '💼',
  cartographer: '🧭', coiffeur: '✂️', pissboy: '🪣',
  cardinal: '📡', archbishop: '🎙️', badnun: '💄', bishop: '📺', heretic: '🥤', priest: '⛪', priest2: '🔥',
  governor: '🤠', mayor: '🌆', councilman: '🗳️', judge: '⚖️', judge2: '⚖️', tax: '🧾', landlord: '🔑', rival: '🪓', sheriff: '⭐', sheriff2: '⭐',
  spy: '🕶️', general: '🏦', colonel: '💰', captain: '🏰', lieutenant: '🎧', lieutenant2: '📊',
  tragic: '📢', hero: '🩺', clown: '🎪', innocent: '🏠', martyr: '🛵', martyr2: '📦', martyr3: '🍎',
};
const NEED_NOBLE = ['moveF', 'moveB', 'toFront', 'discardNoble', 'replaceNoble'];
const NEED_PLAYER = ['afterYou', 'tough', 'callous', 'rush', 'swapHands', 'missingHeads', 'missed', 'peekDiscard'];

// Mirror of engine legality so only real targets glow (engine still judges).
function nobleLegal(c) {
  if (!sel) return false;
  const card = sel.card;
  const at = view.line.findIndex((x) => x.uid === c.uid);
  if (at < 0) return false;
  if (sel.effect === 'moveF' || sel.effect === 'moveB') {
    if (card.color && c.color !== card.color) return false;
    const max = sel.effect === 'moveF' ? at : view.line.length - 1 - at;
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
    el.innerHTML = `<span class="pts${String(c.pts).startsWith('-') || String(c.pts).startsWith('−') ? ' neg' : ''}">${esc(c.pts)}</span>
      <span class="cname">${esc(c.name)}</span><span class="ctitle">${esc(c.title)}</span>
      <span class="emblem" aria-hidden="true">${c.name.startsWith('Private Security') ? '🛡️' : (EMBLEMS[c.uid.slice(2)] || cat.glyph)}</span>
      ${c.fx ? `<span class="fx">${esc(c.fx)}</span>` : ''}
      <span class="cat"><span class="glyph">${cat.glyph}</span> ${cat.label}</span>`;
    el.setAttribute('aria-label', `${c.name}, ${c.title}, ${cat.label}, ${c.pts} points. ${c.fx || ''}`);
  } else {
    el.classList.add('action-card');
    el.innerHTML = `<span class="cname">${esc(c.name)}</span><span class="fx">${esc(c.text)}</span>
      <span class="cat">dirty trick${c.persistent ? ' · stays in play' : ''}</span>`;
    el.setAttribute('aria-label', `Action card ${c.name}: ${c.text}`);
  }
  if (onClick) el.addEventListener('click', onClick);
  return el;
}

function render() {
  if (!view) return;
  const v = view;
  // players bar
  const bar = $('#players');
  bar.innerHTML = '';
  v.players.forEach((p, i) => {
    const chip = document.createElement('div');
    const canTarget = sel && NEED_PLAYER.includes(sel.effect) && playerLegal(i)
      || v.pendingChoice?.yours && v.pendingChoice.type === 'clown' && i !== v.you;
    chip.className = 'player-chip' + (i === v.current ? ' active' : '') + (p.isYou ? ' you' : '') + (canTarget ? ' targetable' : '');
    chip.innerHTML = `<span class="p-name">${esc(p.name)}${p.type === 'bot' ? ' <span class="bot">bot</span>' : ''}</span>
      <button type="button" class="p-score num scoreBtn" title="Points — click for breakdown">${p.score}</button>
      <span class="p-hand">🃏 ${p.handCount}</span><span class="p-pile">🖼 ${p.pile.length}</span>`;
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
      row.innerHTML = '<span class="pile-label">deposed:</span>';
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
      chip.tabIndex = 0;
      chip.setAttribute('role', 'button');
      chip.setAttribute('aria-label', `Target ${p.name}`);
      const act = () => {
        if (v.pendingChoice?.yours && v.pendingChoice.type === 'clown') {
          takeMove({ type: 'choice', payload: { player: i } });
        } else playSel({ player: i });
      };
      chip.addEventListener('click', (e) => {
        if (e.target.closest('button.card, button.badge')) return;
        act();
      });
      chip.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); }
      });
    }
    bar.append(chip);
  });

  // line (rendered back-to-front so the front sits by the guillotine)
  const lineEl = $('#line');
  lineEl.innerHTML = '';
  $('#lineMeta').textContent = `Day ${v.day} of 3 · ${v.line.length} in line · ${v.nobleDeck} in the motorcade (deck) · front is at the guillotine →`;
  if (!v.line.length) lineEl.innerHTML = '<span class="line-empty">The line is empty — the day turns over.</span>';
  const orderFirst4 = new Set(v.line.slice(0, 4).map((c) => c.uid));
  [...v.line].reverse().forEach((c) => {
    const isFront = c.uid === v.line[0]?.uid;
    const targetable = sel && NEED_NOBLE.includes(sel.effect) && nobleLegal(c)
      || (sel?.effect === 'rearrange4' && orderFirst4.has(c.uid));
    const elx = cardEl(c, {
      targetable: !!targetable,
      selected: sel?.noble === c.uid || (sel?.order || []).includes(c.uid),
      onClick: () => nobleClicked(c),
    });
    if (isFront) elx.classList.add('front');
    lineEl.append(elx);
  });

  renderHand(v);
  renderChoice(v);
  renderControls(v);
  renderHints(v);

  const logEl = $('#log');
  logEl.innerHTML = v.log.map((m) => `<li>${esc(m)}</li>`).join('');
  logEl.scrollTop = logEl.scrollHeight;
  if (v.phase === 'gameover') showGameOver(v);
}

function renderHand(v) {
  const hand = $('#hand');
  hand.innerHTML = '';
  const mine = v.players[v.you];
  if (!mine || !mine.hand) { hand.innerHTML = '<span class="hand-empty">Spectating.</span>'; return; }
  const discarding = v.pendingChoice?.yours && v.pendingChoice.type === 'discardAction';
  for (const c of mine.hand) {
    const playable = myTurn() && v.phase === 'action' && v.actionsLeft > 0;
    hand.append(cardEl(c, {
      targetable: discarding || playable,
      selected: sel?.uid === c.uid,
      unplayable: !playable && !discarding,
      onClick: () => {
        if (discarding) { takeMove({ type: 'choice', payload: { card: c.uid } }); return; }
        if (!playable) {
          const front = v.line[0];
          if (v.current !== v.you) fail(`It is ${v.players[v.current].name}'s turn. You will be prompted when it is yours — the log has the play-by-play.`);
          else if (front && front.fx.startsWith('No Action')) fail(`${front.name} (Unpopular Judge) is at the front — no Action cards may be played. Click Depose instead.`);
          else if (v.phase === 'collect') fail('Your trick step is spent (one Action per turn). Click Depose to take the front figure.');
          else if (v.actionsLeft <= 0) fail('No Action card this turn — you were Embargoed, or your one trick is spent. Click Depose.');
          else inspect(c);
          return;
        }
        sel = sel?.uid === c.uid ? null : { uid: c.uid, effect: c.effect, card: c, order: [] };
        render();
      },
    }));
  }
  if (!mine.hand.length) hand.innerHTML = '<span class="hand-empty">No tricks left — the line decides.</span>';
}

function nobleClicked(c) {
  if (!sel) { inspect(c); return; }
  if (sel.effect === 'rearrange4') {
    const first = view.line.slice(0, Math.min(4, view.line.length)).map((x) => x.uid);
    if (!first.includes(c.uid)) { fail('Opinionated Moderators only rearranges the first 4. Click the glowing four in their new order, front first.'); return; }
    if (sel.order.includes(c.uid)) sel.order = sel.order.filter((u) => u !== c.uid);
    else sel.order.push(c.uid);
    if (sel.order.length === first.length) { playSel({ order: [...sel.order] }); return; }
    render();
    return;
  }
  if (NEED_NOBLE.includes(sel.effect)) {
    sel.noble = c.uid;
    render(); // distance picker / confirm appears in controls
    return;
  }
  inspect(c);
}

function playSel(payload) {
  const uid = sel.uid;
  sel = null;
  takeMove({ type: 'play', cardUid: uid, payload });
}

function renderChoice(v) {
  const box = $('#choice');
  const c = v.pendingChoice;
  box.innerHTML = '';
  if (!c) { box.hidden = true; return; }
  box.hidden = false;
  const who = v.players[c.player].name;
  if (!c.yours) { box.textContent = `Waiting for ${who} to decide…`; return; }
  if (c.type === 'clown') box.innerHTML = '<strong>The Laid-Off Mascot (−2)</strong> — click a rival above to hand him over. Nobody laughs.';
  else if (c.type === 'discardAction') box.innerHTML = '<strong>The Evicted Tenant</strong> — the paperwork demands a sacrifice. Click a card in your hand to discard it.';
  else if (c.type === 'peekAdd') {
    box.innerHTML = '<strong>Fashionably Late IPO</strong> — click 1 arrival to join the back of the line. (The others are discarded.)';
    const row = document.createElement('div');
    row.className = 'pile-row';
    for (const o of c.options || []) row.append(cardEl(o, { targetable: true, onClick: () => takeMove({ type: 'choice', payload: { noble: o.uid } }) }));
    box.append(row);
  } else if (c.type === 'peekDiscard') {
    box.innerHTML = `<strong>Their hand, exposed</strong> — click ${c.remaining} card(s) to remove from ${esc(v.players[c.target].name)}.`;
    const row = document.createElement('div');
    row.className = 'pile-row';
    for (const o of c.cards || []) row.append(cardEl(o, { targetable: true, onClick: () => takeMove({ type: 'choice', payload: { card: o.uid } }) }));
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
    if (view?.phase !== 'collect') return;
  }
  takeMove({ type: 'collect' });
}

function renderControls(v) {
  const box = $('#controls');
  box.innerHTML = '';
  if (v.phase === 'gameover' || v.pendingChoice) return;
  const front = v.line[0];
  if (sel) {
    const c = sel.card;
    if (NEED_NOBLE.includes(sel.effect) && sel.noble) {
      const at = v.line.findIndex((x) => x.uid === sel.noble);
      const isMove = sel.effect === 'moveF' || sel.effect === 'moveB';
      if (isMove) {
        const maxD = sel.effect === 'moveF' ? at : v.line.length - 1 - at;
        if (c.mode === 'exact') {
          box.append(btn(`Move ${v.line[at].name} exactly ${c.dist}`, 'primary', () => playSel({ noble: sel.noble, dist: c.dist })));
        } else {
          box.append(Object.assign(document.createElement('span'), { textContent: `Move ${v.line[at].name} by:` }));
          for (let d = 1; d <= Math.min(c.dist || 4, maxD); d++) {
            box.append(btn(String(d), 'primary', () => playSel({ noble: sel.noble, dist: d })));
          }
          if (maxD < 1) box.append(Object.assign(document.createElement('span'), { textContent: 'No legal move for that figure — pick another.' }));
        }
      } else {
        box.append(btn(`Play ${c.name} on ${v.line[at].name}`, 'primary', () => playSel({ noble: sel.noble })));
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
    else if (front) label = `${v.phase === 'action' ? 'No trick — d' : 'D'}epose ${front.name} (${front.pts})`;
    box.append(btn(label, 'primary big', collectNow));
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
      : `Waiting on ${v.players[v.pendingChoice.player].name}…`;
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

function openModal(html) {
  $('#modalBody').innerHTML = html;
  $('#modal').hidden = false;
  $('#modalClose').focus();
}
function closeModal() { $('#modal').hidden = true; }
$('#modalClose').addEventListener('click', closeModal);
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

function inspect(c) {
  const wrap = document.createElement('div');
  wrap.className = 'inspect-card';
  wrap.append(cardEl(c));
  openModal('');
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
    <table class="score-table"><thead><tr><th>Executioner</th><th>Deposed</th><th>Points</th></tr></thead><tbody>`;
  for (const r of rows) html += `<tr><td>${esc(r.name)}${r.win ? ' 👑' : ''}</td><td class="num">${r.pile.length}</td><td class="num">${r.score}</td></tr>`;
  html += '</tbody></table>';
  for (const r of rows) {
    html += `<details class="breakdown"><summary>${esc(r.name)} — how ${r.score} happened</summary><div class="breakdown-body">${r.breakdown.map((b) => `<div>${esc(b.label)}: <span class="num">${b.value}</span></div>`).join('') || 'Nothing but fresh air.'}</div></details>`;
  }
  html += '<p><button class="btn primary" id="againBtn">Another Tribunal</button></p>';
  openModal(html);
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
<p><strong>House rulings</strong> (from the design notes): Algorithm Update is played on your own turn only; while Locked Replies is face-up, <em>nobody</em> may play a trick that moves, adds, removes, or reorders figures in line (that includes Double Indictment Feature and The Mysterious Benefactor); with Numb Public, every grey figure is worth +1; the player who receives The Laid-Off Mascot chooses where he goes next, even straight back to the giver; Fashionably Late IPO discards the arrivals you did not pick. Jamie Dimon and Ken Griffin summon a reinforcement when they <em>enter</em> the line. Bots never read your hand.</p>
<p>Keys: <strong>Enter</strong> deposes/ends the trick step, <strong>Esc</strong> cancels a half-aimed trick.</p>`;

$('#helpBtn').addEventListener('click', () => openModal(HELP));

// ---------------- menus & lobby ----------------

function myName() {
  const n = $('#nameInput').value.trim() || 'Citoyen Anonyme';
  localStorage.setItem('gr-name', n);
  return n;
}
$('#nameInput').value = localStorage.getItem('gr-name') || '';

function startSolo() {
  driver = makeSoloDriver(myName(), Number($('#botCount').value));
  gameOverShownFor = -1;
  lastPileCount = 0;
  show('game');
  driver.emit();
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
  gameOverShownFor = -1;
  lastPileCount = 0;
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
  if (e.key === 'Escape' && !$('#modal').hidden) { closeModal(); return; }
  if (e.key === 'Escape' && sel) { sel = null; render(); }
  if (e.key === 'Enter' && view && myTurn() && !sel) {
    const a = document.activeElement;
    if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'A', 'SUMMARY'].includes(a?.tagName)) return;
    if (a?.getAttribute?.('role') === 'button') return;
    collectNow();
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
