// ASHEN LEDGER UI: DOM rendering, mouse + keyboard, WebAudio blips,
// localStorage records, deterministic ?seed= and ?shot= states.
import { CARDS, SCHOOLS, RELICS, cardById, COUNTS } from './data.js';
import {
  newRun, enterNode, reachable, playCard, burnCard, endTurn, score,
  gainRelic, startCombat,
} from './engine.js';

const $stage = document.getElementById('stage');
const $stats = document.getElementById('stats');
const $status = document.getElementById('status');
const $toast = document.getElementById('toast');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = Number(params.get('seed')) || (Date.now() % 1000000000);
let run = newRun(seed);
let sel = -1;          // selected hand index
let target = 0;        // selected enemy index
let overlay = null;    // 'help' | 'pause' | null
let muted = false;
let audio = null;

const records = JSON.parse(localStorage.getItem('ashen-ledger') || '{"runs":0,"wins":0,"best":0}');
function saveRecords() { localStorage.setItem('ashen-ledger', JSON.stringify(records)); }

function blip(freq, dur = 0.09, type = 'triangle') {
  if (muted || shot) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.12, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch { /* sound is decoration */ }
}
let toastTimer = 0;
function toast(msg) {
  $toast.textContent = msg; $toast.style.display = 'block';
  $status.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $toast.style.display = 'none'; }, 2600);
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const schoolOf = (card) => SCHOOLS.find((s) => s.id === card.school);

