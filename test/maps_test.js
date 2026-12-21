// Generates every battlefield (each node, both defenders) and checks reachability + timing.
const load = require('./load'); load();
const vm = require('vm'), r = s => vm.runInThisContext(s);
r('createWorld(1977);');
const res = r(`(() => {
  const out = [];
  for (const id in W.nodes) {
    const n = W.nodes[id];
    for (const def of ['REP', 'CIS']) {
      const fake = { planetId: n.planetId, defender: def, objectives: [] };
      for (let l = 0; l < 3; l++) for (let k = 0; k < 3; k++) fake.objectives.push({ id: 'o' + l + k, kind: 'cp', owner: k < 1 ? 'REP' : 'CIS' });
      const t0 = Date.now();
      const m = genBattleMap(n.mapSeed, n.type, fake);
      const ms = Date.now() - t0;
      // reachability from the Republic edge and the Separatist edge
      const reach = (edgeY) => { const seen = new Uint8Array(MN), Q = []; for (let x = 0; x < MW; x++) { const i = tIdx(x, edgeY); if (m.pass[i]) { seen[i] = 1; Q.push(i); } }
        for (let q = 0; q < Q.length; q++) { const i = Q[q], x = i % MW, y = (i / MW) | 0; for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const xx = x + dx, yy = y + dy; if (!inMap(xx, yy)) continue; const j = tIdx(xx, yy); if (seen[j] || !stepOK(m, i, j)) continue; seen[j] = 1; Q.push(j); } } return seen; };
      const a = reach(MH - 1), b = reach(0);
      let badR = 0, badC = 0; for (const o of m.obj) { if (!a[tIdx(o.x, o.y)]) badR++; if (!b[tIdx(o.x, o.y)]) badC++; }
      let passable = 0, reachable = 0; for (let i = 0; i < MN; i++) { if (m.pass[i]) { passable++; if (a[i]) reachable++; } }
      const cnt = {}; for (let i = 0; i < MN; i++) if (m.ob[i]) cnt[m.ob[i]] = (cnt[m.ob[i]] || 0) + 1;
      const liq = Array.from(m.terr).filter(t => isLiquid(t)).length;
      out.push(id.padEnd(11) + ' ' + n.type.padEnd(9) + ' def ' + def + ' ' + m.biome.padEnd(10) + ' ' + ms + 'ms unreachR ' + badR + ' unreachC ' + badC + ' island ' + (passable - reachable) + ' liquid ' + liq + ' obs ' + JSON.stringify(cnt));
    }
  }
  return out.join('\\n');
})()`);
console.log(res);
