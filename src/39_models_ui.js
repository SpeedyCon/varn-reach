// ============================================================================
//  39_models_ui.js — the model viewer: every soldier, droid, vehicle, aircraft, Jedi and Sith of the game,
//  turning slowly (or dragged round), playing each of its moves. Opened from the top bar (Models).
// ============================================================================
const MV = { cat: 'rep', item: 'clone', anim: 'walk', hd: 2, spin: true, raf: 0, last: 0, spinT: 0, drag: null, unit: { id: 7, btrail: [] }, fit: {} };
function mvCats() {
  const nm = (k) => (UT[k] && UT[k].name) || k;
  const hero = (side) => HERO_ORDER[side].map(k => { const n = (side === REP ? JEDI_NAMES : ACOLYTE_NAMES).find(x => x.includes(k)); return [k, n || k]; });
  return [
    { id: 'rep', name: 'Republic troops', type: 'troop', items: ['clone', 'cloneSgt', 'cloneCmdr', 'cloneH', 'cloneAT', 'cloneGren', 'cloneMedic', 'cloneFlame', 'cloneJet', 'cloneSniper', 'cloneScout'].map(k => [k, nm(k)]) },
    { id: 'cis', name: 'Droid army', type: 'troop', items: ['b1', 'oom', 'b1Gren', 'b1Rocket', 'b1Flame', 'b1Sniper', 'repair', 'b2', 'b2Gren', 'b2rp', 'bx', 'tactical', 'dk'].map(k => [k, nm(k)]) },
    { id: 'veh', name: 'Vehicles', type: 'veh', items: ['atte', 'atap', 'atrt', 'tx130', 'barc', 'aat', 'spider', 'og9', 'hailfire', 'stap'].map(k => [k, nm(k)]) },
    { id: 'air', name: 'Aircraft', type: 'air', items: [['laat', 'Republic gunship'], ['fighter', 'Republic fighter'], ['hmp', 'Droid gunship'], ['vulture', 'Droid fighter']] },
    { id: 'jedi', name: 'Jedi', type: 'hero', items: hero(REP) },
    { id: 'sith', name: 'Sith', type: 'hero', items: hero(CIS) },
  ];
}
const AIR_SIDE = { laat: REP, fighter: REP, hmp: CIS, vulture: CIS };
// the moves each kind of model has: a name, and its frames (played at a pace)
function mvAnims(type, item) {
  const seq = (p, n) => Array.from({ length: n }, (_, i) => p + i);
  if (type === 'troop' && item === 'dk') return { roll: { n: 'Rolling', f: seq('roll', 4), fps: 10 }, unfold: { n: 'Unfolding', f: ['roll0', 'roll0', 'unfold0', 'unfold1', 'stand', 'stand', 'stand', 'stand'], fps: 5 }, fire: { n: 'Firing', f: ['stand', 'fire'], fps: 6 }, dead: { n: 'Wrecked', f: ['unfold0'], fps: 1 } };
  if (type === 'troop') {
    const A = { idle: { n: 'Standing', f: ['idle'], fps: 1 }, walk: { n: 'Walking', f: seq('walk', 8), fps: 10 }, run: { n: 'Running', f: seq('run', 8), fps: 13 }, aim: { n: 'Aiming', f: ['aim'], fps: 1 }, fire: { n: 'Firing', f: ['aim', 'fire', 'aim', 'fire', 'aim', 'aim'], fps: 9 },
      kneel: { n: 'Kneeling', f: ['kneel', 'kneelF', 'kneel', 'kneel'], fps: 6 }, prone: { n: 'Prone', f: ['prone'], fps: 1 }, hit: { n: 'Hit', f: ['idle', 'hit', 'hit', 'idle', 'idle', 'idle'], fps: 6 }, dead: { n: 'Down', f: ['dead0'], fps: 1 } };
    const lk = tlook(item);
    if (lk.body === 'clone' || lk.body === 'b1') A.throw = { n: 'Throwing', f: ['idle', 'throw0', 'throw0', 'throw1', 'throw1', 'idle'], fps: 6 };
    if (item === 'cloneMedic' || item === 'repair') A.heal = { n: 'Healing', f: ['heal'], fps: 1 };
    if (item === 'cloneJet') A.jump = { n: 'Jetpack', f: ['jump'], fps: 1 };
    if (lk.body === 'b2' || lk.body === 'tac') { delete A.kneel; delete A.prone; }
    return A;
  }
  if (type === 'veh') {
    const VK = VKIND[item], A = { st: { n: VK.hover ? 'Hovering' : 'Standing', f: ['hull:st'], fps: 1 } };
    if (VK.walk) A.walk = { n: 'Walking', f: seq('hull:w', 8), fps: 8 };
    if (VK.deploy) A.dep = { n: 'Braced to fire', f: ['hull:dep'], fps: 1 };
    if (VK.roll) A.roll = { n: 'Rolling', f: seq('hull:r', 4), fps: 10 };
    if (VK.lean) A.lean = { n: 'Leaning into turns', f: ['hull:b0', 'hull:b-1', 'hull:b-1', 'hull:b0', 'hull:b1', 'hull:b1'], fps: 3 };
    if (VK.tur) A.fire = { n: 'Firing', f: ['hull:st'], fps: 1, fire: 1 };
    A.dead = { n: 'Wrecked', f: ['hull:dead'], fps: 1, dead: 1 };
    return A;
  }
  if (type === 'air') return { level: { n: 'Level flight', f: ['air:b0'], fps: 1 }, bank: { n: 'Banking', f: ['air:b0', 'air:b-1', 'air:b-1', 'air:b0', 'air:b1', 'air:b1'], fps: 3 } };
  return { ready: { n: 'On guard', f: ['ready'], fps: 1 }, walk: { n: 'Walking', f: seq('walk', 8), fps: 10 }, run: { n: 'Running', f: seq('run', 8), fps: 13 }, cut: { n: 'A cut', f: ['ready', 'swing0', 'swing1', 'swing2', 'swing2', 'ready', 'swing2', 'swing1', 'swing0', 'ready'], fps: 9, swing: 1 },
    block: { n: 'Blocking', f: ['block', 'block2', 'block', 'block'], fps: 4, defl: 1 }, force: { n: 'The Force', f: ['ready', 'force', 'force', 'force', 'ready'], fps: 4 }, leap: { n: 'Leaping', f: ['ready', 'leap', 'leap', 'ready'], fps: 4 }, dead: { n: 'Down', f: ['dead0'], fps: 1 } };
}
function mvCat() { return mvCats().find(c => c.id === MV.cat) || mvCats()[0]; }
function openModels() {
  let el = document.getElementById('mvwin');
  if (!el) {
    el = document.createElement('div'); el.id = 'mvwin'; el.className = 'overlay'; document.body.appendChild(el);
    el.addEventListener('mousedown', ev => { if (ev.target === el) closeModels(); });
    el.addEventListener('click', ev => {
      const b = ev.target.closest('[data-mv]'); if (!b) return; ev.stopPropagation();
      const a = b.dataset.mv, v = b.dataset.v;
      if (a === 'close') { closeModels(); return; }
      if (a === 'cat') { MV.cat = v; MV.item = mvCat().items[0][0]; MV.anim = Object.keys(mvAnims(mvCat().type, MV.item))[0] === 'idle' ? 'walk' : Object.keys(mvAnims(mvCat().type, MV.item))[0]; }
      if (a === 'item') { MV.item = v; const A = mvAnims(mvCat().type, v); if (!A[MV.anim]) MV.anim = Object.keys(A)[A.walk ? Object.keys(A).indexOf('walk') : 0]; }
      if (a === 'anim') MV.anim = v;
      if (a === 'spin') MV.spin = !MV.spin;
      if (a === 'turn') { MV.hd = (MV.hd + (+v) + 16) % 16; MV.spin = false; }
      renderModels();
    });
  }
  renderModels();
  if (!MV.raf) { MV.t0 = performance.now(); MV.raf = requestAnimationFrame(mvTick); }
}
function closeModels() { const el = document.getElementById('mvwin'); if (el) el.remove(); if (MV.raf) cancelAnimationFrame(MV.raf); MV.raf = 0; }
function toggleModels() { if (document.getElementById('mvwin')) closeModels(); else openModels(); }
function renderModels() {
  const el = document.getElementById('mvwin'); if (!el) return;
  const cats = mvCats(), cat = mvCat(), A = mvAnims(cat.type, MV.item), it = cat.items.find(x => x[0] === MV.item) || cat.items[0];
  const L = cat.type === 'hero' ? HERO_LOOKS[MV.item] : null;
  el.innerHTML = `<div class="hbox mvbox"><button class="x" data-mv="close" title="Close (Esc)">✕</button><h2>Models</h2>
    <div class="small">Every figure and machine in the game, built in 3D and drawn from sixteen sides. Drag the picture to turn it.</div>
    <div class="tabs">${cats.map(c => `<button class="tab ${c.id === cat.id ? 'on' : ''}" data-mv="cat" data-v="${c.id}">${esc(c.name)}</button>`).join('')}</div>
    <div class="mvmain"><div class="mvlist">${cat.items.map(([k, n]) => `<button class="mvit ${k === MV.item ? 'on' : ''}" data-mv="item" data-v="${k}">${esc(n)}</button>`).join('')}</div>
    <div class="mvstage"><canvas id="mvcv"></canvas>
      <div class="mvname">${esc(it[1])}${L ? ` <span class="sw" style="background:${L.saber}"></span>` : ''}</div>
      <div class="mvctl">${Object.entries(A).map(([k, a]) => `<button class="${k === MV.anim ? 'on' : ''}" data-mv="anim" data-v="${k}">${a.n}</button>`).join('')}
        <span class="sp"></span><button data-mv="turn" data-v="-1" title="Turn left">⟲</button><button class="${MV.spin ? 'on' : ''}" data-mv="spin" title="Turn by itself">Turn</button><button data-mv="turn" data-v="1" title="Turn right">⟳</button></div></div>
      <div class="mvstats">${unitStatsHTML(cat.type, MV.item)}</div></div></div>`;
  const cv = el.querySelector('#mvcv');
  cv.onpointerdown = (ev) => { MV.drag = { x: ev.clientX, hd: MV.hd }; MV.spin = false; cv.setPointerCapture(ev.pointerId); const b = el.querySelector('[data-mv="spin"]'); if (b) b.classList.remove('on'); };
  cv.onpointermove = (ev) => { if (!MV.drag) return; MV.hd = ((MV.drag.hd + Math.round((ev.clientX - MV.drag.x) / 22)) % 16 + 16) % 16; };
  cv.onpointerup = () => { MV.drag = null; };
}
// the frame being shown: its sprite (asked of the helpers at the size it's shown), or the nearest one ready
function mvSprite(type, item, pose, hd, R) {
  const tag = 'MV|' + type + '|' + item + '|' + pose + '|' + hd + '|' + R;
  let job;
  // (smoothed edges in the viewer: it's a close look)
  if (type === 'troop') job = { type: 'troop', kind: item, pose, hd, R, SS: 2, detail: 1 };
  else if (type === 'hero') job = { type: 'hero', look: item, pose, hd, R, SS: 2, detail: 1 };
  else if (type === 'veh') job = { type: 'veh', kind: item, pose, hd, side: UT[item].side, R, SS: 2, detail: 1, opt: pose === 'hull:dead' ? { tint: [0.1, 0.08, 0.07, 0.62] } : undefined };
  else job = { type: 'veh', kind: item, pose, hd, side: AIR_SIDE[item], R, SS: 2, detail: 1 };
  return m3Want(tag, job, true);
}
function mvTick(now) {
  MV.raf = requestAnimationFrame(mvTick);
  const cv = document.getElementById('mvcv'); if (!cv) return;
  if (typeof m3Frame === 'function' && (V.scene !== 'iso' || UI.speed === 0)) m3Frame(8);   // (the battle may not be drawing: keep the helpers busy)
  const dpr = Math.min(2, window.devicePixelRatio || 1), W2 = cv.clientWidth, H2 = cv.clientHeight;
  if (cv.width !== Math.round(W2 * dpr) || cv.height !== Math.round(H2 * dpr)) { cv.width = Math.round(W2 * dpr); cv.height = Math.round(H2 * dpr); }
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // a floor: a soft spotlight and a few lines of an iso grid
  const g = ctx.createRadialGradient(W2 / 2, H2 * 0.7, 10, W2 / 2, H2 * 0.62, W2 * 0.7);
  g.addColorStop(0, '#3a4048'); g.addColorStop(1, '#14181d'); ctx.fillStyle = g; ctx.fillRect(0, 0, W2, H2);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1;
  const cx = W2 / 2, cy = H2 * 0.74;
  for (let i = -8; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 40 - 320, cy + i * 20 + 160); ctx.lineTo(cx + i * 40 + 320, cy + i * 20 - 160); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx + i * 40 - 320, cy - i * 20 - 160); ctx.lineTo(cx + i * 40 + 320, cy - i * 20 + 160); ctx.stroke(); }
  const cat = mvCat(), A = mvAnims(cat.type, MV.item), an = A[MV.anim] || Object.values(A)[0];
  if (MV.spin && !MV.drag && now - MV.spinT > 260) { MV.spinT = now; MV.hd = (MV.hd + 1) % 16; }
  const fi = Math.floor(Math.max(0, now - MV.t0) / 1000 * an.fps) % an.f.length, pose = an.f[fi];
  // how big: figures fill most of the stage; machines are scaled to fit
  const size = { troop: 15, hero: 15, veh: { atte: 52, og9: 64, atap: 48, aat: 44, tx130: 44, spider: 30, hailfire: 26, atrt: 26, stap: 18, barc: 32 }[MV.item] || 40, air: 62 }[cat.type];
  const sz = size * (cat.type === 'veh' ? (VKIND[MV.item].sc || 1) : 1);
  const s = Math.min(H2 * 0.62, W2 * 0.7) / sz, R = Math.min(cat.type === 'veh' || cat.type === 'air' ? 8 : 16, Math.max(2, Math.round(s * dpr * 2) / 2));
  // ask for every frame of this move from this side (so the cycle fills in quickly), then show this one,
  // or the last picture shown of this model while it's being made
  for (const f of an.f) mvSprite(cat.type, MV.item, f, MV.hd, R);
  let S = mvSprite(cat.type, MV.item, pose, MV.hd, R);
  const tag = cat.type + '|' + MV.item;
  if (S) MV.last = { tag, S }; else if (MV.last && MV.last.tag === tag) S = MV.last.S;
  const sy = cat.type === 'air' ? H2 * 0.52 : cy;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(cx, cy, sz * s * (cat.type === 'troop' || cat.type === 'hero' ? 0.42 : 0.55), sz * s * (cat.type === 'troop' || cat.type === 'hero' ? 0.18 : 0.26), 0, 0, TAU); ctx.fill();
  if (!S) { ctx.fillStyle = '#9aa4ae'; ctx.font = `13px ${FONT_C}`; ctx.textAlign = 'center'; ctx.fillText('building the model…', cx, H2 / 2); return; }
  m3Draw(ctx, S, cx, sy, s, false);
  // its turret, its lights, its blade
  if (cat.type === 'veh' && VKIND[MV.item].tur && S.anch.tur) {
    const T = mvSprite('veh', MV.item, an.fire && fi % 2 ? 'tur:r1' : 'tur:r0', MV.hd, R) || mvSprite('veh', MV.item, 'tur:r0', MV.hd, R);
    const tp = m3Anchor(S, 'tur', cx, sy, s);
    if (T && an.dead) { const DT = m3Want('MV|vt|' + MV.item + '|' + ((MV.hd + 5) % 16) + '|' + R, { type: 'veh', kind: MV.item, pose: 'tur:r0', hd: (MV.hd + 5) % 16, side: UT[MV.item].side, R, SS: 2, detail: 1, opt: { tint: [0.1, 0.08, 0.07, 0.62] } }, true); if (DT) m3Draw(ctx, DT, tp[0] + 26 * s, tp[1] + 14 * s - (S.anch.tur[1] < 0 ? S.anch.tur[1] * s * 0.85 : 0), s, false); }
    else if (T) { m3Draw(ctx, T, tp[0], tp[1], s, false); if (an.fire && fi % 2 === 0 && (now / 120 | 0) % 3 === 0) { const m = m3Anchor(T, 'muzzle', tp[0], tp[1], s); if (m) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const r = 9 * s; ctx.drawImage(glowSprite('#ffd8a0'), m[0] - r, m[1] - r, r * 2, r * 2); ctx.restore(); } } }
  }
  if (cat.type === 'hero') drawBlade(ctx, MV.unit, S, cx, sy, s, HERO_LOOKS[MV.item].saber, !!an.swing && pose.startsWith('swing'));
  if (cat.type === 'troop' && pose.endsWith('F') || pose === 'fire') { const m = m3Anchor(S, S.anch.muzzle2 && fi % 4 > 1 ? 'muzzle2' : 'muzzle', cx, sy, s); if (m) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const r = 4 * s; ctx.drawImage(glowSprite(UT[MV.item] && UT[MV.item].side === CIS ? '#ffb08a' : '#cfe8ff'), m[0] - r, m[1] - r, r * 2, r * 2); ctx.restore(); } }
  if ((cat.type === 'air') || (cat.type === 'troop' && pose === 'jump')) for (const n of ['jetL', 'jetR']) { const m = m3Anchor(S, n, cx, sy, s); if (!m) continue; ctx.save(); ctx.globalCompositeOperation = 'lighter'; const r = (cat.type === 'air' ? 4 : 2.4) * s * (0.85 + 0.15 * Math.sin(now / 50)); ctx.drawImage(glowSprite(cat.type === 'air' && AIR_SIDE[MV.item] === CIS ? '#ffb060' : '#9fd0ff'), m[0] - r, m[1] - r, r * 2, r * 2); ctx.restore(); }
}

