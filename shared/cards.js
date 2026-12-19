// Card definitions for Guillotine Redux.
// Deck math, points and effects mirror Guillotine (WotC, 1998) 1:1;
// see direction-art.md. Owner chose the real-names roster (2026-12-18).
// Grey "People" cards never carry real names, per the tone guardrails.

export const CATEGORIES = {
  purple: { label: 'Tech Royalty', glyph: '♛', support: 'Offshore Support' },
  blue: { label: 'Media Priesthood', glyph: '📡', support: "Congregation's Support" },
  green: { label: 'Political Puppets', glyph: '🏛', support: "Lobbyists' Support" },
  red: { label: 'Finance & Muscle', glyph: '🏦', support: "Finance Bros' Support" },
  grey: { label: 'The People', glyph: '⌂', support: null },
};

// noble effect codes:
// endDay, drawAction, collectNext, blockFront, collectDeckTop,
// spy, addNobleBack, clown, discardAction, pair (via id), guards/tragic (via pts tag)
const N = (id, name, title, color, pts, effect = null, fx = '') =>
  ({ id, name, title, color, pts, effect, fx });

export const NOBLES = [
  // Purple — Tech & Platform Royalty (15)
  N('king', 'Elon Musk', 'Rocket Emperor', 'purple', 5),
  N('marie', 'Jeff Bezos', 'Emperor of Everything', 'purple', 5),
  N('regent', 'Mark Zuckerberg', 'Metaverse Regent', 'purple', 4),
  N('robespierre', 'Sam Altman', 'Prophet of the Machine God', 'purple', 3, 'endDay', 'The day ends after he is deposed.'),
  N('duke', 'Larry Ellison', 'Duke of Databases', 'purple', 3),
  N('baron', 'Bill Gates', 'Baron of Windows', 'purple', 3),
  N('count', 'Larry Page', 'Count of Queries', 'purple', 2, 'pair', 'Worth +2 more with Sergey Brin.'),
  N('countess', 'Sergey Brin', 'Countess of Queries', 'purple', 2, 'pair', 'Worth +2 more with Larry Page.'),
  N('lord', 'Jensen Huang', 'Lord of GPUs', 'purple', 2, 'drawAction', 'Draw an extra Action card.'),
  N('lady', 'Sheryl Sandberg', 'Lady of Engagement', 'purple', 2, 'drawAction', 'Draw an extra Action card.'),
  N('fast', 'Peter Thiel', 'The Fast Noble', 'purple', 2, 'collectNext', 'Also depose the next figure in line.'),
  N('waiting', 'Sundar Pichai', 'Manager in Waiting', 'purple', 1, 'drawAction', 'Draw an extra Action card.'),
  N('cartographer', 'Jack Dorsey', 'Cartographer of the Timeline', 'purple', 1),
  N('coiffeur', 'Adam Neumann', 'Vibe Coiffeur', 'purple', 1),
  N('pissboy', 'Chief of Staff', 'to the Founder', 'purple', 1),
  // Blue — Media Priesthood (7)
  N('cardinal', 'Rupert Murdoch', 'Cardinal of Cable', 'blue', 5),
  N('archbishop', 'Joe Rogan', 'Archbishop of the Long Podcast', 'blue', 4),
  N('badnun', 'Kim Kardashian', 'Bad Nun of Influence', 'blue', 3),
  N('bishop', 'Tucker Carlson', 'Bishop of Outrage', 'blue', 2),
  N('heretic', 'Logan Paul', 'The Heretic', 'blue', 2),
  N('priest', 'Joel Osteen', 'Pastor of Prosperity', 'blue', 1),
  N('priest2', 'Tony Robbins', 'High Priest of Hustle', 'blue', 1),
  // Green — Political Puppets & Enablers (10)
  N('governor', 'Greg Abbott', 'The Governor', 'green', 4),
  N('mayor', 'Eric Adams', 'The Mayor', 'green', 3),
  N('councilman', 'Joe Manchin', 'The Swing Councilman', 'green', 3),
  N('judge', 'Clarence Thomas', 'Unpopular Judge', 'green', 2, 'blockFront', 'No Action in step 1 while at the front. Interrupts are allowed.'),
  N('judge2', 'Samuel Alito', 'Unpopular Judge', 'green', 2, 'blockFront', 'No Action in step 1 while at the front. Interrupts are allowed.'),
  N('tax', 'Grover Norquist', 'Keeper of Loopholes', 'green', 2),
  N('landlord', 'Stephen Ross', 'The Land Lord', 'green', 2),
  N('rival', 'Ron DeSantis', 'Rival Executioner', 'green', 1, 'collectDeckTop', 'Also depose the top figure from the deck.'),
  N('sheriff', 'Joe Arpaio', 'The Sheriff', 'green', 1),
  N('sheriff2', 'David Clarke', 'The Sheriff', 'green', 1),
  // Red — Finance, Property & Private Muscle (11)
  N('guard', 'Private Security', 'Detail', 'red', 'guards', null, 'Each is worth the number of Security Details you hold.'),
  N('guard2', 'Private Security', 'Detail', 'red', 'guards', null, 'Each is worth the number of Security Details you hold.'),
  N('guard3', 'Private Security', 'Detail', 'red', 'guards', null, 'Each is worth the number of Security Details you hold.'),
  N('guard4', 'Private Security', 'Detail', 'red', 'guards', null, 'Each is worth the number of Security Details you hold.'),
  N('guard5', 'Private Security', 'Detail', 'red', 'guards', null, 'Each is worth the number of Security Details you hold.'),
  N('spy', 'Erik Prince', 'Master of Mercenaries', 'red', 4, 'spy', 'Slips to the back whenever an Action card is played.'),
  N('general', 'Jamie Dimon', 'General of the Banks', 'red', 4, 'addNobleBack', 'Add a figure from the deck to the back of the line.'),
  N('colonel', 'Stephen Schwarzman', 'Colonel of Buyouts', 'red', 3),
  N('captain', 'Ken Griffin', 'Captain of the Citadel', 'red', 2, 'addNobleBack', 'Add a figure from the deck to the back of the line.'),
  N('lieutenant', 'David Solomon', 'Lieutenant of Leverage', 'red', 2),
  N('lieutenant2', 'Larry Fink', 'Lieutenant of Index Funds', 'red', 2),
  // Grey — The People (7, negative; never real names)
  N('tragic', 'The Whistleblower', 'Tragic Figure', 'grey', 'tragic', null, 'Worth −1 for each grey card you hold.'),
  N('hero', 'The Striking Nurse', 'Hero of the People', 'grey', -3),
  N('clown', 'The Laid-Off Mascot', 'The Clown', 'grey', -2, 'clown', 'Place him in another player\'s pile.'),
  N('innocent', 'The Evicted Tenant', 'Innocent Victim', 'grey', -1, 'discardAction', 'Discard an Action card.'),
  N('martyr', 'The Gig Courier', 'Martyr', 'grey', -1),
  N('martyr2', 'The Warehouse Picker', 'Martyr', 'grey', -1),
  N('martyr3', 'The Burned-Out Teacher', 'Martyr', 'grey', -1),
];

