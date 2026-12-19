// ============================================================================
//  BATTLEFIELD MAPS — procedural isometric battlefields, one per objective node
//  Map axes: x = lateral (lanes are x-bands), y = depth. Republic edge y = MH-1,
//  Separatist edge y = 0. u = 1 - y/(MH-1) is the "advance" coordinate.
// ============================================================================
const MW = 192, MH = 192, MN = MW * MH;   // the battlefield (tiles)
// the generator draws every battlefield on a 96 × 96 design grid, then lays it out at twice the width and depth
const GW = 96, GH = 96, GN = GW * GH, MS = MW / GW;
const T_SAND = 0, T_DUNE = 1, T_HARD = 2, T_ROCKY = 3, T_ROAD = 4, T_CANYON = 5, T_SALT = 6, T_FLOOR = 7, T_GRASS = 8, T_WATER = 9, T_RUBBLE = 10, T_TRENCH = 11, T_PAD = 12;
// jungle (Mirrin) and foundry-world (Kelvarek) ground
const T_JUNGLE = 13, T_MUD = 14, T_ASH = 15, T_PLATE = 16, T_MOLTEN = 17, T_SLAG = 18, T_FORD = 19, T_STONE = 20;
const TERR_COST = [1.0, 1.3, 0.95, 1.25, 0.85, 1.0, 0.9, 0.9, 1.1, 99, 1.3, 1.15, 0.85, 1.2, 1.65, 1.0, 0.85, 99, 1.35, 1.9, 0.95];
const TERR_COL = ['#c8a26a', '#d6b47c', '#b5915e', '#a2825e', '#a8957a', '#9c7550', '#d9cdb0', '#85817a', '#8a9a5a', '#3f7d92', '#8d7f6c', '#8b6a48', '#8f8c86',
  '#4c5a30', '#5f5335', '#4a4744', '#686c72', '#f07a2a', '#6b5a4a', '#4f8378', '#9b9682'];
const isLiquid = t => t === T_WATER || t === T_MOLTEN;
const OB_NONE = 0, OB_ROCK = 1, OB_BARR = 2, OB_CRATE = 3, OB_TALLROCK = 4, OB_WALL = 5, OB_BLDG = 6, OB_PALM = 7, OB_DISH = 8, OB_PIPE = 9,
  OB_TREE = 10, OB_BUSH = 11, OB_SCRAP = 12, OB_SILO = 13;
// h: height (tiles of ISO_E), cov: cover to a unit beside/inside it, pass: walkable, los: blocks fire, conceal: extra sight blocking
const OBP = [
  { h: 0, cov: 0, pass: 1, los: 0, col: null },
  { h: 0.7, cov: 0.45, pass: 0, los: 0, col: '#8b6d52' },
  { h: 0.6, cov: 0.5, pass: 0, los: 0, col: '#8a8578' },
  { h: 0.8, cov: 0.4, pass: 0, los: 0, col: '#8f7a55' },
  { h: 2.4, cov: 0.65, pass: 0, los: 1, col: '#7b5d44' },
  { h: 1.8, cov: 0.6, pass: 0, los: 1, col: '#958877' },
  { h: 2.8, cov: 0.65, pass: 0, los: 1, col: '#a49580' },
  { h: 1.6, cov: 0.2, pass: 1, los: 0, col: '#5f7a3a', conceal: 0.9 },
  { h: 3.6, cov: 0.6, pass: 0, los: 1, col: '#9aa0a6' },
  { h: 0.9, cov: 0.45, pass: 0, los: 0, col: '#77736a' },
  { h: 3.4, cov: 0.55, pass: 0, los: 1, col: '#2f5a26' },
  { h: 0.9, cov: 0.25, pass: 1, los: 0, col: '#4f7a2e', conceal: 1.1 },
  { h: 1.0, cov: 0.5, pass: 0, los: 0, col: '#6d5340' },
  { h: 3.8, cov: 0.65, pass: 0, los: 1, col: '#8a8f96' },
];
// obstacle colours per world (index -> colour); anything not listed keeps OBP.col
const BIOME_OB_COL = {
  jungle: { [OB_ROCK]: '#6f7563', [OB_TALLROCK]: '#7d8170', [OB_WALL]: '#8c9278', [OB_BLDG]: '#c9c0a4', [OB_PALM]: '#4f7a34', [OB_CRATE]: '#7d6a48', [OB_BARR]: '#7b7f6c' },
  industrial: { [OB_ROCK]: '#5d554c', [OB_TALLROCK]: '#5f5a55', [OB_WALL]: '#5f6369', [OB_BLDG]: '#6a6e75', [OB_CRATE]: '#7e6b47', [OB_BARR]: '#6e6f70', [OB_PIPE]: '#7f7a72', [OB_DISH]: '#8f949a' },
};
const BIOME_FILL = { desert: T_SAND, jungle: T_GRASS, industrial: T_PLATE };
const NATURAL_DEFENDER = { lz: 'REP' }; // the side whose edge a type's defences are generated on
const tIdx = (x, y) => y * MW + x;
const inMap = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH;
const uToY = u => (1 - u) * (MH - 1);
const yToU = y => 1 - y / (MH - 1);
const laneCX = l => (l + 0.5) * MW / 3;
const laneOf = x => clamp(Math.floor(x / (MW / 3)), 0, 2);
const gIdx = (x, y) => y * GW + x;
const gIn = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH;
const gUToY = u => (1 - u) * (GH - 1);
const gYToU = y => 1 - y / (GH - 1);
const gLaneCX = l => (l + 0.5) * GW / 3;
const gLaneOf = x => clamp(Math.floor(x / (GW / 3)), 0, 2);

