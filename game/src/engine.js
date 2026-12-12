// ASHEN LEDGER engine: pure run/combat logic, no DOM. The browser UI and
// the node simulation test both drive this same code.
import { mulberry, ri, pick, shuffle, CARDS, ENEMIES, RELICS, EVENTS, BOSS, cardById, STARTER_DECK } from './data.js';

export const NODE_TYPES = ['combat', 'elite', 'shop', 'rest', 'event', 'treasure'];

// 15 floors, 3-4 nodes per floor, edges to the next floor, boss on floor 15.
// Floor 1 is always combat, floor 8 always treasure/rest mix, 14 rest-leaning.
export function genMap(rng) {
  const floors = [];
  for (let f = 0; f < 15; f++) {
    if (f === 14) { floors.push([{ id: 'f14-0', floor: f, col: 1, type: 'boss', next: [] }]); continue; }
    const n = f === 0 ? 3 : ri(rng, 3, 4);
    const row = [];
    for (let c = 0; c < n; c++) {
      let type;
      const roll = rng();
      if (f === 0) type = 'combat';
      else if (f === 7) type = c % 2 ? 'treasure' : 'rest';
      else if (f === 13) type = roll < 0.55 ? 'rest' : roll < 0.8 ? 'shop' : 'combat';
      else if (roll < 0.46) type = 'combat';
      else if (roll < 0.58) type = f >= 3 ? 'elite' : 'combat';
      else if (roll < 0.72) type = 'event';
      else if (roll < 0.84) type = 'shop';
      else if (roll < 0.94) type = 'rest';
      else type = 'treasure';
      row.push({ id: `f${f}-${c}`, floor: f, col: c, type, next: [] });
    }
    floors.push(row);
  }
  for (let f = 0; f < 14; f++) {
    const cur = floors[f], nxt = floors[f + 1];
    cur.forEach((node, i) => {
      const targets = new Set();
      const centre = Math.round((i / Math.max(1, cur.length - 1)) * (nxt.length - 1));
      targets.add(Math.max(0, Math.min(nxt.length - 1, centre)));
      if (rng() < 0.65) targets.add(Math.max(0, Math.min(nxt.length - 1, centre + (rng() < 0.5 ? -1 : 1))));
      node.next = [...targets].sort().map((j) => nxt[j].id);
    });
    // Guarantee every next-floor node is reachable from somewhere.
    nxt.forEach((node, j) => {
      if (!cur.some((c) => c.next.includes(node.id))) {
        const from = cur[Math.min(cur.length - 1, Math.round((j / Math.max(1, nxt.length - 1)) * (cur.length - 1)))];
        from.next = [...new Set([...from.next, node.id])].sort();
      }
    });
  }
  return floors;
}

export function newRun(seed) {
  const rng = mulberry(seed);
  return {
    seed, rng, screen: 'map', floor: -1, nodeId: null, visited: [],
    hp: 72, maxHp: 72, gold: 99, deck: STARTER_DECK.slice(), relics: [],
    map: genMap(rng), combat: null, reward: null, shop: null, event: null,
    kills: 0, turns: 0, log: ['The ledger opens. Fifteen floors of debt.'],
    over: null,
  };
}

export const relicBonus = (run, effect) =>
  run.relics.map((id) => RELICS.find((r) => r.id === id)).filter((r) => r && r.effect === effect);
export function shopDiscount(run) {
  return relicBonus(run, 'discount').reduce((s, r) => s + 10 + r.mat * 5, 0) / 100;
}
export function gainRelic(run, relic) {
  run.relics.push(relic.id);
  if (relic.effect === 'maxhp') { const n = 6 + relic.mat * 4; run.maxHp += n; run.hp += n; }
  run.log.push(`Relic: ${relic.name} — ${relic.text}`);
}
export function randomRelic(run) {
  const owned = new Set(run.relics);
  const pool = RELICS.filter((r) => !owned.has(r.id));
  return pool.length ? pick(run.rng, pool) : null;
}
export function cardChoices(run, n = 3, rareBoost = 0) {
  const out = [];
  let guard = 0;
  while (out.length < n && guard++ < 200) {
    const roll = run.rng();
    const rarity = roll < 0.06 + rareBoost ? 'rare' : roll < 0.36 + rareBoost ? 'uncommon' : 'common';
    const pool = CARDS.filter((c) => c.rarity === rarity && !out.includes(c.id));
    if (pool.length) out.push(pick(run.rng, pool).id);
  }
  return out;
}

