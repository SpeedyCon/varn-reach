// ============================================================================
// 36_m3d_troops.js — the foot soldiers as jointed models: clone troopers (every class kitted out its own way),
// battle droids, super droids, commando and tactical droids, the rolling droideka. A pose places hips, knees, feet,
// shoulders, elbows and hands (legs and arms bend by themselves to reach), the weapon sits in the hands, and the
// figure is baked from 16 directions in each pose: standing, walking (8 steps), aiming, the kick of a shot,
// kneeling in cover, flat when pinned, throwing, tending a wounded man, flinching, falling.
// Model space: x forward, y to his left, z up, one unit = an iso pixel (a trooper stands about 14 tall).
// ============================================================================
// ---- body measures ----
const HB = { thigh: 2.95, shin: 2.85, ankle: 0.55, foot: 1.5, hipW: 0.95, hipDn: 0.35, spine: 2.75, neck: 1.7, head: 1.35,
  shUp: 1.05, shW: 1.95, upArm: 2.35, foreArm: 2.25, stand: 6.15 };
const GS = 1.3;   // (weapons a size up: they have to read at a glance)
// two-bone reach: from a root to a target, the joint between them bends toward a pole
function ik2(A, C, l1, l2, pole) {
  let d = vsub(C, A), L = vlen(d);
  const Lc = clamp(L, Math.abs(l1 - l2) + 0.05, l1 + l2 - 0.02);
  const dir = vmul(d, 1 / (L || 1)); if (L !== Lc) { C = vadd(A, vmul(dir, Lc)); L = Lc; }
  const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  let p = vsub(pole, vmul(dir, vdot(pole, dir))); p = vnorm(vlen(p) < 1e-4 ? [0, 0, 1] : p);
  return { B: vadd(vadd(A, vmul(dir, a)), vmul(p, h)), C };
}
const yawV = (a) => [Math.cos(a), Math.sin(a), 0];
// ---- weapons: built in a frame at the grip (forward along the barrel); return where the hands and the muzzle go ----
const GUNS = {
  rifle:   { len: 3.2, grip: 0, fore: 1.25, butt: -1.15, muzzle: 2.35 },
  carbine: { len: 2.5, grip: 0, fore: 1.0, butt: -0.9, muzzle: 1.75 },
  long:    { len: 4.6, grip: 0, fore: 1.6, butt: -1.3, muzzle: 3.6 },
  gren:    { len: 3.0, grip: 0, fore: 1.15, butt: -1.1, muzzle: 2.1 },
  rotary:  { len: 3.4, grip: 0, fore: 1.0, butt: -1.0, muzzle: 2.6, hip: true },
  flame:   { len: 2.9, grip: 0, fore: 1.0, butt: -0.8, muzzle: 2.2, hip: true },
  tube:    { len: 4.6, grip: 0, fore: 0.9, butt: -1.9, muzzle: 2.7, shoulder: true },
  e5:      { len: 3.1, grip: 0, fore: 1.25, butt: -0.85, muzzle: 2.45 },
  e5long:  { len: 4.4, grip: 0, fore: 1.5, butt: -1.0, muzzle: 3.5 },
  dlauncher: { len: 3.2, grip: 0, fore: 1.1, butt: -0.9, muzzle: 2.2 },
  dtube:   { len: 4.2, grip: 0, fore: 0.8, butt: -1.8, muzzle: 2.4, shoulder: true },
  dflame:  { len: 2.8, grip: 0, fore: 0.95, butt: -0.8, muzzle: 2.1, hip: true },
  pistol:  { len: 1.3, grip: 0, fore: 0, butt: 0, muzzle: 0.95, one: true },
  tool:    { len: 1.6, grip: 0, fore: 0, butt: 0, muzzle: 1.2, one: true },
};
function buildGun(M, kind, o, F, C) {
  const G = GUNS[kind] || GUNS.rifle, at = (x, y, z) => inF(o, F, x * GS, y * GS, z * GS);
  // (the same parts, a size up)
  const blk = (MM, c, FF, hx, hy, hz, mt, r, sg) => m3Block(M, c, FF, hx * GS, hy * GS, hz * GS, mt, r, sg);
  const cyl = (MM, a, b, r0, r1, mt, sg, cp) => m3Cyl(M, a, b, r0 * GS, (r1 === undefined ? r0 : r1) * GS, mt, sg, cp);
  const ball = (MM, c, r, mt, sg, rg) => m3Ball(M, c, r * GS, mt, sg, rg);
  return buildGunParts(M, kind, G, at, C, F, blk, cyl, ball);
}
function buildGunParts(M, kind, G, at, C, F, m3Block, m3Cyl, m3Ball) {
  const dark = C.gun, mid = C.gunMid, lite = C.gunLite;
  if (kind === 'rifle' || kind === 'carbine' || kind === 'gren' || kind === 'long') {
    const L = G.muzzle;
    m3Block(M, at(L * 0.18, 0, 0.18), F, L * 0.42, 0.17, 0.27, dark, 0.35, 10);            // receiver
    m3Cyl(M, at(L * 0.5, 0, 0.24), at(L, 0, 0.24), kind === 'gren' ? 0.27 : 0.12, kind === 'gren' ? 0.25 : 0.11, mid, 8);   // barrel
    if (kind === 'gren') m3Cyl(M, at(0.15, 0, -0.05), at(0.75, 0, -0.05), 0.34, 0.34, mid, 10);   // the drum
    else m3Block(M, at(0.35, -0.12, -0.28), F, 0.22, 0.09, 0.32, mid, 0.4, 8);                     // magazine
    m3Block(M, at(-0.75, 0, 0.02), F, 0.55, 0.13, 0.24, dark, 0.45, 8);                             // stock
    m3Block(M, at(-0.05, 0, -0.38), F, 0.12, 0.1, 0.3, dark, 0.5, 6);                               // grip
    if (kind === 'long') { m3Cyl(M, at(0.0, 0, 0.62), at(1.2, 0, 0.62), 0.16, 0.18, lite, 8); m3Cyl(M, at(2.4, 0, 0.12), at(2.9, 0.35, -0.6), 0.05, 0.05, mid, 4, false); m3Cyl(M, at(2.4, 0, 0.12), at(2.9, -0.35, -0.6), 0.05, 0.05, mid, 4, false); }
    else m3Cyl(M, at(-0.1, 0, 0.55), at(0.6, 0, 0.55), 0.11, 0.11, lite, 6);                        // sight
  } else if (kind === 'e5' || kind === 'e5long') {
    const L = G.muzzle;
    m3Block(M, at(0.1, 0, 0.12), F, 0.75, 0.15, 0.24, dark, 0.4, 8);
    m3Cyl(M, at(0.7, 0, 0.18), at(L, 0, 0.18), 0.1, 0.09, mid, 6);
    m3Block(M, at(1.25, 0, 0.18), F, 0.35, 0.17, 0.17, mid, 0.5, 6);                               // cooling sleeve
    m3Block(M, at(-0.55, 0, 0.05), F, 0.35, 0.11, 0.18, dark, 0.5, 6);
    m3Block(M, at(-0.05, 0, -0.32), F, 0.1, 0.09, 0.28, dark, 0.5, 6);
    if (kind === 'e5long') m3Cyl(M, at(0.2, 0, 0.5), at(1.2, 0, 0.5), 0.14, 0.15, lite, 6);
  } else if (kind === 'rotary') {
    m3Block(M, at(0.2, 0, 0.0), F, 0.8, 0.34, 0.36, dark, 0.35, 10);
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; m3Cyl(M, at(0.9, Math.cos(a) * 0.2, 0.05 + Math.sin(a) * 0.2), at(G.muzzle, Math.cos(a) * 0.2, 0.05 + Math.sin(a) * 0.2), 0.07, 0.07, mid, 5, false); }
    m3Cyl(M, at(G.muzzle - 0.15, 0, 0.05), at(G.muzzle, 0, 0.05), 0.33, 0.33, lite, 10);
    m3Block(M, at(-0.3, 0.42, -0.2), F, 0.35, 0.2, 0.32, mid, 0.4, 8);                              // feed box
    m3Block(M, at(-0.1, 0, 0.5), F, 0.35, 0.1, 0.12, dark, 0.5, 6);                                 // carry handle
  } else if (kind === 'flame' || kind === 'dflame') {
    m3Block(M, at(0.15, 0, 0.0), F, 0.65, 0.22, 0.28, dark, 0.4, 8);
    m3Cyl(M, at(0.75, 0, 0.08), at(G.muzzle, 0, 0.08), 0.16, 0.2, mid, 8);
    m3Cyl(M, at(G.muzzle - 0.12, 0, 0.08), at(G.muzzle, 0, 0.08), 0.24, 0.24, lite, 8);
    m3Ball(M, at(G.muzzle + 0.02, 0, 0.08), 0.12, C.pilot || mat('#ff9a3a', { em: 0.85 }), 6, 4);
  } else if (kind === 'tube' || kind === 'dtube') {
    m3Cyl(M, at(G.butt, 0, 0.35), at(G.muzzle, 0, 0.35), 0.42, 0.42, kind === 'tube' ? lite : mid, 10);
    m3Cyl(M, at(G.muzzle - 0.25, 0, 0.35), at(G.muzzle, 0, 0.35), 0.5, 0.5, dark, 10);
    m3Cyl(M, at(G.butt, 0, 0.35), at(G.butt + 0.25, 0, 0.35), 0.48, 0.48, dark, 10);
    m3Block(M, at(0.2, 0.45, 0.65), F, 0.3, 0.12, 0.2, dark, 0.4, 6);                               // sight
    m3Block(M, at(0.0, 0, -0.1), F, 0.12, 0.1, 0.3, dark, 0.5, 6);
    m3Block(M, at(0.9, 0, -0.05), F, 0.1, 0.09, 0.26, dark, 0.5, 6);
  } else if (kind === 'dlauncher') {
    m3Block(M, at(0.2, 0, 0.1), F, 0.8, 0.2, 0.28, dark, 0.4, 8);
    m3Cyl(M, at(0.8, 0, 0.18), at(G.muzzle, 0, 0.18), 0.28, 0.26, mid, 8);
    m3Block(M, at(-0.05, 0, -0.3), F, 0.1, 0.09, 0.28, dark, 0.5, 6);
  } else if (kind === 'pistol') {
    m3Block(M, at(0.25, 0, 0.2), F, 0.42, 0.11, 0.16, dark, 0.4, 6); m3Cyl(M, at(0.5, 0, 0.24), at(G.muzzle, 0, 0.24), 0.08, 0.08, mid, 5); m3Block(M, at(0, 0, -0.08), F, 0.1, 0.09, 0.24, dark, 0.5, 6);
  } else if (kind === 'tool') {
    m3Block(M, at(0.3, 0, 0.05), F, 0.45, 0.16, 0.16, mid, 0.4, 6); m3Cyl(M, at(0.7, 0, 0.05), at(G.muzzle, 0, 0.05), 0.1, 0.04, lite, 5);
    m3Ball(M, at(G.muzzle, 0, 0.05), 0.1, mat('#7fd4ff', { em: 0.9 }), 5, 4);
  }
  M.at('muzzle', at(G.muzzle + 0.1, 0, kind === 'tube' || kind === 'dtube' ? 0.35 : 0.2));
  return G;
}
const gunG = (kind) => { const G = GUNS[kind] || GUNS.rifle; return { grip: G.grip * GS, fore: G.fore * GS, butt: G.butt * GS, muzzle: G.muzzle * GS, hip: G.hip, shoulder: G.shoulder, one: G.one }; };