function battleBiome(battle) {
  const P = battle && typeof W !== 'undefined' && W && W.planets[battle.planetId];
  return (P && P.biome) || 'desert';
}

function genBattleMap(seed, type, battle) {
  const R = mulberry32(seed), rr = () => R(), rnd = (a, b) => a + (b - a) * R();
  const N = makeNoise(seed);
  const biome = battleBiome(battle);
  const h = new Uint8Array(GN), terr = new Uint8Array(GN), ob = new Uint8Array(GN), cliff = new Uint8Array(GN), scov = new Float32Array(GN);
  const setOb = (x, y, v) => { if (gIn(x, y)) ob[gIdx(x, y)] = v; };
  const rect = (x0, y0, w, hh2, fn) => { for (let y = y0; y < y0 + hh2; y++) for (let x = x0; x < x0 + w; x++) if (gIn(x, y)) fn(x, y, gIdx(x, y)); };
  const blob = (cx, cy, r, fn) => { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (gIn(x, y) && (x - cx) ** 2 + (y - cy) ** 2 <= r * r) fn(x, y, gIdx(x, y)); };
  const building = (x0, y0, w, hh2, ruined) => {
    rect(x0, y0, w, hh2, (x, y, i) => {
      const edge = x === x0 || y === y0 || x === x0 + w - 1 || y === y0 + hh2 - 1;
      if (!ruined) ob[i] = OB_BLDG;
      else if (edge && rr() < 0.7) ob[i] = OB_WALL;
      else { ob[i] = OB_NONE; terr[i] = T_RUBBLE; }
      h[i] = Math.min(h[i], 1);
    });
  };
  const barricadeArc = (cx, cy, r, facing, n) => {
    for (let k = 0; k < n; k++) {
      const a = facing + (k - (n - 1) / 2) * 0.32;
      const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
      if (k % 3 === 2) continue; // gaps
      if (gIn(x, y) && !isLiquid(terr[gIdx(x, y)])) { ob[gIdx(x, y)] = rr() < 0.75 ? OB_BARR : OB_CRATE; }
    }
  };
  const clearVeg = (x, y, i) => { if (ob[i] === OB_TREE || ob[i] === OB_BUSH) ob[i] = OB_NONE; };
  // a liquid band across the map (river / molten channel) with one crossing per lane
  const channel = (u, half, o) => {
    o = o || {};
    const liquid = o.liquid || T_WATER, yc = gUToY(u), cen = new Float32Array(GW);
    for (let x = 0; x < GW; x++) cen[x] = yc + N.n2(x / 15, 7.3 + u * 10) * (o.wob === undefined ? 3.5 : o.wob);
    const bank = o.bank === undefined ? 1.8 : o.bank;
    for (let x = 0; x < GW; x++) for (let y = 0; y < GH; y++) {
      const d = Math.abs(y - cen[x]), i = gIdx(x, y);
      if (d <= half) { terr[i] = liquid; h[i] = 0; ob[i] = OB_NONE; }
      else if (d <= half + bank) { terr[i] = o.bankT === undefined ? T_MUD : o.bankT; h[i] = 0; if (ob[i] === OB_TREE || ob[i] === OB_BLDG || ob[i] === OB_SILO) ob[i] = OB_NONE; if (o.reeds && !ob[i] && rr() < o.reeds) ob[i] = OB_BUSH; }
    }
    const xs = [];
    for (let l = 0; l < 3; l++) {
      const w = o.width ? o.width(l) : 3, bx = Math.round(clamp(gLaneCX(l) + rnd(-6, 6), 4, GW - 5)), x0 = bx - (w >> 1);
      for (let x = x0; x < x0 + w; x++) {
        const c = cen[clamp(x, 0, GW - 1)];
        for (let y = Math.floor(c - half - 1); y <= Math.ceil(c + half + 1); y++) if (gIn(x, y)) { const i = gIdx(x, y); terr[i] = o.crossT === undefined ? T_ROAD : o.crossT; ob[i] = OB_NONE; h[i] = 0; }
      }
      if (o.rails) for (const x of [x0 - 1, x0 + w]) { const c = cen[clamp(x, 0, GW - 1)]; for (let y = Math.ceil(c - half); y <= Math.floor(c + half); y++) if (gIn(x, y) && (y & 1)) ob[gIdx(x, y)] = OB_BARR; }
      xs.push(bx);
    }
    for (let k = 0; k < (o.fords || 0); k++) {
      const fx = Math.round(rnd(5, GW - 6)); if (xs.some(c => Math.abs(c - fx) < 7)) continue;
      for (let x = fx - 1; x <= fx + 1; x++) { const c = cen[x]; for (let y = Math.floor(c - half - 1); y <= Math.ceil(c + half + 1); y++) if (gIn(x, y) && isLiquid(terr[gIdx(x, y)])) terr[gIdx(x, y)] = T_FORD; }
    }
    return { cen, xs };
  };
  const G = { N, rr, rnd, h, terr, ob, cliff, scov, setOb, rect, blob, building, barricadeArc, clearVeg, channel, type };
  if (biome === 'jungle') { jungleBase(G); jungleFeatures(G); }
  else if (biome === 'industrial') { industrialBase(G); industrialFeatures(G); }
  else { desertBase(G); desertFeatures(G); }
  // defences are generated on the natural defender's edge; flip the field if the other side holds it
  const natural = NATURAL_DEFENDER[type] || 'CIS';
  if (battle && battle.defender && battle.defender !== natural) {
    for (const A of [h, terr, ob, cliff, scov]) for (let y = 0; y < GH / 2; y++) for (let x = 0; x < GW; x++) { const i = gIdx(x, y), j = gIdx(x, GH - 1 - y); const t = A[i]; A[i] = A[j]; A[j] = t; }
  }
  // ---- objectives ----
  const obj = [];
  const nearestFree = (x, y) => {
    for (let r = 0; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = Math.round(x + dx), yy = Math.round(y + dy);
      if (gIn(xx, yy) && !ob[gIdx(xx, yy)] && !isLiquid(terr[gIdx(xx, yy)]) && terr[gIdx(xx, yy)] !== T_FORD && !cliff[gIdx(xx, yy)]) return [xx, yy];
    }
    return [Math.round(x), Math.round(y)];
  };
  for (let l = 0; l < 3; l++) for (let k = 0; k < 3; k++) {
    let [x, y] = nearestFree(gLaneCX(l) + rnd(-5, 5), gUToY(OBJ_U[k]) + rnd(-2, 2));
    obj.push({ id: 'o' + l + k, x, y });
  }
  const [rx, ry2] = nearestFree(GW / 2 + rnd(-6, 6), gUToY(RELAY_U));
  const [cpx, cpy] = nearestFree(GW / 2 + rnd(-6, 6), gUToY(CP_U));
  obj.push({ id: 'relay', x: rx, y: ry2 }, { id: 'cp', x: cpx, y: cpy });
  // defensive works at objectives held by the defender
  if (battle) for (const o of battle.objectives) {
    if (o.kind !== 'cp') continue;
    const p = obj.find(q => q.id === o.id);
    const facing = o.owner === CIS ? Math.PI / 2 : -Math.PI / 2; // face the enemy's edge
    barricadeArc(p.x, p.y, 3.5, facing, 7);
  }
  // ---- clear deployment zones and objective sites ----
  const fill = BIOME_FILL[biome] || T_SAND;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { if (y <= 3 || y >= GH - 4) { const i = gIdx(x, y); ob[i] = OB_NONE; if (isLiquid(terr[i])) terr[i] = fill; cliff[i] = 0; } }
  for (const o of obj) blob(o.x, o.y, o.id === 'relay' || o.id === 'cp' ? 2.5 : 1.5, (x, y, i) => { ob[i] = OB_NONE; cliff[i] = 0; if (isLiquid(terr[i]) || terr[i] === T_FORD) terr[i] = fill; });
  // ---- smooth slopes (except deliberate cliffs) so every rise is walkable ----
  for (let it = 0; it < 4; it++) for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const i = gIdx(x, y); if (cliff[i]) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy; if (!gIn(xx, yy)) continue;
      const j = gIdx(xx, yy); if (cliff[j]) continue;
      if (h[i] > h[j] + 1) h[i] = h[j] + 1;
    }
  }
  const U = upscaleField({ h, terr, ob, cliff, scov }, obj, R);
  const map = { seed, type, biome, fill, h: U.h, terr: U.terr, ob: U.ob, cliff: U.cliff, scov: U.scov, obj: U.obj, pass: new Uint8Array(MN), cost: new Float32Array(MN), craters: [], ver: 0 };
  recomputeMap(map);
  ensureConnectivity(map);
  return map;
}

