// The lesson changes only the opening deal. Every move, including Citizen
// Bot's two passes, goes through the normal engine and can be played back.
import { createGame } from './engine.js?v=20261220r';

export function createTutorial(name = 'You') {
  const state = createGame({
    players: [
      { id: 'you', name },
      { id: 'citizen', name: 'Citizen Bot', type: 'bot' },
    ],
    seed: 3991,
  });

  const figures = [...state.line, ...state.nobleDeck];
  state.line = ['martyr', 'regent', 'duke', 'guard', 'fast', 'guard2'].map(id => 'n:' + id);
  state.nobleDeck = figures.filter(uid => !state.line.includes(uid));

  const actions = [...state.actionDeck, ...state.players.flatMap(p => p.hand)];
  const [human, bot] = state.players;
  human.hand = ['buybacks', 'posted', 'finance-support', 'jet', 'wellness'].map(id => 'a:' + id + '#0');
  // Draws pop from the end. Keep the interrupt below the lesson's draws.
  state.actionDeck = ['a:algorithm#0', ...actions.filter(uid => !human.hand.includes(uid) && uid !== 'a:algorithm#0')];
  bot.hand = state.actionDeck.splice(-5);
  state.current = 0;
  state.log = ['Practice day. Six figures instead of the usual twelve. You go first.'];
  state.logNotes = [{ id: 1, day: 1 }];
  return state;
}