// ---- poses ----
// a pose names where the body goes: pelvis, lean and twist of the torso, the feet, the head, and how the weapon is held
function stdPose(o) {
  return Object.assign({ pel: [0, 0, HB.stand], lean: 0.05, side: 0, twist: 0, headYaw: 0, headPitch: 0,
    fR: [0.15, -0.95, HB.ankle], fL: [0.05, 0.95, HB.ankle], tR: 0, tL: 0, hold: 'ready', aimPitch: 0, liftR: 0, liftL: 0 }, o || {});
}
// the poses every soldier has (a function of a step for the walk); droids use the same with their own measures
const POSES = {
  idle: () => stdPose({ hold: 'ready' }),
  aim: () => stdPose({ hold: 'aim', fR: [-0.55, -1.05, HB.ankle], fL: [0.75, 0.85, HB.ankle], tR: -0.5, tL: 0.15, twist: -0.35, lean: 0.08, headYaw: 0.3 }),
  fire: () => stdPose({ hold: 'aim', kick: 1, fR: [-0.55, -1.05, HB.ankle], fL: [0.75, 0.85, HB.ankle], tR: -0.5, tL: 0.15, twist: -0.35, lean: 0.0, headYaw: 0.3 }),
  kneel: () => stdPose({ hold: 'aim', pel: [-0.5, 0, 3.6], fR: [-2.4, -0.9, 0.45], fL: [1.4, 0.8, HB.ankle], kneeR: [-0.6, -0.95, 0.45], tR: -0.2, twist: -0.3, lean: 0.12, headYaw: 0.25, kneelR: true }),
  kneelF: () => Object.assign(POSES.kneel(), { kick: 1 }),
  prone: () => stdPose({ hold: 'prone', prone: true }),
  throw0: () => stdPose({ hold: 'throw0', fR: [-0.9, -1.0, HB.ankle], fL: [0.9, 0.9, HB.ankle], twist: -0.6, lean: -0.12, side: 0.1 }),
  throw1: () => stdPose({ hold: 'throw1', fR: [-0.5, -1.0, HB.ankle], fL: [1.0, 0.8, HB.ankle], twist: 0.45, lean: 0.25 }),
  heal: () => stdPose({ hold: 'heal', pel: [-0.6, 0, 3.4], fR: [-2.5, -0.85, 0.45], fL: [1.2, 0.8, HB.ankle], kneeR: [-0.7, -0.9, 0.45], lean: 0.5, headPitch: 0.45, kneelR: true }),
  hit: () => stdPose({ hold: 'ready', lean: -0.35, side: 0.12, headPitch: -0.3, fR: [-0.2, -1.1, HB.ankle], fL: [0.5, 0.95, HB.ankle] }),
  jump: () => stdPose({ hold: 'aim', pel: [0, 0, HB.stand + 0.3], fR: [-1.2, -0.8, 3.0], fL: [0.6, 0.8, 2.4], lean: 0.2, jump: true }),
  dead0: () => ({ dead: 0, hold: 'drop' }),
  dead1: () => ({ dead: 1, hold: 'drop' }),
};
// walking: feet push back along the ground, then swing forward lifted; the pelvis bobs; the rifle is carried
function walkPose(ph, run) {
  const S = run ? 4.4 : 3.6, lift = run ? 1.3 : 0.9, duty = run ? 0.42 : 0.6;
  const foot = (p) => {
    p = ((p % 1) + 1) % 1;
    if (p < duty) return { x: S / 2 - S * (p / duty), z: 0 };
    const q = (p - duty) / (1 - duty); return { x: -S / 2 + S * (q * q * (3 - 2 * q)), z: lift * Math.sin(Math.PI * q) };
  };
  const r = foot(ph), l = foot(ph + 0.5);
  const bob = -0.28 * Math.cos(ph * 2 * TAU) + (run ? 0.35 : 0);
  return stdPose({ pel: [0.1, 0, HB.stand - 0.25 + bob - (run ? 0.4 : 0)], fR: [r.x, -0.9, HB.ankle + r.z], fL: [l.x, 0.9, HB.ankle + l.z], tR: r.z > 0 ? -0.35 : 0, tL: l.z > 0 ? -0.35 : 0,
    lean: run ? 0.32 : 0.14, twist: 0.12 * Math.sin(ph * TAU), side: 0.05 * Math.sin(ph * TAU), hold: run ? 'port' : 'carry', liftR: r.z, liftL: l.z });
}
function poseByKey(key) {
  if (key.startsWith('walk')) return walkPose(+key.slice(4) / 8, false);
  if (key.startsWith('run')) return walkPose(+key.slice(3) / 8, true);
  return (POSES[key] || POSES.idle)();
}

// ---- turning a pose into joint positions (the skeleton) ----
function skeleton(P, D) {
  D = D || HB;
  if (P.dead !== undefined) return null;
  const sc = D.scale || 1;
  const pel = vmul(P.pel, sc === 1 ? 1 : 1);
  // the hips: the torso leans and twists from the pelvis
  const lean = P.lean || 0, tw = P.twist || 0, side = P.side || 0;
  const fwd = [Math.cos(tw) * Math.cos(lean), Math.sin(tw) * Math.cos(lean), -Math.sin(lean)];
  const up0 = [Math.sin(lean) * Math.cos(tw) + 0, Math.sin(lean) * Math.sin(tw) - Math.sin(side), Math.cos(lean)];
  const TF = frameOf(fwd, up0);
  const PF = frameOf([1, 0, 0], [0, -Math.sin(side) * 0.5, 1]);
  const chest = inF(pel, TF, 0, 0, D.spine), neck = inF(pel, TF, 0, 0, D.spine + D.neck * 0.62);
  const hy = P.headYaw || 0, hp = P.headPitch || 0;
  const HF = frameOf([Math.cos(tw + hy) * Math.cos(lean * 0.6 + hp), Math.sin(tw + hy) * Math.cos(lean * 0.6 + hp), -Math.sin(lean * 0.6 + hp)], TF.u);
  const head = inF(neck, HF, 0.1, 0, D.neck * 0.38 + D.head);
  const shR = inF(chest, TF, -0.1, -D.shW, D.shUp), shL = inF(chest, TF, -0.1, D.shW, D.shUp);
  const hipR = inF(pel, PF, 0, -D.hipW, -D.hipDn), hipL = inF(pel, PF, 0, D.hipW, -D.hipDn);
  // legs: ankles where the pose put them, knees bending forward
  const legs = (hip, foot, kneeHint) => {
    if (kneeHint) return { k: kneeHint, a: foot };
    const r = ik2(hip, foot, D.thigh, D.shin, [1, 0, 0.15]); return { k: r.B, a: r.C };
  };
  const LR = legs(hipR, P.fR, P.kneeR), LL = legs(hipL, P.fL, P.kneeL);
  const toe = (a, t) => [a[0] + Math.cos(t || 0) * D.foot, a[1] + Math.sin(t || 0) * D.foot * 0.4, a[2] - D.ankle * 0.55];
  return { pel, TF, PF, HF, chest, neck, head, shR, shL, hipR, hipL, knR: LR.k, anR: LR.a, knL: LL.k, anL: LL.a, toR: toe(LR.a, P.tR), toL: toe(LL.a, P.tL), D };
}
// where the weapon sits for a way of holding it, and where the hands go
function holdWeapon(K, P, G) {
  const TF = K.TF, D = K.D, ap = P.aimPitch || 0;
  let o, f, u = [0, 0, 1], hR = null, hL = null;
  const shoulderPocket = inF(K.chest, TF, 0.35, -D.shW * 0.55, D.shUp - 0.35);
  if (P.hold === 'aim' || P.hold === 'prone') {
    f = [Math.cos(ap), 0, Math.sin(ap)];
    if (P.prone) f = [1, 0, 0.02];
    // the stock in the shoulder, the barrel along the aim (a kick pushes it back a little and the muzzle up)
    const kick = P.kick ? 0.45 : 0;
    if (P.kick) f = vnorm([f[0], f[1], f[2] + 0.12]);
    if (G.hip) { o = inF(K.pel, K.PF, 0.85 - kick * 0.6, -0.75, 1.05); f = [1, 0, 0.04 + (P.kick ? 0.06 : 0)]; }
    else if (G.shoulder) { o = vadd(inF(K.chest, TF, 0.2, -D.shW * 0.72, D.shUp + 0.45), [-kick, 0, 0]); f = [1, 0, 0.03]; }
    else { o = vadd(vsub(shoulderPocket, vmul(f, G.butt)), [-kick * f[0], 0, -kick * f[2]]); o = vadd(o, [0, 0.35, -0.2]); }
  } else if (P.hold === 'ready') {
    f = vnorm([0.75, 0.18, -0.55]); o = inF(K.chest, TF, 0.95, -0.55, -0.85);
    if (G.hip) { o = inF(K.pel, K.PF, 0.75, -0.7, 1.0); f = vnorm([1, 0.05, -0.25]); }
    if (G.shoulder) { o = inF(K.chest, TF, 0.2, -D.shW * 0.72, D.shUp + 0.45); f = vnorm([1, 0, 0.25]); }
  } else if (P.hold === 'carry' || P.hold === 'port') {
    // across the chest, muzzle up and to the left (shouldered weapons stay on the shoulder, heavy ones at the hip)
    f = vnorm(P.hold === 'port' ? [0.55, 0.55, 0.62] : [0.7, 0.45, 0.32]); o = inF(K.chest, TF, 0.95, -0.6, -0.7);
    if (G.hip) { o = inF(K.pel, K.PF, 0.75, -0.7, 1.05); f = vnorm([1, 0.08, -0.12]); }
    if (G.shoulder) { o = inF(K.chest, TF, 0.15, -D.shW * 0.72, D.shUp + 0.45); f = vnorm([1, 0, 0.2]); }
    f = TF.f[0] ? vnorm([f[0] * TF.f[0] - f[1] * TF.f[1], f[0] * TF.f[1] + f[1] * TF.f[0], f[2]]) : f;
  } else if (P.hold === 'throw0') {
    f = vnorm([-0.2, 0.3, -1]); o = inF(K.pel, K.PF, 0.6, 0.9, 1.0); // the rifle hangs in the left hand
    hR = inF(K.chest, TF, -1.4, -2.2, 2.6);
  } else if (P.hold === 'throw1') {
    f = vnorm([0.2, 0.4, -1]); o = inF(K.pel, K.PF, 0.8, 0.95, 1.0);
    hR = inF(K.chest, TF, 2.6, -0.8, 2.2);
  } else if (P.hold === 'heal') {
    f = vnorm([0.3, 0.9, -0.6]); o = inF(K.pel, K.PF, -0.6, 1.4, 0.4);    // (the rifle set down beside him)
    hR = inF(K.pel, K.PF, 2.9, -0.4, -1.4); hL = inF(K.pel, K.PF, 2.7, 0.6, -1.6);
  } else { f = [1, 0, 0]; o = inF(K.chest, TF, 1, -0.5, -0.8); }
  const F = frameOf(f, u);
  if (!hR) hR = inF(o, F, G.grip, 0, -0.1);
  if (!hL && !G.one && P.hold !== 'throw0' && P.hold !== 'throw1') hL = inF(o, F, G.fore, 0, -0.12);
  if (!hL) hL = P.hold === 'throw0' || P.hold === 'throw1' ? inF(o, F, 0.1, 0, 0.0) : inF(K.pel, K.PF, 0.5, D.hipW + 0.7, 0.2);
  return { o, F, hR, hL, held: P.hold !== 'heal' && P.hold !== 'drop' };
}
// arms reach for the hands, elbows down and out
function arms(K, H) {
  const D = K.D;
  const R = ik2(K.shR, H.hR, D.upArm, D.foreArm, vadd(vmul(K.TF.l, -0.7), [0, 0, -1])), L = ik2(K.shL, H.hL, D.upArm, D.foreArm, vadd(vmul(K.TF.l, 0.7), [0, 0, -1]));
  return { elR: R.B, haR: R.C, elL: L.B, haL: L.C };
}