// Lay the 96 × 96 design out on the full field. Walls, buildings and barricades fill their whole block; trees, bushes,
// rocks and crates scatter inside it; natural ground blends at the edges so the field doesn't look like big pixels.
const OB_SCATTER = { [OB_ROCK]: 0.4, [OB_CRATE]: 0.45, [OB_TREE]: 0.7, [OB_BUSH]: 0.7, [OB_PALM]: 0.55, [OB_SCRAP]: 0.45 };
const T_BLEND = new Set([T_SAND, T_DUNE, T_HARD, T_ROCKY, T_CANYON, T_SALT, T_GRASS, T_RUBBLE, T_JUNGLE, T_MUD, T_ASH, T_SLAG, T_STONE]);
function upscaleField(S, obj, R) {
  const h = new Uint8Array(MN), terr = new Uint8Array(MN), ob = new Uint8Array(MN), cliff = new Uint8Array(MN), scov = new Float32Array(MN);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const sx = (x / MS) | 0, sy = (y / MS) | 0, si = sy * GW + sx, i = y * MW + x;
    h[i] = S.h[si]; cliff[i] = S.cliff[si]; scov[i] = S.scov[si];
    let t = S.terr[si];
    if (T_BLEND.has(t)) {
      const jx = clamp(Math.round((x + 0.5) / MS - 0.5 + (R() - 0.5) * 0.95), 0, GW - 1), jy = clamp(Math.round((y + 0.5) / MS - 0.5 + (R() - 0.5) * 0.95), 0, GH - 1);
      const tj = S.terr[jy * GW + jx]; if (T_BLEND.has(tj)) t = tj;
    }
    terr[i] = t;
    const o = S.ob[si];
    if (o) { const p = OB_SCATTER[o]; ob[i] = p === undefined || (x % MS === 0 && y % MS === 0) || R() < p ? o : OB_NONE; }
  }
  return { h, terr, ob, cliff, scov, obj: obj.map(o => ({ id: o.id, x: o.x * MS, y: o.y * MS })) };
}

