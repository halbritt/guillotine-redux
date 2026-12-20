// Every score stays visible. When five columns won't fit, each score
// selects a full-width player panel without choosing a target or a card.
import { icon } from './ui.js?v=20261220q';

export function playerName(p) {
  return p.type === 'bot' ? p.name.replace(/[ -]bot$/i, '') : p.name;
}

export function seatLabels(players, compact) {
  const labels = players.map(p => {
    if (p.isYou) return 'You';
    const name = playerName(p);
    const words = name.split(/[\s-]+/).filter(Boolean);
    if (!compact) return words[0] || name;
    if (words.length < 2) return Array.from(name).slice(0, 3).join('');
    return words.slice(0, 3).map(word => Array.from(word)[0]).join('').toUpperCase();
  });
  return labels.map((label, i) => {
    const same = labels.filter(value => value.toLowerCase() === label.toLowerCase());
    return !players[i].isYou && (same.length > 1 || /^#\d+$/.test(label)) ? '#' + (i + 1) : label;
  });
}

export function createSeatBar(bar, nav, onModeChange) {
  let selected = 0;
  let labels = [], short = [];
  function show(index) {
    if (!nav.children[index]) return;
    selected = index;
    for (const [i, button] of [...nav.children].entries()) {
      bar.children[i].hidden = !nav.hidden && i !== index;
      button.tabIndex = i === index ? 0 : -1;
      button.setAttribute('aria-pressed', String(i === index));
    }
  }

  function layout() {
    const n = bar.childElementCount;
    if (!n || !bar.clientWidth) return;
    const single = bar.clientWidth / n < 11.7 * parseFloat(getComputedStyle(bar).fontSize);
    const focused = nav.contains(document.activeElement);
    const chip = document.activeElement.closest('.player-chip');
    if (single && nav.hidden && chip) selected = Number(chip.dataset.seat);
    nav.hidden = !single;
    bar.classList.toggle('single-seat', single);
    show(selected);
    if (!single) {
      if (focused) bar.children[selected].querySelector('.scoreBtn').focus({ preventScroll: true });
      return;
    }
    const names = [...nav.querySelectorAll('.seat-label')];
    for (const options of [labels, short]) {
      names.forEach((name, i) => { name.textContent = options[i]; });
      if (!names.some(el => el.scrollWidth > el.clientWidth)) break;
    }
    names.forEach((name, i) => {
      const button = nav.children[i];
      const description = button.dataset.description;
      const label = name.textContent;
      button.setAttribute('aria-label', 'Show ' + (description.startsWith(label) ? '' : label + ', ') + description);
    });
  }

  nav.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (button) show(Number(button.dataset.showSeat));
  });
  nav.addEventListener('keydown', e => {
    const i = Number(e.target.dataset.showSeat);
    const n = bar.childElementCount;
    const index = { ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[e.key];
    if (index === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    show(index);
    nav.children[index].focus({ preventScroll: true });
  });

  // A sideways swipe over a pile belongs to the cards in that pile.
  let start;
  bar.addEventListener('touchstart', e => {
    start = !nav.hidden && e.touches.length === 1 && !e.target.closest('.pile-row') ? e.touches[0] : null;
  }, { passive: true });
  // Stop a horizontal fling here. Otherwise the browser can use the next
  // tap to stop scrolling instead of activating the score that was tapped.
  bar.addEventListener('touchmove', e => {
    if (!start || e.touches.length !== 1 || !e.cancelable) return;
    const dx = e.touches[0].clientX - start.clientX;
    const dy = e.touches[0].clientY - start.clientY;
    if (Math.abs(dx) > 1.5 * Math.abs(dy)) e.preventDefault();
  }, { passive: false });
  bar.addEventListener('touchcancel', () => { start = null; });
  bar.addEventListener('touchend', e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > 44 && Math.abs(dx) > 1.5 * Math.abs(dy)) show(selected - Math.sign(dx));
  }, { passive: true });
  // Switching to one seat changes the bar's height. Handle rotation
  // immediately, but avoid resizing the bar inside its own observer.
  function resize() {
    const wasHidden = nav.hidden;
    layout();
    if (nav.hidden !== wasHidden) onModeChange();
  }
  window.addEventListener('resize', resize);
  new ResizeObserver(() => requestAnimationFrame(resize)).observe(bar);

  function render(v, changed) {
    if (changed || selected >= v.players.length) selected = v.current;
    labels = seatLabels(v.players, false);
    short = seatLabels(v.players, true);
    nav.replaceChildren(...v.players.map((p, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.showSeat = i;
      const chip = bar.children[i];
      chip.id = 'seat' + i;
      button.setAttribute('aria-controls', chip.id);
      const target = chip.querySelector('button.targetable');
      const current = i === v.current && v.phase !== 'gameover';
      if (current) button.setAttribute('aria-current', 'true');
      if (target) button.classList.add('has-target');
      const points = Math.abs(p.score) === 1 ? 'point' : 'points';
      button.dataset.description = `${p.name}, ${p.score} ${points}${current ? ', current turn' : ''}${target ? ', available target' : ''}`;
      const name = document.createElement('span');
      name.className = 'seat-label';
      const score = document.createElement('strong');
      if (target || current) score.innerHTML = icon(target ? 'target' : 'play');
      score.append(String(p.score));
      button.append(name, score);
      return button;
    }));
    layout();
  }

  return { render, show };
}
