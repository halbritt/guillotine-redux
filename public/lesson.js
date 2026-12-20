import { portraits } from '../shared/portraits.js';
import { esc, icon } from './ui.js?v=20261220t';

// The practice deal has three human turns. Derive the lesson from the public
// pile and the current selection so Cancel always goes back to the right cue.
export function lessonStep(view, selection, reviewing, manual) {
  const count = view.players[0].pile.length;
  if (view.day > 1) return { complete: true };
  if (view.current !== 0) {
    return { turn: count, goal: 'Citizen Bot’s turn', cue: manual
      ? 'Choose Next step to see the bot’s next move.'
      : 'Watch the front of the line. The Log shows each move.' };
  }
  const turn = count + 1;
  const goal = ['Change the line', 'Save a trick', 'Collect two figures'][count];
  const step = (cue, target) => ({ turn, goal, cue, target });
  const collecting = view.phase === 'collect';
  if (reviewing) {
    const cue = !collecting ? 'Confirm the move. You still get to collect this turn.'
      : count < 2 ? 'Confirm to score the front figure and draw a new trick.'
      : 'Check both values. Confirm to collect the pair and end the day.';
    return step(cue, 'confirm');
  }
  if (collecting) return step([
    'Depose Larry Ellison for +3. Your draw is automatic.',
    'Depose Mark Zuckerberg for +4. You kept all your tricks.',
    'Depose Peter Thiel. He takes the next Private Security card with him.',
  ][count], 'collect');
  if (count) return step(count === 1
    ? 'Larry scored +3. Choose Skip Action to keep your tricks.'
    : 'Choose Skip Action. Peter Thiel can collect two cards at once.', 'skip');
  if (selection?.noble) return step('Choose 2 to move Larry from third to first.', 'distance');
  if (selection) return step('Choose Larry Ellison, third from the front.', 'figure');
  return step('Avoid −1. Choose Posted Through It (2) in your hand.', 'trick');
}

export function practiceSummary(player) {
  const pile = player.pile.map(card =>
    `<img width="44" height="44" alt="${esc(card.name)}" src="${portraits[card.uid.slice(2)].src}">`
  ).join('');
  return `<div class="practice-pile">${pile}</div>
    <div id="coachCue"><strong>Practice complete. ${player.score} points</strong>
      You moved a figure, saved a trick and collected a pair. The highest score after Day 3 wins.</div>`;
}

export function practiceCue({ turn, goal, cue }) {
  return `<div id="coachCue"><strong><span>Practice ${turn} / 3</span>${esc(goal)}</strong>
    ${esc(cue)}</div>`;
}

export function guideTarget(coach, target, focus) {
  const next = target === 'distance'
    ? [...document.querySelector('#controls').children].find(button => button.textContent === '2')
    : document.querySelector({
      trick: '#hand [data-card="a:posted#0"]',
      figure: '#line [data-card="n:duke"]',
      confirm: '#confirmMove',
      skip: '#controls .ghost',
      collect: '#controls .primary',
    }[target]);
  if (!next) return;
  next.classList.add('lesson-next');
  next.setAttribute('aria-describedby', target === 'confirm' ? 'consequence coachCue' : 'coachCue');
  next.insertAdjacentHTML('afterbegin', '<span class="next-label" aria-hidden="true">Next</span>');
  if (!next.dataset.card) return;
  // Locating the card should never spend it or choose a target.
  const locate = document.createElement('button');
  locate.id = 'findLessonCard';
  locate.className = 'nav-btn';
  locate.type = 'button';
  locate.innerHTML = icon('target') + 'Find card';
  locate.onclick = () => focus(next);
  coach.append(locate);
}