// ---- Tessaro: desert ---------------------------------------------------------
function desertBase(G) {
  const { N, rr, h, terr, ob, type } = G;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const i = gIdx(x, y);
    const e = N.fbm(x / 22, y / 22, 4), e2 = N.fbm(x / 34 + 40, y / 34 - 20, 3), rg = N.ridged(x / 16 + 9, y / 16, 3);
    let hh = e > 0.16 ? 1 : 0;
    if (e2 > 0.34) hh = 2;
    h[i] = hh;
    terr[i] = e > 0.1 ? T_DUNE : T_SAND;
    if (N.n2(x / 9 + 5, y / 9) < -0.45) terr[i] = T_HARD;
    if (rg > 0.78) { terr[i] = T_ROCKY; if (rr() < 0.07) ob[i] = OB_ROCK; else if (rr() < 0.025) ob[i] = OB_TALLROCK; }
    if (type !== 'oasis' && N.n2(x / 14 - 30, y / 14 + 7) > 0.55) terr[i] = T_SALT;
  }
}
function desertFeatures(G) {
  const { N, rr, rnd, h, terr, ob, cliff, scov, setOb, rect, blob, building, type } = G;
  if (type === 'ridge') {
    const ry = gUToY(0.6);
    for (let x = 0; x < GW; x++) {
      const wob = N.n2(x / 11, 3) * 4;
      for (let y = 0; y < GH; y++) {
        const d = Math.abs(y - (ry + wob)), i = gIdx(x, y);
        if (d <= 4) { h[i] = 3; terr[i] = T_ROCKY; if (rr() < 0.05) ob[i] = OB_TALLROCK; else if (rr() < 0.07) ob[i] = OB_ROCK; }
        else if (d <= 7) { h[i] = Math.max(h[i], 2); if (rr() < 0.05) ob[i] = OB_ROCK; }
        else if (d <= 10) h[i] = Math.max(h[i], 1);
      }
      // trench and barricades on the Republic-facing slope
      const ty = Math.round(ry + wob + 6);
      if (gIn(x, ty) && (x % 9) < 6) { terr[gIdx(x, ty)] = T_TRENCH; scov[gIdx(x, ty)] = 0.5; if ((x % 9) < 4 && gIn(x, ty + 1)) ob[gIdx(x, ty + 1)] = OB_BARR; }
    }
  } else if (type === 'city') {
    cityBlocks(G, 0.36);
    for (let k = 0; k < 30; k++) blob(rnd(0, GW), rnd(gUToY(0.95), gUToY(0.25)), rnd(1, 2.5), (x, y, i) => { if (!ob[i]) { terr[i] = T_RUBBLE; scov[i] = 0.25; if (rr() < 0.15) ob[i] = OB_ROCK; } });
  } else if (type === 'oasis') {
    const cx = GW / 2 + rnd(-8, 8), cy = gUToY(0.52);
    blob(cx, cy, 13, (x, y, i) => { terr[i] = T_GRASS; h[i] = 0; });
    blob(cx, cy, 6.5, (x, y, i) => { terr[i] = T_WATER; ob[i] = OB_NONE; });
    for (let k = 0; k < 160; k++) { const a = rr() * TAU, r = rnd(7.5, 14); const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r * 0.9); if (gIn(x, y) && terr[gIdx(x, y)] !== T_WATER && rr() < 0.5) ob[gIdx(x, y)] = OB_PALM; }
    for (let k = 0; k < 9; k++) building(Math.round(rnd(8, GW - 14)), Math.round(rnd(gUToY(0.95), gUToY(0.6))), 3 + Math.floor(rr() * 3), 3 + Math.floor(rr() * 2), rr() < 0.4);
  } else if (type === 'canyon') {
    const y0 = gUToY(0.86), y1 = gUToY(0.3);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const i = gIdx(x, y), wob = N.n2(x / 6, y / 8) * 3;
      const inMesa = (x < 26 + wob || x > 69 + wob) && y > y0 && y < y1;
      if (inMesa) {
        const rampIn = Math.min(1, (y1 - y) / 8); // ramp up from the Republic side
        h[i] = Math.max(1, Math.round(3 * rampIn)); terr[i] = T_ROCKY;
        if (rr() < 0.04) ob[i] = OB_TALLROCK; else if (rr() < 0.06) ob[i] = OB_ROCK;
      } else if (y > y0 && y < y1) { h[i] = 0; terr[i] = T_CANYON; if (rr() < 0.03) ob[i] = OB_ROCK; }
    }
    for (let y = 1; y < GH - 1; y++) for (let x = 1; x < GW - 1; x++) { const i = gIdx(x, y); if (h[i] === 3 && (h[i - 1] === 0 || h[i + 1] === 0)) cliff[i] = 1; }
  } else if (type === 'fort') {
    fortWalls(G, T_FLOOR);
  } else if (type === 'foundry') {
    foundryHalls(G);
    for (let k = 0; k < 40; k++) setOb(Math.round(rnd(4, GW - 4)), Math.round(rnd(gUToY(0.95), gUToY(0.45))), OB_CRATE);
  } else if (type === 'array') {
    commArray(G);
  } else outpostCompound(G);
}

