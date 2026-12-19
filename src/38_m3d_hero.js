// ============================================================================
// Heroes: the Jedi and the Sith. Each named hero has a look of their own (our own characters):
// robes or armour, hair or a hood, a build, and the colour of their blade. The blade itself is light,
// drawn live from the hilt in the baked picture's hand, so it can trail through a swing and spark on a deflection.
// ============================================================================
const HERO_LOOKS = {
  // the Jedi (knights and masters of the Republic's army)
  Venn:     { side: REP, robe: '#6b4a30', tunic: '#d4c29d', trou: '#8a7458', boots: '#3a2a1e', skin: '#d9a77c', hair: '#3a2618', hairK: 'short', saber: '#4aa8ff', mantle: 1, skirt: 0.55 },
  Arra:     { side: REP, robe: null, tunic: '#c9ae84', trou: '#7a6448', boots: '#3d2c1f', skin: '#e3b48c', hair: '#2a1c14', hairK: 'bun', saber: '#5dff7a', skirt: 0.5, slim: 1, two: 1 },
  Kaldo:    { side: REP, robe: '#4e3626', tunic: '#c2ab84', trou: '#6a5640', boots: '#2e2219', skin: '#caa07c', hair: '#9a948c', hairK: 'short', beard: '#a39d94', hood: 1, saber: '#5dff7a', skirt: 0.85, mantle: 1 },
  Sunteh:   { side: REP, robe: null, tunic: '#b9b4a8', trou: '#6f6a60', boots: '#3a2e24', skin: '#c98d68', hair: '#8a3a1c', hairK: 'long', sash: '#6b4a30', saber: '#4aa8ff', skirt: 0.5, slim: 1 },
  Orrin:    { side: REP, robe: '#5e4630', tunic: '#8a6a44', trou: '#5a4632', boots: '#2b2018', skin: '#8a5a3a', hair: null, hairK: 'bald', saber: '#ffd84a', skirt: 0.6, build: 1.1, two: 1 },
  Calloran: { side: REP, robe: null, tunic: '#8c9298', trou: '#555a60', boots: '#2b2e33', skin: '#e0b08a', hair: '#c9a44a', hairK: 'short', sash: '#4a4f56', saber: '#5af0ff', skirt: 0.5 },
  Moon:     { side: REP, robe: '#e0d6c0', tunic: '#cfc4ac', trou: '#9a8e78', boots: '#4a3c2e', skin: '#d8a988', hair: '#dadada', hairK: 'long', saber: '#5dff7a', skirt: 0.9, slim: 1, mantle: 1 },
  Corran:   { side: REP, robe: '#7a5838', tunic: '#9a7a50', trou: '#6a5238', boots: '#2e2219', skin: '#d29c74', hair: '#1c1612', hairK: 'short', saber: '#4aa8ff', skirt: 0.6, mantle: 1 },
  // the Sith (dark-side warriors fighting for the Separatists): red blades all
  Mordan:   { side: CIS, robe: '#1c1618', tunic: '#2a1e22', trou: '#1a1416', boots: '#141012', skin: '#cfc0b8', hair: '#1a1214', hairK: 'long', hood: 1, trim: '#5a1418', saber: '#ff2a2a', skirt: 0.9, slim: 1, mantle: 1 },
  Draven:   { side: CIS, robe: null, tunic: '#2a2a2e', trou: '#1c1c20', boots: '#121214', skin: '#bfb2aa', hair: '#16161a', hairK: 'swept', armour: '#4a4c52', saber: '#ff2a2a', skirt: 0.55, build: 1.06, two: 1 },
  Tarn:     { side: CIS, robe: '#4a1016', tunic: '#2a0c10', trou: '#1c0e10', boots: '#160c0e', skin: '#e2cfc4', hair: '#e8e2dc', hairK: 'bun', saber: '#ff2a2a', skirt: 0.85, slim: 1 },
  Valen:    { side: CIS, robe: null, tunic: '#2a221c', trou: '#1e1814', boots: '#141010', skin: '#a88a78', hair: null, hairK: 'helm', armour: '#3c3634', helm: '#2a2624', saber: '#ff2a2a', skirt: 0.6, build: 1.14, two: 1 },
  Nox:      { side: CIS, robe: '#3a3a40', tunic: '#2a2a30', trou: '#1e1e22', boots: '#141416', skin: '#c8bcb4', hair: '#222', hairK: 'short', hood: 1, trim: '#4a1418', saber: '#ff2a2a', skirt: 0.95, build: 0.96 },
};
const HERO_ORDER = { REP: ['Venn', 'Arra', 'Kaldo', 'Sunteh', 'Orrin', 'Calloran', 'Moon', 'Corran'], CIS: ['Mordan', 'Draven', 'Tarn', 'Valen', 'Nox'] };
// which look a hero unit wears: by the name it carries, else a steady pick
function heroLookKey(u) {
  const nm = u.nm || '', side = u.side;
  for (const k of HERO_ORDER[side]) if (nm.includes(k)) return k;
  let h = 0; for (let i = 0; i < nm.length; i++) h = (h * 31 + nm.charCodeAt(i)) | 0;
  const L = HERO_ORDER[side]; return L[((h % L.length) + L.length) % L.length];
}
function heroSaberCol(u) { return HERO_LOOKS[heroLookKey(u)].saber; }