// ---- colours and kit per kind (our own designs) ----
const TLOOK = {};
function tlook(k) {
  if (TLOOK[k]) return TLOOK[k];
  const T = UT[k] || {}, rep = T.side === REP;
  const base = {
    body: rep ? 'clone' : 'b1', gun: 'rifle', mark: null, armor: '#e8ecef', suit: '#22262c', h: 1,
    gunC: { gun: mat('#2a2e34', { sp: 0.3, sh: 30 }), gunMid: mat('#5b626b', { sp: 0.45, sh: 30 }), gunLite: mat('#8c949e', { sp: 0.5, sh: 30 }) },
  };
  const L = {
    clone: { gun: 'rifle' }, cloneSgt: { gun: 'rifle', mark: '#3fae4a', rank: 1 }, cloneCmdr: { gun: 'rifle', mark: '#e8962e', rank: 2, kama: true },
    cloneH: { gun: 'rotary', mark: '#3f6fd6', bulk: 1.12, pack: 'ammo' }, cloneAT: { gun: 'tube', mark: '#3f6fd6', pack: 'rockets' }, cloneGren: { gun: 'gren', mark: '#3f6fd6', bando: true },
    cloneMedic: { gun: 'carbine', mark: '#d33a3a', pack: 'med' }, cloneFlame: { gun: 'flame', mark: '#e07a2a', bulk: 1.18, pack: 'tanks', sealed: true },
    cloneJet: { gun: 'rifle', mark: '#3a7ad6', pack: 'jet', antenna: true }, cloneSniper: { gun: 'long', mark: '#6f7f56', cloak: '#5f6b4c' },
    cloneScout: { gun: 'carbine', mark: '#5f6b4f', armor: '#b9b99f', scout: true, cloak: null },
    b1: { body: 'b1', gun: 'e5' }, oom: { body: 'b1', gun: 'e5', mark: '#e0b234', rank: 1 }, b1Gren: { body: 'b1', gun: 'dlauncher', mark: '#a8553a' },
    b1Rocket: { body: 'b1', gun: 'dtube', mark: '#a8553a', pack: 'drockets' }, b1Flame: { body: 'b1', gun: 'dflame', mark: '#c9692a', pack: 'dtank' },
    b1Sniper: { body: 'b1', gun: 'e5long', mark: '#6a6a3a', scope: true }, repair: { body: 'b1', gun: 'tool', mark: '#3f8fd0', pack: 'tools' },
    b2: { body: 'b2', gun: null }, b2Gren: { body: 'b2', gun: null, pack: 'b2gren' }, b2rp: { body: 'b2', gun: null, pack: 'b2rockets', mark: '#a8553a' },
    bx: { body: 'bx', gun: 'e5' }, tactical: { body: 'tac', gun: null, mark: '#ffcf5a' }, dk: { body: 'dk' },
  }[k] || {};
  const lk = Object.assign({}, base, L);
  if (lk.body === 'b1') Object.assign(lk, { armor: '#cbb68c', suit: '#7c6a4c' });
  if (lk.body === 'b2') Object.assign(lk, { armor: '#6c7784', suit: '#3c434c' });
  if (lk.body === 'bx') Object.assign(lk, { armor: '#4b4f58', suit: '#2a2d33' });
  if (lk.body === 'tac') Object.assign(lk, { armor: '#c2a463', suit: '#5a4a2c' });
  lk.mArmor = mat(lk.armor, { sp: lk.body === 'clone' ? 0.38 : 0.3, sh: lk.body === 'clone' ? 24 : 34, rim: 0.32 });
  lk.mSuit = mat(lk.suit, { sp: 0.06, sh: 8, rim: 0.18 });
  lk.mMark = lk.mark ? mat(lk.mark, { sp: 0.3, sh: 24, rim: 0.3 }) : null;
  lk.mGrey = mat(lk.body === 'clone' ? '#5d636b' : '#6a5a40', { sp: 0.25, sh: 20 });
  lk.mVisor = mat('#121822', { sp: 0.95, sh: 70, rim: 0.45 });
  lk.mEye = mat(lk.body === 'bx' ? '#ff8a2a' : lk.body === 'tac' ? '#ffe070' : '#ff5a3a', { em: 0.9, ec: lk.body === 'bx' ? [1, 0.6, 0.2] : lk.body === 'tac' ? [1, 0.9, 0.45] : [1, 0.35, 0.2] });
  return (TLOOK[k] = lk);
}