// ---- shared structures ---------------------------------------------------------
function cityBlocks(G, uEdge) {
  const { rr, terr, ob, building } = G;
  for (let by = 4; by < gUToY(uEdge); by += 13) for (let bx = 2; bx < GW - 4; bx += 13) {
    const w = 5 + Math.floor(rr() * 5), hh2 = 5 + Math.floor(rr() * 5);
    building(bx + 2, by + 2, w, hh2, rr() < 0.45);
    if (rr() < 0.5) building(bx + 3 + w, by + 3, 3, 3, rr() < 0.5);
  }
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const i = gIdx(x, y); if ((x % 13 === 1 || y % 13 === 2) && ob[i] === OB_NONE && y < gUToY(uEdge + 0.06)) terr[i] = T_ROAD; }
}
function fortWalls(G, floorT) {
  const { rr, rnd, h, terr, ob, scov, setOb, rect, building } = G;
  const x0 = 10, x1 = 85, y0 = 4, y1 = Math.round(gUToY(0.72));
  for (let x = x0; x <= x1; x++) for (const y of [y0, y1]) { const gap = [0, 1, 2].some(l => Math.abs(x - gLaneCX(l)) < 2); if (!gap) setOb(x, y, OB_WALL); }
  for (let y = y0; y <= y1; y++) for (const x of [x0, x1]) setOb(x, y, OB_WALL);
  for (const [cx, cy] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) building(cx - 1, cy - 1, 3, 3, false);
  rect(x0 + 1, y0 + 1, x1 - x0 - 1, y1 - y0 - 1, (x, y, i) => { terr[i] = floorT; h[i] = 1; if (ob[i] === OB_TREE || ob[i] === OB_BUSH || ob[i] === OB_SCRAP) ob[i] = OB_NONE; });
  for (let k = 0; k < 6; k++) building(Math.round(rnd(x0 + 4, x1 - 10)), Math.round(rnd(y0 + 3, y1 - 8)), 4 + Math.floor(rr() * 4), 3 + Math.floor(rr() * 3), false);
  const ty = y1 + 6;
  for (let x = 4; x < GW - 4; x++) { const i = gIdx(x, ty); if (x % 11 < 8 && !isLiquid(terr[i])) { terr[i] = T_TRENCH; scov[i] = 0.5; ob[i] = OB_NONE; } if (x % 7 === 0) setOb(x, ty + 3, OB_ROCK); }
}
function foundryHalls(G) {
  const { rr, h, terr, ob, setOb, rect, building } = G;
  for (let by = 2; by < gUToY(0.5); by += 15) for (let bx = 3; bx < GW - 8; bx += 16) {
    building(bx, by, 8 + Math.floor(rr() * 4), 6 + Math.floor(rr() * 4), false);
    for (let x = bx; x < bx + 14; x++) if (rr() < 0.8) setOb(x, by + 11, OB_PIPE);
  }
  rect(0, 0, GW, Math.round(gUToY(0.45)), (x, y, i) => { if (!ob[i]) terr[i] = T_FLOOR; h[i] = Math.min(h[i], 1); });
}
function commArray(G) {
  const { rr, rnd, ob, setOb, blob, building } = G;
  const cx = GW / 2, cy = gUToY(0.84);
  blob(cx, cy, 3.2, (x, y, i) => { ob[i] = OB_DISH; });
  for (let x = 20; x <= 76; x++) { if (Math.abs(x - gLaneCX(0)) > 2 && Math.abs(x - gLaneCX(1)) > 2 && Math.abs(x - gLaneCX(2)) > 2) setOb(x, Math.round(gUToY(0.7)), OB_WALL); }
  for (let k = 0; k < 5; k++) building(Math.round(rnd(14, 78)), Math.round(rnd(3, gUToY(0.75))), 4, 3, rr() < 0.3);
}
function outpostCompound(G) {
  const { rr, rnd, h, terr, ob, setOb, rect, blob, building, clearVeg, type } = G;
  const cx = GW / 2 + rnd(-10, 10), cy = gUToY(type === 'lz' ? 0.2 : 0.82);
  const w = 22, hh2 = 12;
  blob(cx, cy, 15, clearVeg);
  for (let x = Math.round(cx - w / 2); x <= cx + w / 2; x++) for (const y of [Math.round(cy - hh2 / 2), Math.round(cy + hh2 / 2)]) if (Math.abs(x - cx) > 2) setOb(x, y, OB_WALL);
  for (let k = 0; k < 3; k++) building(Math.round(cx - 8 + k * 6), Math.round(cy - 3), 4, 4, rr() < 0.3);
  for (let k = 0; k < 50; k++) { const x = Math.round(rnd(4, GW - 4)), y = Math.round(rnd(4, GH - 6)); if (!isLiquid(terr[gIdx(x, y)])) setOb(x, y, rr() < 0.5 ? OB_CRATE : OB_BARR); }
  if (type === 'lz') for (const [px, py] of [[20, gUToY(0.12)], [48, gUToY(0.1)], [76, gUToY(0.12)]]) { blob(px, py, 8, clearVeg); rect(px - 3, Math.round(py) - 3, 6, 6, (x, y, i) => { terr[i] = T_PAD; ob[i] = OB_NONE; h[i] = 0; }); }
}