// ---- a robe: rings of points from the waist down, skinned as a surface ----
function m3Loft(M, rings, mt) {
  const mi = M.m(mt); M.next();
  const n = rings[0].length, R = rings.length, idx = [];
  const cen = rings.map(r => { const c = [0, 0, 0]; for (const p of r) { c[0] += p[0] / n; c[1] += p[1] / n; c[2] += p[2] / n; } return c; });
  for (let i = 0; i < R; i++) {
    const row = [];
    for (let j = 0; j < n; j++) {
      const p = rings[i][j], o = vsub(p, cen[i]); o[2] = 0;
      const along = vnorm(vsub(rings[Math.min(R - 1, i + 1)][j], rings[Math.max(0, i - 1)][j]));
      let nr = vnorm(vlen(o) < 1e-4 ? [1, 0, 0] : o); nr = vnorm(vsub(nr, vmul(along, vdot(nr, along))));
      row.push(M.vert(p, nr));
    }
    idx.push(row);
  }
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < n; j++) { const j2 = (j + 1) % n, a = idx[i][j], b = idx[i][j2], c = idx[i + 1][j2], d = idx[i + 1][j]; M.tri(a, c, b, mi); M.tri(a, d, c, mi); }
}
// the skirt of a robe or tunic: from the waist to the hem, which hangs round the knees and follows them
function robeSkirt(M, K, len, rw, mt, flare) {
  const n = 14, PF = K.PF, waist = inF(K.pel, PF, 0, 0, 0.35), rings = [];
  const kR = vlerp(K.knR, K.anR, Math.max(0, len - 1)), kL = vlerp(K.knL, K.anL, Math.max(0, len - 1));
  const hemC = vlerp(vlerp(K.hipR, K.hipL, 0.5), vlerp(kR, kL, 0.5), Math.min(1, len));
  const spread = vlen(vsub(kR, kL)) * 0.5;
  for (let r = 0; r <= 3; r++) {
    const t = r / 3, c = vlerp(waist, hemC, t), rad = rw * (1 + t * (flare || 0.2)) + spread * t * 0.38, ring = [];
    for (let j = 0; j < n; j++) {
      const a = j / n * TAU, dir = vadd(vmul(PF.f, Math.cos(a)), vmul(PF.l, Math.sin(a)));
      // the cloth bulges toward each knee
      const kn = Math.sin(a) < 0 ? kR : kL, toK = vsub(kn, c); toK[2] = 0;
      const push = Math.max(0, vdot(vnorm(toK), dir)) * t * 0.9;
      ring.push(vadd(c, vmul(dir, rad * (1 + push * 0.35) * (Math.cos(a) < 0 ? 0.92 : 1))));
    }
    rings.push(ring);
  }
  m3Loft(M, rings, mt);
}
// ---- the poses: stances, the walk, the three frames of a cut, guards, a Force thrust, a leap ----
const HPOSES = {
  ready: () => stdPose({ hold: 'ready', fR: [-0.9, -1.15, HB.ankle], fL: [0.9, 1.0, HB.ankle], tR: -0.6, tL: 0.2, twist: -0.25, lean: 0.12, pel: [0, 0, HB.stand - 0.35], headYaw: 0.25 }),
  swing0: () => stdPose({ hold: 'swing0', fR: [-1.1, -1.1, HB.ankle], fL: [0.8, 1.0, HB.ankle], twist: -0.7, lean: -0.05, pel: [-0.2, 0, HB.stand - 0.3], headYaw: 0.6 }),
  swing1: () => stdPose({ hold: 'swing1', fR: [-1.4, -1.1, HB.ankle], fL: [1.6, 0.9, HB.ankle], twist: 0.05, lean: 0.3, pel: [0.3, 0, HB.stand - 0.7], headYaw: 0 }),
  swing2: () => stdPose({ hold: 'swing2', fR: [-1.2, -1.2, HB.ankle], fL: [1.7, 0.8, HB.ankle], twist: 0.6, lean: 0.35, pel: [0.4, 0, HB.stand - 0.8], headYaw: -0.4 }),
  block: () => stdPose({ hold: 'block', fR: [-1.0, -1.2, HB.ankle], fL: [0.8, 1.1, HB.ankle], twist: -0.15, lean: 0.05, pel: [-0.1, 0, HB.stand - 0.55] }),
  block2: () => stdPose({ hold: 'block2', fR: [-1.0, -1.2, HB.ankle], fL: [0.9, 1.1, HB.ankle], twist: 0.1, lean: -0.05, pel: [-0.1, 0, HB.stand - 0.6], headPitch: -0.2 }),
  force: () => stdPose({ hold: 'force', fR: [-1.3, -1.0, HB.ankle], fL: [1.3, 0.9, HB.ankle], twist: 0.35, lean: 0.25, pel: [0.2, 0, HB.stand - 0.5] }),
  leap: () => stdPose({ hold: 'leap', pel: [0, 0, HB.stand + 1.2], fR: [-1.4, -0.8, 3.6], fL: [0.9, 0.8, 3.0], lean: 0.25, jump: true }),
  hit: () => stdPose({ hold: 'ready', lean: -0.35, side: 0.12, headPitch: -0.3, fR: [-0.4, -1.1, HB.ankle], fL: [0.6, 0.95, HB.ankle] }),
  dead0: () => ({ dead: 0, hold: 'drop' }),
  dead1: () => ({ dead: 1, hold: 'drop' }),
};
function heroPoseByKey(key) {
  if (key.startsWith('walk')) return Object.assign(walkPose(+key.slice(4) / 8, false), { hold: 'trail' });
  if (key.startsWith('run')) return Object.assign(walkPose(+key.slice(3) / 8, true), { hold: 'run' });
  return (HPOSES[key] || HPOSES.ready)();
}
const dirF = (F, f, l, u) => vnorm(vadd(vadd(vmul(F.f, f), vmul(F.l, l)), vmul(F.u, u)));
// where the saber is (grip hand, blade direction) and where the other hand goes
function heroHold(K, P, L) {
  const TF = K.TF, PF = K.PF, D = K.D;
  let hR, hL = null, bd, two = !!L.two;
  switch (P.hold) {
    case 'trail': hR = inF(K.pel, PF, 0.5, -1.75, 0.4); bd = dirF(TF, 0.35, -0.35, -0.85); hL = inF(K.pel, PF, 0.4, 1.75, 0.3); two = false; break;
    case 'run': hR = inF(K.pel, PF, -0.8, -1.8, 1.2); bd = dirF(TF, -0.9, -0.25, 0.1); hL = inF(K.chest, TF, 1.2, 1.4, -0.4); two = false; break;
    case 'swing0': hR = inF(K.chest, TF, 0.2, -1.5, 2.6); bd = dirF(TF, -0.55, -0.2, 0.8); break;
    case 'swing1': hR = inF(K.chest, TF, 2.6, -0.3, 0.3); bd = dirF(TF, 0.7, 0.65, 0.05); break;
    case 'swing2': hR = inF(K.chest, TF, 1.8, 1.1, -1.7); bd = dirF(TF, -0.1, 0.8, -0.6); break;
    case 'block': hR = inF(K.chest, TF, 1.7, -0.2, -0.6); bd = dirF(TF, 0.3, 0.2, 1); break;
    case 'block2': hR = inF(K.chest, TF, 1.0, -1.3, 2.5); hL = inF(K.chest, TF, 1.0, 1.3, 2.4); bd = dirF(TF, 0.15, 1, 0.15); two = false; break;
    case 'force': hR = inF(K.pel, PF, 0.0, -1.8, 0.7); bd = dirF(TF, 0.3, -0.25, -1); hL = inF(K.chest, TF, 3.6, 0.5, 1.0); two = false; break;
    case 'leap': hR = inF(K.chest, TF, 0.5, -0.5, 3.0); bd = dirF(TF, -0.45, 0, 1); break;
    default: hR = inF(K.chest, TF, 1.5, -0.45, -1.3); bd = dirF(TF, 0.6, 0.3, 0.75);
  }
  if (!hL) hL = two ? vsub(hR, vmul(bd, 0.6)) : inF(K.pel, PF, 0.6, D.hipW + 0.9, 0.3);
  return { hR, hL, bd };
}
// ---- building a hero ----
function heroModel(lk, pose, hd) {
  const L = HERO_LOOKS[lk] || HERO_LOOKS.Venn, M = new M3Mesh();
  const b = L.build || 1, D = Object.assign({}, HB, { shW: HB.shW * (L.slim ? 0.86 : 1) * b, hipW: HB.hipW * (L.slim ? 0.92 : 1), spine: HB.spine * b, thigh: HB.thigh * b, shin: HB.shin * b, upArm: HB.upArm * b, foreArm: HB.foreArm * b, stand: HB.stand * b });
  let P = heroPoseByKey(pose);
  const mats = {
    robe: L.robe ? mat(L.robe, { sp: 0.06, sh: 8, rim: 0.2, two: true }) : null, tunic: mat(L.tunic, { sp: 0.08, sh: 10, rim: 0.2, two: true }),
    trou: mat(L.trou, { sp: 0.06 }), boots: mat(L.boots, { sp: 0.35, sh: 26 }), skin: mat(L.skin, { sp: 0.18, sh: 16, rim: 0.2 }), hair: L.hair ? mat(L.hair, { sp: 0.25, sh: 20 }) : null,
    belt: mat('#2e2218', { sp: 0.3 }), metal: mat('#b8bcc2', { sp: 0.8, sh: 60 }), grip: mat('#1e1e22', { sp: 0.3 }), trim: L.trim ? mat(L.trim, { sp: 0.1 }) : null,
    armour: L.armour ? mat(L.armour, { sp: 0.55, sh: 40, rim: 0.3 }) : null, helm: L.helm ? mat(L.helm, { sp: 0.5, sh: 40, rim: 0.3 }) : null, beard: L.beard ? mat(L.beard, { sp: 0.1 }) : null,
  };
  let K, A, H = null;
  if (P.dead !== undefined) { ({ K, A } = deadSkeleton(P.dead, D)); }
  else {
    if (b !== 1) { P.pel = [P.pel[0], P.pel[1], P.pel[2] * b]; }
    K = skeleton(P, D); H = heroHold(K, P, L); A = arms(K, H);
  }
  const TF = K.TF;
  // legs: trousers and tall boots
  for (const [hip, kn, an, toe] of [[K.hipR, K.knR, K.anR, K.toR], [K.hipL, K.knL, K.anL, K.toL]]) {
    m3Limb(M, hip, kn, 0.62 * b, 0.5 * b, mats.trou, 7);
    m3Limb(M, kn, vlerp(kn, an, 0.35), 0.5 * b, 0.48 * b, mats.trou, 7);
    m3Limb(M, vlerp(kn, an, 0.3), an, 0.56 * b, 0.46 * b, mats.boots, 7);
    m3Limb(M, an, vadd(toe, [0, 0, 0.12]), 0.46 * b, 0.36 * b, mats.boots, 6);
  }
  // the skirt of the tunic (and the longer robe over it)
  if (P.dead === undefined) {
    robeSkirt(M, K, L.skirt * 0.85, 1.02 * b, mats.tunic, 0.12);
    if (mats.robe) robeSkirt(M, K, Math.min(1.25, L.skirt + 0.3), 1.16 * b, mats.robe, 0.22);
  } else {
    // lying down: the robe spread flat under him
    m3Blob(M, vlerp(K.pel, K.knR, 0.5), vmul(TF.f, 2.6 * b), vmul(TF.l, 1.9 * b), vmul(TF.u, 0.5), mats.robe || mats.tunic, 0.7, 0.8, 10, 5);
  }
  // body: tunic over the chest, a belt, the crossed front panels
  const chestC = inF(K.chest, TF, 0, 0, -0.55);
  m3Blob(M, chestC, vmul(TF.f, 1.05 * b), vmul(TF.l, D.shW * 0.82), vmul(TF.u, 1.75 * b), mats.tunic, 0.6, 0.75, 12, 8);
  m3Blob(M, inF(K.pel, TF, 0, 0, 0.55), vmul(TF.f, 0.95 * b), vmul(TF.l, D.hipW * 1.35), vmul(TF.u, 0.95), mats.tunic, 0.6, 0.75, 10, 6);
  m3Blob(M, inF(K.pel, TF, 0, 0, 0.75), vmul(TF.f, 1.06 * b), vmul(TF.l, D.hipW * 1.45), vmul(TF.u, 0.3), L.sash ? mat(L.sash) : mats.belt, 0.5, 0.9, 12, 4);
  m3Block(M, inF(K.pel, TF, 1.0 * b, -0.35, 0.78), TF, 0.12, 0.32, 0.22, mats.metal, 0.5, 6);
  for (const y of [-1, 1]) m3Block(M, inF(K.chest, TF, 0.95 * b, y * 0.42, -0.4), frameOf(vadd(TF.u, vmul(TF.l, -y * 0.35)), TF.f), 1.5 * b, 0.32, 0.1, mats.trim || (L.robe ? mats.robe : mats.trou), 0.5, 6);
  // armour for those who wear it: pauldrons and a chest plate
  if (mats.armour) {
    for (const sh of [K.shR, K.shL]) m3Blob(M, vadd(sh, [0, 0, 0.25]), vmul(TF.f, 0.95), vmul(TF.l, 0.85), vmul(TF.u, 0.7), mats.armour, 0.6, 0.7, 10, 6);
    m3Blob(M, inF(K.chest, TF, 0.55, 0, -0.3), vmul(TF.f, 0.6), vmul(TF.l, D.shW * 0.7), vmul(TF.u, 1.1), mats.armour, 0.45, 0.6, 10, 6);
  }
  // a mantle over the shoulders (robed masters and Sith)
  if (L.mantle && mats.robe) m3Blob(M, inF(K.chest, TF, -0.2, 0, 0.85), vmul(TF.f, 1.3 * b), vmul(TF.l, D.shW * 1.05), vmul(TF.u, 0.75), mats.robe, 0.6, 0.8, 12, 6);
  // arms in wide sleeves, bare hands
  const sleeve = mats.robe && L.mantle ? mats.robe : mats.tunic;
  for (const [sh, el, ha] of [[K.shR, A.elR, A.haR], [K.shL, A.elL, A.haL]]) {
    m3Limb(M, sh, el, 0.62 * b, 0.6 * b, sleeve, 7);
    m3Limb(M, el, vlerp(el, ha, 0.78), 0.6 * b, 0.82 * b, sleeve, 7);
    m3Ball(M, ha, 0.42 * b, mats.skin, 7, 5);
  }
  // head: face, hair or a hood or a helmet, a beard
  const h = K.head, HF = K.HF;
  m3Blob(M, inF(K.neck, HF, 0, 0, 0.2), vmul(HF.f, 0.45), vmul(HF.l, 0.45), vmul(HF.u, 0.6), mats.skin, 0.8, 0.9, 8, 5);
  m3Blob(M, h, vmul(HF.f, 0.98), vmul(HF.l, 0.88), vmul(HF.u, 1.12), mats.skin, 0.8, 0.9, 12, 8);
  if (L.hairK === 'helm' && mats.helm) {
    m3Blob(M, inF(h, HF, -0.15, 0, 0.25), vmul(HF.f, 1.12), vmul(HF.l, 1.02), vmul(HF.u, 1.08), mats.helm, 0.6, 0.8, 12, 7);
    m3Blob(M, inF(h, HF, 0.7, 0, 0.12), vmul(HF.f, 0.42), vmul(HF.l, 0.86), vmul(HF.u, 0.2), mat('#ff3a2a', { em: 0.75, ec: [1, 0.25, 0.15] }), 0.5, 0.8, 10, 4);
  } else if (L.hood && mats.robe) {
    m3Blob(M, inF(h, HF, -0.32, 0, 0.18), vmul(HF.f, 1.22), vmul(HF.l, 1.16), vmul(HF.u, 1.32), mats.robe, 0.7, 0.85, 12, 8);
    m3Blob(M, inF(h, HF, -0.6, 0, -1.0), vmul(HF.f, 1.1), vmul(HF.l, 1.3), vmul(HF.u, 0.7), mats.robe, 0.7, 0.85, 10, 6);
  } else if (mats.hair) {
    if (L.hairK === 'short' || L.hairK === 'swept') m3Blob(M, inF(h, HF, -0.2, 0, 0.35), vmul(HF.f, L.hairK === 'swept' ? 1.08 : 0.98), vmul(HF.l, 0.95), vmul(HF.u, 0.95), mats.hair, 0.7, 0.85, 10, 6);
    if (L.hairK === 'long') { m3Blob(M, inF(h, HF, -0.25, 0, 0.3), vmul(HF.f, 0.98), vmul(HF.l, 0.96), vmul(HF.u, 1.0), mats.hair, 0.7, 0.85, 10, 6); m3Blob(M, inF(h, HF, -0.7, 0, -1.0), vmul(HF.f, 0.5), vmul(HF.l, 0.95), vmul(HF.u, 1.3), mats.hair, 0.7, 0.85, 8, 5); }
    if (L.hairK === 'bun') { m3Blob(M, inF(h, HF, -0.2, 0, 0.35), vmul(HF.f, 0.96), vmul(HF.l, 0.94), vmul(HF.u, 0.92), mats.hair, 0.7, 0.85, 10, 6); m3Ball(M, inF(h, HF, -0.95, 0, 0.75), 0.55, mats.hair, 8, 5); }
  }
  if (mats.beard) m3Blob(M, inF(h, HF, 0.55, 0, -0.75), vmul(HF.f, 0.5), vmul(HF.l, 0.62), vmul(HF.u, 0.55), mats.beard, 0.7, 0.85, 8, 5);
  // the hilt in the hand; the blade is light, drawn from 'hilt' to 'tip'
  const BL = 7.4 * b;
  if (H) {
    const bd = H.bd, g0 = vsub(A.haR, vmul(bd, 0.75)), g1 = vadd(A.haR, vmul(bd, 0.6));
    m3Cyl(M, g0, vlerp(g0, g1, 0.55), 0.24, 0.24, mats.grip, 6, true);
    m3Cyl(M, vlerp(g0, g1, 0.55), g1, 0.26, 0.3, mats.metal, 6, true);
    M.at('hilt', g1); M.at('tip', vadd(g1, vmul(bd, BL)));
  } else {
    // dropped beside the body, unlit
    const g0 = vadd(A.haR, [0.6, -0.8, 0]), g1 = vadd(g0, [0.9, -0.9, 0]);
    m3Cyl(M, g0, g1, 0.24, 0.26, mats.metal, 6, true);
  }
  M.at('handR', A.haR); M.at('handL', A.haL); M.at('head', inF(h, HF, 0, 0, 1.4));
  M.grime = 0.5;
  return rotMesh(M, hd);
}
M3JOB.hero = (j) => heroModel(j.look, j.pose, j.hd);
function heroJob(look, pose, hd, tier) { return { type: 'hero', look, pose, hd, R: TIER_R[tier], SS: tier ? 1 : 2, detail: tier ? 0.85 : 0.65 }; }
function heroSprite(look, pose, hd, tier) {
  const key = 'H|' + look + '|' + pose + '|' + hd + '|' + tier;
  return m3Want(key, heroJob(look, pose, hd, tier)) || m3Peek('H|' + look + '|' + pose + '|' + hd + '|' + (1 - tier));
}