// ---- drawn art (inline SVG shapes, no assets, no emoji) --------------------
function foeArt(shape, tier, w = 168) {
  const hues = ['#7ec8e8', '#a8e063', '#ffd166', '#ff9d5c', '#ff6b5e', '#ff6fa5'];
  const c = hues[Math.min(5, tier)], d = '#241a3e';
  const eyes = (x1, x2, y, r = 7) =>
    `<circle cx="${x1}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x2}" cy="${y}" r="${r}" fill="#fff"/>` +
    `<circle cx="${x1}" cy="${y}" r="${r / 2}" fill="#14101c"/><circle cx="${x2}" cy="${y}" r="${r / 2}" fill="#14101c"/>`;
  const horns = `<path d="M38 44 L22 8 L58 30 Z" fill="${d}"/><path d="M122 44 L138 8 L102 30 Z" fill="${d}"/>`;
  const bodies = {
    hound: `<ellipse cx="80" cy="86" rx="58" ry="40" fill="${c}"/><circle cx="128" cy="58" r="27" fill="${c}"/><path d="M146 62 L172 72 L146 82Z" fill="${d}"/><path d="M28 70 L4 44 L36 52Z" fill="${d}"/>${eyes(122, 140, 52, 5)}`,
    wraith: `<path d="M80 8 C118 8 132 44 128 118 L108 100 L92 122 L76 100 L58 122 L44 100 L32 118 C28 44 44 8 80 8Z" fill="${c}" opacity=".88"/>${eyes(62, 98, 52, 9)}<ellipse cx="80" cy="84" rx="11" ry="17" fill="${d}"/>`,
    sentinel: `<rect x="34" y="26" width="92" height="98" rx="12" fill="${c}"/><rect x="52" y="46" width="56" height="16" fill="${d}"/>${eyes(66, 94, 54, 6)}<path d="M80 70 L96 104 L64 104Z" fill="${d}"/>`,
    toad: `<ellipse cx="80" cy="88" rx="64" ry="40" fill="${c}"/><circle cx="52" cy="48" r="16" fill="${c}"/><circle cx="108" cy="48" r="16" fill="${c}"/>${eyes(52, 108, 46, 8)}<path d="M44 96 Q80 116 116 96" stroke="${d}" stroke-width="6" fill="none"/>`,
    moth: `<ellipse cx="36" cy="58" rx="34" ry="46" fill="${c}" opacity=".8" transform="rotate(-24 36 58)"/><ellipse cx="124" cy="58" rx="34" ry="46" fill="${c}" opacity=".8" transform="rotate(24 124 58)"/><ellipse cx="80" cy="78" rx="17" ry="44" fill="${d}"/>${eyes(72, 88, 46, 6)}`,
    revenant: `${horns}<path d="M80 22 L118 66 L104 126 L56 126 L42 66Z" fill="${c}"/>${eyes(64, 96, 62, 8)}<path d="M58 98 L72 88 L84 100 L96 88 L104 98" stroke="${d}" stroke-width="5" fill="none"/>`,
    serpent: `<path d="M20 118 Q60 60 92 96 T150 44" stroke="${c}" stroke-width="30" fill="none" stroke-linecap="round"/><circle cx="150" cy="42" r="21" fill="${c}"/>${eyes(144, 160, 38, 5)}<path d="M168 46 L186 52 L168 58" stroke="#ff6b5e" stroke-width="4" fill="none"/>`,
    golem: `<path d="M38 40 L70 18 L112 30 L128 74 L112 126 L48 126 L28 80Z" fill="${c}"/><path d="M38 40 L80 66 L112 30 M80 66 L74 126" stroke="${d}" stroke-width="5" fill="none"/>${eyes(62, 98, 56, 7)}`,
    acolyte: `<path d="M80 10 L124 126 L36 126Z" fill="${c}"/><circle cx="80" cy="52" r="24" fill="${d}"/>${eyes(70, 90, 50, 6)}<circle cx="80" cy="94" r="12" fill="#ffd166"/>`,
    roc: `<path d="M80 58 L8 18 L34 84 L64 76Z" fill="${c}"/><path d="M80 58 L152 18 L126 84 L96 76Z" fill="${c}"/><ellipse cx="80" cy="84" rx="24" ry="38" fill="${d}"/><path d="M68 52 L80 34 L92 52 L80 66Z" fill="#ffd166"/>${eyes(72, 88, 58, 5)}`,
    spider: `<circle cx="80" cy="82" r="36" fill="${c}"/><circle cx="80" cy="46" r="20" fill="${d}"/>${[0, 1, 2, 3].map((i) => `<path d="M48 ${66 + i * 14} L8 ${44 + i * 26}" stroke="${c}" stroke-width="7" fill="none"/><path d="M112 ${66 + i * 14} L152 ${44 + i * 26}" stroke="${c}" stroke-width="7" fill="none"/>`).join('')}${eyes(72, 88, 44, 5)}`,
    knight: `${horns}<path d="M44 34 L116 34 L124 126 L36 126Z" fill="${c}"/><rect x="52" y="52" width="56" height="13" fill="${d}"/>${eyes(66, 94, 58, 6)}<path d="M80 76 L80 118 M62 94 L98 94" stroke="${d}" stroke-width="7"/>`,
    auditor: `${horns}<path d="M80 6 L128 52 L112 128 L48 128 L32 52Z" fill="${c}"/>${eyes(60, 100, 56, 10)}<rect x="52" y="88" width="56" height="30" fill="#f2ead8"/><path d="M58 97 H102 M58 107 H92" stroke="${d}" stroke-width="4"/>`,
  };
  return `<svg width="${w}" height="${Math.round(w * 0.82)}" viewBox="0 0 160 132" aria-hidden="true">${bodies[shape] || bodies.golem}</svg>`;
}
function heroArt() {
  return `<svg width="150" height="150" viewBox="0 0 150 150" aria-hidden="true">
    <path d="M75 12 L118 138 L32 138Z" fill="#2e6f79"/><path d="M75 12 L96 138 L54 138Z" fill="#3d8b96"/>
    <circle cx="75" cy="48" r="23" fill="#f2c99a"/><path d="M50 42 Q75 12 100 42 L94 30 Q75 20 56 30Z" fill="#5a3a1d"/>
    <circle cx="67" cy="48" r="3.4" fill="#14101c"/><circle cx="83" cy="48" r="3.4" fill="#14101c"/>
    <rect x="96" y="78" width="40" height="50" rx="4" fill="#8a5a1d" transform="rotate(12 116 103)"/>
    <rect x="102" y="85" width="28" height="36" fill="#f2ead8" transform="rotate(12 116 103)"/>
    <path d="M106 95 L126 90 M107 105 L127 100 M108 115 L122 111" stroke="#57447e" stroke-width="3"/></svg>`;
}
function cardArt(card) {
  const c = schoolOf(card).color;
  const glyph = card.type === 'attack'
    ? `<path d="M14 42 L58 6 L66 14 L30 50 L16 54Z" fill="${c}"/><path d="M10 38 L24 52" stroke="#f2ead8" stroke-width="6"/>`
    : card.type === 'power'
      ? `<circle cx="40" cy="28" r="17" fill="none" stroke="${c}" stroke-width="6"/><circle cx="40" cy="28" r="6" fill="${c}"/>`
      : `<path d="M40 4 L66 14 L62 40 Q40 58 18 40 L14 14Z" fill="${c}"/>`;
  return `<svg width="80" height="56" viewBox="0 0 80 56" aria-hidden="true">${glyph}</svg>`;
}