// ---- Mirrin: jungle --------------------------------------------------------------
function jungleBase(G) {
  const { N, rr, h, terr, ob } = G;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const i = gIdx(x, y);
    const e = N.fbm(x / 20, y / 20, 4), e2 = N.fbm(x / 32 + 40, y / 32 - 20, 3);
    let hh = e > 0.12 ? 1 : 0; if (e2 > 0.32) hh = 2;
    h[i] = hh;
    let t = T_JUNGLE;
    if (N.n2(x / 13 + 11, y / 13 - 5) > 0.36) t = T_GRASS;
    if (N.n2(x / 10 - 17, y / 10 + 3) < -0.52) { t = T_MUD; h[i] = Math.min(h[i], 1); }
    terr[i] = t;
    const dens = 0.55 + 0.9 * clamp(N.n2(x / 18 + 70, y / 18 + 2) + 0.5, 0, 1.4);
    const r = rr();
    if (t === T_JUNGLE) { if (r < 0.028 * dens) ob[i] = OB_TREE; else if (r < 0.052 * dens) ob[i] = OB_BUSH; }
    else if (t === T_GRASS) { if (r < 0.007) ob[i] = OB_TREE; else if (r < 0.02) ob[i] = OB_BUSH; }
    else if (r < 0.04) ob[i] = OB_BUSH;
    if (!ob[i] && rr() < 0.005) ob[i] = OB_ROCK;
  }
}
function jungleFeatures(G) {
  const { N, rr, rnd, h, terr, ob, scov, setOb, rect, blob, building, barricadeArc, clearVeg, channel, type } = G;
  if (type === 'city') {
    // Port Ellis: plastered colonial town, plaza and fountain, jungle at the edges
    rect(0, 0, GW, Math.round(gUToY(0.3)), (x, y, i) => { clearVeg(x, y, i); if (terr[i] === T_JUNGLE || terr[i] === T_MUD) terr[i] = T_GRASS; });
    cityBlocks(G, 0.36);
    const px = GW / 2 + rnd(-6, 6), py = gUToY(0.6);
    blob(px, py, 7, (x, y, i) => { terr[i] = T_STONE; ob[i] = OB_NONE; h[i] = Math.min(h[i], 1); });
    blob(px, py, 1.6, (x, y, i) => { terr[i] = T_WATER; });
    for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; setOb(Math.round(px + Math.cos(a) * 6.5), Math.round(py + Math.sin(a) * 6.5), OB_PALM); }
    for (let k = 0; k < 18; k++) blob(rnd(0, GW), rnd(gUToY(0.9), gUToY(0.3)), rnd(1, 2.2), (x, y, i) => { if (!ob[i] && !isLiquid(terr[i])) { terr[i] = T_RUBBLE; scov[i] = 0.25; } });
  } else if (type === 'temple') {
    // Sunstone Temple: a stepped pyramid commanding the centre, ruins all around
    const cx = Math.round(GW / 2 + rnd(-4, 4)), cy = Math.round(gUToY(0.66));
    for (let k = 1; k <= 3; k++) { const s = 15 - 4 * k; rect(cx - s, cy - s, 2 * s + 1, 2 * s + 1, (x, y, i) => { h[i] = Math.max(h[i], k); terr[i] = T_STONE; ob[i] = OB_NONE; }); }
    rect(cx - 1, cy - 1, 3, 3, (x, y, i) => { ob[i] = OB_BLDG; });
    for (const dir of [-1, 1]) for (let d = 3; d <= 13; d++) for (let x = cx - 1; x <= cx + 1; x++) { const i = gIdx(x, cy + dir * d); if (gIn(x, cy + dir * d)) { terr[i] = T_ROAD; ob[i] = OB_NONE; } }
    for (const dir of [-1, 1]) for (let d = 15; d <= 30; d += 4) { setOb(cx - 3, cy + dir * d, OB_TALLROCK); setOb(cx + 3, cy + dir * d, OB_TALLROCK); }
    for (let k = 0; k < 7; k++) { const x0 = Math.round(rnd(4, GW - 12)), y0 = Math.round(rnd(gUToY(0.95), gUToY(0.25))); if (Math.abs(x0 - cx) < 16 && Math.abs(y0 - cy) < 16) continue; building(x0, y0, 4 + Math.floor(rr() * 4), 3 + Math.floor(rr() * 3), true); }
    for (let x = 4; x < GW - 4; x++) for (const yy of [cy - 18, cy + 18]) if (rr() < 0.42 && !(Math.abs(x - cx) < 2)) { setOb(x, yy, OB_WALL); }
  } else if (type === 'river') {
    // Delta Bridge: the river splits the field; three bridges and a couple of fords
    channel(0.5, 2.6, { bank: 2, reeds: 0.14, width: l => l === 1 ? 5 : 3, rails: true, fords: 2 });
    for (let l = 0; l < 3; l++) for (const u of [0.38, 0.62]) barricadeArc(gLaneCX(l) + rnd(-5, 5), gUToY(u), 3, u > 0.5 ? Math.PI / 2 : -Math.PI / 2, 6);
    for (let k = 0; k < 4; k++) building(Math.round(rnd(6, GW - 12)), Math.round(rnd(gUToY(0.95), gUToY(0.7))), 3 + Math.floor(rr() * 3), 3, rr() < 0.5);
  } else if (type === 'hydro') {
    // Hydro Station: turbine halls and pipes along the delta channel
    const ch = channel(0.45, 2.2, { bank: 1.5, reeds: 0.06, width: () => 2, rails: true, wob: 1.5 });
    for (let l = 0; l < 3; l++) {
      const bx = Math.round(gLaneCX(l) - 5 + rnd(-2, 2)), by = Math.round(gUToY(0.66));
      rect(bx - 2, by - 2, 14, 10, (x, y, i) => { clearVeg(x, y, i); terr[i] = T_STONE; });
      building(bx, by, 9, 5, rr() < 0.3);
      for (let y = by + 5; y < ch.cen[clamp(bx + 4, 0, GW - 1)] - 3; y++) setOb(bx + 4, y, OB_PIPE);
    }
    for (let k = 0; k < 6; k++) setOb(Math.round(rnd(6, GW - 6)), Math.round(rnd(gUToY(0.9), gUToY(0.72))), OB_TALLROCK);
  } else if (type === 'fort') {
    fortWalls(G, T_STONE);
    channel(0.45, 2.2, { bank: 1.6, reeds: 0.1, width: () => 3, fords: 1 });
  } else if (type === 'swamp') {
    // Mire Outpost: mud, reeds, ponds and boardwalks
    for (let i = 0; i < GN; i++) { const x = i % GW, y = (i / GW) | 0; if (G.N.n2(x / 9 + 3, y / 9 - 7) > -0.25) { terr[i] = T_MUD; h[i] = Math.min(h[i], 1); if (ob[i] === OB_TREE && rr() < 0.7) ob[i] = OB_NONE; if (!ob[i] && rr() < 0.07) ob[i] = OB_BUSH; } }
    for (let k = 0; k < 16; k++) blob(rnd(4, GW - 4), rnd(gUToY(0.92), gUToY(0.12)), rnd(1.5, 3.5), (x, y, i) => { terr[i] = T_WATER; h[i] = 0; ob[i] = OB_NONE; });
    for (let l = 0; l < 3; l++) { let x = gLaneCX(l) + rnd(-4, 4); for (let y = 0; y < GH; y++) { x = clamp(x + N.n2(l * 9.1, y / 9) * 0.9, 3, GW - 4); for (let dx = 0; dx < 2; dx++) { const i = gIdx(Math.round(x) + dx, y); terr[i] = T_ROAD; ob[i] = OB_NONE; } } }
    outpostCompound(G);
    for (let k = 0; k < 8; k++) building(Math.round(rnd(6, GW - 10)), Math.round(rnd(gUToY(0.9), gUToY(0.4))), 3, 3, rr() < 0.4);
  } else outpostCompound(G);
}