// ---- the numbers behind each model: health, speed, sight, weapons, what it's for ----
const WPN_NAME = { rifle: 'Blaster rifle', rotary: 'Rotary blaster', rocket: 'Rocket launcher', e5: 'E-5 blaster', wrist: 'Wrist blasters', twin: 'Twin blasters',
  saber: 'Lightsaber', saber2: 'Red lightsaber', pistols: 'Twin blaster pistols', stapGun: 'Twin blaster cannons', atrtGun: 'Repeating blaster', atrtMortar: 'Mortar',
  carbine: 'Blaster carbine', sniper: 'Sniper rifle', sniperB: 'Long-barrel blaster', launcher: 'Grenade launcher', launcherB: 'Grenade launcher', flame: 'Flamethrower', flameB: 'Flamethrower',
  rocketB: 'Rocket launcher', vibro: 'Vibro-blade', mass: 'Mass-driver cannon', atteGun: 'Anti-personnel blasters', aatCannon: 'Main cannon', aatLaser: 'Twin lasers',
  spiderCannon: 'Heavy laser cannon', saberCannon: 'Twin laser cannons', saberLaser: 'Repeating blasters', atapCannon: 'Long-range cannon', atapGun: 'Chin blasters',
  hailfire: 'Missile pods', og9Laser: 'Heavy turbolaser', og9Gun: 'Anti-personnel blasters', laatGun: 'Door guns' };