// ---- the bodies ----
// a clone trooper (our own helmet: a domed shell with a dark wrap-around visor band and a jaw guard)
function buildClone(M, K, A, lk) {
  const D = K.D, AR = lk.mArmor, SU = lk.mSuit, MK = lk.mMark || AR, GR = lk.mGrey, bulk = lk.bulk || 1, TF = K.TF;
  const seg = (a, b, t0, t1) => [vlerp(a, b, t0), vlerp(a, b, t1)];
  // legs: the suit underneath, then boots, shin guards, knee caps and thigh plates
  for (const [hip, kn, an, toe] of [[K.hipR, K.knR, K.anR, K.toR], [K.hipL, K.knL, K.anL, K.toL]]) {
    const fd = vnorm(vsub(toe, an)), FF = frameOf([fd[0], fd[1], 0.0001], [0, 0, 1]);
    m3Limb(M, hip, kn, 0.6, 0.5, SU, 7); m3Limb(M, kn, an, 0.48, 0.4, SU, 7);
    m3Block(M, vadd(vlerp(an, toe, 0.38), [0, 0, -0.1]), FF, D.foot * 0.66, 0.55, 0.44, AR, 0.42, 10);
    m3Block(M, vadd(vlerp(an, toe, 0.42), [0, 0, -0.47]), FF, D.foot * 0.7, 0.57, 0.08, SU, 0.3, 8);
    const [s0, s1] = seg(kn, an, 0.2, 0.86); m3Limb(M, s0, s1, 0.68 * bulk, 0.55, AR, 10);
    const kd = vnorm(vadd(vsub(kn, vlerp(hip, an, 0.5)), [0.3, 0, 0])); m3Ball(M, vadd(kn, vmul(kd, 0.32)), 0.5 * bulk, AR, 9, 6);
    const [t0, t1] = seg(hip, kn, 0.18, 0.8); m3Limb(M, t0, t1, 0.82 * bulk, 0.68 * bulk, AR, 10);
  }
  // pelvis, belt and pouches
  m3Block(M, K.pel, K.PF, 0.85, 1.2 * bulk, 0.75, SU, 0.6, 10);
  const belt = inF(K.pel, K.PF, 0, 0, 0.5);
  m3Block(M, belt, K.PF, 0.98 * bulk, 1.3 * bulk, 0.26, GR, 0.35, 12);
  for (const y of [-0.9, 0.9]) m3Block(M, inF(belt, K.PF, 0.78, y, -0.02), K.PF, 0.24, 0.3, 0.26, GR, 0.4, 6);
  m3Block(M, inF(K.pel, K.PF, 0.8, 0, -0.2), K.PF, 0.18, 0.62, 0.5, AR, 0.4, 8);   // the front plate
  // the suit at the waist, an abdomen plate, the chest plate
  m3Limb(M, inF(K.pel, TF, 0, 0, 0.5), inF(K.pel, TF, 0, 0, D.spine - 0.4), 0.95 * bulk, 1.05 * bulk, SU, 10);
  m3Block(M, inF(K.pel, TF, 0.32, 0, 1.15), TF, 0.72 * bulk, 0.95 * bulk, 0.5, AR, 0.45, 10);
  m3Block(M, inF(K.chest, TF, 0.05, 0, 0.32), TF, 1.0 * bulk, 1.55 * bulk, 1.08 * bulk, AR, 0.4, 14);
  m3Block(M, inF(K.chest, TF, 0.78 * bulk, 0, 1.2), TF, 0.2, 0.95, 0.16, SU, 0.4, 8);   // the collar
  if (lk.mMark && !lk.scout) m3Block(M, inF(K.chest, TF, 0.98 * bulk, -0.62, 0.35), TF, 0.1, 0.3, 0.72, MK, 0.4, 6);   // the class stripe
  // back: pack or kit
  buildPack(M, K, lk);
  // shoulders and arms: shoulder bells, upper-arm plates, the suit at the elbow, forearm guards, gloves
  for (const [sh, el, ha, s] of [[K.shR, A.elR, A.haR, -1], [K.shL, A.elL, A.haL, 1]]) {
    m3Limb(M, sh, el, 0.48, 0.42, SU, 7); m3Limb(M, el, ha, 0.42, 0.36, SU, 7);
    const [u0, u1] = seg(sh, el, 0.25, 0.85); m3Limb(M, u0, u1, 0.6 * bulk, 0.52 * bulk, AR, 9);
    const [f0, f1] = seg(el, ha, 0.18, 0.78); m3Limb(M, f0, f1, 0.55, 0.48, AR, 9);
    m3Blob(M, vadd(sh, vmul(TF.u, 0.2)), vmul(TF.f, 0.85 * bulk), vmul(TF.l, 0.78 * bulk), vmul(TF.u, 0.66 * bulk), (lk.rank && s < 0) || (lk.mMark && s > 0 && !lk.scout) ? MK : AR, 0.6, 0.6, 11, 7);
    m3Ball(M, ha, 0.42, SU, 7, 5);
  }
  if (lk.rank === 2 || lk.kama) buildKama(M, K, lk);
  if (lk.bando) for (let i = 0; i < 6; i++) { const q = i / 5; m3Ball(M, inF(K.chest, TF, 1.0 * bulk + 0.12, 1.1 - q * 2.2, 0.9 - q * 1.8), 0.24, GR, 6, 4); }
  if (lk.cloak) buildCloak(M, K, lk);
  // neck and helmet
  m3Limb(M, K.neck, inF(K.neck, K.HF, 0, 0, 0.6), 0.5, 0.5, SU, 8);
  buildHelmet(M, K, lk);
}
function buildHelmet(M, K, lk) {
  const HF = K.HF, h = K.head, AR = lk.mArmor, MK = lk.mMark || AR;
  if (lk.scout) {
    // a lighter scout helmet: a rounded cap with a peak and a narrow visor slit
    m3Blob(M, h, vmul(HF.f, 1.15), vmul(HF.l, 1.1), vmul(HF.u, 1.2), AR, 0.8, 0.85, 12, 8);
    m3Blob(M, inF(h, HF, 0.95, 0, 0.45), vmul(HF.f, 0.7), vmul(HF.l, 1.15), vmul(HF.u, 0.14), AR, 0.6, 0.6, 10, 5);
    m3Blob(M, inF(h, HF, 0.72, 0, -0.05), vmul(HF.f, 0.5), vmul(HF.l, 0.95), vmul(HF.u, 0.2), lk.mVisor, 0.5, 0.8, 10, 5);
    m3Blob(M, inF(h, HF, 0.55, 0, -0.75), vmul(HF.f, 0.6), vmul(HF.l, 0.8), vmul(HF.u, 0.38), AR, 0.6, 0.7, 8, 5);
    M.at('head', inF(h, HF, 0, 0, 1.3));
    return;
  }
  const s = (lk.sealed ? 1.08 : 1) * 1.06;
  m3Blob(M, h, vmul(HF.f, 1.18 * s), vmul(HF.l, 1.12 * s), vmul(HF.u, 1.28 * s), AR, 0.72, 0.8, 14, 9);       // shell
  // the visor: a dark band wrapping round the front (a slit on the sealed flametrooper helmet)
  if (lk.sealed) {
    m3Blob(M, inF(h, HF, 0.62, 0, 0.12), vmul(HF.f, 0.68), vmul(HF.l, 0.98), vmul(HF.u, 0.11), lk.mVisor, 0.5, 0.8, 12, 4);
    m3Block(M, inF(h, HF, 1.05, 0, -0.62), HF, 0.42, 0.5, 0.32, lk.mGrey, 0.45, 8);                           // respirator
  } else {
    m3Blob(M, inF(h, HF, 0.52, 0, 0.02), vmul(HF.f, 0.86), vmul(HF.l, 1.1), vmul(HF.u, 0.42), lk.mVisor, 0.45, 0.85, 14, 5);
    m3Blob(M, inF(h, HF, 0.62, 0, 0.5), vmul(HF.f, 0.72), vmul(HF.l, 1.04), vmul(HF.u, 0.12), AR, 0.5, 0.8, 12, 4);   // brow
  }
  m3Blob(M, inF(h, HF, 0.58, 0, -0.68), vmul(HF.f, 0.72), vmul(HF.l, 0.86), vmul(HF.u, 0.42), AR, 0.55, 0.7, 10, 6);   // jaw guard
  for (const y of [-1.02, 1.02]) m3Cyl(M, inF(h, HF, -0.05, y * s, -0.1), inF(h, HF, -0.05, y * 1.15 * s, -0.1), 0.36, 0.34, lk.mGrey, 8);   // ear discs
  if (lk.mMark) m3Blob(M, inF(h, HF, -0.05, 0, 1.15 * s), vmul(HF.f, 1.0), vmul(HF.l, 0.2), vmul(HF.u, 0.16), MK, 0.6, 0.6, 8, 4);    // crest stripe
  if (lk.antenna || lk.rank === 2) m3Cyl(M, inF(h, HF, -0.3, -0.95, 0.4), inF(h, HF, -0.55, -1.0, 2.0), 0.06, 0.04, lk.mGrey, 4);
  M.at('head', inF(h, HF, 0, 0, 1.35));
}
// back kit: a plain pack, an ammo drum, rockets, a med pack, fuel tanks, a jetpack
function buildPack(M, K, lk) {
  const TF = K.TF, c = inF(K.chest, TF, -1.15 * (lk.bulk || 1), 0, -0.1), GR = lk.mGrey, AR = lk.mArmor, MK = lk.mMark || GR;
  const p = lk.pack;
  if (lk.body !== 'clone' && !p) return;
  if (p === 'ammo') { m3Block(M, inF(c, TF, -0.35, 0, -0.1), TF, 0.6, 1.1, 1.25, GR, 0.35, 10); m3Limb(M, inF(c, TF, -0.2, -1.0, -0.5), inF(K.pel, K.PF, 0.6, -0.9, 0.9), 0.16, 0.16, mat('#3a3d42'), 6); return; }
  if (p === 'rockets') { m3Block(M, c, TF, 0.45, 0.95, 1.1, GR, 0.35, 10); for (const y of [-0.45, 0.45]) m3Cyl(M, inF(c, TF, -0.3, y, -0.6), inF(c, TF, -0.3, y, 2.0), 0.3, 0.3, AR, 8); return; }
  if (p === 'med') { m3Block(M, c, TF, 0.5, 1.0, 1.05, AR, 0.4, 10); m3Block(M, inF(c, TF, -0.42, 0, 0.1), TF, 0.12, 1.02, 0.22, MK, 0.4, 6); return; }
  if (p === 'tanks') { for (const y of [-0.6, 0.6]) { m3Cyl(M, inF(c, TF, -0.25, y, -1.2), inF(c, TF, -0.25, y, 1.2), 0.52, 0.52, mat('#a8551f', { sp: 0.4, sh: 30 }), 10); m3Ball(M, inF(c, TF, -0.25, y, 1.2), 0.5, mat('#a8551f', { sp: 0.4, sh: 30 }), 8, 5); m3Cyl(M, inF(c, TF, -0.25, y, 0.2), inF(c, TF, -0.25, y, 0.5), 0.55, 0.55, MK, 10); } m3Limb(M, inF(c, TF, 0, -0.6, -1.2), inF(K.pel, K.PF, 0.7, -0.8, 0.9), 0.14, 0.14, mat('#333'), 6); return; }
  if (p === 'jet') {
    m3Block(M, c, TF, 0.55, 1.05, 1.15, GR, 0.35, 10);
    for (const y of [-0.62, 0.62]) { m3Cyl(M, inF(c, TF, -0.55, y, -0.6), inF(c, TF, -0.55, y, -1.6), 0.32, 0.4, mat('#454a52', { sp: 0.5 }), 8); M.at(y < 0 ? 'jetR' : 'jetL', inF(c, TF, -0.55, y, -1.75)); }
    for (const y of [-1, 1]) m3Hull(M, [inF(c, TF, -0.2, y * 1.0, 0.8), inF(c, TF, -0.2, y * 1.0, -0.4), inF(c, TF, -0.5, y * 2.2, 0.2), inF(c, TF, -0.35, y * 1.0, 0.8), inF(c, TF, -0.35, y * 1.0, -0.4), inF(c, TF, -0.6, y * 2.2, 0.2)], MK);
    return;
  }
  if (p === 'drockets') { m3Block(M, c, TF, 0.4, 0.7, 0.8, lk.mSuit, 0.4, 8); for (const y of [-0.35, 0.35]) m3Cyl(M, inF(c, TF, -0.2, y, -0.2), inF(c, TF, -0.2, y, 1.6), 0.24, 0.24, mat('#7a3a2a'), 6); return; }
  if (p === 'dtank') { m3Cyl(M, inF(c, TF, -0.2, 0, -0.9), inF(c, TF, -0.2, 0, 1.0), 0.55, 0.55, mat('#9a5a2a', { sp: 0.4 }), 10); m3Limb(M, inF(c, TF, 0, -0.4, -0.9), inF(K.pel, K.PF, 0.7, -0.8, 0.9), 0.12, 0.12, mat('#333'), 6); return; }
  if (p === 'tools') { m3Block(M, c, TF, 0.5, 0.8, 0.8, mat('#3f6f9a', { sp: 0.3 }), 0.4, 8); m3Cyl(M, inF(c, TF, -0.2, 0.5, 0.5), inF(c, TF, -0.2, 0.9, 1.7), 0.08, 0.05, lk.mGrey, 4); return; }
  // the standard pack
  m3Block(M, c, TF, 0.45, 0.95, 1.0, lk.body === 'clone' ? mat('#d9dde1', { sp: 0.25 }) : GR, 0.4, 10);
  m3Block(M, inF(c, TF, -0.3, 0, -1.0), TF, 0.3, 0.8, 0.25, GR, 0.4, 8);
}
// cloth: the commander's kama (two panels from the belt to the knees) and the sharpshooter's hooded cloak
function buildKama(M, K, lk) {
  const PF = K.PF, b = inF(K.pel, PF, 0, 0, 0.4), cm = mat(lk.rank === 2 ? '#2a2c31' : '#2a2c31', { sp: 0.05, two: true, rim: 0.2 });
  for (const s of [-1, 1]) {
    const top0 = inF(b, PF, -0.9, s * 1.2, 0), top1 = inF(b, PF, 0.6, s * 1.25, 0);
    const kn = s < 0 ? K.knR : K.knL, sway = vsub(kn, inF(K.pel, PF, 0, s * 0.95, -3.6));
    const bot0 = vadd(inF(b, PF, -1.1, s * 1.35, -3.6), vmul(sway, 0.5)), bot1 = vadd(inF(b, PF, 0.7, s * 1.45, -3.4), vmul(sway, 0.7));
    m3Hull(M, [top0, top1, bot0, bot1, vadd(top0, vmul(PF.l, s * 0.08)), vadd(top1, vmul(PF.l, s * 0.08)), vadd(bot0, vmul(PF.l, s * 0.08)), vadd(bot1, vmul(PF.l, s * 0.08))], cm);
  }
  m3Hull(M, [inF(b, PF, -1.05, -1.2, 0), inF(b, PF, -1.05, 1.2, 0), inF(b, PF, -1.3, -1.3, -3.4), inF(b, PF, -1.3, 1.3, -3.4), inF(b, PF, -1.15, -1.2, 0), inF(b, PF, -1.15, 1.2, 0), inF(b, PF, -1.4, -1.3, -3.4), inF(b, PF, -1.4, 1.3, -3.4)], cm);
}
function buildCloak(M, K, lk) {
  const TF = K.TF, cm = mat(lk.cloak, { sp: 0.04, sh: 6, two: true, rim: 0.22 });
  const top = inF(K.chest, TF, -0.3, 0, 1.3);
  // a hood down on the back of the neck, a drape over the shoulders and back to the knees
  m3Blob(M, inF(K.neck, K.HF, -0.75, 0, 0.35), vmul(TF.f, 0.6), vmul(TF.l, 1.0), vmul(TF.u, 0.5), cm, 0.7, 0.8, 10, 6);
  const q = [inF(top, TF, 0.6, -2.0, -0.2), inF(top, TF, 0.6, 2.0, -0.2), inF(top, TF, -1.4, -2.1, -0.3), inF(top, TF, -1.4, 2.1, -0.3),
    inF(K.pel, K.PF, -1.6, -1.8, -2.6), inF(K.pel, K.PF, -1.6, 1.8, -2.6)];
  m3Hull(M, [...q, ...q.map(p => vadd(p, vmul(TF.u, 0.15)))], cm);
}
// a battle droid of our own design: spindly limbs, a narrow chest, a wedge head with a single optic slit
function buildB1(M, K, A, lk) {
  const D = K.D, AR = lk.mArmor, SU = lk.mSuit, TF = K.TF, MK = lk.mMark || AR;
  for (const [hip, kn, an, toe] of [[K.hipR, K.knR, K.anR, K.toR], [K.hipL, K.knL, K.anL, K.toL]]) {
    const fd = vnorm(vsub(toe, an)), FF = frameOf([fd[0], fd[1], 0.0001], [0, 0, 1]);
    m3Hull(M, [inF(an, FF, -0.4, -0.3, -0.5), inF(an, FF, -0.4, 0.3, -0.5), inF(an, FF, 1.4, -0.22, -0.5), inF(an, FF, 1.4, 0.22, -0.5), inF(an, FF, -0.2, -0.22, 0.05), inF(an, FF, -0.2, 0.22, 0.05), inF(an, FF, 0.9, -0.16, -0.25), inF(an, FF, 0.9, 0.16, -0.25)], AR);
    m3Limb(M, kn, an, 0.3, 0.26, AR, 7); m3Ball(M, kn, 0.34, SU, 6, 4); m3Limb(M, hip, kn, 0.34, 0.3, AR, 7); m3Ball(M, hip, 0.36, SU, 6, 4);
  }
  m3Block(M, K.pel, K.PF, 0.55, 1.05, 0.45, AR, 0.35, 10);
  m3Limb(M, inF(K.pel, TF, 0, 0, 0.3), inF(K.pel, TF, 0, 0, D.spine - 0.9), 0.32, 0.36, SU, 7);   // the spine
  m3Hull(M, [inF(K.chest, TF, 0.75, -1.25, 0.9), inF(K.chest, TF, 0.75, 1.25, 0.9), inF(K.chest, TF, -0.7, -1.25, 0.9), inF(K.chest, TF, -0.7, 1.25, 0.9),
    inF(K.chest, TF, 0.45, -0.7, -1.1), inF(K.chest, TF, 0.45, 0.7, -1.1), inF(K.chest, TF, -0.55, -0.7, -1.1), inF(K.chest, TF, -0.55, 0.7, -1.1)], AR);   // the chest: wide at the shoulders
  if (lk.mMark) m3Block(M, inF(K.chest, TF, 0.78, 0, 0.2), TF, 0.08, 0.6, 0.45, MK, 0.4, 6);
  m3Block(M, inF(K.chest, TF, -0.95, 0, 0.0), TF, 0.4, 0.75, 0.75, SU, 0.35, 8);   // power pack
  buildPack(M, K, lk);
  for (const [sh, el, ha] of [[K.shR, A.elR, A.haR], [K.shL, A.elL, A.haL]]) {
    m3Ball(M, sh, 0.42, SU, 6, 4); m3Limb(M, sh, el, 0.27, 0.24, AR, 7); m3Ball(M, el, 0.3, SU, 6, 4); m3Limb(M, el, ha, 0.24, 0.21, AR, 7);
    m3Ball(M, ha, 0.3, SU, 6, 4);
  }
  // neck forward, then the head: a long wedge with a dark optic slit and two stubs
  const nb = inF(K.chest, TF, 0.3, 0, 1.0), hc = inF(K.head, K.HF, 0.25, 0, -0.35), HF = K.HF;
  m3Limb(M, nb, hc, 0.22, 0.22, SU, 6);
  m3Hull(M, [inF(hc, HF, 1.5, -0.32, -0.25), inF(hc, HF, 1.5, 0.32, -0.25), inF(hc, HF, 1.45, -0.28, 0.32), inF(hc, HF, 1.45, 0.28, 0.32),
    inF(hc, HF, -0.6, -0.62, -0.42), inF(hc, HF, -0.6, 0.62, -0.42), inF(hc, HF, -0.55, -0.55, 0.62), inF(hc, HF, -0.55, 0.55, 0.62)], lk.rank ? MK : AR);
  m3Block(M, inF(hc, HF, 0.55, 0, 0.18), HF, 0.62, 0.48, 0.08, lk.scope ? lk.mEye : lk.mVisor, 0.4, 8);
  for (const y of [-0.35, 0.35]) m3Cyl(M, inF(hc, HF, -0.35, y, 0.55), inF(hc, HF, -0.5, y, 1.0), 0.07, 0.05, SU, 4);
  M.at('head', inF(hc, HF, 0, 0, 1.2));
}
// a super droid of our own: a heavy hunched chest, a small sensor head set low, armoured forearms with guns in them
function buildB2(M, K, A, lk) {
  const D = K.D, AR = lk.mArmor, SU = lk.mSuit, TF = K.TF, LI = mat('#8f9aa7', { sp: 0.45, sh: 34, rim: 0.3 });
  for (const [hip, kn, an, toe] of [[K.hipR, K.knR, K.anR, K.toR], [K.hipL, K.knL, K.anL, K.toL]]) {
    const fd = vnorm(vsub(toe, an)), FF = frameOf([fd[0], fd[1], 0.0001], [0, 0, 1]);
    m3Block(M, vadd(vlerp(an, toe, 0.35), [0, 0, -0.15]), FF, 1.0, 0.6, 0.42, AR, 0.4, 10);
    m3Limb(M, kn, an, 0.62, 0.52, AR, 9); m3Ball(M, kn, 0.55, SU, 7, 5); m3Limb(M, hip, kn, 0.72, 0.62, AR, 9);
  }
  m3Block(M, K.pel, K.PF, 0.8, 1.25, 0.6, SU, 0.4, 10);
  m3Limb(M, inF(K.pel, TF, 0, 0, 0.4), inF(K.pel, TF, 0, 0, D.spine - 0.6), 0.75, 0.9, SU, 9);
  m3Block(M, inF(K.chest, TF, 0.15, 0, 0.2), TF, 1.45, 2.0, 1.6, AR, 0.4, 14);      // the chest
  m3Block(M, inF(K.chest, TF, 1.05, 0, -0.35), TF, 0.4, 1.45, 0.9, LI, 0.35, 10);   // the front plate
  buildPack(M, K, lk);
  if (lk.mMark) m3Block(M, inF(K.chest, TF, 0.3, 0, 1.6), TF, 0.9, 0.35, 0.1, lk.mMark, 0.4, 6);
  for (const [sh, el, ha, s] of [[K.shR, A.elR, A.haR, -1], [K.shL, A.elL, A.haL, 1]]) {
    m3Blob(M, sh, vmul(TF.f, 0.95), vmul(TF.l, 0.85), vmul(TF.u, 0.8), AR, 0.6, 0.6, 10, 6);
    m3Limb(M, sh, el, 0.5, 0.45, SU, 8); m3Ball(M, el, 0.5, SU, 7, 5);
    m3Limb(M, el, ha, 0.68, 0.72, AR, 9);     // the gun arm
    const d = vnorm(vsub(ha, el)); m3Cyl(M, vadd(ha, vmul(d, -0.2)), vadd(ha, vmul(d, 0.75)), 0.18, 0.16, mat('#2c3138', { sp: 0.4 }), 6);
    M.at(s < 0 ? 'muzzle' : 'muzzle2', vadd(ha, vmul(d, 0.9)));
  }
  // the head: small, low between the shoulders
  const hc = inF(K.chest, TF, 1.05, 0, 1.55), HF = K.HF;
  m3Blob(M, hc, vmul(HF.f, 0.62), vmul(HF.l, 0.62), vmul(HF.u, 0.45), AR, 0.6, 0.6, 10, 6);
  m3Block(M, inF(hc, HF, 0.5, 0, 0.05), HF, 0.14, 0.42, 0.1, lk.mEye, 0.4, 6);
  M.at('head', inF(hc, HF, 0, 0, 0.8));
}
// a commando droid of our own: slim, dark, a narrow head with one round eye, a blade on its back
function buildBX(M, K, A, lk) {
  const D = K.D, AR = lk.mArmor, SU = lk.mSuit, TF = K.TF;
  for (const [hip, kn, an, toe] of [[K.hipR, K.knR, K.anR, K.toR], [K.hipL, K.knL, K.anL, K.toL]]) {
    const fd = vnorm(vsub(toe, an)), FF = frameOf([fd[0], fd[1], 0.0001], [0, 0, 1]);
    m3Block(M, vadd(vlerp(an, toe, 0.4), [0, 0, -0.15]), FF, 0.85, 0.3, 0.3, AR, 0.4, 8);
    m3Limb(M, kn, an, 0.34, 0.26, AR, 8); m3Ball(M, kn, 0.3, SU, 6, 4); m3Limb(M, hip, kn, 0.42, 0.34, AR, 8);
  }
  m3Block(M, K.pel, K.PF, 0.6, 0.95, 0.5, SU, 0.4, 10);
  m3Limb(M, inF(K.pel, TF, 0, 0, 0.3), inF(K.pel, TF, 0, 0, D.spine - 0.7), 0.42, 0.55, SU, 8);
  m3Block(M, K.chest, TF, 0.8, 1.3, 1.2, AR, 0.4, 12);
  m3Cyl(M, inF(K.chest, TF, -0.9, -0.4, -1.2), inF(K.chest, TF, -0.9, 0.5, 1.6), 0.12, 0.08, mat('#9fb3c0', { sp: 0.7, sh: 40 }), 5);
  for (const [sh, el, ha] of [[K.shR, A.elR, A.haR], [K.shL, A.elL, A.haL]]) {
    m3Ball(M, sh, 0.5, AR, 7, 5); m3Limb(M, sh, el, 0.33, 0.29, AR, 7); m3Ball(M, el, 0.3, SU, 6, 4); m3Limb(M, el, ha, 0.3, 0.26, AR, 7); m3Ball(M, ha, 0.3, SU, 6, 4);
  }
  const HF = K.HF, h = K.head;
  m3Limb(M, K.neck, inF(K.neck, HF, 0, 0, 0.7), 0.3, 0.3, SU, 6);
  m3Blob(M, inF(h, HF, 0, 0, 0.2), vmul(HF.f, 0.85), vmul(HF.l, 0.62), vmul(HF.u, 1.25), AR, 0.65, 0.7, 10, 7);
  m3Ball(M, inF(h, HF, 0.78, 0, 0.35), 0.32, lk.mEye, 8, 5);
  M.at('head', inF(h, HF, 0, 0, 1.5));
}
// a tactical droid of our own: tall and narrow, a flat disc of a head with two lit eyes
function buildTac(M, K, A, lk) {
  const D = K.D, AR = lk.mArmor, SU = lk.mSuit, TF = K.TF;
  for (const [hip, kn, an, toe] of [[K.hipR, K.knR, K.anR, K.toR], [K.hipL, K.knL, K.anL, K.toL]]) {
    const fd = vnorm(vsub(toe, an)), FF = frameOf([fd[0], fd[1], 0.0001], [0, 0, 1]);
    m3Block(M, vadd(vlerp(an, toe, 0.4), [0, 0, -0.15]), FF, 0.9, 0.32, 0.28, AR, 0.45, 8);
    m3Limb(M, kn, an, 0.3, 0.24, AR, 8); m3Ball(M, kn, 0.3, SU, 6, 4); m3Limb(M, hip, kn, 0.36, 0.3, AR, 8);
  }
  m3Block(M, K.pel, K.PF, 0.55, 0.9, 0.5, SU, 0.4, 10);
  m3Limb(M, inF(K.pel, TF, 0, 0, 0.3), inF(K.pel, TF, 0, 0, D.spine - 0.4), 0.36, 0.5, SU, 8);
  m3Blob(M, K.chest, vmul(TF.f, 0.75), vmul(TF.l, 1.2), vmul(TF.u, 1.4), AR, 0.6, 0.7, 12, 8);
  for (const [sh, el, ha] of [[K.shR, A.elR, A.haR], [K.shL, A.elL, A.haL]]) {
    m3Ball(M, sh, 0.4, AR, 7, 5); m3Limb(M, sh, el, 0.26, 0.24, AR, 7); m3Limb(M, el, ha, 0.24, 0.2, AR, 7); m3Ball(M, ha, 0.26, SU, 6, 4);
  }
  const HF = K.HF, h = vadd(K.head, [0, 0, 0.2]);
  m3Limb(M, K.neck, inF(h, HF, 0, 0, -0.4), 0.22, 0.22, SU, 6);
  m3Blob(M, h, vmul(HF.f, 1.35), vmul(HF.l, 1.05), vmul(HF.u, 0.42), AR, 0.4, 0.9, 14, 6);
  m3Blob(M, inF(h, HF, 0, 0, 0.42), vmul(HF.f, 0.6), vmul(HF.l, 0.45), vmul(HF.u, 0.35), lk.mMark || AR, 0.7, 0.8, 8, 5);
  for (const y of [-0.42, 0.42]) m3Ball(M, inF(h, HF, 1.05, y, 0.0), 0.2, lk.mEye, 6, 4);
  M.at('head', inF(h, HF, 0, 0, 1.0));
}