// action effect kinds (see engine.js for semantics + payload shapes):
// moveF/moveB {mode:'exact'|'upto', dist, color?, extraAction?}  target: noble
// toFront {match:'any'|'marie'|'blue'|'guard'}                   target: noble ('any' only needs uid)
// collectExtra, afterYou(player), discardNoble(noble), rearrange4(order),
// frontToBack, replaceNoble(noble), shuffleFirst5, escape, reverseLine,
// redealLine, shuffleLine, addNobles{n}, peekAdd, takeDiscard(action uid),
// drawSkip{draw}, freshHands, support{color}, flat{n}, indifferent,
// foreign, tough(player), callous(player), rush(player), twist(player+faceup uid),
// missingHeads(player), missed(player), clerical(player, mine, theirs),
// peekDiscard(player, count) -> pending choice, forcedBreak, swapHands(player),
// scarlet
const A = (id, name, text, kind, opts = {}) => ({ id, name, text, kind, ...opts });

export const ACTIONS = [
  A('viral', 'Viral Thread', 'Move a figure forward exactly 4 places.', 'moveF', { mode: 'exact', dist: 4, copies: 2, line: true }),
  A('martyr-complex', 'Martyr Complex', 'Move a figure forward exactly 3 places.', 'moveF', { mode: 'exact', dist: 3, line: true }),
  A('trending', 'Trending for the Wrong Reasons', 'Move a figure forward up to 3 places.', 'moveF', { mode: 'upto', dist: 3, line: true }),
  A('pushed', 'Pushed by the Algorithm', 'Move a figure forward exactly 2 places.', 'moveF', { mode: 'exact', dist: 2, copies: 2, line: true }),
  A('posted', "Posted Through It", 'Move a figure forward up to 2 places.', 'moveF', { mode: 'upto', dist: 2, copies: 2, line: true }),
  A('margin', 'Margin Call', 'Move a red (Finance) figure forward up to 2 places.', 'moveF', { mode: 'upto', dist: 2, color: 'red', line: true }),
  A('photoop', 'Photo-Op Pride', 'Move a green (Puppet) figure forward up to 2 places.', 'moveF', { mode: 'upto', dist: 2, color: 'green', line: true }),
  A('keynote', 'Keynote Majesty', 'Move a purple (Tech) figure forward up to 2 places.', 'moveF', { mode: 'upto', dist: 2, color: 'purple', line: true }),
  A('hotmic', 'Hot-Mic Stumble', 'Move a figure forward exactly 1 place.', 'moveF', { mode: 'exact', dist: 1, copies: 2, line: true }),
  A('wellness', 'Wellness Retreat', 'Move a figure backward up to 3 places.', 'moveB', { mode: 'upto', dist: 3, line: true }),
  A('friend', 'Friend of the Founder', 'Move a figure backward up to 2 places.', 'moveB', { mode: 'upto', dist: 2, copies: 2, line: true }),
  A('redcarpet', 'Tripped on the Red Carpet', 'Move a figure backward exactly 1 place, then play another Action card.', 'moveB', { mode: 'exact', dist: 1, extraAction: true, copies: 2, line: true }),
  A('subscriptions', 'Let Them Eat Subscriptions', 'Move Jeff Bezos to the front of the line.', 'toFront', { match: 'marie', line: true }),
  A('congregation-lost', 'Lost the Congregation', 'Move a blue (Media) figure to the front of the line.', 'toFront', { match: 'blue', line: true }),
  A('security-front', 'Security! To the Front', 'Move a Private Security Detail to the front of the line.', 'toFront', { match: 'guard', line: true }),
  A('double', 'Double Indictment Feature', 'Depose an extra figure this turn.', 'collectExtra', { copies: 2, line: true }),
  A('afteryou', 'After You, I Insist', 'The front figure goes into another player\'s pile.', 'afterYou', { line: true }),
  A('crowd', 'The Crowd Chants a Name', 'Move any figure to the front of the line.', 'toFront', { match: 'any', line: true }),
  A('taxhaven', 'Fled to a Tax Haven', 'Discard any 1 figure from the line.', 'discardNoble', { line: true }),
  A('moderators', 'Opinionated Moderators', 'Rearrange the first 4 figures in line.', 'rearrange4', { line: true }),
  A('parachute', 'Golden Parachute', 'The front figure floats to the back of the line.', 'frontToBack', { line: true }),
  A('rebrand', 'Rebrand', 'Discard 1 figure and replace it from the deck.', 'replaceNoble', { line: true }),
  A('doomscroll', 'Doomscroll Shuffle', 'Shuffle the first 5 figures in line.', 'shuffleFirst5', { copies: 2, line: true }),
  A('yacht', 'Emergency Yacht', 'Shuffle the line; 2 figures slip away (discarded).', 'escape', { line: true }),
  A('perpwalk', 'The Perp Walk, Reversed', 'Reverse the line.', 'reverseLine', { line: true }),
  A('crash', 'Market Crash', 'Return the line to the deck, shuffle, and redeal.', 'redealLine', { line: true }),
  A('algorithm', 'Algorithm Update', 'Shuffle the line on your turn or just after a rival plays an Action.', 'shuffleLine', { line: true }),
  A('jet', 'Extra Private Jet', 'Add 3 figures from the deck to the back of the line.', 'addNobles', { n: 3, copies: 2, line: true }),
  A('ipo', 'Fashionably Late IPO', 'Look at the top 3 figures; add 1 to the back of the line.', 'peekAdd', { line: true }),
  A('leaked', 'Leaked from the Archive', 'Take an Action card from the discard pile.', 'takeDiscard', {}),
  A('lobbying', 'Lobbying Retreat', 'Draw 3 Action cards. Depose no figure this turn.', 'drawSkip', { draw: 3, copies: 2 }),
  A('outage', 'Server Outage', 'Everyone discards their hand and draws 5 fresh Action cards.', 'freshHands', {}),
  A('locked', 'Locked Replies', 'Play face-up in front of any player. While it stands, nobody may play cards that change the line.', 'callous', { persistent: true }),
  A('minutes', 'Missing Board Minutes', 'A rival loses a random figure from their pile.', 'missingHeads', {}),
  A('appeal', 'Appeal Granted!', 'A rival\'s last deposed figure returns to the back of the line.', 'missed', { line: true }),
  A('ratiod', "Ratio'd", 'Play in front of a player. They score −2.', 'tough', { persistent: true }),
  A('community-note', 'Community Note', 'Discard a face-up Action card in front of any player.', 'twist', {}),
  A('embargoed', 'Embargoed', 'A rival may not play an Action card on their next turn.', 'rush', {}),
  A('accounting', 'Accounting Error', 'Trade one of your figures for one of a rival\'s.', 'clerical', {}),
  A('board-confidence', 'Board Loses Confidence', 'Look at a rival\'s hand and remove 1 card.', 'peekDiscard', { count: 1 }),
  A('pto', 'Mandatory PTO', 'All players discard 1 random Action card.', 'forcedBreak', {}),
  A('succession', 'Succession Fight', 'Look at a rival\'s hand and remove 2 cards.', 'peekDiscard', { count: 2 }),
  A('databroker', 'Data Broker Deal', 'Swap hands with another player.', 'swapHands', {}),
  A('finance-support', "Finance Bros' Support", '+1 for each red figure you hold.', 'support', { color: 'red', persistent: true }),
  A('lobby-support', "Lobbyists' Support", '+1 for each green figure you hold.', 'support', { color: 'green', persistent: true }),
  A('church-support', "Congregation's Support", '+1 for each blue figure you hold.', 'support', { color: 'blue', persistent: true }),
  A('numb', 'Numb Public', 'Grey figures score +1 each instead of their printed value.', 'indifferent', { persistent: true }),
  A('buybacks', 'Fountain of Buybacks', '+2 points.', 'flat', { n: 2, persistent: true }),
  A('offshore', 'Offshore Support', 'Draw a card whenever you depose a purple figure.', 'foreign', { persistent: true }),
  A('benefactor', 'The Mysterious Benefactor', 'The day ends after your turn.', 'scarlet', { line: true }),
];

export const NOBLE_BY_ID = Object.fromEntries(NOBLES.map((c) => [c.id, c]));
export const ACTION_BY_ID = Object.fromEntries(ACTIONS.map((c) => [c.id, c]));
export const TOTAL_ACTIONS = ACTIONS.reduce((s, c) => s + (c.copies || 1), 0);