const MV_ROLE = {  // one line on what each one is for
  clone: 'The backbone of every squad', cloneSgt: 'Leads a squad; troopers near him hold steadier', cloneCmdr: 'Leads the battalion from the front; steadies everyone around him',
  cloneH: 'Pins the enemy down with a wall of fire', cloneAT: 'Kills tanks and walkers', cloneGren: 'Shells troops behind cover', cloneMedic: 'Keeps the squad on its feet',
  cloneFlame: 'Clears trenches and bunkers up close', cloneJet: 'Jumps over walls and cliffs to flank', cloneSniper: 'Picks off leaders and specialists from far away', cloneScout: 'Sees far, stays hidden, marks targets',
  b1: 'Cheap, numerous and expendable', oom: 'Commands a platoon; relays the signal that keeps it fighting', b1Gren: 'Shells troops behind cover', b1Rocket: 'Kills tanks and walkers',
  b1Flame: 'Clears trenches up close', b1Sniper: 'Picks off clones from range', repair: 'Repairs droids and tanks; reactivates fallen B1s', b2: 'Tough, heavily armed, slow', b2Gren: 'A super battle droid that lobs grenades',
  b2rp: 'Flies over obstacles to strike from the flank', bx: 'A fast, cloaking commando with a blade', tactical: 'Commands the battalion; relays signal far and wide', dk: 'Rolls in fast, unfolds behind a shield',
  atte: 'The heavy six-legged assault walker: slow, tough, a huge gun', atap: 'Artillery on legs: braces to fire its long gun', atrt: 'A fast scout walker with a rider', tx130: 'A fast hover tank',
  barc: 'A speeder bike for scouting and raids', aat: 'The droid army\'s battle tank', spider: 'A walking cannon', og9: 'A giant walking turbolaser', hailfire: 'Rolling missile artillery', stap: 'A one-droid speeder for scouting',
};
const AIR_INFO = {
  laat: { name: 'Republic gunship', role: 'Carries a squad in and out of battle, and strafes with its door guns.', good: 'Inserting and pulling out troops; strafing infantry in the open', weak: 'Anti-air guns and vulture droids' },
  fighter: { name: 'Republic fighter', role: 'Escorts the gunships and hunts droid fighters.', good: 'Vulture droids; keeping the sky clear', weak: 'Anti-air guns' },
  hmp: { name: 'Droid gunship', role: 'Missile strikes on troops and vehicles.', good: 'Troops and light vehicles in the open', weak: 'Anti-air guns and Republic fighters' },
  vulture: { name: 'Droid fighter', role: 'Swarms in to shoot down gunships.', good: 'Gunships', weak: 'Republic fighters and anti-air guns' },
};
function wpnLine(k) {
  const W_ = WPN[k]; if (!W_) return '';
  const tags = [];
  if (W_.at) tags.push('anti-armour'); if (W_.splash) tags.push(`blast ${W_.splash} tiles`); if (W_.lob) tags.push('arcs over cover'); if (W_.flame) tags.push('burns a cone');
  if (W_.snipe) tags.push('aimed shot, best standing still'); if (W_.melee) tags.push('close combat'); if (W_.salvo) tags.push(`${W_.salvo} missiles a salvo`); if (W_.deploy) tags.push('must brace to fire');
  if (W_.heavy && !W_.flame && !W_.lob) tags.push('suppressing'); if (W_.min) tags.push(`not closer than ${W_.min} tiles`);
  const per = W_.flame ? `${W_.dmg} a burst` : W_.salvo ? `${W_.dmg} a missile (${W_.atDmg} on a vehicle)` : `${W_.dmg} a hit`;
  return `<div class="mvw"><b>${esc(WPN_NAME[k] || k)}</b><span>${per} · every ${W_.rof} s · range ${W_.rng} tiles</span>${tags.length ? `<i>${tags.join(' · ')}</i>` : ''}</div>`;
}
function mvBar(label, v, max, txt) { return `<div class="mvb"><span>${label}</span><u><s style="width:${Math.round(clamp(v / max, 0.03, 1) * 100)}%"></s></u><b>${txt}</b></div>`; }
function unitStatsHTML(type, item) {
  if (type === 'air') { const A = AIR_INFO[item]; return `<div class="mvs"><div class="mvr">${esc(A.role)}</div><div class="mvgw"><div><b>Good against</b> ${esc(A.good)}</div><div><b>Weak against</b> ${esc(A.weak)}</div></div><div class="small">Called in by battalion and company commanders for strikes and troop drops.</div></div>`; }
  const k = type === 'hero' ? (HERO_LOOKS[item].side === REP ? 'jedi' : 'acolyte') : item, T = UT[k]; if (!T) return '';
  const veh = !!T.veh, good = [], weak = [], traits = [];
  const W1 = WPN[T.w] || {};
  if (W1.at) good.push('tanks and walkers'); if (W1.splash && !W1.at) good.push('groups and troops in cover'); if (W1.flame) good.push('troops dug in, up close');
  if (W1.snipe) good.push('leaders and specialists, far away'); if (W1.melee) good.push('anything that comes close'); if (W1.heavy && !W1.flame && !W1.lob && !W1.at) good.push('pinning infantry down');
  if (!good.length) good.push(veh ? 'infantry' : 'infantry in the open');
  if (T.w2 && WPN[T.w2] && !WPN[T.w2].at && W1.at) good.push('infantry (second weapon)');
  if (veh) weak.push(T.armor === 'H' ? 'rockets and other tanks' : 'rockets, cannons, even blaster fire'); else if (T.hero) weak.push('crossfire, rockets, tank shells and artillery');
  else weak.push(W1.at ? 'massed blaster fire and artillery' : 'tanks, artillery and grenades'); if (T.droid && !T.relay) weak.push('losing the signal'); if (T.droid || veh) weak.push('ion grenades');
  if (W1.flame) weak.push('anything at range'); if (W1.snipe) weak.push('being rushed');
  if (T.leader) traits.push('Leads: nearby troops fight better'); if (T.aura) traits.push('Steadies everyone around'); if (T.medic) traits.push('Heals and revives the wounded'); if (T.repair) traits.push('Repairs droids and vehicles');
  if (T.stealth) traits.push('Hard to spot'); if (T.jump) traits.push(`Jumps up to ${T.jump} tiles`); if (T.relay) traits.push(`Relays droid signal (${T.relay} tiles)`); if (T.sigRes) traits.push('Keeps fighting with a weak signal');
  if (T.deflect) traits.push(`Turns about ${Math.round(T.deflect * 100)}% of blaster bolts`); if (T.force) traits.push(`Senses enemies ${T.force} tiles away through the Force`);
  if (T.shield) traits.push(`Shield of ${T.shield} (ion grenades knock it out)`); if (T.hover) traits.push('Hovers'); if (T.deploy) traits.push('Braces to fire its big gun');
  const A = T.hero ? (k === 'acolyte' ? { key: 'F', name: 'Force lightning', desc: 'Lightning arcs into every clone in a cone toward the cursor, up to 6 tiles: damage and suppression.' } : { key: 'F', name: 'Force push', desc: 'Hurls every droid within 4.5 tiles back, damages them and drops droideka shields.' }) : PC_ABILITY[k];
  let h = `<div class="mvs"><div class="mvr">${esc(MV_ROLE[k] || (T.hero ? (T.side === REP ? 'A Jedi: lightsaber, Force push and leap' : 'A Sith: red blade, Force lightning and leap') : ''))}</div>`;
  h += mvBar('Health', T.hp + (T.shield || 0), veh ? 2400 : 460, `${T.hp}${T.shield ? ' + ' + T.shield : ''}`);
  h += mvBar('Speed', T.spd, 3.5, `${T.spd} tiles/s`) + mvBar('Sight', T.sight, 44, `${T.sight} tiles`);
  if (T.armor) h += mvBar('Armour', { L: 1, M: 2, H: 3 }[T.armor], 3, { L: 'light', M: 'medium', H: 'heavy' }[T.armor]);
  h += `<div class="mvh">Weapons</div>` + wpnLine(T.w) + (T.w2 ? wpnLine(T.w2) : '');
  if (A) h += `<div class="mvh">When you play it (${A.key || 'E'})</div><div class="mvw"><b>${esc(A.name)}</b><span>${esc(A.desc)}</span></div>`;
  if (T.hero) h += `<div class="mvw"><b>Leap and deflection</b><span>Click an enemy up to 8 tiles away to leap at it. G holds a deflection stance that turns even more bolts.</span></div>`;
  if (traits.length) h += `<div class="mvh">Traits</div><div class="mvtr">${traits.map(t => `<span>${esc(t)}</span>`).join('')}</div>`;
  h += `<div class="mvgw"><div><b>Good against</b> ${esc(good.join(', '))}</div><div><b>Weak against</b> ${esc(weak.join(', '))}</div></div>`;
  return h + `</div>`;
}