// ---- the droideka (our own rolling destroyer): a segmented ball when it rolls, a tripod with twin guns standing ----
function buildDroideka(M, key) {
  const BR = mat('#8a6c4c', { sp: 0.45, sh: 34, rim: 0.3 }), DK = mat('#4a3a2a', { sp: 0.3, sh: 20 }), LI = mat('#b8986a', { sp: 0.5, sh: 40 });
  if (key.startsWith('roll')) {
    const ph = +(key.slice(4) || 0) / 4 * Math.PI / 2, c = [0, 0, 3.2];
    m3Ball(M, c, 3.0, BR, 16, 10);
    // the seams: bands round the ball, turned as it rolls
    for (let k = 0; k < 3; k++) { const a = ph + k * Math.PI / 3, ax = [Math.cos(a), 0, Math.sin(a)]; const F = frameOf([0, 1, 0], ax); m3Blob(M, c, vmul(F.f, 3.14), vmul(F.l, 3.14), vmul(F.u, 0.3), DK, 1, 1, 16, 3); }
    for (const y of [-1, 1]) m3Cyl(M, vadd(c, [0, y * 2.7, 0]), vadd(c, [0, y * 3.12, 0]), 1.25, 1.05, DK, 12);   // the hubs it rolls on
    m3Ball(M, vadd(c, [3.0 * Math.cos(ph + 0.4), 0, 3.0 * Math.sin(ph + 0.4)]), 0.6, LI, 8, 5);
    M.at('head', [0, 0, 6.6]);
    return;
  }
  const open = key === 'unfold0' ? 0.35 : key === 'unfold1' ? 0.7 : 1, fire = key === 'fire';
  const body = [0, 0, 3.6 + 1.6 * open], F = frameOf([1, 0, 0], [0, 0, 1]);
  // legs: two forward, one behind
  for (const [hx, hy, fx, fy] of [[0.6, -1.0, 2.6, -2.4], [0.6, 1.0, 2.6, 2.4], [-1.2, 0, -3.6, 0]]) {
    const hip = vadd(body, [hx, hy, -0.6]), foot = [fx * open, fy * open, 0.3], knee = vadd(vlerp(hip, foot, 0.5), [0, 0, 1.6 * open + 0.4]);
    m3Limb(M, hip, knee, 0.42, 0.36, BR, 8); m3Limb(M, knee, foot, 0.36, 0.22, BR, 8); m3Ball(M, knee, 0.45, DK, 6, 4); m3Ball(M, foot, 0.4, DK, 6, 4);
  }
  m3Blob(M, body, [1.9, 0, 0], [0, 1.6, 0], [0, 0, 1.5], BR, 0.8, 0.9, 14, 8);           // the body
  m3Blob(M, vadd(body, [-0.4, 0, 1.35]), [0.8, 0, 0], [0, 0.8, 0], [0, 0, 0.5], LI, 0.8, 0.8, 10, 6);   // shield generator
  const head = vadd(body, [2.1, 0, 0.6 * open]);
  m3Blob(M, head, [1.2, 0, 0], [0, 1.0, 0], [0, 0, 0.9], BR, 0.7, 0.8, 12, 7);
  for (const y of [-0.45, 0.45]) m3Ball(M, vadd(head, [1.0, y, 0.2]), 0.18, mat('#ff4a2a', { em: 0.9 }), 6, 4);
  // the gun arms, forward and low
  for (const s of [-1, 1]) {
    const sh = vadd(body, [1.0, s * 1.5, -0.3]), gun = vadd(body, [1.0 + 2.6 * open - (fire ? 0.4 : 0), s * 1.8, -0.9 + 0.4 * open]);
    m3Limb(M, sh, gun, 0.38, 0.34, BR, 8);
    for (const dz of [-0.18, 0.18]) m3Cyl(M, vadd(gun, [0, 0, dz]), vadd(gun, [1.4, 0, dz]), 0.12, 0.11, DK, 6);
    M.at(s < 0 ? 'muzzle' : 'muzzle2', vadd(gun, [1.5, 0, 0]));
  }
  M.at('head', vadd(body, [0, 0, 2.2]));
}