// ---- Kelvarek: foundry world -------------------------------------------------------
function industrialBase(G) {
  const { N, rr, h, terr, ob } = G;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const i = gIdx(x, y);
    const e = N.fbm(x / 24, y / 24, 4), e2 = N.fbm(x / 36 + 40, y / 36 - 20, 3);
    let hh = e > 0.15 ? 1 : 0; if (e2 > 0.36) hh = 2;
    h[i] = hh;
    let t = T_ASH;
    if (N.n2(x / 12 + 3, y / 12 - 8) > 0.42) t = T_PLATE;
    if (N.ridged(x / 15 + 9, y / 15, 3) > 0.8) { t = T_SLAG; if (rr() < 0.08) ob[i] = OB_SCRAP; }
    terr[i] = t;
    if (!ob[i] && rr() < 0.012) ob[i] = OB_SCRAP;
    if (!ob[i] && rr() < 0.004) ob[i] = OB_CRATE;
  }
}
function moltenPools(G, n) {
  const { rr, rnd, h, terr, ob, blob } = G;
  for (let k = 0; k < n; k++) {
    const cx = rnd(6, GW - 6), cy = rnd(gUToY(0.9), gUToY(0.12));
    blob(cx, cy, rnd(1.4, 2.4), (x, y, i) => { terr[i] = T_MOLTEN; h[i] = 0; ob[i] = OB_NONE; });
    blob(cx, cy, 3.6, (x, y, i) => { if (terr[i] !== T_MOLTEN) { terr[i] = T_SLAG; if (!ob[i] && rr() < 0.12) ob[i] = OB_SCRAP; } });
  }
}
function industrialFeatures(G) {
  const { N, rr, rnd, h, terr, ob, scov, setOb, rect, blob, building, channel, type } = G;
  const molten = (u, half) => channel(u, half, { liquid: T_MOLTEN, bankT: T_SLAG, crossT: T_PLATE, bank: 1.6, width: () => 3, rails: true, wob: 2.5 });
  if (type === 'slag') {
    molten(0.5, 1.6);
    moltenPools(G, 5);
    for (let k = 0; k < 11; k++) { const cx = rnd(5, GW - 5), cy = rnd(gUToY(0.9), gUToY(0.1)), r = rnd(2.5, 4.5); blob(cx, cy, r, (x, y, i) => { if (isLiquid(terr[i])) return; terr[i] = T_SLAG; h[i] = Math.min(3, h[i] + (Math.hypot(x - cx, y - cy) < r * 0.55 ? 2 : 1)); if (!ob[i] && rr() < 0.14) ob[i] = OB_SCRAP; }); }
  } else if (type === 'rail') {
    // Mag-rail Junction: raised track beds with freight cars, a station and gantries
    for (const u of [0.42, 0.62]) {
      const y0 = Math.round(gUToY(u));
      for (let x = 0; x < GW; x++) for (let y = y0 - 1; y <= y0 + 1; y++) { const i = gIdx(x, y); terr[i] = T_PLATE; h[i] = 1; ob[i] = OB_NONE; }
      for (let x = 2; x < GW - 6; x += 9) if (rr() < 0.7) for (let k = 0; k < 4; k++) setOb(x + k, y0, OB_WALL);
    }
    const sx = Math.round(GW / 2 + rnd(-8, 8)), sy = Math.round(gUToY(0.78));
    rect(sx - 12, sy - 4, 24, 9, (x, y, i) => { terr[i] = T_PLATE; ob[i] = OB_NONE; });
    building(sx - 9, sy - 2, 18, 4, false);
    for (const gx of [16, 48, 80]) for (let y = Math.round(gUToY(0.68)); y < gUToY(0.36); y += 3) { setOb(gx - 4, y, OB_PIPE); setOb(gx + 4, y, OB_PIPE); }
    moltenPools(G, 2);
  } else if (type === 'elevator') {
    // Orbital Elevator: the tether anchor, a paved plaza and the spaceport around it
    const cx = Math.round(GW / 2 + rnd(-4, 4)), cy = Math.round(gUToY(0.72));
    blob(cx, cy, 17, (x, y, i) => { terr[i] = T_PLATE; ob[i] = OB_NONE; h[i] = Math.min(h[i], 1); });
    rect(cx - 4, cy - 4, 9, 9, (x, y, i) => { ob[i] = OB_BLDG; });
    for (const [dx, dy] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) blob(cx + dx, cy + dy, 1.2, (x, y, i) => { ob[i] = OB_SILO; });
    for (let l = 0; l < 3; l++) for (let y = 0; y < GH; y++) for (let dx = -1; dx <= 1; dx++) { const x = Math.round(gLaneCX(l)) + dx, i = gIdx(x, y); if (!ob[i] || ob[i] === OB_SCRAP) { terr[i] = T_ROAD; ob[i] = OB_NONE; } }
    for (let k = 0; k < 10; k++) { const x0 = Math.round(rnd(4, GW - 12)), y0 = Math.round(rnd(4, gUToY(0.4))); if (Math.hypot(x0 - cx, y0 - cy) < 20) continue; building(x0, y0, 4 + Math.floor(rr() * 5), 3 + Math.floor(rr() * 4), rr() < 0.35); }
  } else if (type === 'array') {
    commArray(G);
    moltenPools(G, 2);
  } else if (type === 'refinery') {
    // Refinery Row: tank farms, pipe galleries and catwalks
    for (let by = 6; by < gUToY(0.45); by += 11) for (let bx = 6; bx < GW - 8; bx += 12) {
      if (rr() < 0.15) continue;
      const r = rnd(1.4, 2.4);
      blob(bx + 3, by + 3, r, (x, y, i) => { ob[i] = OB_SILO; h[i] = Math.min(h[i], 1); });
      if (rr() < 0.6) blob(bx + 8, by + 3, r * 0.8, (x, y, i) => { ob[i] = OB_SILO; });
      for (let x = bx; x < bx + 12; x++) if (rr() < 0.75) setOb(x, by + 7, OB_PIPE);
    }
    for (let y = 0; y < gUToY(0.45); y++) for (let x = 0; x < GW; x++) { const i = gIdx(x, y); if (!ob[i]) terr[i] = (x % 12 === 0 || y % 11 === 0) ? T_ROAD : T_PLATE; }
    moltenPools(G, 1);
  } else if (type === 'fort') {
    fortWalls(G, T_PLATE);
    rect(40, 9, 16, 9, (x, y, i) => { ob[i] = OB_BLDG; });
    molten(0.4, 1.3);
  } else if (type === 'foundry') {
    foundryHalls(G);
    for (let k = 0; k < 8; k++) blob(rnd(6, GW - 6), rnd(3, gUToY(0.5)), 1.1, (x, y, i) => { if (!ob[i]) ob[i] = OB_SILO; });
    molten(0.38, 1.4);
    for (let k = 0; k < 30; k++) setOb(Math.round(rnd(4, GW - 4)), Math.round(rnd(gUToY(0.95), gUToY(0.45))), rr() < 0.5 ? OB_CRATE : OB_SCRAP);
  } else outpostCompound(G);
}

