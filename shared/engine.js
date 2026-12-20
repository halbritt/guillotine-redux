// Guillotine Redux game engine. Pure, platform-free, JSON-serializable state.
// Runs in the browser (solo) and on the server (online rooms).
// Line convention: line[0] is the FRONT (next to be deposed).
// Rules baseline + Redux rulings: direction-ux.md §1/§9, direction-art.md.

import { NOBLES, ACTIONS, NOBLE_BY_ID, ACTION_BY_ID } from './cards.js?v=20261220u';

export class IllegalMove extends Error {}

// Deterministic RNG from (seed, counter) so state stays serializable.
function rand(state) {
  state.rng += 1;
  let t = (state.seed + state.rng * 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function shuffle(state, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(state) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const nobleDef = (uid) => NOBLE_BY_ID[uid.slice(2)];
const actionDef = (uid) => ACTION_BY_ID[uid.slice(2, uid.indexOf('#'))];
export const nobleOf = nobleDef;
export const actionOf = actionDef;

export function buildDecks(state) {
  const nobles = shuffle(state, NOBLES.map((c) => 'n:' + c.id));
  const acts = [];
  for (const a of ACTIONS) {
    for (let i = 0; i < (a.copies || 1); i++) acts.push(`a:${a.id}#${i}`);
  }
  return { nobles, acts: shuffle(state, acts) };
}

export function createGame({ players, seed = 1 }) {
  if (!Array.isArray(players) || players.length < 2 || players.length > 5) {
    throw new IllegalMove('Guillotine needs 2–5 players.');
  }
  const state = {
    seed: seed >>> 0, rng: 0, version: 0, day: 1,
    nobleDeck: [], actionDeck: [], actionDiscard: [], nobleDiscard: [],
    line: [], current: 0, phase: 'action',
    actionsLeft: 1, extraCollects: 0, skipCollect: false,
    endDayAfterTurn: false, dayEndingCollect: false,
    pendingChoice: null, pendingResume: null, winners: null, resultText: null, dayResults: [],
    players: players.map((p) => ({
      id: p.id, name: p.name, type: p.type || 'human',
      hand: [], pile: [], faceups: [], skipAction: false, lastCollected: null,
    })),
    log: [], logNotes: [],
  };
  const decks = buildDecks(state);
  state.nobleDeck = decks.nobles;
  state.actionDeck = decks.acts;
  for (const p of state.players) {
    for (let i = 0; i < 5; i++) drawAction(state, p, false);
  }
  state.line = state.nobleDeck.splice(0, 12);
  state.current = Math.floor(rand(state) * state.players.length); // A3: random Day 1 opener
  for (const uid of [...state.line]) enteredLine(state, uid);
  log(state, `Day 1. Twelve figures join the line. ${state.players[state.current].name} begins.`, { opening: true });
  startTurnChecks(state);
  return state;
}

// Keep the text log usable on its own. Its recent entries also carry
// public annotations for the table. Never attach a move payload, a hand,
// the contents of a draw or the options from a private decision.
const RECENT = 80;
function log(state, msg, details = {}) {
  state.log.push(msg);
  if (state.log.length > 300) state.log.splice(0, state.log.length - 300);
  const notes = state.logNotes;
  if (notes) {
    const note = { id: (notes.at(-1)?.id ?? 0) + 1, day: state.day, ...details };
    notes.push(note);
    if (notes.length > RECENT) notes.shift();
    return note;
  }
  return details; // Bot simulations only need the text.
}
function bump(state) { state.version += 1; }

export function drawAction(state, player, announce = true) {
  if (!state.actionDeck.length) {
    if (!state.actionDiscard.length) return null;
    state.actionDeck = shuffle(state, state.actionDiscard);
    state.actionDiscard = [];
    log(state, 'The Action discard pile is shuffled back in.');
  }
  const uid = state.actionDeck.pop();
  player.hand.push(uid);
  if (announce) log(state, `${player.name} draws an Action card.`, { draw: true });
  return uid;
}

function frontBlocksActions(state) {
  const f = state.line[0];
  return f && nobleDef(f).effect === 'blockFront' ? nobleDef(f) : null;
}
function hasFaceup(player, kinds) {
  return player.faceups.some((u) => kinds.includes(actionDef(u).kind));
}

// Value of one noble within a pile (for scoring + AI estimates).
export function nobleValue(uid, pile) {
  const d = nobleDef(uid);
  if (d.pts === 'guards') return pile.filter((u) => nobleDef(u).pts === 'guards').length;
  if (d.pts === 'tragic') return -pile.filter((u) => nobleDef(u).color === 'grey').length;
  let v = d.pts;
  if (d.effect === 'pair') {
    const other = d.id === 'count' ? 'countess' : 'count';
    if (pile.some((u) => u === 'n:' + other)) v += 2;
  }
  return v;
}

export function scorePlayer(state, idx) {
  return scorePile(state.players[idx]);
}

// Score public cards only. Exchange and transfer previews must include
// changes to the value of figures that stay in either player's pile.
export function scorePublicPile({ pile, faceups }) {
  return scorePile({ pile: pile.map(c => c.uid), faceups: faceups.map(c => c.uid) }).total;
}

function scorePile(p) {
  const rows = [];
  let total = 0;
  const indifferent = hasFaceup(p, ['indifferent']);
  for (const uid of p.pile) {
    const d = nobleDef(uid);
    const replaced = indifferent && d.color === 'grey';
    const v = replaced ? 1 : nobleValue(uid, p.pile);
    let label = d.name;
    if (replaced) label += ' (Numb Public replaces grey value)';
    else if (d.pts === 'guards') label += ` (${v} in the set, ${v} each)`;
    else if (d.pts === 'tragic') label += ` (${-v} grey, −1 each)`;
    else if (d.effect === 'pair' && v > d.pts) label += ' (Page and Brin pair, +2)';
    rows.push({ label, value: v });
    total += v;
  }
  for (const uid of p.faceups) {
    const d = actionDef(uid);
    if (d.kind === 'support') {
      const n = p.pile.filter((u) => nobleDef(u).color === d.color).length;
      rows.push({ label: `${d.name} (${n} ${d.color})`, value: n });
      total += n;
    } else if (d.kind === 'flat') {
      rows.push({ label: d.name, value: d.n });
      total += d.n;
    } else if (d.kind === 'tough') {
      rows.push({ label: d.name, value: -2 });
      total -= 2;
    }
  }
  return { total, rows };
}

// A confirmation must price the recipient's pile (including any old
// Guards or grey figures whose value changes). Use only public cards and
// stop when a hidden draw could change the rest of the chain.
export function previewCollection(view, recipient = view.current) {
  const gift = recipient !== view.current;
  const line = gift ? view.actionLine : view.line;
  const p = view.players[recipient];
  const pile = p.pile.map(c => c.uid);
  const faceups = p.faceups.map(c => c.uid);
  const cards = [];
  let total = p.score;
  let hiddenDraw = false;
  let remaining = gift ? 1 : view.skipCollect ? 0 : 1 + view.extraCollects;
  for (const card of line) {
    if (remaining-- <= 0) break;
    const effect = nobleDef(card.uid).effect;
    const redirect = effect === 'clown';
    if (!redirect) pile.push(card.uid);
    const next = scorePile({ pile, faceups }).total;
    cards.push({ ...card, redirect, gain: next - total });
    total = next;
    if (effect === 'collectNext') remaining++;
    if (effect === 'endDay') break;
    if (effect === 'collectDeckTop' && view.nobleDeck) {
      hiddenDraw = true;
      break;
    }
  }
  return { cards, hiddenDraw, total, gain: total - p.score };
}

// ---------- collection & turn flow ----------

// General / Captain of the Guard: when they ENTER the line, a reinforcement
// joins the back (direction-ux §1.5). Chains if the reinforcement is one too.
export function enteredLine(state, uid) {
  if (nobleDef(uid).effect !== 'addNobleBack' || !state.nobleDeck.length) return;
  const nu = state.nobleDeck.shift();
  state.line.push(nu);
  log(state, `${nobleDef(nu).name} is summoned to the back of the line.`);
  enteredLine(state, nu);
}

// Put a noble into a player's pile, applying on-collect effects.
// May set pendingChoice (clown / innocent) and pause the resume chain.
function collectInto(state, idx, uid) {
  const p = state.players[idx];
  const d = nobleDef(uid);
  // A forced transfer belongs to the open choice until a rival is named.
  // Even a snapshot mid-decision must leave the chooser's score unchanged.
  if (d.effect === 'clown') {
    state.pendingChoice = { type: 'clown', player: idx, uid };
    log(state, `${p.name} deposes ${d.name} and must pass it to a rival.`, { figure: d.id });
    return;
  }
  const previous = scorePile(p).total;
  p.pile.push(uid);
  p.lastCollected = uid;
  const gain = scorePile(p).total - previous;
  log(state, `${p.name} deposes ${d.name} (${gain > 0 ? '+' : ''}${gain} pts).`, { figure: d.id, gain });
  if (d.color === 'purple' && hasFaceup(p, ['foreign'])) {
    if (drawAction(state, p, false)) log(state, `${p.name} draws a card (Offshore Support).`);
  }
  switch (d.effect) {
    case 'drawAction':
      if (drawAction(state, p, false)) log(state, `${p.name} draws an extra Action card.`);
      break;
    case 'collectNext':
      if (state.line.length && !state.dayEndingCollect) {
        const nu = state.line.shift();
        log(state, `${d.name} moves fast: ${nobleDef(nu).name} is deposed too.`);
        collectInto(state, idx, nu);
      }
      break;
    case 'endDay':
      state.dayEndingCollect = true;
      log(state, `Deposing ${d.name} ends the day after this turn.`);
      break;
    case 'collectDeckTop':
      if (state.nobleDeck.length) {
        const nu = state.nobleDeck.shift();
        log(state, `${p.name} also takes ${nobleDef(nu).name} from the deck.`);
        collectInto(state, idx, nu);
      }
      break;
    case 'discardAction':
      if (p.hand.length) state.pendingChoice = { type: 'discardAction', player: idx };
      break;
    default:
      break;
  }
}

export function displayPts(uid, pile) {
  if (pile) return nobleValue(uid, pile);
  const d = nobleDef(uid);
  if (d.pts === 'guards') return '★';
  if (d.pts === 'tragic') return '−?';
  return d.pts;
}

function doCollectFronts(state, idx) {
  let remaining = 1 + state.extraCollects;
  while (remaining > 0 && state.line.length && !state.pendingChoice && !state.dayEndingCollect) {
    const uid = state.line.shift();
    remaining -= 1;
    collectInto(state, idx, uid);
    if (state.pendingChoice) {
      state.pendingResume = { kind: 'collectMore', idx, remaining };
      return;
    }
  }
  finishTurn(state, idx);
}

function finishTurn(state, idx) {
  const p = state.players[idx];
  drawAction(state, p);
  const dayEnds = state.endDayAfterTurn || state.dayEndingCollect;
  state.endDayAfterTurn = false;
  state.dayEndingCollect = false;
  state.extraCollects = 0;
  state.skipCollect = false;
  if (dayEnds) {
    if (state.line.length) {
      log(state, 'The rest of the line is spirited away. The day ends.');
      state.nobleDiscard.push(...state.line);
      state.line = [];
    }
  }
  state.current = (idx + 1) % state.players.length;
  if (!state.line.length) {
    const totals = state.players.map(p => scorePile(p).total);
    const previous = state.dayResults.at(-1)?.totals;
    const deltas = totals.map((total, i) => total - (previous?.[i] ?? 0));
    state.dayResults.push({ day: state.day, totals, deltas });
    if (state.day >= 3 || !state.nobleDeck.length) return gameOver(state);
    state.day += 1;
    const n = Math.min(12, state.nobleDeck.length);
    state.line = state.nobleDeck.splice(0, n);
    for (const uid of [...state.line]) enteredLine(state, uid);
    log(state, `Day ${state.day}. ${n} fresh figures join the line. ${state.players[state.current].name} begins.`, { opening: true });
  }
  state.phase = 'action';
  state.actionsLeft = 1;
  startTurnChecks(state);
  bump(state);
}

function startTurnChecks(state) {
  const p = state.players[state.current];
  if (p.skipAction) {
    p.skipAction = false;
    state.actionsLeft = 0;
    log(state, `${p.name} is embargoed and may not play an Action card.`);
  }
}

function gameOver(state) {
  state.phase = 'gameover';
  const scores = state.players.map((p, i) => ({ i, name: p.name, ...scorePlayer(state, i) }));
  const best = Math.max(...scores.map((s) => s.total));
  // A1: compare only the seats tied for the highest score.
  const tied = scores.filter((s) => s.total === best);
  const most = Math.max(...tied.map((s) => state.players[s.i].pile.length));
  state.winners = tied.filter((s) => state.players[s.i].pile.length === most).map((s) => s.i);
  const names = state.winners.map(i => state.players[i].name).join(' & ');
  if (tied.length === 1) {
    state.resultText = `${names} wins with ${best} points.`;
  } else {
    const counts = tied.map(s => `${s.name} (${state.players[s.i].pile.length})`).join(', ');
    const outcome = state.winners.length === 1
      ? `${names} wins the tie-break with the most figures.`
      : `${names} share the win with ${most} each.`;
    state.resultText = `Tie at ${best} points. Figures collected — ${counts}. ${outcome}`;
  }
  log(state, state.resultText);
  bump(state);
}

// Public turn verbs -------------------------------------------------------

function assertTurn(state, idx, phase = null) {
  if (state.phase === 'gameover') throw new IllegalMove('The game is over.');
  if (state.pendingChoice) throw new IllegalMove('A choice must be resolved first.');
  if (idx !== state.current) throw new IllegalMove('It is not your turn.');
  if (phase && state.phase !== phase) throw new IllegalMove(`You cannot do that in the ${state.phase} step.`);
}

export function endActionPhase(state, idx) {
  assertTurn(state, idx, 'action');
  if (state.actionsLeft) log(state, `${state.players[idx].name} skips the Action.`);
  state.phase = 'collect';
  bump(state);
}

export function doCollect(state, idx) {
  assertTurn(state, idx, 'collect');
  state.phase = 'resolving';
  if (state.skipCollect || !state.line.length) {
    if (state.skipCollect) log(state, `${state.players[idx].name} deposes nobody this turn.`);
    finishTurn(state, idx);
  } else {
    doCollectFronts(state, idx);
  }
  bump(state);
}

// ---------- action cards ----------

function lineLocked(state) {
  return state.players.some(p => hasFaceup(p, ['callous']));
}

// A5. There is one Algorithm Update in the deck. Look for it only after
// the whole Action resolves, since its owner can change during that Action.
function interruptSeat(state) {
  if (state.line.length < 2 || lineLocked(state)) return -1;
  return state.players.findIndex((p, i) =>
    i !== state.current && p.hand.some(uid => actionDef(uid).id === 'algorithm'));
}

function resumePending(state) {
  const r = state.pendingResume;
  state.pendingResume = null;
  if (!r) return;
  if (r.kind === 'collectMore') {
    if (r.remaining > 0 && state.line.length) {
      state.extraCollects = r.remaining - 1;
      doCollectFronts(state, r.idx);
    } else {
      finishTurn(state, r.idx);
    }
    return;
  }
  if (r.kind === 'afterAction') {
    // After You can end the day itself, including through a chain.
    if (state.dayEndingCollect) return finishTurn(state, r.idx);
    const player = interruptSeat(state);
    if (player >= 0) {
      state.phase = 'resolving';
      state.pendingChoice = { type: 'interrupt', player };
      state.pendingResume = { kind: 'afterInterrupt', idx: r.idx };
      return;
    }
  }
  state.phase = state.actionsLeft > 0 ? 'action' : 'collect';
}

export function resolveChoice(state, idx, payload = {}) {
  const c = state.pendingChoice;
  if (!c) throw new IllegalMove('There is no choice to resolve.');
  if (idx !== c.player) throw new IllegalMove('This choice belongs to another player.');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new IllegalMove('Choose a valid option.');
  const me = state.players[idx];
  if (c.type === 'interrupt') {
    if (typeof payload.play !== 'boolean') throw new IllegalMove('Choose whether to play or pass.');
    if (payload.play) {
      // A9. Only Step 1 checks the Judge. This play spends neither the
      // current player's bonus Action nor the responder's next Action.
      if (interruptSeat(state) !== idx) throw new IllegalMove('The line cannot be shuffled now.');
      const at = me.hand.findIndex(uid => actionDef(uid).id === 'algorithm');
      state.actionDiscard.push(me.hand.splice(at, 1)[0]);
      const note = log(state, `${me.name} plays Algorithm Update out of turn.`, { trick: 'algorithm', outcomeLoggedSeparately: true });
      spyJump(state);
      state.line = shuffle(state, state.line);
      describeFigure(note, state.line[0], 'is now at the front');
      log(state, `${nobleDef(state.line[0]).name} is now at the front.`);
    }
    // A pass is private. It must not reveal a card through the public log.
    state.pendingChoice = null;
  } else if (c.type === 'clown') {
    const t = payload.player;
    if (!Number.isInteger(t) || t === idx || !state.players[t]) {
      throw new IllegalMove('Choose another player to receive The Laid-Off Mascot.');
    }
    const rival = state.players[t];
    const before = scorePile(rival).total;
    rival.pile.push(c.uid);
    const change = scorePile(rival).total - before;
    log(state, `${me.name} hands The Laid-Off Mascot to ${rival.name} (${change > 0 ? '+' : ''}${change} pts). Nobody laughs.`,
      { figure: 'clown', gain: change });
    state.pendingChoice = null;
  } else if (c.type === 'discardAction') {
    const at = me.hand.indexOf(payload.card);
    if (at < 0) throw new IllegalMove('Choose an Action card from your hand to discard.');
    state.actionDiscard.push(me.hand.splice(at, 1)[0]);
    log(state, `${me.name} discards an Action card to the paperwork.`);
    state.pendingChoice = null;
  } else if (c.type === 'peekAdd') {
    if (!c.options.includes(payload.noble)) throw new IllegalMove('Choose one of the revealed figures.');
    state.line.push(payload.noble);
    enteredLine(state, payload.noble);
    for (const u of c.options) if (u !== payload.noble) state.nobleDiscard.push(u);
    log(state, `${nobleDef(payload.noble).name} arrives fashionably late at the back.`);
    state.pendingChoice = null;
  } else if (c.type === 'peekDiscard') {
    const tp = state.players[c.target];
    const at = tp.hand.indexOf(payload.card);
    if (at < 0) throw new IllegalMove('Choose a card from that hand to remove.');
    const gone = tp.hand.splice(at, 1)[0];
    state.actionDiscard.push(gone);
    log(state, `${me.name} removes ${actionDef(gone).name} from ${tp.name}'s hand.`);
    c.remaining -= 1;
    if (c.remaining <= 0 || !tp.hand.length) state.pendingChoice = null;
  } else {
    throw new IllegalMove('Unknown choice.');
  }
  bump(state);
  if (!state.pendingChoice) resumePending(state);
}

// A8. The Judge can prevent the initial play. Once announced, the Spy
// moves before the effect, changing which targets and distances are legal.
export function lineAfterSpy(line) {
  const at = line.findIndex((u) => nobleDef(u).effect === 'spy');
  if (at < 0 || at === line.length - 1) return line;
  return [...line.slice(0, at), ...line.slice(at + 1), line[at]];
}

function spyJump(state) {
  const next = lineAfterSpy(state.line);
  if (next !== state.line) {
    state.line = next;
    log(state, 'Erik Prince slips offshore to the back of the line.');
  }
}

function nobleIndex(line, uid) {
  const at = line.indexOf(uid);
  if (at < 0) throw new IllegalMove('That figure is not in the line.');
  return at;
}
function targetPlayer(state, idx, payload, { notSelf = true } = {}) {
  const t = payload.player;
  if (!Number.isInteger(t) || !state.players[t] || (notSelf && t === idx)) {
    throw new IllegalMove('Choose another player.');
  }
  return t;
}

// Pre-flight legality. Returns the action definition; throws with a
// cause-naming message (used verbatim as the client failure hint).
export function checkPlay(state, idx, cardUid, payload = {}) {
  assertTurn(state, idx, 'action');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new IllegalMove('Choose a valid target.');
  const p = state.players[idx];
  if (!p.hand.includes(cardUid)) throw new IllegalMove('That card is not in your hand.');
  if (state.actionsLeft <= 0) throw new IllegalMove('No Action card this turn — click Collect.');
  const def = actionDef(cardUid);
  const judge = frontBlocksActions(state);
  if (judge) throw new IllegalMove(`${judge.name} (Unpopular Judge) is at the front — no Action cards may be played. Click Collect.`);
  if (def.line && lineLocked(state)) {
    throw new IllegalMove('Locked Replies is face-up on the table: while it stands, nobody may play cards that change the line. Non-line cards still work, or click Collect.');
  }
  const line = lineAfterSpy(state.line);
  const lineLen = line.length;
  if (lineLen < 2 && ['rearrange4', 'frontToBack', 'collectExtra', 'shuffleFirst5', 'shuffleLine', 'reverseLine', 'escape'].includes(def.kind)) {
    throw new IllegalMove(`${def.name} needs at least 2 figures in line. Choose another card or skip.`);
  }
  switch (def.kind) {
    case 'moveF': case 'moveB': {
      const at = nobleIndex(line, payload.noble);
      const d = nobleDef(payload.noble);
      if (def.color && d.color !== def.color) throw new IllegalMove(`${def.name} only moves ${def.color} figures; ${d.name} is ${d.color}.`);
      const max = def.kind === 'moveF' ? at : lineLen - 1 - at;
      const dist = payload.dist;
      if (def.mode === 'exact') {
        if (dist !== undefined && dist !== def.dist) throw new IllegalMove(`${def.name} moves exactly ${def.dist}.`);
        if (max < def.dist) throw new IllegalMove(`${d.name} cannot move exactly ${def.dist} — only ${max} place(s) available.`);
      } else if (!max) {
        throw new IllegalMove(`${d.name} is already at the ${def.kind === 'moveF' ? 'front' : 'back'}.`);
      } else if (!Number.isInteger(dist) || dist < 1 || dist > Math.min(def.dist, max)) {
        throw new IllegalMove(`Choose a distance of 1–${Math.min(def.dist, max)} for ${d.name}.`);
      }
      break;
    }
    case 'toFront': {
      const at = nobleIndex(line, payload.noble);
      const d = nobleDef(payload.noble);
      if (at === 0) throw new IllegalMove(`${d.name} is already at the front.`);
      if (def.match === 'marie' && d.id !== 'marie') throw new IllegalMove('Let Them Eat Subscriptions only summons Jeff Bezos.');
      if (def.match === 'blue' && d.color !== 'blue') throw new IllegalMove(`${def.name} only summons blue (Media) figures.`);
      if (def.match === 'guard' && d.pts !== 'guards') throw new IllegalMove(`${def.name} only summons a Private Security Detail.`);
      break;
    }
    case 'discardNoble': case 'replaceNoble':
      nobleIndex(line, payload.noble);
      if (def.kind === 'replaceNoble' && !state.nobleDeck.length) throw new IllegalMove('The noble deck is empty.');
      break;
    case 'rearrange4': {
      const first = line.slice(0, 4);
      if (!Array.isArray(payload.order) || payload.order.length !== first.length ||
          !first.every(uid => payload.order.includes(uid))) {
        throw new IllegalMove(`Click the first ${first.length} figures in their new order.`);
      }
      break;
    }
    case 'afterYou':
      if (!lineLen) throw new IllegalMove('The line is empty.');
      targetPlayer(state, idx, payload);
      break;
    case 'peekAdd':
      if (!state.nobleDeck.length) throw new IllegalMove('The noble deck is empty.');
      break;
    case 'addNobles':
      if (!state.nobleDeck.length) throw new IllegalMove('The noble deck is empty.');
      break;
    case 'takeDiscard':
      if (!state.actionDiscard.length) throw new IllegalMove('The Action discard is empty. Choose another card or skip.');
      if (!state.actionDiscard.includes(payload.card)) throw new IllegalMove('Choose a card from the Action discard pile.');
      break;
    case 'missingHeads': case 'missed': {
      const t = targetPlayer(state, idx, payload);
      if (!state.players[t].pile.length) throw new IllegalMove(`${state.players[t].name} has deposed nobody yet.`);
      break;
    }
    case 'callous':
      targetPlayer(state, idx, payload, { notSelf: false });
      break;
    case 'rush': case 'swapHands': case 'tough':
      targetPlayer(state, idx, payload);
      break;
    case 'peekDiscard': {
      const t = targetPlayer(state, idx, payload);
      if (!state.players[t].hand.length) throw new IllegalMove(`${state.players[t].name} has no Action cards.`);
      break;
    }
    case 'clerical': {
      const t = targetPlayer(state, idx, payload);
      if (!p.pile.includes(payload.mine)) throw new IllegalMove('Choose one of your own figures to trade.');
      if (!state.players[t].pile.includes(payload.theirs)) throw new IllegalMove('Choose one of their figures to take.');
      break;
    }
    case 'twist': {
      const t = targetPlayer(state, idx, payload, { notSelf: false });
      if (!state.players[t].faceups.includes(payload.card)) {
        throw new IllegalMove('Choose a face-up Action card to discard.');
      }
      break;
    }
    default:
      break;
  }
  return def;
}

function describeFigure(note, uid, action) {
  const figure = nobleDef(uid);
  note.subject = figure.id;
  note.outcome = `${figure.name} ${action}.`;
}

export function playAction(state, idx, cardUid, payload = {}) {
  const def = checkPlay(state, idx, cardUid, payload);
  const me = state.players[idx];
  me.hand.splice(me.hand.indexOf(cardUid), 1);
  state.actionsLeft -= 1;
  if (def.extraAction) state.actionsLeft += 1;
  const note = log(state, `${me.name} plays ${def.name}.`, { trick: def.id });
  spyJump(state);
  state.pendingResume = { kind: 'afterAction', idx };
  const move = (uid, delta) => {
    const at = state.line.indexOf(uid);
    if (at < 0) return;
    const to = Math.max(0, Math.min(state.line.length - 1, at + delta));
    state.line.splice(at, 1);
    state.line.splice(to, 0, uid);
    describeFigure(note, uid, `moves from #${at + 1} to ${to === 0 ? 'the front' : '#' + (to + 1)}`);
  };
  switch (def.kind) {
    case 'moveF': move(payload.noble, -(def.mode === 'exact' ? def.dist : payload.dist)); break;
    case 'moveB': move(payload.noble, def.mode === 'exact' ? def.dist : payload.dist); break;
    case 'toFront': {
      const at = state.line.indexOf(payload.noble);
      if (at > 0) { state.line.splice(at, 1); state.line.unshift(payload.noble); }
      describeFigure(note, payload.noble, at ? 'moves to the front' : 'stays at the front');
      break;
    }
    case 'collectExtra': state.extraCollects += 1; break;
    case 'afterYou': {
      const t = payload.player;
      const uid = state.line.shift();
      note.outcomeLoggedSeparately = true;
      describeFigure(note, uid, `goes to ${state.players[t].name}`);
      log(state, `${nobleDef(uid).name} is handed to ${state.players[t].name}.`);
      collectInto(state, t, uid);
      break;
    }
    case 'discardNoble': {
      const at = state.line.indexOf(payload.noble);
      state.nobleDiscard.push(state.line.splice(at, 1)[0]);
      describeFigure(note, payload.noble, 'leaves the line');
      break;
    }
    case 'replaceNoble': {
      const at = state.line.indexOf(payload.noble);
      state.nobleDiscard.push(payload.noble);
      state.line[at] = state.nobleDeck.shift();
      describeFigure(note, state.line[at], `replaces ${nobleDef(payload.noble).name}`);
      enteredLine(state, state.line[at]);
      break;
    }
    case 'rearrange4': {
      const n = payload.order.length;
      state.line.splice(0, n, ...payload.order);
      note.outcome = `First ${n} from the front · ${payload.order.map(uid => nobleDef(uid).name).join(', ')}.`;
      break;
    }
    case 'frontToBack':
      describeFigure(note, state.line[0], 'moves to the back');
      state.line.push(state.line.shift());
      break;
    case 'shuffleFirst5': {
      const n = Math.min(5, state.line.length);
      state.line.splice(0, n, ...shuffle(state, state.line.slice(0, n)));
      break;
    }
    case 'escape': {
      state.line = shuffle(state, state.line);
      const gone = state.line.splice(0, 2);
      state.nobleDiscard.push(...gone);
      log(state, `${gone.map((u) => nobleDef(u).name).join(' and ')} slip away.`);
      break;
    }
    case 'reverseLine': state.line.reverse(); break;
    case 'redealLine': {
      const n = state.line.length;
      state.nobleDeck = shuffle(state, [...state.nobleDeck, ...state.line]);
      state.line = state.nobleDeck.splice(0, n);
      for (const uid of [...state.line]) enteredLine(state, uid);
      break;
    }
    case 'shuffleLine': state.line = shuffle(state, state.line); break;
    case 'addNobles': {
      const added = state.nobleDeck.splice(0, Math.min(def.n, state.nobleDeck.length));
      state.line.push(...added);
      note.outcome = `New at the back · ${added.map(uid => nobleDef(uid).name).join(', ')}.`;
      for (const uid of added) enteredLine(state, uid);
      break;
    }
    case 'peekAdd': {
      const options = state.nobleDeck.splice(0, Math.min(3, state.nobleDeck.length));
      state.pendingChoice = { type: 'peekAdd', player: idx, options };
      break;
    }
    case 'takeDiscard': {
      const at = state.actionDiscard.indexOf(payload.card);
      me.hand.push(state.actionDiscard.splice(at, 1)[0]);
      break;
    }
    case 'drawSkip':
      for (let i = 0; i < def.draw; i++) drawAction(state, me);
      state.skipCollect = true;
      break;
    case 'freshHands':
      for (const p of state.players) {
        state.actionDiscard.push(...p.hand);
        p.hand = [];
        for (let i = 0; i < 5; i++) drawAction(state, p);
      }
      break;
    case 'support': case 'flat': case 'indifferent': case 'foreign':
      me.faceups.push(cardUid);
      break;
    case 'tough': case 'callous':
      state.players[payload.player].faceups.push(cardUid);
      note.outcome = `Face up for ${state.players[payload.player].name}.`;
      break;
    case 'rush':
      state.players[payload.player].skipAction = true;
      note.outcome = `${state.players[payload.player].name} must skip their next Action.`;
      state.actionDiscard.push(cardUid);
      break;
    case 'twist': {
      const tp = state.players[payload.player];
      note.outcome = `${tp.name} loses ${actionDef(payload.card).name}.`;
      tp.faceups.splice(tp.faceups.indexOf(payload.card), 1);
      state.actionDiscard.push(payload.card, cardUid);
      break;
    }
    case 'missingHeads': {
      const tp = state.players[payload.player];
      const at = Math.floor(rand(state) * tp.pile.length);
      const gone = tp.pile.splice(at, 1)[0];
      state.nobleDiscard.push(gone);
      log(state, `${tp.name} loses ${nobleDef(gone).name} from the records.`);
      state.actionDiscard.push(cardUid);
      break;
    }
    case 'missed': {
      const tp = state.players[payload.player];
      const uid = tp.lastCollected && tp.pile.includes(tp.lastCollected)
        ? tp.lastCollected : tp.pile[tp.pile.length - 1];
      tp.pile = tp.pile.filter((u) => u !== uid);
      state.line.push(uid);
      enteredLine(state, uid);
      log(state, `${nobleDef(uid).name} wins an appeal and rejoins the back of the line.`);
      state.actionDiscard.push(cardUid);
      break;
    }
    case 'clerical': {
      const tp = state.players[payload.player];
      me.pile = me.pile.filter((u) => u !== payload.mine);
      tp.pile = tp.pile.filter((u) => u !== payload.theirs);
      me.pile.push(payload.theirs);
      tp.pile.push(payload.mine);
      note.outcome = `${me.name} takes ${nobleDef(payload.theirs).name}. ${tp.name} takes ${nobleDef(payload.mine).name}.`;
      state.actionDiscard.push(cardUid);
      break;
    }
    case 'peekDiscard':
      state.pendingChoice = { type: 'peekDiscard', player: idx, target: payload.player, remaining: Math.min(def.count, state.players[payload.player].hand.length) };
      state.actionDiscard.push(cardUid);
      break;
    case 'forcedBreak':
      for (const p of state.players) {
        if (p.hand.length) {
          const at = Math.floor(rand(state) * p.hand.length);
          state.actionDiscard.push(p.hand.splice(at, 1)[0]);
        }
      }
      state.actionDiscard.push(cardUid);
      break;
    case 'swapHands': {
      const tp = state.players[payload.player];
      [me.hand, tp.hand] = [tp.hand, me.hand];
      note.outcome = `${me.name} and ${tp.name} trade hands.`;
      state.actionDiscard.push(cardUid);
      break;
    }
    case 'scarlet':
      state.endDayAfterTurn = true;
      state.actionDiscard.push(cardUid);
      break;
    default:
      state.actionDiscard.push(cardUid);
      break;
  }
  if (['shuffleLine', 'shuffleFirst5', 'reverseLine', 'redealLine', 'escape'].includes(def.kind) && state.line.length) {
    describeFigure(note, state.line[0], 'is now at the front');
  }
  // Non-persistent, non-choice cards land in the discard unless handled above.
  const persistentKinds = ['support', 'flat', 'indifferent', 'foreign', 'tough', 'callous'];
  const alreadyDiscarded = state.actionDiscard.includes(cardUid);
  if (!persistentKinds.includes(def.kind) && !alreadyDiscarded) state.actionDiscard.push(cardUid);
  bump(state);
  if (!state.pendingChoice) resumePending(state);
  else state.phase = 'resolving';
}

// ---------- views ----------

function cardView(uid, kind) {
  if (kind === 'noble') {
    const d = nobleDef(uid);
    return { uid, kind, name: d.name, title: d.title, color: d.color, pts: displayPts(uid), fx: d.fx || '' };
  }
  const d = actionDef(uid);
  return {
    uid, kind, name: d.name, text: d.text, effect: d.kind, line: !!d.line, persistent: !!d.persistent,
    mode: d.mode || null, dist: d.dist || null, color: d.color || null, match: d.match || null,
  };
}

export function viewFor(state, meIdx = null) {
  const scores = state.players.map((p, i) => scorePlayer(state, i));
  const active = state.players[state.current];
  // One face's marginal value, including changes to other cards in the
  // pile. Never simulate a draw or reveal the next hidden deck card.
  function quoteFigure(uid) {
    if (nobleDef(uid).effect === 'clown') {
      return { ...cardView(uid, 'noble'), value: nobleDef(uid).pts, gain: 0 };
    }
    const projected = scorePile({ ...active, pile: [...active.pile, uid] });
    // Keep the printed label for old clients. The new face also quotes
    // its own prospective value, separately from the whole pile delta.
    return {
      ...cardView(uid, 'noble'),
      value: projected.rows[active.pile.length].value,
      gain: projected.total - scores[state.current].total,
    };
  }
  const line = state.line.map(quoteFigure);
  const byUid = new Map(line.map(c => [c.uid, c]));
  const view = {
    version: state.version, day: state.day, phase: state.phase,
    current: state.current, you: meIdx, actionsLeft: state.actionsLeft, skipCollect: state.skipCollect,
    extraCollects: state.extraCollects,
    nobleDeck: state.nobleDeck.length, actionDeck: state.actionDeck.length,
    actionDiscard: state.actionDiscard.map((u) => cardView(u, 'action')),
    line,
    actionLine: lineAfterSpy(state.line).map(uid => byUid.get(uid)),
    winners: state.winners, resultText: state.resultText,
    dayResults: structuredClone(state.dayResults),
    log: state.log.slice(-RECENT),
    logNotes: state.logNotes?.map(note => ({ ...note })),
    players: state.players.map((p, i) => ({
      name: p.name, type: p.type, isYou: i === meIdx,
      skipAction: p.skipAction,
      lastCollected: p.pile.includes(p.lastCollected) ? p.lastCollected : p.pile.at(-1) ?? null,
      handCount: p.hand.length,
      hand: i === meIdx ? p.hand.map((u) => cardView(u, 'action')) : null,
      pile: p.pile.map((uid, j) => {
        const card = cardView(uid, 'noble');
        card.pts = scores[i].rows[j].value;
        if (card.color === 'grey' && card.pts === 1) card.fx = 'Numb Public makes this grey figure worth +1.';
        return card;
      }),
      faceups: p.faceups.map((u) => cardView(u, 'action')),
      score: scores[i].total, breakdown: scores[i].rows,
    })),
    pendingChoice: null,
  };
  const c = state.pendingChoice;
  if (c?.type === 'interrupt' && c.player !== meIdx) {
    view.pendingChoice = { type: 'waiting', player: null, yours: false };
  } else if (c) {
    view.pendingChoice = { type: c.type, player: c.player, yours: c.player === meIdx };
    if (c.player === meIdx && c.type === 'peekAdd') {
      view.pendingChoice.options = c.options.map(quoteFigure);
    }
    if (c.player === meIdx && c.type === 'peekDiscard') {
      view.pendingChoice.target = c.target;
      view.pendingChoice.remaining = c.remaining;
      view.pendingChoice.cards = state.players[c.target].hand.map((u) => cardView(u, 'action'));
    }
  }
  return view;
}