// ---- falling: a figure lying where he fell (on his back, or face down twisted) ----
function deadSkeleton(v, D) {
  // laid out along x: head behind (he fell backward), limbs splayed
  const z = 0.75, pel = [0, 0, z];
  const TF = frameOf([0, 0, 1], [-1, 0, 0.0001]), HF = TF;
  const twist = v === 1 ? 0.5 : 0;
  const K = { D, TF, HF, PF: frameOf([0, 0, 1], [-1, 0, 0.0001]), pel, chest: [-D.spine, 0, z + 0.1], neck: [-D.spine - D.neck * 0.62, 0, z + 0.05], head: [-D.spine - D.neck - D.head * 0.6, twist, z + 0.35],
    shR: [-D.spine - 0.8, -D.shW, z], shL: [-D.spine - 0.8, D.shW, z], hipR: [0.2, -D.hipW, z], hipL: [0.2, D.hipW, z],
    knR: [D.thigh, -1.5, z], knL: [D.thigh - 0.3, 1.2 + twist, z + (v === 1 ? 1.2 : 0)], anR: [D.thigh + D.shin, -1.9, z], anL: [D.thigh + D.shin - 1.0, 1.9 + twist, z] };
  K.toR = [K.anR[0] + 0.3, K.anR[1] - 0.2, z + D.foot]; K.toL = [K.anL[0] + 0.3, K.anL[1] + 0.2, z + D.foot];
  const A = { elR: [-D.spine - 0.4, -D.shW - 2.2, z], haR: [-D.spine + 1.4, -D.shW - 3.4, z], elL: [-D.spine - 2.6, D.shW + 1.0, z], haL: [-D.spine - 4.2, D.shW + 1.8, z] };
  return { K, A };
}