// ---- rendering -------------------------------------------------------------
function renderStats() {
  $stats.innerHTML =
    `<span class="hp">HP ${run.hp}/${run.maxHp}</span>` +
    `<span class="gold">Gold ${run.gold}</span>` +
    `<span class="fl">Floor ${Math.max(0, run.floor + 1)}/15</span>` +
    `<span>Deck ${run.deck.length}</span><span>Relics ${run.relics.length}</span>`;
}
function badges(o, isPlayer) {
  const b = [];
  if (o.block > 0) b.push(`<span class="badge block">Block ${o.block}</span>`);
  if (o.str > 0) b.push(`<span class="badge str">Strength +${o.str}</span>`);
  if (o.poison > 0) b.push(`<span class="badge poison">${isPlayer ? 'Poison' : 'Burn/Poison'} ${o.poison}</span>`);
  if (o.vuln > 0) b.push(`<span class="badge vuln">Vulnerable ${o.vuln}</span>`);
  if (o.weak > 0) b.push(`<span class="badge weak">Weak ${o.weak}</span>`);
  return `<div class="badges">${b.join('') || '<span class="badge">no status</span>'}</div>`;
}
function cardHTML(id, i, opts = {}) {
  const card = cardById(id), s = schoolOf(card);
  const n = opts.fan || 1;
  const rot = n > 1 ? (i - (n - 1) / 2) * 3 : 0;
  const lift = n > 1 ? Math.abs(i - (n - 1) / 2) * 3 : 0;
  const afford = !opts.energyKnown || card.cost <= opts.energy;
  return `<div class="card ${sel === i && opts.hand ? 'sel' : ''} ${afford ? '' : 'unaffordable'}"
    style="background:linear-gradient(165deg,${s.dark},#1d1530 78%);border-color:${s.color};
    transform:rotate(${rot}deg) translateY(${lift}px)" data-act="${opts.hand ? 'card' : 'noop'}"
    data-i="${i}" role="button" aria-label="${esc(card.name)}">
    <div class="cost">${card.cost}</div>
    <div class="cname">${esc(card.name)}</div>
    <div class="ctype" style="color:${s.color}">${card.type} · ${card.rarity}</div>
    <div class="art">${cardArt(card)}</div>
    <div class="ctext">${esc(card.text)}</div>
    ${opts.hand ? `<div class="key">key ${i + 1}</div>` : ''}
    ${opts.price !== undefined ? `<div class="key" style="font-size:17px;color:#ffd166">${opts.price} gold</div>` : ''}
  </div>`;
}

function renderCombat() {
  const c = run.combat;
  const selCard = sel >= 0 ? cardById(c.hand[sel]) : null;
  const foes = c.enemies.map((e, i) => `
    <div class="fighter foe ${e.hp <= 0 ? 'dead' : ''} ${selCard && e.hp > 0 ? 'targetable' : ''}"
      data-act="foe" data-i="${i}">
      <div class="fname">${esc(e.name)}${target === i && e.hp > 0 ? ' ◀' : ''}</div>
      ${e.intent ? `<div class="intent ${e.intent.kind}">${e.intent.kind === 'atk' ? '⚔' : e.intent.kind === 'blk' ? '◆' : e.intent.kind === 'buff' ? '▲' : '●'} INTENT: ${e.intent.label}</div>` : '<div class="intent blk">DEFEATED</div>'}
      ${foeArt(e.shape, e.tier, c.enemies.length > 2 ? 196 : 228)}
      <div class="hpbar"><i style="width:${Math.max(0, (e.hp / e.maxHp) * 100)}%"></i><span>HP ${e.hp} / ${e.maxHp}</span></div>
      ${badges(e, false)}
      <div class="relicline">Pattern: ${e.pattern.map((p) => p.toUpperCase()).join(' → ')} · tier ${e.tier + 1}/6 of 72 enemies</div>
    </div>`).join('');
  const decision = c.burnedThisTurn
    ? `<div id="decision"><span><b>Ember Bargain spent.</b> Next turn you may burn again: a hand card for <b>+2 energy</b> and <b>draw 1</b>.</span></div>`
    : `<div id="decision"><span><b>PRICED CHOICE — Ember Bargain:</b> burn
        ${selCard ? `<b>${esc(selCard.name)}</b>` : 'the selected card'} (exhaust it for this fight)
        for <b>+2 energy</b> and <b>draw 1</b> — or <b>keep it</b> and play it for ${selCard ? selCard.cost : '?'} energy.
        Once per turn.</span>
        <button data-act="burn" ${selCard ? '' : 'disabled'}>Burn it: +2 energy, draw 1</button>
        <button data-act="keep" ${selCard ? '' : 'disabled'}>Keep it</button></div>`;
  $stage.innerHTML = `
    <div id="arena">
      <div class="fighter" id="player">
        <div class="fname">The Debtor</div>
        ${heroArt()}
        <div class="hpbar"><i style="width:${(run.hp / run.maxHp) * 100}%"></i><span>HP ${run.hp} / ${run.maxHp}</span></div>
        ${badges(c, true)}
        <div class="relicline">${run.relics.length ? 'Relics: ' + run.relics.map((id) => esc(RELICS.find((r) => r.id === id).name)).join(', ') : 'No relics yet — elites and treasure pay them.'}</div>
        <div class="relicline">Turn ${c.turn} · ${c.kind === 'boss' ? 'FINAL BOSS' : c.kind.toUpperCase()} · Floor ${run.floor + 1}/15</div>
        <div class="relicline">Deck ${run.deck.length} cards · 6 schools<br>Ember burn · Tide draw · Thorn venom<br>Stone block · Gale weak · Void vulnerable</div>
        ${c.powers.length ? `<div class="relicline">Powers active: ${c.powers.join(', ')}</div>` : ''}
      </div>
      <div id="foes">${foes}</div>
      <div id="log"><h3>THE LEDGER SAYS</h3>${c.log.slice(-7).map((l) => `<div>${esc(l)}</div>`).join('') || '<div>Intents are printed above each enemy. Plan around them.</div>'}
        <div style="margin-top:8px;color:#9fd8e8">Click a card, then click its target. Keys 1-9 select, Enter plays, B burns, E ends turn.</div></div>
    </div>
    ${decision}
    <div id="handrow">
      <div class="pile"><div class="stack">${c.drawPile.length}</div>DECK PILE<br>${c.drawPile.length} cards</div>
      <div id="energy"><div class="orb">${c.energy}/${c.maxEnergy}</div><div>ENERGY</div></div>
      <div id="hand">${c.hand.map((id, i) => cardHTML(id, i, { hand: true, fan: c.hand.length, energy: c.energy, energyKnown: true })).join('') || '<p style="font-size:20px">Hand empty — end the turn.</p>'}</div>
      <div class="pile disc"><div class="stack">${c.discard.length}</div>DISCARD<br>${c.exhaust.length} exhausted</div>
      <button id="endturn" data-act="end">END<br>TURN ▸</button>
    </div>`;
}

