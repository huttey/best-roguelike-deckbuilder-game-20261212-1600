// Simulation test: a greedy bot plays full runs through the real engine.
// Asserts headline counts, map reachability, no softlocks, and that both
// victory and defeat are reachable across seeds.
import { CARDS, ENEMIES, RELICS, EVENTS, COUNTS, cardById } from '../game/src/data.js';
import {
  newRun, enterNode, reachable, playCard, burnCard, endTurn, gainRelic,
} from '../game/src/engine.js';

let failures = 0;
const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failures++; };

check('180 cards, all named and unique', COUNTS.cards === 180 && new Set(CARDS.map((c) => c.id)).size === 180);
check('72 enemies, all named and unique', COUNTS.enemies === 72 && new Set(ENEMIES.map((e) => e.name)).size === 72);
check('60 relics, all named and unique', COUNTS.relics === 60 && new Set(RELICS.map((r) => r.name)).size === 60);
check('48 events, all named and unique', COUNTS.events === 48 && new Set(EVENTS.map((e) => e.name)).size === 48);
check('15 floors', COUNTS.floors === 15);
check('every card has cost/type/text', CARDS.every((c) => c.cost >= 0 && c.type && c.text.length > 8));

function botCombat(run) {
  let guard = 0;
  while (run.screen === 'combat' && !run.over && guard++ < 400) {
    const c = run.combat;
    const incoming = c.enemies.filter((e) => e.hp > 0 && e.intent?.kind === 'atk')
      .reduce((s, e) => s + e.intent.value, 0);
    // Play the best affordable card: block if lethal-ish, else biggest damage.
    let best = -1, bestScore = -1;
    c.hand.forEach((id, i) => {
      const card = cardById(id);
      if (card.cost > c.energy) return;
      let s = card.dmg * card.hits + card.blk * 0.8 + (card.type === 'power' ? 9 : 0)
        + (card.form === 'Hex' ? 8 : 0) + (card.form === 'Insight' ? 6 : 0)
        + (card.form === 'Surge' ? 5 : 0) + (card.form === 'Mend' ? (run.hp < run.maxHp - 10 ? 10 : 0) : 0);
      if (incoming > c.block + 4) s += card.blk * 1.6;
      if (s > bestScore) { bestScore = s; best = i; }
    });
    if (best >= 0 && bestScore > 0) {
      const alive = c.enemies.map((e, i) => [e, i]).filter(([e]) => e.hp > 0);
      alive.sort((a, b) => a[0].hp - b[0].hp);
      playCard(run, best, alive[0][1]);
    } else if (!c.burnedThisTurn && c.hand.length > 2 && c.energy < 2) {
      burnCard(run, c.hand.length - 1);
    } else {
      endTurn(run);
    }
  }
  return guard < 400;
}

function botRun(seed) {
  const run = newRun(seed);
  // Map sanity: boss reachable by BFS from floor 1.
  const seen = new Set(run.map[0].map((n) => n.id));
  for (let f = 0; f < 14; f++) {
    for (const node of run.map[f]) if (seen.has(node.id)) node.next.forEach((id) => seen.add(id));
  }
  if (!seen.has('f14-0')) return { result: 'unreachable-boss', run };
  let guard = 0;
  while (!run.over && guard++ < 300) {
    if (run.screen === 'map') {
      const options = reachable(run);
      if (!options.length) return { result: 'softlock-map', run };
      const rank = (n) => (n.type === 'boss' ? 0
        : n.type === 'rest' && run.hp < run.maxHp * 0.55 ? 1
        : n.type === 'treasure' ? 2 : n.type === 'elite' && run.hp > run.maxHp * 0.6 ? 3
        : n.type === 'shop' && run.gold > 120 ? 4 : n.type === 'event' ? 5
        : n.type === 'combat' ? 6 : 7);
      enterNode(run, options.slice().sort((a, b) => rank(a) - rank(b))[0]);
    } else if (run.screen === 'combat') {
      if (!botCombat(run)) return { result: 'softlock-combat', run };
    } else if (run.screen === 'reward') {
      const r = run.reward;
      if (r.cards.length && !r.takenCard) {
        const best = r.cards.slice().sort((a, b) =>
          (cardById(b).dmg * cardById(b).hits + cardById(b).blk) - (cardById(a).dmg * cardById(a).hits + cardById(a).blk))[0];
        if (run.deck.length < 26) run.deck.push(best);
        r.takenCard = true;
      }
      if (r.relic && !r.takenRelic) { gainRelic(run, r.relic); r.takenRelic = true; }
      run.screen = 'map';
    } else if (run.screen === 'shop') {
      const s = run.shop;
      for (const item of s.relics) {
        if (!item.sold && run.gold >= item.price) {
          run.gold -= item.price; item.sold = true;
          gainRelic(run, RELICS.find((r) => r.id === item.id));
        }
      }
      for (const item of s.cards) {
        if (!item.sold && run.gold >= item.price && run.deck.length < 24) {
          run.gold -= item.price; item.sold = true; run.deck.push(item.id);
        }
      }
      run.screen = 'map';
    } else if (run.screen === 'event') {
      const e = run.event;
      if (run.gold >= e.gold + 40) {
        run.gold -= e.gold;
        const relic = RELICS.find((r) => !run.relics.includes(r.id));
        if (relic) gainRelic(run, relic);
      } else run.hp = Math.min(run.maxHp, run.hp + 5);
      run.screen = 'map';
    } else if (run.screen === 'rest') {
      if (run.hp < run.maxHp * 0.75) run.hp = Math.min(run.maxHp, run.hp + Math.round(run.maxHp * 0.3));
      else {
        const idx = run.deck.findIndex((id) => id.endsWith('-slash'));
        if (idx >= 0) run.deck[idx] = 'ember-heavy-arc';
      }
      run.screen = 'map';
    } else return { result: `softlock-${run.screen}`, run };
  }
  return { result: run.over || 'softlock-loop', run };
}

const tally = {};
let floors = 0;
const N = 300;
for (let seed = 1; seed <= N; seed++) {
  const { result, run } = botRun(seed * 7919);
  tally[result] = (tally[result] || 0) + 1;
  floors += run.floor + 1;
}
console.log(`bot over ${N} seeds:`, tally, `avg floor ${(floors / N).toFixed(1)}`);
check('no softlocks / unreachable boss', !Object.keys(tally).some((k) => k.startsWith('softlock') || k === 'unreachable-boss'));
check('victory reachable', (tally.win || 0) > 0);
check('defeat reachable', (tally.lose || 0) > 0);
check('bot wins a sane share (5%-95%)', tally.win / N > 0.05 && tally.win / N < 0.95);

process.exit(failures ? 1 : 0);