// ---- baking: one figure in one pose from one direction ----
function troopModel(kind, pose, hd) {
  const lk = tlook(kind), M = new M3Mesh();
  if (lk.body === 'dk') { buildDroideka(M, pose); return rotMesh(M, hd); }
  const D = Object.assign({}, HB, lk.body === 'b1' ? { thigh: 3.5, shin: 3.4, upArm: 2.6, foreArm: 2.5, spine: 2.4, neck: 1.7, shW: 1.3, hipW: 0.7, stand: 7.25, head: 1.1 } : lk.body === 'b2' ? { thigh: 3.0, shin: 3.0, shW: 2.35, spine: 2.4, stand: 6.4, hipW: 1.05, upArm: 2.3, foreArm: 2.6 } : lk.body === 'tac' ? { thigh: 3.9, shin: 3.8, spine: 2.8, neck: 2.1, shW: 1.4, stand: 8.1, upArm: 2.9, foreArm: 2.7 } : lk.body === 'bx' ? { thigh: 3.5, shin: 3.4, shW: 1.55, stand: 7.25, upArm: 2.6, foreArm: 2.5 } : {});
  let P = poseByKey(pose);
  if (P.pel && D.stand !== HB.stand) P = Object.assign({}, P, { pel: [P.pel[0], P.pel[1], P.pel[2] + (D.stand - HB.stand) * (P.pel[2] / HB.stand)] });
  let K, A, H = null;
  const gunKind = lk.gun;
  if (P.dead !== undefined) { const d = deadSkeleton(P.dead, D); K = d.K; A = d.A; }
  else if (P.prone) {
    // flat on his front, propped on the elbows, rifle forward
    const z = 0.95;
    K = { D, TF: frameOf([1, 0, 0.25], [0, 0, 1]), PF: frameOf([1, 0, 0], [0, 0, 1]), pel: [-1.5, 0, z], chest: [0.8, 0, z + 0.55] };
    K.HF = frameOf([1, 0, 0.1], [0, 0, 1]); K.neck = [2.1, 0, z + 0.8]; K.head = [3.0, 0, z + 1.25];
    K.shR = [1.6, -D.shW * 0.9, z + 0.8]; K.shL = [1.6, D.shW * 0.9, z + 0.8]; K.hipR = [-1.6, -0.8, z]; K.hipL = [-1.6, 0.8, z];
    K.knR = [-4.7, -1.3, 0.5]; K.knL = [-4.6, 1.1, 0.5]; K.anR = [-7.6, -1.7, 0.6]; K.anL = [-7.4, 1.6, 0.6]; K.toR = [-7.8, -1.9, 0.1]; K.toL = [-7.6, 1.8, 0.1];
    if (gunKind) {
      const o = [2.6, -0.5, z + 0.75], F = frameOf([1, 0, 0.02], [0, 0, 1]);
      H = { o, F, hR: inF(o, F, 0, 0, -0.1), hL: inF(o, F, gunG(gunKind).fore, 0, -0.12), held: true };
      A = arms(K, H);
    } else A = { elR: [2.0, -2.4, 0.4], haR: [3.6, -1.8, 0.6], elL: [2.0, 2.4, 0.4], haL: [3.6, 1.8, 0.6] };
  } else {
    K = skeleton(P, D);
    if (gunKind) { H = holdWeapon(K, P, gunG(gunKind)); A = arms(K, H); }
    else {
      // no gun to hold (super droids, tactical droids): arms forward to fire, or by the sides
      const up = P.hold === 'aim' || P.hold === 'prone';
      const hR = up ? inF(K.chest, K.TF, 3.2 - (P.kick ? 0.5 : 0), -D.shW * 0.75, D.shUp - 0.4) : inF(K.chest, K.TF, 0.9, -D.shW - 0.3, -2.4);
      const hL = up ? inF(K.chest, K.TF, 3.0 - (P.kick ? 0.5 : 0), D.shW * 0.75, D.shUp - 0.4) : inF(K.chest, K.TF, 0.6, D.shW + 0.3, -2.4);
      const R = ik2(K.shR, hR, D.upArm, D.foreArm, [0, -0.5, -1]), L = ik2(K.shL, hL, D.upArm, D.foreArm, [0, 0.5, -1]);
      A = { elR: R.B, haR: R.C, elL: L.B, haL: L.C };
    }
  }
  const body = lk.body;
  if (body === 'clone') buildClone(M, K, A, lk); else if (body === 'b1') buildB1(M, K, A, lk); else if (body === 'b2') buildB2(M, K, A, lk); else if (body === 'bx') buildBX(M, K, A, lk); else if (body === 'tac') buildTac(M, K, A, lk);
  if (H && H.held && gunKind) buildGun(M, gunKind, H.o, H.F, lk.gunC);
  else if (H && gunKind && P.hold === 'heal') buildGun(M, gunKind, H.o, H.F, lk.gunC);
  if (P.dead !== undefined && gunKind) { const o = vadd(A.haR, [0.6, -1.0, -0.4]); buildGun(M, gunKind, [o[0], o[1], 0.35], frameOf([0.6, -0.8, 0], [0, 0, 1]), lk.gunC); }
  if (P.hold === 'throw0' || P.hold === 'throw1') m3Ball(M, A.haR, 0.42, mat('#8a929c', { sp: 0.6, sh: 40 }), 7, 5);
  if (P.hold === 'heal') m3Block(M, A.haL, K.TF, 0.35, 0.25, 0.2, mat('#e8eef2', { sp: 0.3 }), 0.4, 6);
  M.at('handR', A.haR); M.at('handL', A.haL);
  M.grime = lk.body === 'clone' ? 0.85 : 0.6;
  return rotMesh(M, hd);
}
// turn a model to face heading index hd (of 16)
function rotMesh(M, hd) {
  const a = hd / 16 * TAU, c = Math.cos(a), s = Math.sin(a), V = M.v;
  for (let i = 0; i < V.length; i += 6) {
    const x = V[i], y = V[i + 1]; V[i] = x * c - y * s; V[i + 1] = x * s + y * c;
    const nx = V[i + 3], ny = V[i + 4]; V[i + 3] = nx * c - ny * s; V[i + 4] = nx * s + ny * c;
  }
  for (const k in M.anch) M.anch[k] = rotZ(M.anch[k], a);
  return M;
}
// the sprite for a kind, pose and direction, at a detail tier (0: up to ~3.5 screen px per unit; 1: closer)
const TIER_R = [3, 6];
M3JOB.troop = (j) => troopModel(j.kind, j.pose, j.hd);
function troopJob(kind, pose, hd, tier) { return { type: 'troop', kind, pose, hd, R: TIER_R[tier], SS: tier ? 1 : 2, detail: tier ? 0.85 : 0.6 }; }
function troopSprite(kind, pose, hd, tier, urgent) {
  const key = 'T|' + kind + '|' + pose + '|' + hd + '|' + tier;
  return m3Want(key, troopJob(kind, pose, hd, tier), urgent);
}