const NODE_ICON = { combat: '⚔', elite: '★', shop: '◈', rest: '♥', event: '?', treasure: '◆', boss: '♛' };
const NODE_LABEL = { combat: 'Combat', elite: 'Elite (relic)', shop: 'Shop', rest: 'Rest / Smith', event: 'Event', treasure: 'Treasure', boss: 'BOSS — run ends here' };
function renderMap() {
  const reach = new Set(reachable(run).map((n) => n.id));
  const pos = (node) => {
    const row = run.map[node.floor];
    return { x: 12 + (row.length === 1 ? 38 : (node.col / (row.length - 1)) * 76), y: 96 - node.floor * (92 / 14) };
  };
  let lines = '';
  for (const row of run.map) for (const node of row) {
    const a = pos(node);
    for (const nxtId of node.next) {
      const nxt = run.map[node.floor + 1].find((n) => n.id === nxtId);
      const b = pos(nxt);
      const hot = run.visited.includes(node.id) && reach.has(nxtId);
      lines += `<line x1="${a.x}%" y1="${a.y}%" x2="${b.x}%" y2="${b.y}%" stroke="${hot ? '#ffd166' : '#57447e'}" stroke-width="${hot ? 4 : 2.5}" stroke-dasharray="${hot ? '' : '6 5'}"/>`;
    }
  }
  const nodes = run.map.flat().map((node) => {
    const p = pos(node);
    const cls = ['node', node.type, reach.has(node.id) ? 'reach' : '', run.visited.includes(node.id) ? 'done' : ''].join(' ');
    return `<div class="${cls}" style="left:${p.x}%;top:${p.y}%" title="Floor ${node.floor + 1}: ${NODE_LABEL[node.type]}"
      ${reach.has(node.id) ? `data-act="node" data-id="${node.id}" role="button"` : ''}>${NODE_ICON[node.type]}</div>`;
  }).join('');
  const labels = run.map.map((row, f) =>
    `<div class="floorlab" style="top:${96 - f * (92 / 14)}%">F${f + 1}</div>`).join('');
  $stage.innerHTML = `<div id="mapwrap">
    <div id="map"><svg width="100%" height="100%" style="position:absolute;inset:0">${lines}</svg>${labels}${nodes}</div>
    <div id="mapside"><h3>15 FLOORS · ONE BOSS</h3>
      <p>Pick a glowing room. Every path ends at <b style="color:#ff9d8f">♛ The Final Auditor</b> on floor 15 — win there, or the run ends in debt.</p>
      <p>⚔ Combat — cards + gold<br>★ Elite — guaranteed relic<br>◈ Shop — priced cards &amp; relics<br>♥ Rest — heal or upgrade<br>? Event — one of 48 shrines<br>◆ Treasure — relic + gold</p>
      <p>HP ${run.hp}/${run.maxHp} · Gold ${run.gold}<br>Deck ${run.deck.length} cards · Relics ${run.relics.length}/60<br>Kills ${run.kills} · Seed ${run.seed}</p>
      <p style="color:#9fd8e8">Records: ${records.wins} wins / ${records.runs} runs · best score ${records.best}</p>
    </div></div>`;
}