// ---- what a hero is doing ----
function heroPose(tac, u, x, y) {
  const t = tac.t;
  let moved = 0; if (u.gx !== undefined) moved = Math.hypot(x - u.gx, y - u.gy); u.gx = x; u.gy = y;
  if (moved > 1.5) { u.leapVis = t; moved = 0; }                 // (a leap: they cover the ground in one bound)
  if (t - (u.leapVis || -9) < 0.35 || u.jump) return { pose: 'leap' };
  if (t - (u.pushT || -99) < 0.45) return { pose: 'force' };
  const sw = t - (u.swingT || -9);
  if (sw >= 0 && sw < 0.36) {
    if (u.swingSeen !== u.swingT) { u.swingSeen = u.swingT; u.swingN = (u.swingN || 0) + 1; }
    const f = Math.min(2, Math.floor(sw / 0.12)), back = u.swingN % 2;
    return { pose: 'swing' + (back ? 2 - f : f), swing: true };
  }
  if (t - (u.deflT || -9) < 0.3) { if (u.deflSeen !== u.deflT) { u.deflSeen = u.deflT; u.deflN = (u.deflN || 0) + 1; } return { pose: u.deflN % 3 === 2 ? 'block2' : 'block' }; }
  if (t - (u.hitT || -9) < 0.15) return { pose: 'hit' };
  if (u.mv || moved > 0.002) {
    const run = !!(u.charge || u.brk || (u.pc && u.sprint));
    u.gph = (u.gph || 0) + moved / (run ? 0.66 : 0.375);
    return { pose: (run ? 'run' : 'walk') + m3Step(((Math.floor(u.gph * 8) % 8) + 8) % 8) };
  }
  if (u.guard) return { pose: 'block' };
  return { pose: 'ready' };
}
// the blade: a white core in a coloured glow, with a fading trail through a cut
function drawBlade(ctx, u, S, sx, sy, s, col, swing) {
  const h = m3Anchor(S, 'hilt', sx, sy, s), tp = m3Anchor(S, 'tip', sx, sy, s);
  if (!h || !tp) return;
  const now = performance.now();
  // the trail: where the blade was over the last instants of a cut
  u.btrail = u.btrail || [];
  u.btrail.push([h[0], h[1], tp[0], tp[1], now]);
  while (u.btrail.length && now - u.btrail[0][4] > (swing ? 140 : 60)) u.btrail.shift();
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  if (swing && u.btrail.length > 1) {
    for (let i = 1; i < u.btrail.length; i++) {
      const a = u.btrail[i - 1], b = u.btrail[i], f = i / u.btrail.length;
      ctx.globalAlpha = 0.28 * f; ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(a[2], a[3]); ctx.lineTo(b[2], b[3]); ctx.lineTo(b[0], b[1]); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  const fl = 0.92 + 0.08 * Math.sin(now / 37 + u.id);
  ctx.strokeStyle = col; ctx.globalAlpha = 0.35 * fl; ctx.lineWidth = Math.max(3, 3.4 * s); ctx.beginPath(); ctx.moveTo(h[0], h[1]); ctx.lineTo(tp[0], tp[1]); ctx.stroke();
  ctx.globalAlpha = 0.75 * fl; ctx.lineWidth = Math.max(1.8, 1.7 * s); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.95; ctx.lineWidth = Math.max(0.9, 0.7 * s); ctx.stroke();
  ctx.restore();
}
function drawHero3(ctx, tac, u, sx, sy, s, x, y, ghost) {
  const lk = heroLookKey(u), L = HERO_LOOKS[lk], P = heroPose(tac, u, x, y);
  const a = visHeading(u), hd = idx16(a), tier = troopTier(s);
  const S = heroSprite(lk, P.pose, hd, tier) || heroSprite(lk, 'ready', hd, tier) || m3Peek('H|' + lk + '|ready|' + hd + '|' + (1 - tier));
  if (!S) return null;
  const sh = softShadow(), w = 5.5 * s;
  ctx.globalAlpha *= 0.55; ctx.drawImage(sh, sx - w, sy - w * 0.32, w * 2, w * 0.64); ctx.globalAlpha /= 0.55;
  // the stance in which they turn every bolt: a faint ring round them
  if (u.guard && !ghost) { ctx.save(); ctx.strokeStyle = u.side === REP ? 'rgba(160,220,255,0.55)' : 'rgba(255,120,110,0.55)'; ctx.lineWidth = Math.max(1, 0.8 * s); ctx.beginPath(); ctx.ellipse(sx, sy, 7 * s, 3.4 * s, 0, 0, TAU); ctx.stroke(); ctx.restore(); }
  m3Draw(ctx, S, sx, sy, s, false);
  if (!ghost) {
    drawBlade(ctx, u, S, sx, sy, s, L.saber, !!P.swing);
    // a deflected bolt: a burst of sparks off the blade
    if (tac.t - (u.deflT || -9) < 0.12) {
      const h = m3Anchor(S, 'hilt', sx, sy, s), tp = m3Anchor(S, 'tip', sx, sy, s);
      if (h && tp) { const px = h[0] + (tp[0] - h[0]) * 0.6, py = h[1] + (tp[1] - h[1]) * 0.6, r = 4 * s; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glowSprite('#ffffff'), px - r, py - r, r * 2, r * 2); ctx.drawImage(glowSprite(L.saber), px - r * 1.8, py - r * 1.8, r * 3.6, r * 3.6); ctx.restore(); }
      if (GFX.on && u.deflSpark !== u.deflT) { u.deflSpark = u.deflT; const z = groundH(tac.map, u.x, u.y) + 0.9; for (let k = 0; k < 4; k++) partAdd({ k: 'spark', x: u.x + gauss() * 0.15, y: u.y + gauss() * 0.15, z, vz: 2 + Math.random() * 2, vx: gauss() * 1.5, vy: gauss() * 1.5, col: '#fff0c0', t: 0, life: 0.3 }); }
    }
    // dust where a leap lands
    if (u.leapVis && tac.t - u.leapVis < 0.05 && GFX.on && u.leapDust !== u.leapVis) { u.leapDust = u.leapVis; const z = groundH(tac.map, u.x, u.y); for (let k = 0; k < 8; k++) { const an = k / 8 * TAU; partAdd({ k: 'dust', x: u.x, y: u.y, z: z + 0.05, vx: Math.cos(an) * 2, vy: Math.sin(an) * 2, vz: 0.2, r: 0.35, t: 0, life: 0.9 }); } }
  }
  u._m3h = M3.frame;
  const hp = m3Anchor(S, 'head', sx, sy, s);
  return hp ? hp[1] : sy - 15 * s;
}
function drawHeroDead3(ctx, tac, u, sx, sy, s) {
  const lk = heroLookKey(u), a = u.hitA !== undefined ? u.hitA + Math.PI : (u.vh || 0), hd = idx16(a), tier = troopTier(s);
  const S = heroSprite(lk, 'dead' + (u.id % 2), hd, tier);
  if (!S) return false;
  const sh = softShadow(), w = 8 * s; ctx.globalAlpha *= 0.5; ctx.drawImage(sh, sx - w, sy - w * 0.32, w * 2, w * 0.64); ctx.globalAlpha /= 0.5;
  m3Draw(ctx, S, sx, sy, s, false);
  return true;
}
function prebakeHeroes(tac, s) {
  const tier = troopTier(s);
  for (const u of tac.units) {
    if (!u.T.hero || u.st !== ST_ALIVE) continue;
    const lk = heroLookKey(u);
    for (const p of ['ready', 'walk0', 'walk2', 'walk4', 'walk6', 'walk1', 'walk3', 'walk5', 'walk7', 'swing0', 'swing1', 'swing2', 'block', 'force', 'run0', 'run2', 'run4', 'run6'])
      for (let hd = 0; hd < 16; hd++) m3Prebake('H|' + lk + '|' + p + '|' + hd + '|' + tier, heroJob(lk, p, hd, tier));
  }
}