// ---- combat ----------------------------------------------------------------
function enemyTierFor(floor, elite) {
  if (elite) return Math.min(5, 2 + Math.floor(floor / 4));
  return Math.min(5, Math.floor(floor / 3));
}
export function startCombat(run, kind) {
  const rng = run.rng;
  let foes;
  if (kind === 'boss') foes = [BOSS];
  else {
    const tier = enemyTierFor(run.floor, kind === 'elite');
    const count = kind === 'elite' ? ri(rng, 1, 2) : run.floor < 2 ? ri(rng, 1, 2) : ri(rng, 2, 3);
    const pool = ENEMIES.filter((e) => e.tier === tier || e.tier === Math.max(0, tier - 1));
    foes = Array.from({ length: count }, () => pick(rng, pool));
  }
  const enemies = foes.map((e, i) => ({
    ...e, uid: i, hp: e.hp, maxHp: e.hp, block: 0, str: 0,
    vuln: 0, weak: 0, poison: 0, intentIdx: ri(rng, 0, e.pattern.length - 1), intent: null,
  }));
  const c = {
    kind, enemies, turn: 0, energy: 3, maxEnergy: 3,
    drawPile: shuffle(rng, run.deck), hand: [], discard: [], exhaust: [],
    block: 0, str: 0, vuln: 0, weak: 0, poison: 0,
    powers: [], burnedThisTurn: false, log: [],
  };
  // Relic openers.
  for (const r of run.relics.map((id) => RELICS.find((x) => x.id === id))) {
    if (!r) continue;
    if (r.effect === 'energy') { if (r.mat >= 3) c.maxEnergy += 1; else c.energy += 1; }
    if (r.effect === 'strength') c.str += 1 + Math.floor(r.mat / 2);
    if (r.effect === 'startblock') c.block += 6 + r.mat * 4;
    if (r.effect === 'burn') enemies.forEach((e) => { e.poison += 2 + r.mat * 2; });
    if (r.effect === 'vuln') enemies.forEach((e) => { e.vuln += 1 + Math.floor(r.mat / 2); });
  }
  run.combat = c;
  run.screen = 'combat';
  startTurn(run);
  return c;
}

function intentFor(e) {
  const kind = e.pattern[e.intentIdx % e.pattern.length];
  if (kind === 'atk') {
    let dmg = e.atk + e.str;
    if (e.weak > 0) dmg = Math.floor(dmg * 0.75);
    return { kind, value: dmg, label: `ATK ${dmg}` };
  }
  if (kind === 'blk') return { kind, value: 6 + e.tier * 3, label: `BLK ${6 + e.tier * 3}` };
  if (kind === 'buff') return { kind, value: 2, label: 'BUFF +2 STR' };
  return { kind, value: 2, label: 'HEX 2 VULN' };
}

export function drawCards(run, n) {
  const c = run.combat;
  for (let i = 0; i < n; i++) {
    if (c.hand.length >= 10) break;
    if (!c.drawPile.length) {
      if (!c.discard.length) break;
      c.drawPile = shuffle(run.rng, c.discard); c.discard = [];
    }
    c.hand.push(c.drawPile.pop());
  }
}

export function startTurn(run) {
  const c = run.combat;
  c.turn++; run.turns++;
  c.block = 0; c.burnedThisTurn = false;
  c.energy = c.maxEnergy + c.powers.filter((p) => p === 'gust').length;
  // Powers + relics tick.
  for (const e of c.enemies) {
    if (e.hp <= 0) continue;
    if (c.powers.includes('burn')) e.poison += 2;
    if (c.powers.includes('venom')) e.poison += 1;
    if (c.powers.includes('doom')) e.vuln = Math.max(e.vuln, 1);
  }
  for (const r of relicBonus(run, 'block')) c.block += 2 + r.mat;
  if (c.powers.includes('guard')) c.block += 3;
  // Poison ticks at the start of the owner's turn.
  if (c.poison > 0) { damagePlayer(run, c.poison, true); c.poison--; }
  let draw = 5 + c.powers.filter((p) => p === 'draw').length;
  for (const r of relicBonus(run, 'draw')) draw += r.mat >= 3 ? 1 : (c.turn === 1 ? 2 : 0);
  drawCards(run, draw);
  c.enemies.forEach((e) => { e.intent = e.hp > 0 ? intentFor(e) : null; });
  checkCombatEnd(run);
}