function renderReward() {
  const r = run.reward;
  $stage.innerHTML = `<div class="panel">
    <h2>${r.treasure ? 'TREASURE' : 'VICTORY — FLOOR ' + (run.floor + 1) + ' CLEARED'}</h2>
    <p>+${r.gold} gold (now ${run.gold}). ${r.cards.length ? 'Choose <b>1 of 3 cards</b> for your deck, or skip to keep it lean.' : ''}</p>
    <div class="choices">${r.cards.map((id, i) =>
      `<div data-act="reward-card" data-i="${i}" style="cursor:${r.takenCard ? 'default' : 'pointer'};opacity:${r.takenCard ? .45 : 1}">${cardHTML(id, i)}</div>`).join('')}</div>
    ${r.relic ? `<p style="margin-top:14px">Relic offered: <b style="color:#ffd166">${esc(r.relic.name)}</b> — ${esc(r.relic.text)}
      ${r.takenRelic ? '(taken)' : `<button class="bigbtn" data-act="reward-relic" style="margin:0 0 0 10px;padding:7px 20px;font-size:18px">Take relic</button>`}</p>` : ''}
    <button class="bigbtn" data-act="to-map">${r.cards.length && !r.takenCard ? 'Skip card — back to map ▸' : 'Back to map ▸'}</button>
  </div>`;
}
function renderShop() {
  const s = run.shop;
  $stage.innerHTML = `<div class="panel" style="width:min(1320px,98%)">
    <h2>◈ THE TOLL SHOP — gold ${run.gold}</h2>
    <p>Every price is printed. Cards join your deck (${run.deck.length} now); relics pay out all run.</p>
    <div class="choices">${s.cards.map((item, i) =>
      `<div data-act="buy-card" data-i="${i}" style="cursor:pointer;opacity:${item.sold ? .35 : 1}">${cardHTML(item.id, i, { price: item.sold ? 'SOLD' : item.price })}</div>`).join('')}</div>
    <div class="choices">
      ${s.relics.map((item, i) => { const r = RELICS.find((x) => x.id === item.id); return `
        <button class="choice" data-act="buy-relic" data-i="${i}" ${item.sold || run.gold < item.price ? 'disabled' : ''}>
          <b style="color:#ffd166">${esc(r.name)}</b><br>${esc(r.text)}<br><span class="price">${item.sold ? 'SOLD' : item.price + ' gold'}</span></button>`; }).join('')}
      <button class="choice" data-act="remove-card" ${s.removed || run.gold < s.removePrice ? 'disabled' : ''}>
        <b>Burn a card from your deck</b><br>Removes your weakest starter card for good.<br>
        <span class="price">${s.removed ? 'DONE' : s.removePrice + ' gold'}</span></button>
    </div>
    <button class="bigbtn" data-act="to-map">Leave shop ▸</button>
  </div>`;
}
function renderEvent() {
  const e = run.event;
  $stage.innerHTML = `<div class="panel">
    <h2>? ${esc(e.name)}</h2><p>${esc(e.flavour)}</p>
    <p>One of <b>48 events</b>. The prices are honest; the choice is yours. Gold ${run.gold} · HP ${run.hp}/${run.maxHp}</p>
    <div class="choices">
      <button class="choice" data-act="event-pay" ${run.gold < e.gold ? 'disabled' : ''}>Pay <span class="price">${e.gold} gold</span><br>Gain a random relic (of 60).</button>
      <button class="choice" data-act="event-blood">Pay <span class="price">${e.hpCost} HP</span><br>Add a rare card to your deck.</button>
      <button class="choice" data-act="event-leave">Walk away<br>Heal 5 HP. No price, no prize.</button>
    </div></div>`;
}
function renderRest() {
  const heal = Math.round(run.maxHp * 0.3);
  $stage.innerHTML = `<div class="panel">
    <h2>♥ REST — FLOOR ${run.floor + 1}</h2>
    <p>A brazier, a whetstone, a moment the ledger is not watching. HP ${run.hp}/${run.maxHp} · Deck ${run.deck.length} cards.</p>
    <div class="choices">
      <button class="choice" data-act="rest-heal">Rest<br>Heal <span class="price">${heal} HP</span> (30% of max).</button>
      <button class="choice" data-act="rest-smith">Smith<br>Upgrade a starter card into a stronger form (free, permanent).</button>
    </div></div>`;
}
function renderOver() {
  const win = run.over === 'win';
  $stage.innerHTML = `<div class="panel">
    <h2>${win ? '♛ THE LEDGER IS BALANCED' : 'THE DEBT COLLECTS YOU'}</h2>
    <p>${win ? 'The Final Auditor stamps your page PAID IN FULL. Fifteen floors, settled.'
      : `You fell on floor ${run.floor + 1} of 15. The ledger keeps your name for next time.`}</p>
    <p>Score <b style="color:#ffd166;font-size:26px">${score(run)}</b> = floors ${run.floor * 120} + kills ${run.kills * 45}
      + gold ${run.gold} + relics ${run.relics.length * 90}${win ? ` + victory 1500 + HP bonus ${run.hp * 10}` : ''}<br>
      Deck ${run.deck.length} cards · Relics ${run.relics.length} · Kills ${run.kills} · Turns ${run.turns} · Seed ${run.seed}</p>
    <p>Records: ${records.wins} wins / ${records.runs} runs · best score ${records.best}</p>
    <button class="bigbtn" data-act="restart">New run (R) ▸</button>
  </div>`;
}
function renderOverlay() {
  if (!overlay) return '';
  const body = overlay === 'help' ? `
    <h2>How to play</h2>
    <ul>
      <li><b>Map:</b> click a glowing room. 15 floors, branching paths, boss on floor 15 ends the run.</li>
      <li><b>Combat:</b> draw 5, spend 3 energy. Click a card (or keys 1-9), then click an enemy to attack it; click a selected skill again (or Enter) to play it. E or END TURN passes.</li>
      <li><b>Intents</b> print above every enemy: ATK damage, BLK guard, BUFF strength, HEX vulnerable. Block absorbs damage and resets each turn.</li>
      <li><b>Statuses:</b> Vulnerable +50% damage taken, Weak -25% damage dealt, Burn/Poison ticks each turn, Strength adds to every hit.</li>
      <li><b>Ember Bargain:</b> once per turn, burn a hand card for +2 energy and draw 1 — priced against keeping it.</li>
      <li><b>Build:</b> 180 cards in 6 schools, 60 relics, 48 events, shops with printed prices, rests that heal 30% or smith a card.</li>
      <li>Pause P/Esc · Help H · Mute M · Restart R on the end screen. Progress records save locally.</li>
    </ul>` : `<h2>Paused</h2><p>The ledger waits. HP ${run.hp}/${run.maxHp}, floor ${run.floor + 1}/15, gold ${run.gold}.</p>`;
  return `<div class="overlay"><div class="panel">${body}
    <button class="bigbtn" data-act="close-overlay">Back to the run</button></div></div>`;
}
function render() {
  renderStats();
  ({ map: renderMap, combat: renderCombat, reward: renderReward, shop: renderShop,
     event: renderEvent, rest: renderRest, over: renderOver })[run.screen]();
  if (overlay) $stage.insertAdjacentHTML('beforeend', renderOverlay());
}

