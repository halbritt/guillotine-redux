export const icon = name => `<svg class="icon" aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`;
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Distinct silhouettes keep the categories legible without color or emoji fonts.
export const symbols = {
  purple: ['Tech', 'M3 6l5 5 4-8 4 8 5-5-3 11H6zM6 21h12'],
  blue: ['Media', 'M8 20l4-11 4 11M9 17h6M8 5q-4 4 0 8M16 5q4 4 0 8M5 2q-7 7 0 14M19 2q7 7 0 14M12 8v1'],
  green: ['Politics', 'M2 12h20M3 20h18M6 15v3m4-3v3m4-3v3m4-3v3M5 12a7 7 0 0 1 14 0M12 4V2'],
  red: ['Finance', 'M3 3h18v18H3zM7 12a5 5 0 1 1 10 0 5 5 0 1 1-10 0M12 12V8m0 4 4 2m-4-2-4 2'],
  grey: ['People', 'M2 12 12 3l10 9M5 10v11h5v-7h4v7h5V10'],
};
export const glyph = path => `<svg viewBox="0 0 24 24" class="glyph" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>`;
export const chain = glyph('M10 8l4-4a4 4 0 0 1 6 6l-4 4M8 10l-4 4a4 4 0 0 0 6 6l4-4M8 16l8-8');

export const signed = n => n > 0 ? '+' + n : String(n);

export const NEED_PLAYER = ['afterYou', 'tough', 'callous', 'rush', 'swapHands', 'missingHeads', 'missed', 'peekDiscard'];

export function trickType(c) {
  if (c.persistent) return ['shield', 'Stays in play'];
  if (c.effect === 'moveF' || c.effect === 'toFront') return ['right', 'Forward'];
  if (c.effect === 'moveB' || c.effect === 'frontToBack') return ['left', 'Back'];
  if (c.effect === 'scarlet') return ['sun', 'End day'];
  if (c.effect === 'collectExtra') return ['plus', 'Depose twice'];
  if (c.effect === 'clerical' || c.effect === 'swapHands') return ['repeat', 'Trade'];
  if (NEED_PLAYER.includes(c.effect) || c.effect === 'twist') return ['target', 'Target'];
  if (c.effect === 'peekAdd' || c.effect === 'addNobles') return ['plus', 'Add to line'];
  if (c.effect === 'discardNoble' || c.effect === 'replaceNoble') return ['target', 'Target'];
  if (c.effect.startsWith('shuffle')) return ['shuffle', 'Shuffle'];
  return c.line ? ['repeat', 'Change line'] : ['cards', 'Hand'];
}
