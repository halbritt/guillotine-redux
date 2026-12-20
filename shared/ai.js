// Bot player for Guillotine Redux.
// Simulate plays using a possible deal drawn from a seat's view. Copying
// the live game would let a bot predict random effects and deck draws.

import {
  nobleOf, actionOf, nobleValue, scorePlayer,
  IllegalMove, buildDecks, viewFor, lineAfterSpy, checkPlay, playAction, endActionPhase, doCollect, resolveChoice,
} from './engine.js?v=20261220p';

function estimatePosition(view) {
  const ids = cards => cards.map(c => c.uid);
  const { current, phase, version, day, actionsLeft, extraCollects, skipCollect, dayResults } = view;
  const position = {
    current, phase, version, day, actionsLeft, extraCollects, skipCollect, dayResults,
    seed: 1 + version * 5 + view.you, rng: 0,
    line: ids(view.line), actionDiscard: ids(view.actionDiscard), nobleDiscard: [], log: [],
    players: view.players.map(p => ({
      name: p.name, type: p.type, pile: ids(p.pile), faceups: ids(p.faceups),
      lastCollected: p.lastCollected, skipAction: p.skipAction, hand: ids(p.hand || []),
    })),
  };
  const { nobles, acts } = buildDecks(position);
  const knownFigures = new Set([...position.line, ...position.players.flatMap(p => p.pile)]);
  const knownActions = new Set([...position.actionDiscard, ...position.players.flatMap(p => [...p.hand, ...p.faceups])]);
  position.nobleDeck = nobles.filter(uid => !knownFigures.has(uid)).slice(0, view.nobleDeck);
  position.actionDeck = acts.filter(uid => !knownActions.has(uid));
  for (const [i, p] of view.players.entries()) {
    if (!p.isYou) position.players[i].hand = position.actionDeck.splice(0, p.handCount);
  }
  return position;
}

function collectValue(state, idx) {
  // Estimated points for deposing from the front right now (ignores choices).
  const player = state.players[idx];
  const pile = [...player.pile];
  let left = 1 + state.extraCollects;
  let at = 0;
  while (left > 0 && at < state.line.length) {
    const uid = state.line[at++];
    left -= 1;
    if (nobleOf(uid).effect === 'collectNext') left += 1;
    if (nobleOf(uid).effect !== 'clown') pile.push(uid);
    if (nobleOf(uid).effect === 'endDay') break;
  }
  const projected = { players: [{ ...player, pile }] };
  return scorePlayer(projected, 0).total - scorePlayer(state, idx).total;
}

function leaderIdx(state, except) {
  let best = -Infinity; let who = null;
  state.players.forEach((p, i) => {
    if (i === except) return;
    const s = scorePlayer(state, i).total;
    if (s > best) { best = s; who = i; }
  });
  return who;
}

// Generate plausible payloads for one hand card.
function* candidates(state, idx, cardUid) {
  const def = actionOf(cardUid);
  const line = lineAfterSpy(state.line);
  const others = state.players.map((_, i) => i).filter((i) => i !== idx);
  const leader = leaderIdx(state, idx);
  switch (def.kind) {
    case 'moveF':
      for (const uid of line) {
        if (def.mode === 'exact') yield { noble: uid };
        else for (let d = 1; d <= def.dist; d++) yield { noble: uid, dist: d };
      }
      break;
    case 'moveB':
      for (const uid of line.slice(0, 4)) {
        if (def.mode === 'exact') yield { noble: uid };
        else for (let d = 1; d <= def.dist; d++) yield { noble: uid, dist: d };
      }
      break;
    case 'toFront': for (const uid of line) yield { noble: uid }; break;
    case 'discardNoble': case 'replaceNoble':
      for (const uid of line.slice(0, 3)) yield { noble: uid };
      break;
    case 'afterYou': for (const t of others) yield { player: t }; break;
    case 'rearrange4': {
      const first = line.slice(0, Math.min(4, line.length));
      // Greedy: best figure to the front, worst to the back of the four.
      const sorted = [...first].sort((a, b) => nobleValue(b, [b]) - nobleValue(a, [a]));
      yield { order: sorted };
      break;
    }
    case 'takeDiscard':
      for (const u of state.actionDiscard.slice(-6)) yield { card: u };
      break;
    case 'tough': case 'callous': case 'rush': case 'swapHands':
    case 'missingHeads': case 'missed': case 'peekDiscard':
      if (leader !== null) yield { player: leader };
      for (const t of others) yield { player: t };
      break;
    case 'twist':
      for (const t of others) {
        for (const f of state.players[t].faceups) yield { player: t, card: f };
      }
      break;
    case 'clerical': {
      const mine = state.players[idx].pile;
      if (mine.length && leader !== null && state.players[leader].pile.length) {
        const worst = [...mine].sort((a, b) => nobleValue(a, mine) - nobleValue(b, mine))[0];
        const theirs = state.players[leader].pile;
        const best = [...theirs].sort((a, b) => nobleValue(b, theirs) - nobleValue(a, theirs))[0];
        yield { player: leader, mine: worst, theirs: best };
      }
      break;
    }
    default:
      yield {};
      break;
  }
}