function recomputeMap(map) {
  for (let i = 0; i < MN; i++) {
    const P = OBP[map.ob[i]];
    map.pass[i] = P.pass && !isLiquid(map.terr[i]) && !map.cliff[i] ? 1 : 0;
    map.cost[i] = TERR_COST[map.terr[i]] * (map.ob[i] === OB_PALM || map.ob[i] === OB_BUSH ? 1.2 : 1);
    if (map.terr[i] === T_RUBBLE || map.terr[i] === T_SLAG) map.scov[i] = Math.max(map.scov[i], map.terr[i] === T_SLAG ? 0.15 : 0.25);
    if (map.ob[i] === OB_BUSH) map.scov[i] = Math.max(map.scov[i], 0.2);
  }
  map.ver++;
}
function stepOK(map, i, j) {
  // can a unit step from tile i to tile j (adjacent)?
  if (!map.pass[j]) return false;
  return Math.abs(map.h[i] - map.h[j]) <= 1;
}
function ensureConnectivity(map) {
  for (let pass = 0; pass < 8; pass++) {
    const seen = new Uint8Array(MN), Q = [];
    for (let x = 0; x < MW; x++) { const i = tIdx(x, MH - 1); if (map.pass[i]) { seen[i] = 1; Q.push(i); } }
    for (let q = 0; q < Q.length; q++) {
      const i = Q[q], x = i % MW, y = (i / MW) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy; if (!inMap(xx, yy)) continue;
        const j = tIdx(xx, yy); if (seen[j] || !stepOK(map, i, j)) continue;
        seen[j] = 1; Q.push(j);
      }
    }
    const targets = map.obj.map(o => [o.x, o.y]).concat([[laneCX(0) | 0, 1], [laneCX(1) | 0, 1], [laneCX(2) | 0, 1]]);
    const bad = targets.filter(([x, y]) => !seen[tIdx(x, y)]);
    if (!bad.length) return;
    // carve a corridor from each unreachable target toward the Republic edge
    for (const [tx, ty] of bad) {
      let x = tx, y = ty;
      while (y < MH - 1) {
        for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (!inMap(xx, y)) continue; const i = tIdx(xx, y); map.ob[i] = map.ob[i] === OB_PALM || map.ob[i] === OB_BUSH ? map.ob[i] : OB_NONE; map.cliff[i] = 0; if (isLiquid(map.terr[i])) map.terr[i] = map.terr[i] === T_WATER && map.biome === 'jungle' ? T_FORD : (map.fill || T_SAND); }
        const i = tIdx(x, y), j = tIdx(x, y + 1);
        if (map.h[j] > map.h[i] + 1) map.h[j] = map.h[i] + 1;
        if (map.h[i] > map.h[j] + 1) map.h[j] = map.h[i] - 1;
        y++;
        if (seen[tIdx(x, y)] && pass > 0) break;
      }
    }
    recomputeMap(map);
  }
}
