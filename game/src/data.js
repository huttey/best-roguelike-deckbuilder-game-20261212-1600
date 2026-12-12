// ASHEN LEDGER data tables. Every headline count is a real generated table:
// 180 cards (6 schools x 30 forms), 72 enemies (12 bodies x 6 tiers),
// 60 relics (12 effects x 5 materials), 48 events (12 shrines x 4 omens),
// 15 floors of branching map. All of them enter play through rewards,
// shops, events and combat scaling.

export function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const ri = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
export const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
export function shuffle(rng, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- 180 cards -------------------------------------------------------------
// A school gives a card its rider; a form gives type, cost and size.
// Riders: ember=poison(burn), tide=draw, thorn=poison+weak, stone=block,
// gale=energy/weak, void=vulnerable.
export const SCHOOLS = [
  { id: 'ember', name: 'Ember', color: '#ff7a45', dark: '#5a2413', rider: 'burn' },
  { id: 'tide', name: 'Tide', color: '#4fc3e8', dark: '#123c4d', rider: 'draw' },
  { id: 'thorn', name: 'Thorn', color: '#8fd45a', dark: '#2c4a18', rider: 'venom' },
  { id: 'stone', name: 'Stone', color: '#d8b36a', dark: '#4d3a14', rider: 'guard' },
  { id: 'gale', name: 'Gale', color: '#c9a7ff', dark: '#3a2560', rider: 'gust' },
  { id: 'void', name: 'Void', color: '#ff6fa5', dark: '#4d1830', rider: 'doom' },
];
// [form, type, cost, base damage or block, hits, extra text seed]
const FORMS = [
  ['Jab', 'attack', 0, 4, 1], ['Slash', 'attack', 1, 7, 1], ['Lunge', 'attack', 1, 9, 1],
  ['Twin Fang', 'attack', 1, 4, 2], ['Heavy Arc', 'attack', 2, 15, 1], ['Flurry', 'attack', 2, 5, 3],
  ['Execution', 'attack', 2, 19, 1], ['Sunder', 'attack', 1, 6, 1], ['Pierce', 'attack', 1, 8, 1],
  ['Avalanche', 'attack', 3, 26, 1], ['Riposte', 'attack', 1, 5, 1], ['Volley', 'attack', 2, 6, 3],
  ['Ward', 'skill', 1, 8, 0], ['Bulwark', 'skill', 2, 16, 0], ['Sidestep', 'skill', 0, 4, 0],
  ['Aegis', 'skill', 2, 13, 0], ['Mend', 'skill', 1, 0, 0], ['Surge', 'skill', 0, 0, 0],
  ['Insight', 'skill', 1, 0, 0], ['Hex', 'skill', 1, 0, 0], ['Snare', 'skill', 1, 3, 0],
  ['Rally', 'skill', 1, 6, 0], ['Fortify', 'skill', 2, 11, 0], ['Flicker', 'skill', 0, 3, 0],
  ['Stance', 'power', 1, 0, 0], ['Covenant', 'power', 2, 0, 0], ['Tempo', 'power', 1, 0, 0],
  ['Grimoire', 'power', 2, 0, 0], ['Oath', 'power', 1, 0, 0], ['Cataclysm', 'attack', 3, 11, 3],
];

function riderText(school, form, type) {
  const r = school.rider;
  if (type === 'power') {
    return {
      burn: 'At turn start, ALL enemies gain 2 Burn.',
      draw: 'Draw +1 card each turn.',
      venom: 'At turn start, ALL enemies gain 1 Poison.',
      guard: 'Gain 3 Block at turn start.',
      gust: 'Gain +1 Energy each turn.',
      doom: 'ALL enemies are Vulnerable (+50% damage taken).',
    }[r];
  }
  if (form === 'Mend') return 'Heal 6 HP. Exhaust.';
  if (form === 'Surge') return 'Gain 1 Energy. Exhaust.';
  if (form === 'Insight') return 'Draw 2 cards.';
  if (form === 'Hex') return 'Apply 2 Vulnerable and 2 Weak.';
  const base = {
    burn: 'Apply 3 Burn (poison).',
    draw: 'Draw 1 card.',
    venom: 'Apply 2 Poison and 1 Weak.',
    guard: 'Gain 3 Block.',
    gust: 'Apply 2 Weak.',
    doom: 'Apply 2 Vulnerable.',
  }[r];
  if (type === 'attack') return base;
  if (r === 'guard') return 'Stone blocks hardest.';
  return base + ' ' + { burn: 'Apply 2 Burn to a random enemy.', draw: 'Draw 1 more card.', venom: 'Apply 2 Poison to a random enemy.', gust: 'Gain 1 Energy.', doom: 'Apply 1 Vulnerable to ALL enemies.' }[r];
}

export const CARDS = [];
for (const school of SCHOOLS) {
  FORMS.forEach(([form, type, cost, base, hits], fi) => {
    const si = SCHOOLS.indexOf(school);
    // Small deterministic school tilt so no two schools play identically.
    const dmg = type === 'attack' ? base + (school.id === 'ember' ? 1 : school.id === 'void' ? 2 : 0) : 0;
    const blk = type === 'skill' && base > 0 ? base + (school.id === 'stone' ? 3 : 0) : 0;
    const rarity = cost >= 3 || fi >= 24 ? 'rare' : cost === 2 || fi % 5 === 4 ? 'uncommon' : 'common';
    CARDS.push({
      id: `${school.id}-${form.toLowerCase().replace(/ /g, '-')}`,
      name: `${school.name} ${form}`, school: school.id, form, type, cost,
      dmg, hits, blk, rarity,
      text: (type === 'attack' ? `Deal ${dmg}${hits > 1 ? ` x ${hits}` : ''} damage. ` : blk ? `Gain ${blk} Block. ` : '')
        + riderText(school, form, type),
    });
  });
}
export const cardById = (id) => CARDS.find((c) => c.id === id);
export const STARTER_DECK = [
  'ember-slash', 'ember-slash', 'stone-slash', 'gale-jab', 'void-pierce',
  'stone-ward', 'stone-ward', 'tide-ward', 'thorn-snare', 'ember-ward',
];

// ---- 72 enemies ------------------------------------------------------------
// 12 bodies (shape + intent pattern) x 6 tiers (name prefix + scaling).
export const BODIES = [
  { name: 'Cinder Hound', shape: 'hound', hp: 34, atk: 8, pattern: ['atk', 'atk', 'buff'] },
  { name: 'Ledger Wraith', shape: 'wraith', hp: 28, atk: 7, pattern: ['debuff', 'atk', 'atk'] },
  { name: 'Brass Sentinel', shape: 'sentinel', hp: 48, atk: 9, pattern: ['blk', 'atk', 'atk'] },
  { name: 'Mire Toad', shape: 'toad', hp: 40, atk: 7, pattern: ['atk', 'debuff', 'blk'] },
  { name: 'Glass Moth', shape: 'moth', hp: 24, atk: 6, pattern: ['atk', 'buff', 'atk'] },
  { name: 'Thorn Revenant', shape: 'revenant', hp: 42, atk: 10, pattern: ['atk', 'blk', 'atk'] },
  { name: 'Tide Serpent', shape: 'serpent', hp: 44, atk: 9, pattern: ['atk', 'atk', 'debuff'] },
  { name: 'Ash Golem', shape: 'golem', hp: 58, atk: 11, pattern: ['blk', 'atk', 'buff'] },
  { name: 'Void Acolyte', shape: 'acolyte', hp: 30, atk: 8, pattern: ['buff', 'atk', 'debuff'] },
  { name: 'Storm Roc', shape: 'roc', hp: 38, atk: 10, pattern: ['atk', 'atk', 'atk'] },
  { name: 'Crypt Spider', shape: 'spider', hp: 32, atk: 8, pattern: ['debuff', 'atk', 'buff'] },
  { name: 'Ember Knight', shape: 'knight', hp: 52, atk: 11, pattern: ['atk', 'blk', 'buff'] },
];
export const TIERS = [
  { name: '', hpMul: 0.95, atkAdd: 0 }, { name: 'Ashen ', hpMul: 1.3, atkAdd: 2 },
  { name: 'Gilded ', hpMul: 1.7, atkAdd: 4 }, { name: 'Dread ', hpMul: 2.15, atkAdd: 7 },
  { name: 'Ancient ', hpMul: 2.65, atkAdd: 9 }, { name: 'Sovereign ', hpMul: 3.3, atkAdd: 12 },
];
export const ENEMIES = [];
TIERS.forEach((tier, ti) => {
  BODIES.forEach((body, bi) => {
    ENEMIES.push({
      id: `e${ti}-${bi}`, name: tier.name + body.name, shape: body.shape, tier: ti,
      hp: Math.round(body.hp * tier.hpMul), atk: Math.max(3, body.atk + tier.atkAdd),
      pattern: body.pattern,
    });
  });
});
export const BOSS = { id: 'boss', name: 'The Final Auditor', shape: 'auditor', tier: 5, hp: 365, atk: 20, pattern: ['atk', 'buff', 'atk', 'debuff', 'atk', 'blk'] };

// ---- 60 relics -------------------------------------------------------------
// 12 effects x 5 materials; material scales the number.
const RELIC_EFFECTS = [
  ['Heart', 'maxhp', (m) => `+${6 + m * 4} Max HP and heal that much.`],
  ['Bell', 'energy', (m) => (m >= 3 ? '+1 Energy every turn.' : 'Start each combat with +1 Energy.')],
  ['Lens', 'draw', (m) => (m >= 3 ? 'Draw +1 card every turn.' : 'Draw +2 cards on turn 1.')],
  ['Fang', 'strength', (m) => `+${1 + Math.floor(m / 2)} Strength in every combat.`],
  ['Shell', 'block', (m) => `Gain ${2 + m} Block at the start of each turn.`],
  ['Coin', 'gold', (m) => `+${15 + m * 10}% gold from combat.`],
  ['Flask', 'heal', (m) => `Heal ${3 + m * 2} HP after each combat.`],
  ['Spike', 'thorns', (m) => `Attackers take ${2 + m} damage.`],
  ['Candle', 'burn', (m) => `ALL enemies start combat with ${2 + m * 2} Burn.`],
  ['Anchor', 'startblock', (m) => `Start each combat with ${6 + m * 4} Block.`],
  ['Key', 'discount', (m) => `Shop prices -${10 + m * 5}%.`],
  ['Mirror', 'vuln', (m) => `ALL enemies start combat with ${1 + Math.floor(m / 2)} Vulnerable.`],
];
const MATERIALS = ['Bone', 'Copper', 'Silver', 'Gilt', 'Starmetal'];
export const RELICS = [];
RELIC_EFFECTS.forEach(([noun, effect, text], ei) => {
  MATERIALS.forEach((mat, mi) => {
    RELICS.push({ id: `r${ei}-${mi}`, name: `${mat} ${noun}`, effect, mat: mi, text: text(mi) });
  });
});

// ---- 48 events -------------------------------------------------------------
const SHRINES = [
  'Shrine of Cinders', 'Drowned Tollbooth', 'Mirror Stair', 'The Kind Creditor',
  'Well of Receipts', 'Hollow Bell Tower', 'Garden of Knives', 'The Sleeping Cartographer',
  'Altar of Small Hours', 'Flooded Vault', 'The Polite Executioner', 'Choir of Ash',
];
const OMENS = ['at Dawn', 'in Rain', 'Under a Red Moon', 'at Closing Time'];
export const EVENTS = [];
SHRINES.forEach((shrine, si) => {
  OMENS.forEach((omen, oi) => {
    EVENTS.push({
      id: `ev${si}-${oi}`, name: `${shrine} ${omen}`,
      flavour: [
        'A ledger lies open. Your name is already written, the amount left blank.',
        'Something here trades fairly. Fair is not the same as kind.',
        'The air smells of ink and hot iron. A price is posted. It is honest.',
        'A voice reads your balance aloud, then waits for your answer.',
      ][oi],
      gold: 35 + si * 4 + oi * 12, hpCost: 6 + oi * 2 + (si % 4),
    });
  });
});

export const COUNTS = { cards: CARDS.length, enemies: ENEMIES.length, floors: 15, relics: RELICS.length, events: EVENTS.length };
export const TITLE = `ASHEN LEDGER — ${COUNTS.cards} cards · ${COUNTS.enemies} enemies · ${COUNTS.floors} floors · ${COUNTS.relics} relics · ${COUNTS.events} events`;