function damageEnemy(run, e, raw) {
  if (e.hp <= 0) return 0;
  let dmg = raw;
  if (e.vuln > 0) dmg = Math.floor(dmg * 1.5);
  const blocked = Math.min(e.block, dmg);
  e.block -= blocked; dmg -= blocked;
  e.hp -= dmg;
  if (e.hp <= 0) { e.hp = 0; e.intent = null; run.kills++; c_log(run, `${e.name} is struck from the ledger.`); }
  return dmg;
}
function c_log(run, s) { if (run.combat) run.combat.log.push(s); }
export function damagePlayer(run, raw, pierce = false) {
  const c = run.combat;
  let dmg = raw;
  if (c && !pierce) { const b = Math.min(c.block, dmg); c.block -= b; dmg -= b; }
  run.hp -= dmg;
  if (run.hp <= 0) { run.hp = 0; run.over = 'lose'; run.screen = 'over'; }
  return dmg;
}

function applyRider(run, card, target) {
  const c = run.combat;
  const school = card.school;
  const alive = () => c.enemies.filter((e) => e.hp > 0);
  const rnd = () => { const a = alive(); return a.length ? pick(run.rng, a) : null; };
  if (card.form === 'Mend') { run.hp = Math.min(run.maxHp, run.hp + 6); return; }
  if (card.form === 'Surge') { c.energy += 1; return; }
  if (card.form === 'Insight') { drawCards(run, 2); return; }
  if (card.form === 'Hex') { if (target) { target.vuln += 2; target.weak += 2; } return; }
  const rider = { ember: 'burn', tide: 'draw', thorn: 'venom', stone: 'guard', gale: 'gust', void: 'doom' }[school];
  if (rider === 'burn' && target) target.poison += 3;
  if (rider === 'draw') drawCards(run, 1);
  if (rider === 'venom' && target) { target.poison += 2; target.weak += 1; }
  if (rider === 'guard' && card.type === 'attack') c.block += 3;
  if (rider === 'gust' && target) target.weak += 2;
  if (rider === 'doom' && target) target.vuln += 2;
  if (card.type === 'skill') {
    if (rider === 'burn') { const e = rnd(); if (e) e.poison += 2; }
    if (rider === 'draw') drawCards(run, 1);
    if (rider === 'venom') { const e = rnd(); if (e) e.poison += 2; }
    if (rider === 'gust') c.energy += 1;
    if (rider === 'doom') alive().forEach((e) => { e.vuln += 1; });
  }
}

// Play hand[index] at enemies[targetIdx] (target only needed for attacks/hex).
export function playCard(run, index, targetIdx = 0) {
  const c = run.combat;
  if (!c || run.over) return { ok: false, why: 'no combat' };
  const id = c.hand[index];
  if (!id) return { ok: false, why: 'no card' };
  const card = cardById(id);
  if (card.cost > c.energy) return { ok: false, why: 'not enough energy' };
  const alive = c.enemies.filter((e) => e.hp > 0);
  let target = c.enemies[targetIdx];
  if (!target || target.hp <= 0) target = alive[0];
  c.energy -= card.cost;
  c.hand.splice(index, 1);
  if (card.type === 'attack' && target) {
    for (let h = 0; h < card.hits && target.hp > 0; h++) {
      let dmg = card.dmg + c.str;
      if (c.weak > 0) dmg = Math.floor(dmg * 0.75);
      damageEnemy(run, target, Math.max(0, dmg));
    }
    c_log(run, `${card.name} hits ${target.name}.`);
  }
  if (card.blk) c.block += card.blk;
  if (card.type === 'power') {
    const rider = { ember: 'burn', tide: 'draw', thorn: 'venom', stone: 'guard', gale: 'gust', void: 'doom' }[card.school];
    c.powers.push(rider);
    c_log(run, `${card.name} takes hold for the fight.`);
  } else {
    applyRider(run, card, target);
  }
  const exhausts = card.type === 'power' || card.form === 'Mend' || card.form === 'Surge';
  (exhausts ? c.exhaust : c.discard).push(id);
  c.enemies.forEach((e) => { if (e.hp > 0) e.intent = intentFor(e); });
  checkCombatEnd(run);
  return { ok: true, card };
}

// The priced decision, live every turn: burn a hand card for tempo, or keep it.
export function burnCard(run, index) {
  const c = run.combat;
  if (!c || c.burnedThisTurn || !c.hand[index]) return { ok: false };
  const [id] = c.hand.splice(index, 1);
  c.exhaust.push(id);
  c.burnedThisTurn = true;
  c.energy += 2;
  drawCards(run, 1);
  c_log(run, `Burned ${cardById(id).name}: +2 energy, drew 1.`);
  return { ok: true };
}