// Flat heuristic bonuses for plays simulation can't price directly.
function sideValue(state, idx, cardUid, payload) {
  const def = actionOf(cardUid);
  const me = state.players[idx];
  const leader = leaderIdx(state, idx);
  switch (def.kind) {
    case 'support': return me.pile.filter((u) => nobleOf(u).color === def.color).length * 0.9;
    case 'flat': return 1.2;
    case 'foreign': return 0.7;
    case 'indifferent': return me.pile.some((u) => nobleOf(u).color === 'grey') ? 1.5 : 0.3;
    case 'tough': return payload.player === leader ? 1.6 : 0.8;
    case 'callous': case 'rush': return payload.player === leader ? 1.0 : 0.4;
    case 'drawSkip': return collectValue(state, idx) < 1 ? 2.2 : -1;
    case 'takeDiscard': return 0.5;
    case 'peekDiscard': return payload.player === leader ? 1.1 : 0.5;
    case 'clerical': case 'missingHeads': case 'missed': case 'twist': return 1.0;
    case 'swapHands': return me.hand.length <= 2 ? 0.8 : -0.5;
    case 'collectExtra': return 0.2;
    case 'scarlet': return -0.5;
    case 'freshHands': case 'forcedBreak': return -0.5;
    default: return 0;
  }
}

function choosePlay(view) {
  const idx = view.you;
  const state = estimatePosition(view);
  const base = state.skipCollect ? 0 : collectValue(state, idx);
  let best = null;
  let bestGain = 0.55; // threshold: don't burn cards for crumbs
  for (const cardUid of state.players[idx].hand) {
    for (const payload of candidates(state, idx, cardUid)) {
      try {
        checkPlay(state, idx, cardUid, payload);
      } catch (err) {
        if (err instanceof IllegalMove) continue;
        throw err;
      }
      const sim = structuredClone(state);
      playAction(sim, idx, cardUid, payload);
      const after = sim.skipCollect || sim.current !== idx ? 0 : collectValue(sim, idx);
      const gain = after - base + sideValue(state, idx, cardUid, payload);
      if (gain > bestGain) { bestGain = gain; best = { cardUid, payload }; }
    }
  }
  return best;
}

function resolveBotChoice(state, idx) {
  const c = state.pendingChoice;
  const me = state.players[idx];
  if (c.type === 'interrupt') {
    const play = !state.skipCollect && collectValue(state, state.current) >= 3;
    resolveChoice(state, idx, { play });
  } else if (c.type === 'clown') {
    resolveChoice(state, idx, { player: leaderIdx(state, idx) });
  } else if (c.type === 'discardAction') {
    const worst = [...me.hand].sort((a, b) => sideValue(state, idx, a, {}) - sideValue(state, idx, b, {}))[0];
    resolveChoice(state, idx, { card: worst });
  } else if (c.type === 'peekAdd') {
    const worst = [...c.options].sort((a, b) => nobleValue(a, [a]) - nobleValue(b, [b]))[0];
    resolveChoice(state, idx, { noble: worst });
  } else if (c.type === 'peekDiscard') {
    const tp = state.players[c.target];
    const best = [...tp.hand].sort((a, b) => sideValue(state, c.target, b, {}) - sideValue(state, c.target, a, {}))[0];
    resolveChoice(state, idx, { card: best });
  }
}

// One atomic bot decision. Returns true if it acted.
export function botStep(state, idx) {
  if (state.phase === 'gameover') return false;
  if (state.pendingChoice) {
    if (state.pendingChoice.player !== idx) return false;
    resolveBotChoice(state, idx);
    return true;
  }
  if (state.current !== idx) return false;
  if (state.phase === 'action') {
    const play = state.actionsLeft ? choosePlay(viewFor(state, idx)) : null;
    if (play) {
      playAction(state, idx, play.cardUid, play.payload);
    } else {
      endActionPhase(state, idx);
    }
    return true;
  }
  if (state.phase === 'collect') {
    doCollect(state, idx);
    return true;
  }
  return false;
}