// ---- actions ---------------------------------------------------------------
function afterCombatCheck() {
  if (run.screen === 'over') finishRun();
  sel = -1;
  if (run.combat) target = Math.max(0, run.combat.enemies.findIndex((e) => e.hp > 0));
  render();
}
function finishRun() {
  if (run.counted) return;
  run.counted = true;
  records.runs++; if (run.over === 'win') records.wins++;
  records.best = Math.max(records.best, score(run));
  saveRecords();
}
function tryPlay(index, targetIdx) {
  const card = cardById(run.combat.hand[index]);
  const res = playCard(run, index, targetIdx);
  if (!res.ok) { toast(res.why === 'not enough energy' ? `Not enough energy for ${card.name} (cost ${card.cost}, have ${run.combat.energy}).` : res.why); blip(160, 0.12, 'sawtooth'); return; }
  blip(card.type === 'attack' ? 520 : 660);
  afterCombatCheck();
}
const actions = {
  help: () => { overlay = 'help'; render(); },
  pause: () => { overlay = overlay === 'pause' ? null : 'pause'; render(); },
  'close-overlay': () => { overlay = null; render(); },
  mute: (el) => { muted = !muted; el.textContent = muted ? 'Sound off' : 'Sound on'; },
  node: (el) => {
    const node = run.map.flat().find((n) => n.id === el.dataset.id);
    if (!node || !reachable(run).includes(node)) return;
    sel = -1; enterNode(run, node); blip(440); render();
  },
  card: (el) => {
    const i = Number(el.dataset.i);
    const card = cardById(run.combat.hand[i]);
    if (sel === i && card.type !== 'attack' && card.form !== 'Hex') { tryPlay(i, target); return; }
    sel = i; blip(740, 0.05);
    toast(card.type === 'attack' || card.form === 'Hex'
      ? `${card.name} selected — click an enemy (intent printed above it).`
      : `${card.name} selected — click it again or press Enter to play.`);
    render();
  },
  foe: (el) => {
    target = Number(el.dataset.i);
    if (sel >= 0) tryPlay(sel, target); else render();
  },
  burn: () => { if (sel >= 0 && burnCard(run, sel).ok) { blip(300, 0.16, 'sawtooth'); sel = -1; render(); } },
  keep: () => { toast('Kept. The bargain stays open this turn.'); },
  end: () => { endTurn(run); blip(240); afterCombatCheck(); },
  'reward-card': (el) => {
    if (run.reward.takenCard) return;
    const id = run.reward.cards[Number(el.dataset.i)];
    run.deck.push(id); run.reward.takenCard = true;
    toast(`${cardById(id).name} added to your deck (${run.deck.length} cards).`); blip(880); render();
  },
  'reward-relic': () => { gainRelic(run, run.reward.relic); run.reward.takenRelic = true; blip(980); render(); },
  'to-map': () => { run.screen = 'map'; run.reward = null; run.shop = null; render(); },
  'buy-card': (el) => {
    const item = run.shop.cards[Number(el.dataset.i)];
    if (item.sold) return;
    if (run.gold < item.price) { toast(`Need ${item.price} gold, have ${run.gold}.`); return; }
    run.gold -= item.price; item.sold = true; run.deck.push(item.id);
    toast(`Bought ${cardById(item.id).name} for ${item.price} gold.`); blip(880); render();
  },
  'buy-relic': (el) => {
    const item = run.shop.relics[Number(el.dataset.i)];
    if (item.sold || run.gold < item.price) return;
    run.gold -= item.price; item.sold = true;
    gainRelic(run, RELICS.find((r) => r.id === item.id)); blip(980); render();
  },
  'remove-card': () => {
    const s = run.shop;
    if (s.removed || run.gold < s.removePrice) return;
    run.gold -= s.removePrice; s.removed = true;
    const idx = run.deck.findIndex((id) => ['ember-slash', 'stone-ward', 'gale-jab'].includes(id));
    const [gone] = run.deck.splice(idx >= 0 ? idx : 0, 1);
    toast(`Burned ${cardById(gone).name} from your deck for ${s.removePrice} gold.`); render();
  },
  'event-pay': () => {
    if (run.gold < run.event.gold) return;
    run.gold -= run.event.gold;
    const relic = RELICS.find((r) => !run.relics.includes(r.id) && r.mat >= 2) || RELICS[0];
    gainRelic(run, relic); toast(`Paid ${run.event.gold} gold. Gained ${relic.name}.`);
    run.screen = 'map'; render();
  },
  'event-blood': () => {
    run.hp = Math.max(1, run.hp - run.event.hpCost);
    const rare = CARDS.filter((c) => c.rarity === 'rare');
    const card = rare[Math.floor(run.rng() * rare.length)];
    run.deck.push(card.id);
    toast(`Paid ${run.event.hpCost} HP. ${card.name} joins your deck.`);
    run.screen = 'map'; render();
  },
  'event-leave': () => {
    run.hp = Math.min(run.maxHp, run.hp + 5);
    toast('Walked away. Healed 5 HP.');
    run.screen = 'map'; render();
  },
  'rest-heal': () => {
    const heal = Math.round(run.maxHp * 0.3);
    run.hp = Math.min(run.maxHp, run.hp + heal);
    toast(`Rested: +${heal} HP.`); run.screen = 'map'; render();
  },
  'rest-smith': () => {
    const idx = run.deck.findIndex((id) => id.endsWith('-slash') || id.endsWith('-ward'));
    if (idx >= 0) {
      const old = cardById(run.deck[idx]);
      const better = CARDS.find((c) => c.school === old.school && c.form === (old.type === 'attack' ? 'Heavy Arc' : 'Bulwark'));
      run.deck[idx] = better.id;
      toast(`Smithed ${old.name} into ${better.name}.`);
    } else toast('Nothing left to smith; healed 5 HP.'), run.hp = Math.min(run.maxHp, run.hp + 5);
    run.screen = 'map'; render();
  },
  restart: () => { seed = (Date.now() % 1000000000); run = newRun(seed); sel = -1; overlay = null; render(); },
  noop: () => {},
};
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (el && actions[el.dataset.act]) actions[el.dataset.act](el);
});
document.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'h') return actions.help();
  if (k === 'p' || k === 'escape') return actions.pause();
  if (k === 'm') return actions.mute(document.getElementById('mutebtn'));
  if (overlay) return;
  if (run.screen === 'over' && k === 'r') return actions.restart();
  if (run.screen !== 'combat') return;
  const c = run.combat;
  if (/^[1-9]$/.test(k) && c.hand[Number(k) - 1]) { sel = Number(k) - 1; render(); }
  else if (k === 'enter' && sel >= 0) tryPlay(sel, target);
  else if (k === 'b' && sel >= 0) actions.burn();
  else if (k === 'e' || k === ' ') { ev.preventDefault(); actions.end(); }
  else if (k === 'arrowright' || k === 'tab') { ev.preventDefault(); target = (target + 1) % c.enemies.length; render(); }
  else if (k === 'arrowleft') { target = (target + c.enemies.length - 1) % c.enemies.length; render(); }
});