// ---- what a soldier is doing right now, as a pose (and which way he faces for it) ----
function troopPose(tac, u, kind, x, y) {
  const t = tac.t, lk = tlook(kind);
  let moved = 0; if (u.gx !== undefined) moved = Math.hypot(x - u.gx, y - u.gy); u.gx = x; u.gy = y;
  if (lk.body === 'dk') {
    if (u.dep !== u._dep) { u._dep = u.dep; u._depW = performance.now(); }
    if (u.dep) { const age = performance.now() - (u._depW || 0); if (age < 170) return { pose: 'unfold0' }; if (age < 340) return { pose: 'unfold1' }; return { pose: t - (u.firedT || -9) < 0.12 ? 'fire' : 'stand' }; }
    u.gph = (u.gph || 0) + moved / 1.1;
    return { pose: 'roll' + (Math.floor(u.gph * 4) % 4 + 4) % 4 };
  }
  if (u.jump) return { pose: 'jump' };
  const fo = u.g && u.g.ftOrd ? u.g.ftOrd[u.ft] : null;
  if (u.mv) {
    const run = !!(u.brk || (fo && (fo.type === 'assault' || fo.type === 'retreat')) || u.pc && u.sprint);
    u.gph = (u.gph || 0) + moved / (run ? 0.66 : 0.375);
    return { pose: (run ? 'run' : 'walk') + m3Step(((Math.floor(u.gph * 8) % 8) + 8) % 8) };
  }
  if (t - (u.hitT || -9) < 0.16 && lk.body !== 'b2') return { pose: 'hit' };
  if (lk.body === 'clone' && u.side === REP && u.sup > SUP.pinned) return { pose: 'prone' };
  if (t - (u.throwT || -9) < 0.55) return { pose: t - u.throwT < 0.28 ? 'throw0' : 'throw1', a: u.throwA };
  if ((t - (u.healT || -9) < 0.5 || (u.task && u.task.kind === 'revive' && u.task.e && Math.hypot(u.task.e.x - u.x, u.task.e.y - u.y) < 1.4)) && lk.body !== 'b2') {
    const e = u.task && u.task.e ? u.task.e : u.healAt; return { pose: 'heal', a: e ? Math.atan2(e.y - u.y, e.x - u.x) : undefined };
  }
  const fired = t - (u.firedT || -9) < 0.1, armed = lk.gun || lk.body === 'b2';
  if ((u.cov > 0.3 || u.dug) && (lk.body === 'clone' || lk.body === 'b1' || lk.body === 'bx') && armed) return { pose: fired ? 'kneelF' : 'kneel' };
  if (armed && fired) return { pose: 'fire' };
  if (armed && ((u.tgt && u.tgt.st === ST_ALIVE) || t - (u.firedT || -9) < 2.5)) return { pose: 'aim' };
  return { pose: 'idle' };
}
function m3Peek(key) { const S = M3.cache.get(key); if (S) S.used = M3.frame; return S || null; }
const _shadowSpr = { c: null };
function softShadow() {
  if (_shadowSpr.c) return _shadowSpr.c;
  const c = mkCanvas(64, 32), x = c.getContext('2d'), g = x.createRadialGradient(32, 16, 2, 32, 16, 30);
  g.addColorStop(0, 'rgba(10,6,4,0.75)'); g.addColorStop(0.55, 'rgba(10,6,4,0.4)'); g.addColorStop(1, 'rgba(10,6,4,0)');
  x.save(); x.scale(1, 0.5); x.fillStyle = g; x.fillRect(0, 0, 64, 64); x.restore();
  return (_shadowSpr.c = c);
}
// a figure's sprite, or the nearest one already made while it's being made
function troopSpriteOrNear(kind, pose, hd, tier) {
  const S = troopSprite(kind, pose, hd, tier); if (S) return S;
  const kf = 'T|' + kind + '|';
  return m3Peek(kf + pose + '|' + hd + '|' + (1 - tier)) || m3Peek(kf + 'idle|' + hd + '|' + tier) || m3Peek(kf + 'idle|' + hd + '|' + (1 - tier))
    || (pose.startsWith('walk') || pose.startsWith('run') ? m3Peek(kf + 'walk0|' + hd + '|' + tier) : null);
}
// draw a foot soldier (or droid) with its model; returns the screen y of the top of its head, or null to fall back
function drawTroop(ctx, tac, u, sx, sy, s, x, y, ghost) {
  const T = UT[u.k], kind = (T.look || u.k) + (T.droid && u.side === REP && !T.look ? '' : '');
  const P = troopPose(tac, u, T.look || u.k, x, y);
  const a = P.a !== undefined ? P.a : visHeading(u), hd = ((Math.round(a / TAU * 16) % 16) + 16) % 16;
  const tier = s * (V.dpr || 1) > 3.8 ? 1 : 0;
  const S = troopSpriteOrNear(kind, P.pose, hd, tier);
  if (!S) return null;
  // a soft shadow under him (longer when he's flat)
  const flat = P.pose === 'prone', sh = softShadow(), w = (flat ? 9 : tlook(kind).body === 'b2' ? 7 : 5.5) * s;
  ctx.globalAlpha *= 0.55; ctx.drawImage(sh, sx - w, sy - w * 0.32, w * 2, w * 0.64); ctx.globalAlpha /= 0.55;
  m3Draw(ctx, S, sx, sy, s, false);
  if (u.k === 'dk') dkShield(ctx, u, sx, sy, s);
  // reprogrammed droids fighting for the Republic carry its blue
  if (T.droid && u.side === REP && S.anch.head) { const hp = m3Anchor(S, 'head', sx, sy, s); ctx.fillStyle = 'rgba(60,125,235,0.95)'; ctx.fillRect(hp[0] - 1.6 * s, hp[1] + 1.6 * s, 3.2 * s, 1.1 * s); }
  // the flash at the muzzle when he fires; the jets when a jet trooper flies
  const t = tac.t, ft = t - (u.firedT || -9);
  if (ft >= 0 && ft < 0.07 && !ghost) {
    const name = S.anch.muzzle2 && (u.shots || u.id) % 2 ? 'muzzle2' : 'muzzle', m = m3Anchor(S, name, sx, sy, s);
    if (m) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const r = (WPN[T.w] && (WPN[T.w].at || WPN[T.w].splash) ? 4.5 : 3) * s; ctx.drawImage(glowSprite(u.side === REP ? '#cfe8ff' : '#ffb08a'), m[0] - r, m[1] - r, r * 2, r * 2); ctx.drawImage(glowSprite('#ffffff'), m[0] - r * 0.35, m[1] - r * 0.35, r * 0.7, r * 0.7); ctx.restore(); }
  }
  if (u.jump && !ghost) for (const n of ['jetL', 'jetR']) { const m = m3Anchor(S, n, sx, sy, s); if (!m) continue; ctx.save(); ctx.globalCompositeOperation = 'lighter'; const f = 0.8 + Math.random() * 0.4, r = 2.4 * s * f; ctx.drawImage(glowSprite('#ffb04a'), m[0] - r, m[1] - r * 0.4, r * 2, r * 2.6); ctx.drawImage(glowSprite('#fff2c0'), m[0] - r * 0.4, m[1], r * 0.8, r * 1.2); ctx.restore(); }
  const hp = m3Anchor(S, 'head', sx, sy, s);
  return hp ? hp[1] : sy - 15 * s;
}
// a fallen soldier, lying the way the hit threw him (null if the picture isn't ready yet)
function drawTroopDead(ctx, tac, u, sx, sy, s) {
  const T = UT[u.k], kind = T.look || u.k, lk = tlook(kind);
  const pose = lk.body === 'dk' ? 'unfold0' : 'dead' + (u.id % 2);
  const a = u.hitA !== undefined ? u.hitA + Math.PI : (u.vh || 0), hd = ((Math.round(a / TAU * 16) % 16) + 16) % 16;
  const tier = s * (V.dpr || 1) > 3.8 ? 1 : 0;
  const S = troopSprite(kind, pose, hd, tier) || m3Peek('T|' + kind + '|' + pose + '|' + hd + '|' + (1 - tier));
  if (!S) return false;
  const sh = softShadow(), w = 8 * s; ctx.globalAlpha *= 0.5; ctx.drawImage(sh, sx - w, sy - w * 0.32, w * 2, w * 0.64); ctx.globalAlpha /= 0.5;
  if (lk.body === 'dk') { ctx.globalAlpha *= 0.85; m3Draw(ctx, S, sx, sy + 1.5 * s, s * 0.9, false); ctx.globalAlpha /= 0.85; }
  else m3Draw(ctx, S, sx, sy, s, false);
  return true;
}

// at the start of a battle: ask ahead for the poses every kind of foot soldier on the field will need most
const PREBAKE_POSES = ['idle', 'aim', 'walk0', 'walk4', 'walk2', 'walk6', 'walk1', 'walk5', 'walk3', 'walk7', 'fire', 'kneel', 'dead0', 'dead1'];
function troopTier(s) { return s * (V.dpr || 1) > 3.8 ? 1 : 0; }
function prebakeTroops(tac, tier) {
  const kinds = new Set();
  for (const u of tac.units) { const T = UT[u.k]; if (!T || T.veh || T.struct || T.hero || u.st !== ST_ALIVE) continue; kinds.add(T.look || u.k); }
  const ks = [...kinds];
  for (const pose of PREBAKE_POSES) for (let hd = 0; hd < 16; hd++) for (const k of ks) {
    const p = tlook(k).body === 'dk' ? ({ idle: 'roll0', aim: 'stand', walk0: 'roll1', walk4: 'roll2', walk2: 'roll3', fire: 'fire', dead0: 'unfold0' })[pose] : pose;
    if (!p) continue;
    m3Prebake('T|' + k + '|' + p + '|' + hd + '|' + tier, troopJob(k, p, hd, tier));
  }
}
