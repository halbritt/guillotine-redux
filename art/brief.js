// Local art desk only. This file and the prompt records do not ship to browsers.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const credits = JSON.parse(readFileSync(new URL('./portraits.json', import.meta.url), 'utf8'));

export function portraitBrief(cardId) {
  const picture = Object.values(credits.pictures).find(p => p.cards.includes(cardId));
  if (!picture) throw new Error(`No portrait record for ${cardId}`);
  const { color, brief, styleReference, revision } = picture;
  const prompt = [
    color === 'grey' ? credits.newsprint : credits.press,
    credits.palette[color],
    brief,
    styleReference && credits.styleInstruction,
    revision,
  ].filter(Boolean).join(' ');
  return { prompt, styleReference };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const id = process.argv[2];
  if (!Object.values(credits.pictures).some(p => p.cards.includes(id))) {
    console.error('Supply a noble id, for example node art/brief.js regent');
    process.exitCode = 1;
  } else {
    const { prompt, styleReference } = portraitBrief(id);
    if (styleReference) console.error(`Style reference in originals: ${credits.styleSources[styleReference].sourceFile}`);
    console.log(prompt);
  }
}