// ---- deterministic screenshot states (real engine states, staged) ----------
function stageCover() {
  run = newRun(20261212);
  run.floor = 6; run.hp = 54; run.maxHp = 78; run.gold = 187;
  run.deck = [...run.deck, 'ember-flurry', 'void-hex', 'tide-insight', 'thorn-twin-fang', 'gale-tempo', 'stone-bulwark'];
  run.relics = ['r4-2', 'r7-1'];
  run.visited = run.map.slice(0, 7).map((row) => row[0].id);
  run.nodeId = run.map[6][0].id;
  startCombat(run, 'elite');
  const c = run.combat;
  // Stage the exact decision the cover must prove: intents, energy, hand.
  c.enemies = c.enemies.slice(0, 3);
  while (c.enemies.length < 3) c.enemies.push({ ...c.enemies[0], uid: c.enemies.length });
  const names = [['Dread Ember Knight', 'knight', 3, 61, 78], ['Gilded Ledger Wraith', 'wraith', 2, 34, 34], ['Ashen Glass Moth', 'moth', 1, 19, 23]];
  const patterns = [['atk', 'blk', 'buff'], ['debuff', 'atk', 'atk'], ['atk', 'buff', 'atk']];
  c.enemies.forEach((e, i) => Object.assign(e, { name: names[i][0], shape: names[i][1], tier: names[i][2], hp: names[i][3], maxHp: names[i][4], pattern: patterns[i], block: i === 1 ? 9 : 0, str: i === 0 ? 2 : 0, vuln: i === 0 ? 2 : 0, weak: 0, poison: i === 2 ? 4 : 0 }));
  c.enemies[0].intent = { kind: 'atk', value: 12, label: 'ATK 12' };
  c.enemies[1].intent = { kind: 'blk', value: 12, label: 'BLK 12' };
  c.enemies[2].intent = { kind: 'buff', value: 2, label: 'BUFF +2 STR' };
  c.hand = ['void-hex', 'ember-heavy-arc', 'stone-bulwark', 'thorn-twin-fang', 'tide-insight', 'gale-jab'];
  c.drawPile = Array.from({ length: 14 }, (_, i) => run.deck[i % run.deck.length]);
  c.discard = ['ember-slash', 'stone-ward', 'gale-jab', 'void-pierce', 'tide-ward', 'thorn-snare'];
  c.exhaust = ['ember-surge'];
  c.energy = 2; c.maxEnergy = 3; c.block = 11; c.turn = 3; c.burnedThisTurn = false;
  c.log = ['Dread Ember Knight attacks for 12 next — block or kill first.',
    'Void Hex: 2 Vulnerable makes Heavy Arc hit for 24.',
    'Burn the Hex: +2 energy, Heavy Arc + Bulwark. Keep it: Hex, then choose.'];
  sel = 0; target = 0;
}
function stageMap() {
  run = newRun(20261212);
  run.floor = 5; run.hp = 58; run.gold = 214;
  run.deck.push('ember-flurry', 'void-hex', 'tide-insight', 'stone-bulwark');
  run.relics = ['r4-2', 'r7-1', 'r0-2'];
  // Walk a real reachable path to floor 6.
  let node = run.map[0][1];
  run.visited = [node.id]; run.nodeId = node.id; run.floor = 0;
  for (let f = 1; f <= 5; f++) {
    const next = reachable(run)[0];
    run.visited.push(next.id); run.nodeId = next.id; run.floor = f;
  }
  run.screen = 'map';
}
function stageShop() {
  run = newRun(777);
  run.floor = 8; run.hp = 63; run.gold = 342;
  run.deck.push('ember-flurry', 'void-hex', 'tide-insight');
  run.relics = ['r4-2'];
  run.visited = run.map.slice(0, 9).map((row) => row[0].id);
  run.nodeId = run.map[8][0].id;
  enterNode(run, { id: run.nodeId, floor: 8, col: 0, type: 'shop', next: [] });
  run.shop.cards[0].id = 'ember-cataclysm'; run.shop.cards[0].price = 150;
  run.shop.cards[1].id = 'void-covenant'; run.shop.cards[1].price = 95;
  run.shop.cards[2].id = 'tide-grimoire'; run.shop.cards[2].price = 95;
  run.shop.cards[3].id = 'stone-avalanche'; run.shop.cards[3].price = 150;
}
function stageBoss() {
  run = newRun(4242);
  run.floor = 14; run.hp = 47; run.maxHp = 84; run.gold = 268;
  run.deck.push('ember-cataclysm', 'void-hex', 'stone-bulwark', 'tide-insight', 'thorn-flurry', 'gale-tempo');
  run.relics = ['r4-2', 'r3-3', 'r0-2'];
  run.visited = run.map.slice(0, 15).map((row) => row[0].id);
  run.nodeId = 'f14-0';
  startCombat(run, 'boss');
  const c = run.combat;
  c.enemies[0].hp = 132; c.enemies[0].vuln = 2; c.enemies[0].poison = 6; c.enemies[0].str = 2;
  c.enemies[0].intent = { kind: 'atk', value: 18, label: 'ATK 18' };
  c.hand = ['ember-cataclysm', 'stone-bulwark', 'void-hex', 'tide-insight', 'thorn-twin-fang'];
  c.drawPile = Array.from({ length: 11 }, (_, i) => run.deck[i % run.deck.length]);
  c.discard = ['ember-slash', 'stone-ward', 'void-pierce', 'gale-jab'];
  c.energy = 3; c.block = 8; c.turn = 6;
  c.log = ['The Final Auditor raises the stamp: ATK 18.',
    'Cataclysm (3 energy) hits 12 x 3, +50% while Vulnerable.',
    'Or Bulwark + Hex and survive the stamp. Choose.'];
  sel = 0; target = 0;
}
if (shot === 'cover') stageCover();
else if (shot === 'map') stageMap();
else if (shot === 'shop') stageShop();
else if (shot === 'boss') stageBoss();
render();
console.log(`ASHEN LEDGER ready: ${COUNTS.cards} cards, ${COUNTS.enemies} enemies, ${COUNTS.floors} floors, ${COUNTS.relics} relics, ${COUNTS.events} events`);