export function endTurn(run) {
  const c = run.combat;
  if (!c || run.over) return;
  c.discard.push(...c.hand); c.hand = [];
  for (const e of c.enemies) {
    if (e.hp <= 0 || run.over) continue;
    // Enemy poison ticks before it acts.
    if (e.poison > 0) { e.hp -= e.poison; e.poison--; if (e.hp <= 0) { e.hp = 0; e.intent = null; run.kills++; continue; } }
    e.block = 0;
    const intent = e.intent || intentFor(e);
    if (intent.kind === 'atk') {
      let dmg = intent.value;
      if (c.vuln > 0) dmg = Math.floor(dmg * 1.5);
      const dealt = damagePlayer(run, dmg);
      const thorns = relicBonus(run, 'thorns').reduce((s, r) => s + 2 + r.mat, 0);
      if (thorns && dealt >= 0) damageEnemy(run, e, thorns);
      c_log(run, `${e.name} attacks for ${intent.value}.`);
    } else if (intent.kind === 'blk') { e.block += intent.value; c_log(run, `${e.name} guards (${intent.value} block).`); }
    else if (intent.kind === 'buff') { e.str += 2; c_log(run, `${e.name} swells with strength (+2).`); }
    else { c.vuln += 2; c_log(run, `${e.name} hexes you: 2 Vulnerable.`); }
    e.intentIdx++;
    if (e.vuln > 0) e.vuln--;
    if (e.weak > 0) e.weak--;
  }
  if (c.vuln > 0) c.vuln--;
  if (c.weak > 0) c.weak--;
  if (run.over) return;
  if (checkCombatEnd(run)) return;
  startTurn(run);
}

export function checkCombatEnd(run) {
  const c = run.combat;
  if (!c || run.over) return !!run.over;
  if (c.enemies.every((e) => e.hp <= 0)) {
    const kind = c.kind;
    for (const r of relicBonus(run, 'heal')) run.hp = Math.min(run.maxHp, run.hp + 3 + r.mat * 2);
    const goldMul = 1 + relicBonus(run, 'gold').reduce((s, r) => s + 15 + r.mat * 10, 0) / 100;
    const gold = Math.round((kind === 'boss' ? 0 : kind === 'elite' ? ri(run.rng, 55, 80) : ri(run.rng, 18, 38)) * goldMul);
    run.gold += gold;
    run.combat = null;
    if (kind === 'boss') { run.over = 'win'; run.screen = 'over'; return true; }
    run.reward = {
      gold, cards: cardChoices(run, 3, kind === 'elite' ? 0.14 : 0),
      relic: kind === 'elite' ? randomRelic(run) : (run.rng() < 0.22 ? randomRelic(run) : null),
      takenCard: false, takenRelic: false,
    };
    run.screen = 'reward';
    return true;
  }
  return false;
}

// ---- nodes -----------------------------------------------------------------
export function enterNode(run, node) {
  run.floor = node.floor; run.nodeId = node.id; run.visited.push(node.id);
  if (node.type === 'combat' || node.type === 'elite' || node.type === 'boss') startCombat(run, node.type);
  else if (node.type === 'shop') {
    const disc = shopDiscount(run);
    const price = (base) => Math.max(5, Math.round(base * (1 - disc)));
    run.shop = {
      cards: cardChoices(run, 4).map((id) => ({ id, price: price(cardById(id).rarity === 'rare' ? 150 : cardById(id).rarity === 'uncommon' ? 85 : 50), sold: false })),
      relics: [randomRelic(run), randomRelic(run)].filter(Boolean).map((r) => ({ id: r.id, price: price(120 + r.mat * 25), sold: false })),
      removePrice: price(75), removed: false,
    };
    run.screen = 'shop';
  } else if (node.type === 'event') {
    run.event = pick(run.rng, EVENTS);
    run.screen = 'event';
  } else if (node.type === 'treasure') {
    const relic = randomRelic(run);
    const gold = ri(run.rng, 40, 90);
    run.gold += gold;
    run.reward = { gold, cards: [], relic, takenCard: true, takenRelic: false, treasure: true };
    run.screen = 'reward';
  } else { run.screen = 'rest'; }
}
export function reachable(run) {
  if (run.floor < 0) return run.map[0];
  const cur = run.map[run.floor].find((n) => n.id === run.nodeId);
  if (!cur) return [];
  return cur.next.map((id) => run.map[run.floor + 1].find((n) => n.id === id)).filter(Boolean);
}
export function score(run) {
  return run.floor * 120 + run.kills * 45 + run.gold + run.relics.length * 90
    + (run.over === 'win' ? 1500 + run.hp * 10 : 0);
}
