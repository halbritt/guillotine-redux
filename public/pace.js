import { botStep } from '../shared/ai.js?v=20261220s';

export const actingSeat = state => state.pendingChoice?.player ?? state.current;

// The timer and Skip wait use the same moves. Check the seat again on every
// decision, including private interrupts in the middle of another turn.
export function advanceBots(state) {
  const day = state.day;
  while (state.day === day && state.phase !== 'gameover') {
    const seat = actingSeat(state);
    const before = state.version;
    if (state.players[seat].type !== 'bot' || !botStep(state, seat) || state.version === before) return;
  }
}
