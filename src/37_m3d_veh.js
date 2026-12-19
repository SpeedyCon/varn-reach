// ============================================================================
// Vehicle and aircraft models: hulls whose legs step, turrets that turn, wheels that roll, bikes that lean.
// Our own designs. Model units as for the troops: 16 to a tile, z up, facing +x before turning.
// A vehicle is drawn as a hull picture (legs and all, for a step of its walk) with its turret on top,
// baked separately so the gun can follow a target while the hull walks the other way.
// ============================================================================
const VTIER_R = [2.2, 4.4];
const VEH3 = { atte: 1, aat: 1, spider: 1, atrt: 1, tx130: 1, atap: 1, stap: 1, barc: 1, hailfire: 1, og9: 1 };
// which vehicles walk, hover, roll, lean, and carry a turret
const VKIND = {
  atte: { walk: 6, stride: 11, tur: 1, size: 0.82, sc: 0.82 }, atrt: { walk: 2, stride: 9, size: 0.5, rider: 1 }, atap: { walk: 2, stride: 9, deploy: 1, size: 0.75, sc: 0.86 },
  spider: { walk: 4, stride: 8, size: 0.55 }, og9: { walk: 4, stride: 18, tur: 1, size: 1.3, sc: 0.85 },
  aat: { hover: 3.2, tur: 1, size: 0.8, sc: 0.84 }, tx130: { hover: 3.4, tur: 1, size: 0.8, sc: 0.84 },
  stap: { hover: 2.2, lean: 1, size: 0.4, rider: 1 }, barc: { hover: 2.6, lean: 1, size: 0.5, rider: 1 },
  hailfire: { roll: 1, size: 0.7 },
};
function vmats(side) {
  if (side === REP) return {
    hull: mat('#dde0de', { sp: 0.32, sh: 28, rim: 0.3 }), hull2: mat('#c3c9cc', { sp: 0.25, sh: 24 }), panel: mat('#a9b1b7', { sp: 0.25 }),
    dark: mat('#3b4148', { sp: 0.35, sh: 30 }), metal: mat('#7c858e', { sp: 0.55, sh: 44 }), acc: mat('#3b6fc0', { sp: 0.3, sh: 26 }),
    glass: mat('#152434', { sp: 1, sh: 80, rim: 0.55 }), light: mat('#bfe4ff', { em: 0.9, ec: [0.75, 0.9, 1] }), gun: mat('#2d3238', { sp: 0.5, sh: 40 }),
  };
  return {
    hull: mat('#a98a5a', { sp: 0.3, sh: 26, rim: 0.25 }), hull2: mat('#8a6d45', { sp: 0.26, sh: 22 }), panel: mat('#6e5434', { sp: 0.2 }),
    dark: mat('#43362a', { sp: 0.3, sh: 24 }), metal: mat('#6f6252', { sp: 0.5, sh: 40 }), acc: mat('#6a4a2c', { sp: 0.25 }),
    glass: mat('#2a1a12', { sp: 0.9, sh: 60, rim: 0.4 }), light: mat('#ff5a32', { em: 0.92, ec: [1, 0.38, 0.2] }), gun: mat('#2e2620', { sp: 0.45, sh: 36 }),
  };
}
const XF = frameOf([1, 0, 0], [0, 0, 1]);    // the vehicle's own frame (forward +x)
// a foot's place in its stride: forward through the air for the first half of the cycle, back along the ground for the second
function gaitFoot(base, ph, stride, lift) {
  const p = ((ph % 1) + 1) % 1;
  if (p < 0.5) { const t = p / 0.5, e = t * t * (3 - 2 * t); return [base[0] + stride * (e - 0.5), base[1], base[2] + lift * Math.sin(Math.PI * t)]; }
  const t = (p - 0.5) / 0.5; return [base[0] + stride * (0.5 - t), base[1], base[2]];
}
// a jointed leg from hip to foot: thigh, knee, shin, a foot pad; the knee bends toward `pole`
function vLeg(M, hip, foot, l1, l2, pole, r1, r2, mt, jt, pad, armour) {
  const { B, C } = ik2(hip, foot, l1, l2, pole);
  m3Limb(M, hip, B, r1, r1 * 0.85, mt, 8);
  m3Ball(M, B, r1 * 1.2, jt, 8, 5);
  m3Limb(M, B, C, r2, r2 * 0.75, mt, 8);
  if (armour) {
    // an armour plate over the thigh, and a piston alongside the shin
    const d = vnorm(vsub(B, hip)), side = vnorm(vcross(d, [0, 0, 1])), up = vnorm(vcross(side, d));
    const F = { f: d, l: side, u: up };
    m3Block(M, vadd(vlerp(hip, B, 0.5), vmul(up, r1 * 0.55)), F, l1 * 0.36, r1 * 1.25, r1 * 0.7, armour, 0.4, 8);
    const d2 = vnorm(vsub(C, B)), off = vmul(vnorm(vcross(d2, side)), r2 * 1.5);
    m3Cyl(M, vadd(vlerp(B, C, 0.12), off), vadd(vlerp(B, C, 0.62), off), r2 * 0.45, r2 * 0.45, jt, 6);
    m3Cyl(M, vadd(vlerp(B, C, 0.55), off), vadd(vlerp(B, C, 0.85), off), r2 * 0.3, r2 * 0.3, mt, 5);
  }
  if (pad) m3Cyl(M, vadd(C, [0, 0, -0.2]), vadd(C, [0, 0, pad[1]]), pad[0], pad[0] * 0.8, jt, 10, true);
  return { B, C };
}
// a clone or a droid riding (standing on a STAP, astride a bike, in the AT-RT's saddle)
function vRider(M, seat, kind, lean) {
  const F = frameOf([1, 0, lean * 0.15], [Math.sin(lean) * 0.6, -Math.sin(lean) * 0, 1]);
  if (kind === 'b1') {
    // a battle droid standing at the controls: thin legs braced, arms out to the grips
    const A = mat('#d8c595', { sp: 0.3, sh: 26 }), D = mat('#6f5e42', { sp: 0.3 });
    for (const y of [-1, 1]) { m3Limb(M, inF(seat, F, 0, y * 0.9, 0), inF(seat, F, 0.5, y * 0.7, 2.6), 0.32, 0.3, A, 5); m3Limb(M, inF(seat, F, 0.5, y * 0.7, 2.6), inF(seat, F, 0.2, y * 0.6, 4.6), 0.3, 0.28, A, 5); m3Ball(M, inF(seat, F, 0.5, y * 0.7, 2.6), 0.36, D, 5, 4); }
    m3Block(M, inF(seat, F, 0.1, 0, 4.9), F, 0.6, 1.0, 0.45, D, 0.5, 6);                                  // hips
    m3Limb(M, inF(seat, F, 0.1, 0, 5.2), inF(seat, F, 0.3, 0, 6.2), 0.28, 0.28, D, 5);
    m3Block(M, inF(seat, F, 0.4, 0, 6.9), F, 0.75, 1.15, 0.85, A, 0.45, 8);                               // chest
    m3Limb(M, inF(seat, F, 0.5, 0, 7.6), inF(seat, F, 1.1, 0, 9.1), 0.22, 0.2, D, 5);                     // neck
    m3Blob(M, inF(seat, F, 1.8, 0, 9.3), vmul(F.f, 1.25), vmul(F.l, 0.5), vmul(F.u, 0.5), A, 0.7, 0.8, 8, 5);   // the long head
    m3Ball(M, inF(seat, F, 1.1, 0, 9.5), 0.55, A, 6, 4);
    for (const y of [-1, 1]) { m3Limb(M, inF(seat, F, 0.4, y * 1.2, 7.3), inF(seat, F, 2.2, y * 1.5, 6.6), 0.22, 0.2, A, 5); m3Limb(M, inF(seat, F, 2.2, y * 1.5, 6.6), inF(seat, F, 4.4, y * 2.2, 6.7), 0.2, 0.18, A, 5); }
    return;
  }
  const W = mat('#e9ecee', { sp: 0.35, sh: 30, rim: 0.3 }), S = mat('#2e3238', { sp: 0.2 }), V = mat('#121822', { sp: 0.95, sh: 70, rim: 0.45 });
  m3Block(M, inF(seat, F, 0, 0, 0.6), F, 1.1, 1.4, 0.9, S, 0.5, 8);                                // hips
  for (const y of [-1, 1]) { m3Limb(M, inF(seat, F, 0.3, y * 0.9, 0.5), inF(seat, F, 2.2, y * 1.3, 0.2), 0.55, 0.5, W, 7); m3Limb(M, inF(seat, F, 2.2, y * 1.3, 0.2), inF(seat, F, 2.4, y * 1.4, -2.4), 0.5, 0.42, W, 7); }
  m3Block(M, inF(seat, F, 0.2, 0, 2.6), F, 1.0, 1.45, 1.5, W, 0.45, 10);                           // chest
  m3Blob(M, inF(seat, F, 0.4, 0, 4.9), vmul(F.f, 1.15), vmul(F.l, 1.08), vmul(F.u, 1.22), W, 0.72, 0.8, 12, 7);   // helmet
  m3Blob(M, inF(seat, F, 0.85, 0, 4.85), vmul(F.f, 0.82), vmul(F.l, 1.04), vmul(F.u, 0.38), V, 0.45, 0.85, 12, 4);
  for (const y of [-1, 1]) { m3Ball(M, inF(seat, F, 0.1, y * 1.75, 3.4), 0.7, W, 8, 5); m3Limb(M, inF(seat, F, 0.2, y * 1.8, 3.2), inF(seat, F, 2.6, y * 1.4, 2.0), 0.42, 0.36, W, 6); }
}

// ---- the hulls ----
function vehHull(M, kind, key, side) {
  const C = vmats(side), VK = VKIND[kind];
  const walking = key[0] === 'w', ph = walking ? (+key.slice(1)) / 8 : 0, dead = key === 'dead';
  const bob = walking ? 0.6 * Math.sin(ph * 2 * TAU) : 0;
  if (kind === 'atte') {
    const z0 = dead ? 9 : 15.5 + bob, rear = [-8, 0, z0 + 4.5], front = [12, 0, z0 + 3];
    // the rear module: a long armoured box with ribbed sides
    m3Block(M, rear, XF, 12.5, 9.2, 5.6, C.hull, 0.32, 14);
    m3Block(M, vadd(rear, [0, 0, 5.2]), XF, 11.5, 8.2, 0.9, C.hull2, 0.4, 12);
    for (const y of [-1, 1]) {
      m3Block(M, vadd(rear, [0, y * 9.2, -0.6]), XF, 11.2, 0.6, 3.4, C.panel, 0.5, 8);
      for (const x of [-8, -3, 2, 7]) m3Block(M, vadd(rear, [x, y * 9.6, -0.6]), XF, 0.7, 0.4, 3.0, C.hull2, 0.5, 6);
      m3Block(M, vadd(rear, [0, y * 9.0, 3.3]), XF, 10.5, 0.5, 0.55, C.acc, 0.6, 8);          // a blue stripe along the top edge
    }
    m3Block(M, vadd(rear, [-12.4, 0, 0]), XF, 0.8, 6.5, 3.6, C.panel, 0.4, 8);               // the rear hatch
    // the neck and the forward cabin (tapering to a nose with a viewport)
    m3Cyl(M, vadd(rear, [11, 0, -1]), vadd(front, [-6, 0, 0]), 3.6, 3.6, C.dark, 10);
    m3Hull(M, [vadd(front, [-6, -7.6, -4.6]), vadd(front, [-6, 7.6, -4.6]), vadd(front, [-6, -7.6, 4.4]), vadd(front, [-6, 7.6, 4.4]),
      vadd(front, [7.5, -5.2, -3.2]), vadd(front, [7.5, 5.2, -3.2]), vadd(front, [6.2, -4.6, 3.6]), vadd(front, [6.2, 4.6, 3.6])], C.hull);
    m3Block(M, vadd(front, [6.9, 0, 1.3]), frameOf([1, 0, 0.15], [0, 0, 1]), 0.6, 3.6, 0.85, C.glass, 0.5, 10);   // viewport
    m3Block(M, vadd(front, [0, 0, 4.4]), XF, 5, 5, 0.5, C.hull2, 0.5, 8);
    for (const y of [-1, 1]) {
      m3Block(M, vadd(front, [1, y * 7.4, 0]), XF, 5.5, 0.5, 3.2, C.panel, 0.5, 8);
      m3Ball(M, vadd(front, [7.7, y * 3.2, -1.6]), 0.55, C.light, 6, 4);                    // running lights
      m3Cyl(M, vadd(front, [6, y * 2.6, -3.6]), vadd(front, [11.5, y * 2.6, -3.6]), 0.45, 0.4, C.gun, 6);   // chin guns
      M.at(y < 0 ? 'm1' : 'm2', vadd(front, [11.8, y * 2.6, -3.6]));
    }
    // six legs: three a side, stepping in two alternating sets of three
    const legX = [-15, -3, 9];
    for (let i = 0; i < 3; i++) for (const y of [-1, 1]) {
      const set = ((i + (y > 0 ? 1 : 0)) % 2) * 0.5;
      const hip = [legX[i], y * 9.6, z0 + 1.2], base = [legX[i] + 1.2, y * 15.5, 0];
      let foot = walking ? gaitFoot(base, ph + set, VK.stride, 3.4) : base;
      if (dead) foot = [legX[i] + 2, y * 19, 0];
      m3Ball(M, hip, 1.9, C.dark, 8, 5);
      vLeg(M, hip, foot, 11.5, 15, [0, y * 0.7, 1], 1.7, 1.3, C.hull2, C.dark, [3.0, 1.4], C.hull);
      if (i === 1) M.at(y < 0 ? 'fR' : 'fL', foot);
    }
    M.at('tur', vadd(rear, [-1.5, 0, 6.1]));
    M.at('head', vadd(rear, [0, 0, 14]));
    return;
  }
  if (kind === 'aat') {
    const z = (dead ? 0 : VK.hover) + bob;
    // a wedge hull riding on its repulsors, with two clawed pods out front
    m3Hull(M, [[-16, -11.5, z], [-16, 11.5, z], [12, -9.5, z], [12, 9.5, z], [-15, -9, z + 8.2], [-15, 9, z + 8.2], [6, -7.5, z + 8.6], [6, 7.5, z + 8.6], [18, -5, z + 2], [18, 5, z + 2], [16, -4, z + 5], [16, 4, z + 5]], C.hull);
    m3Block(M, [-5, 0, z + 8.6], XF, 9, 6.6, 0.9, C.hull2, 0.4, 10);
    for (const y of [-1, 1]) {
      m3Hull(M, [[6, y * 8.6, z + 0.3], [6, y * 13.5, z + 0.3], [21, y * 9.5, z + 0.6], [21, y * 12.2, z + 0.6], [7, y * 9, z + 5.5], [7, y * 12.8, z + 5], [19.5, y * 10, z + 3.6], [19.5, y * 12, z + 3.4]], C.hull2);
      m3Cyl(M, [21, y * 10.8, z + 2.2], [25, y * 10.8, z + 2.2], 0.7, 0.55, C.gun, 6);
      M.at(y < 0 ? 'm1' : 'm2', [25.3, y * 10.8, z + 2.2]);
      m3Block(M, [-6, y * 11.6, z + 3], XF, 9, 0.5, 2.4, C.panel, 0.4, 8);
      for (const x of [-12, -6, 0]) m3Block(M, [x, y * 12.0, z + 3], XF, 1.6, 0.35, 1.6, C.dark, 0.5, 6);
    }
    m3Block(M, [-16.2, 0, z + 4.2], XF, 0.7, 8, 3.2, C.dark, 0.4, 8);                         // engine grille
    for (const y of [-5, 0, 5]) m3Block(M, [-16.6, y, z + 4.2], XF, 0.4, 1.5, 2.4, C.metal, 0.5, 6);
    m3Block(M, [13, 0, z + 5.6], frameOf([1, 0, 0.5], [0, 0, 1]), 0.5, 3, 0.8, C.glass, 0.5, 8);   // sensor slit
    M.at('tur', [-3, 0, z + 9.4]); M.at('head', [0, 0, z + 18]); M.at('glow', [0, 0, 0]);
    return;
  }
  if (kind === 'tx130') {
    const z = (dead ? 0 : VK.hover) + bob;
    m3Hull(M, [[-15, -7.5, z + 1], [-15, 7.5, z + 1], [14, -5.5, z + 1], [14, 5.5, z + 1], [-14, -6.5, z + 9], [-14, 6.5, z + 9], [6, -5.5, z + 9.5], [6, 5.5, z + 9.5], [19, -3, z + 3.6], [19, 3, z + 3.6]], C.hull);
    m3Blob(M, [7.5, 0, z + 9.4], [4.2, 0, 0], [0, 3.2, 0], [0, 0, 2.2], C.glass, 0.7, 0.8, 12, 7);   // canopy
    for (const y of [-1, 1]) {
      m3Blob(M, [-2, y * 10.5, z + 5.2], [16.5, 0, 0], [0, 3.6, 0], [0, 0, 3.2], C.hull2, 0.55, 0.7, 14, 8);   // pontoon
      m3Block(M, [-2, y * 13.6, z + 6], XF, 12, 0.5, 0.7, C.acc, 0.6, 8);
      m3Cyl(M, [-18.5, y * 10.5, z + 5.2], [-16, y * 10.5, z + 5.2], 2.4, 2.6, C.dark, 10);
      m3Ball(M, [-18.7, y * 10.5, z + 5.2], 1.6, C.light, 8, 5);                               // engine glow
      m3Cyl(M, [12, y * 10.5, z + 4.4], [20, y * 10.5, z + 4.4], 0.55, 0.45, C.gun, 6);
      M.at(y < 0 ? 'm1' : 'm2', [20.3, y * 10.5, z + 4.4]);
      for (const x of [-10, -4]) m3Block(M, [x, y * 7.8, z + 4], XF, 2, 0.4, 2.8, C.panel, 0.5, 6);
    }
    M.at('tur', [-5.5, 0, z + 9.6]); M.at('head', [0, 0, z + 17]); M.at('glow', [0, 0, 0]);
    return;
  }
  if (kind === 'atrt') {
    const z0 = dead ? 3 : 13 + bob;
    const seat = [-0.5, 0, z0 + 1.6];
    // the saddle and the little chassis, a gun out front
    m3Block(M, [0, 0, z0], XF, 3.4, 2.4, 1.6, C.hull, 0.4, 10);
    m3Block(M, [2.8, 0, z0 + 1.4], frameOf([1, 0, 0.4], [0, 0, 1]), 1.6, 1.8, 1.2, C.hull2, 0.4, 8);
    m3Cyl(M, [3.5, 0, z0 - 0.6], [10, 0, z0 - 0.4], 0.5, 0.42, C.gun, 6);
    m3Block(M, [3.6, 0, z0 - 0.6], XF, 1.2, 0.9, 0.9, C.dark, 0.5, 6);
    M.at('m1', [10.3, 0, z0 - 0.4]);
    for (const y of [-1, 1]) m3Cyl(M, [3, y * 1.4, z0 + 2.6], [3.4, y * 1.4, z0 + 4.8], 0.22, 0.22, C.dark, 5);
    if (!dead) vRider(M, seat, 'clone', 0);
    // two long legs, knees behind
    for (const y of [-1, 1]) {
      const hip = [-0.5, y * 2.6, z0 - 0.8], base = [0.5, y * 3.4, 0];
      let foot = walking ? gaitFoot(base, ph + (y > 0 ? 0.5 : 0), VK.stride, 3) : base;
      if (dead) foot = [-6, y * 6, 0];
      m3Ball(M, hip, 1.1, C.dark, 8, 5);
      vLeg(M, hip, foot, 7.4, 7.6, [-1, 0, 0.15], 0.95, 0.75, C.hull2, C.dark, [1.6, 0.8], C.hull);
      M.at(y < 0 ? 'fR' : 'fL', foot);
    }
    M.at('head', [0, 0, z0 + 9]);
    return;
  }
  if (kind === 'atap') {
    const dep = key === 'dep', z0 = dead ? 8 : (dep ? 15 : 16.5) + bob;
    const body = [0, 0, z0 + 5];
    m3Hull(M, [[-10, -7, z0], [-10, 7, z0], [10, -6.5, z0], [10, 6.5, z0], [-9, -6, z0 + 10], [-9, 6, z0 + 10], [8, -5.5, z0 + 10], [8, 5.5, z0 + 10], [13, -4.5, z0 + 3], [13, 4.5, z0 + 3], [12, -4, z0 + 7.5], [12, 4, z0 + 7.5]], C.hull);
    m3Block(M, vadd(body, [-1, 0, 5]), XF, 7, 4.6, 0.7, C.hull2, 0.4, 10);
    m3Block(M, vadd(body, [12.5, 0, 0.5]), frameOf([1, 0, 0.3], [0, 0, 1]), 0.5, 3.2, 0.9, C.glass, 0.5, 8);
    for (const y of [-1, 1]) { m3Block(M, vadd(body, [0, y * 6.6, 0]), XF, 8, 0.5, 3.2, C.panel, 0.5, 8); m3Block(M, vadd(body, [-1, y * 6.2, 4.2]), XF, 7.5, 0.5, 0.5, C.acc, 0.6, 8); }
    // the long main gun along the belly
    m3Cyl(M, vadd(body, [6, 0, -4.2]), vadd(body, [34, 0, -4.2]), 1.25, 1.0, C.gun, 10);
    m3Cyl(M, vadd(body, [30, 0, -4.2]), vadd(body, [34.5, 0, -4.2]), 1.5, 1.5, C.dark, 10);
    M.at('m1', vadd(body, [35, 0, -4.2]));
    // two walking legs, and the third: folded under the tail on the move, braced behind when it fires
    for (const y of [-1, 1]) {
      const hip = [2, y * 7.4, z0 + 2], base = [5, y * 12.5, 0];
      let foot = walking ? gaitFoot(base, ph + (y > 0 ? 0.5 : 0), VK.stride, 3.2) : base;
      if (dead) foot = [6, y * 17, 0];
      m3Ball(M, hip, 1.7, C.dark, 8, 5);
      vLeg(M, hip, foot, 11, 12.5, [0, y * 0.8, 1], 1.5, 1.2, C.hull2, C.dark, [2.6, 1.2], C.hull);
      M.at(y < 0 ? 'fR' : 'fL', foot);
    }
    const rh = [-9.5, 0, z0 + 2.5];
    m3Ball(M, rh, 1.6, C.dark, 8, 5);
    if (dep || dead) vLeg(M, rh, [-23, 0, 0], 12, 13.5, [0, 0, 1], 1.4, 1.1, C.hull2, C.dark, [2.6, 1.2], C.hull);
    else vLeg(M, rh, [-14, 0, z0 - 6], 7, 7, [0, 0, -1], 1.4, 1.1, C.hull2, C.dark, [1.6, 0.8], C.hull);
    M.at('head', [0, 0, z0 + 16]);
    return;
  }
  if (kind === 'stap' || kind === 'barc') {
    const ln = key === 'b-1' ? -1 : key === 'b1' ? 1 : 0, z = (dead ? 0.5 : VK.hover) + bob;
    const F = frameOf([1, 0, 0], [0, -0.32 * ln, 1]);   // banked into the turn
    const P = (x, y, zz) => vadd([0, 0, z], inF([0, 0, 0], F, x, y, zz));
    if (kind === 'stap') {
      // a narrow stalk with handlebars on a little twin-engined base; the droid stands on the footplates
      m3Block(M, P(0, 0, 0.8), F, 3.2, 1.6, 0.7, C.hull, 0.4, 8);
      for (const y of [-1, 1]) { m3Blob(M, P(-0.4, y * 2.5, 0.6), vmul(F.f, 2.8), vmul(F.l, 1.0), vmul(F.u, 1.0), C.hull2, 0.6, 0.7, 10, 6); m3Ball(M, P(-3.1, y * 2.5, 0.6), 0.75, C.light, 6, 4); m3Block(M, P(-1.5, y * 1.6, 1.6), F, 1.6, 0.9, 0.2, C.dark, 0.5, 6); }
      m3Limb(M, P(1.2, 0, 1.3), P(2.2, 0, 8.2), 0.55, 0.45, C.metal, 6);
      m3Block(M, P(2.3, 0, 8.5), F, 0.9, 2.8, 0.5, C.hull, 0.5, 8);
      m3Block(M, P(2.0, 0, 5.2), F, 0.8, 1.0, 1.5, C.hull2, 0.5, 6);
      for (const y of [-1, 1]) { m3Cyl(M, P(2.6, y * 1.8, 8.1), P(7.2, y * 1.8, 8.1), 0.3, 0.26, C.gun, 5); M.at(y < 0 ? 'm1' : 'm2', P(7.5, y * 1.8, 8.1)); }
      if (!dead) vRider(M, P(-2.2, 0, 1.7), 'b1', ln * 0.8);
      M.at('head', P(0, 0, 14));
    } else {
      // a long-nosed speeder bike with a clone astride it
      m3Blob(M, P(5, 0, 2.4), vmul(F.f, 9), vmul(F.l, 1.7), vmul(F.u, 1.3), C.hull, 0.55, 0.7, 14, 7);
      m3Block(M, P(-5.5, 0, 2.6), F, 4, 2.4, 1.8, C.hull2, 0.45, 10);
      for (const y of [-1, 1]) { m3Hull(M, [P(8, y * 1.4, 2.2), P(14, y * 1.1, 2.2), P(9, y * 4.2, 1.8), P(12.5, y * 3.6, 1.8), P(9, y * 1.4, 3.0), P(13, y * 1.1, 2.8)], C.panel); m3Cyl(M, P(10, y * 3.6, 1.9), P(15.5, y * 3.6, 1.9), 0.3, 0.26, C.gun, 5); M.at(y < 0 ? 'm1' : 'm2', P(15.8, y * 3.6, 1.9)); }
      m3Block(M, P(5, 0, 3.6), F, 4.5, 0.8, 0.3, C.acc, 0.6, 6);
      m3Cyl(M, P(-9.6, 0, 2.6), P(-8.6, 0, 2.6), 1.6, 1.8, C.dark, 10); m3Ball(M, P(-9.8, 0, 2.6), 1.1, C.light, 8, 5);
      m3Block(M, P(1.6, 0, 4.6), F, 0.4, 2.2, 0.3, C.dark, 0.5, 6);
      if (!dead) vRider(M, P(-2.6, 0, 4.4), 'clone', ln);
      M.at('head', P(0, 0, 11));
    }
    M.at('glow', [0, 0, 0]);
    return;
  }
  if (kind === 'spider') {
    const z0 = dead ? 4 : 10.5 + bob, c = [0, 0, z0];
    m3Ball(M, c, 5.6, C.hull, 14, 9);
    m3Blob(M, vadd(c, [0, 0, -0.5]), [5.9, 0, 0], [0, 5.9, 0], [0, 0, 1.4], C.panel, 1, 1, 14, 4);            // a seam round the middle
    m3Blob(M, vadd(c, [3.8, 0, 0.6]), [2.6, 0, 0], [0, 3.4, 0], [0, 0, 3.0], C.hull2, 0.6, 0.7, 10, 6);         // the face
    for (const y of [-1, 1]) m3Ball(M, vadd(c, [6.1, y * 1.5, 2.2]), 0.65, C.light, 6, 4);
    m3Cyl(M, vadd(c, [5.8, 0, -0.4]), vadd(c, [17, 0, -0.4]), 0.85, 0.7, C.gun, 8);
    m3Cyl(M, vadd(c, [5.6, 0, -0.4]), vadd(c, [8, 0, -0.4]), 1.5, 1.4, C.dark, 8);
    M.at('m1', vadd(c, [17.3, 0, -0.4]));
    let i = 0;
    for (const [a, b] of [[1, -1], [1, 1], [-1, -1], [-1, 1]]) {
      const set = (i === 0 || i === 3) ? 0 : 0.5; i++;
      const hip = vadd(c, [a * 2.6, b * 3.6, -0.6]), base = [a * 8.5, b * 10, 0];
      let foot = walking ? gaitFoot(base, ph + set, VK.stride, 2.6) : base;
      if (dead) foot = [a * 10, b * 12, 0];
      vLeg(M, hip, foot, 8.4, 10.2, [a * 0.35, b * 0.5, 1], 0.85, 0.65, C.hull2, C.dark, [1.1, 0.6]);
    }
    M.at('head', vadd(c, [0, 0, 8]));
    return;
  }
  if (kind === 'hailfire') {
    const rot = key[0] === 'r' ? -(+key.slice(1)) / 4 * (TAU / 6) : 0, z = dead ? 7.4 : 9.4;
    // two big hoop wheels
    for (const y of [-1, 1]) {
      const yy = y * 7, n = 18;
      for (let k = 0; k < n; k++) { const a0 = k / n * TAU, a1 = (k + 1) / n * TAU; m3Limb(M, [Math.cos(a0) * 9, yy, z + Math.sin(a0) * 9], [Math.cos(a1) * 9, yy, z + Math.sin(a1) * 9], 1.05, 1.05, C.hull2, 6); }
      for (let k = 0; k < 6; k++) { const a = rot + k / 6 * TAU; m3Block(M, [Math.cos(a) * 9, yy + y * 0.9, z + Math.sin(a) * 9], frameOf([-Math.sin(a), 0, Math.cos(a)], [0, y, 0]), 1.1, 0.5, 0.6, C.dark, 0.5, 6); }   // the tread studs turn with it
      m3Limb(M, [0, y * 2.4, z], [0, yy, z], 0.9, 0.8, C.metal, 6);
      m3Cyl(M, [0, yy - y * 0.5, z], [0, yy + y * 0.7, z], 1.6, 1.6, C.dark, 10);
    }
    // the body slung between them: a rocket pod each side on top, and the sensor head out front
    m3Blob(M, [0, 0, z + 0.5], [4.2, 0, 0], [0, 3.4, 0], [0, 0, 3.4], C.hull, 0.7, 0.8, 12, 7);
    for (const y of [-1, 1]) {
      m3Block(M, [-0.5, y * 3.1, z + 4.6], XF, 3.4, 1.4, 1.9, C.hull2, 0.4, 8);
      for (const yy of [-0.5, 0.5]) for (const zz of [-0.7, 0.7]) m3Cyl(M, [2.7, y * 3.1 + yy, z + 4.6 + zz], [3.05, y * 3.1 + yy, z + 4.6 + zz], 0.36, 0.36, C.dark, 5);
      M.at(y < 0 ? 'm1' : 'm2', [3.4, y * 3.1, z + 4.6]);
    }
    m3Limb(M, [3, 0, z + 1], [7.5, 0, z + 0.4], 0.45, 0.4, C.metal, 6);
    m3Blob(M, [8.2, 0, z + 0.3], [1.3, 0, 0], [0, 1.0, 0], [0, 0, 0.9], C.hull2, 0.7, 0.8, 8, 5);
    m3Ball(M, [9.3, 0, z + 0.4], 0.5, C.light, 6, 4);
    M.at('head', [0, 0, z + 12]);
    return;
  }
  if (kind === 'og9') {
    const z0 = dead ? 12 : 31 + bob * 1.5, c = [0, 0, z0];
    m3Ball(M, c, 11.5, C.hull, 18, 12);
    m3Blob(M, vadd(c, [0, 0, -1]), [12, 0, 0], [0, 12, 0], [0, 0, 2.2], C.panel, 1, 1, 18, 4);
    m3Blob(M, vadd(c, [0, 0, -9]), [6.5, 0, 0], [0, 6.5, 0], [0, 0, 3.4], C.dark, 0.8, 0.8, 12, 6);
    for (const y of [-1, 0, 1]) m3Ball(M, vadd(c, [10.2, y * 2.4, 2.5 - Math.abs(y) * 0.4]), 0.9, C.light, 6, 4);
    let i = 0;
    for (const [a, b] of [[1, -1], [1, 1], [-1, -1], [-1, 1]]) {
      const set = (i === 0 || i === 3) ? 0 : 0.5; i++;
      const hip = vadd(c, [a * 6.5, b * 6.5, -2]), base = [a * 25, b * 25, 0];
      let foot = walking ? gaitFoot(base, ph + set, VK.stride, 5) : base;
      if (dead) foot = [a * 29, b * 29, 0];
      m3Ball(M, hip, 2.6, C.dark, 10, 6);
      vLeg(M, hip, foot, 24, 33, [a * 0.3, b * 0.3, 1], 2.6, 2.0, C.hull2, C.dark, [3.2, 1.6], C.hull);
      if (i === 1) M.at('fR', foot); if (i === 2) M.at('fL', foot);
    }
    M.at('tur', vadd(c, [0, 0, 11.2])); M.at('head', vadd(c, [0, 0, 22]));
    return;
  }
}
// ---- turrets (built round their pivot, facing +x) ----
function vehTurret(M, kind, key, side) {
  const C = vmats(side), rc = key === 'r1' ? 1 : 0;
  if (kind === 'atte') {
    m3Cyl(M, [0, 0, -0.4], [0, 0, 1.6], 4.4, 4.0, C.hull2, 14);
    m3Block(M, [0.6, 0, 3.0], XF, 3.8, 2.8, 1.8, C.hull, 0.4, 10);
    m3Cyl(M, [3.6, 0, 3.2], [24 - rc * 4, 0, 3.6], 1.0, 0.85, C.gun, 8);
    m3Cyl(M, [3.4, 0, 3.2], [8 - rc * 2, 0, 3.3], 1.5, 1.4, C.metal, 8);
    m3Cyl(M, [21 - rc * 4, 0, 3.55], [24.6 - rc * 4, 0, 3.65], 1.3, 1.3, C.dark, 8);
    m3Block(M, [-2.6, 0, 3.0], XF, 1.4, 2.2, 1.2, C.dark, 0.4, 8);
    M.at('muzzle', [25.2 - rc * 4, 0, 3.7]);
    return;
  }
  if (kind === 'aat') {
    m3Blob(M, [0, 0, 1.8], [6.8, 0, 0], [0, 6.2, 0], [0, 0, 3.4], C.hull, 0.8, 0.85, 14, 8);
    m3Blob(M, [-1, 0, 4.8], [3, 0, 0], [0, 3, 0], [0, 0, 1], C.hull2, 0.7, 0.8, 10, 5);
    m3Cyl(M, [4.5, 0, 2.3], [25 - rc * 4.5, 0, 2.6], 1.05, 0.9, C.gun, 8);
    m3Cyl(M, [4.4, 0, 2.3], [9 - rc * 2, 0, 2.4], 1.7, 1.5, C.metal, 8);
    m3Cyl(M, [22 - rc * 4.5, 0, 2.55], [25.6 - rc * 4.5, 0, 2.65], 1.4, 1.4, C.dark, 8);
    for (const y of [-1, 1]) m3Cyl(M, [4, y * 4.4, 0.6], [12.5, y * 4.4, 0.6], 0.55, 0.45, C.gun, 6);
    m3Block(M, [5.6, 0, 3.6], frameOf([1, 0, 0.3], [0, 0, 1]), 0.4, 2.4, 0.6, C.glass, 0.5, 6);
    M.at('muzzle', [26.2 - rc * 4.5, 0, 2.7]);
    return;
  }
  if (kind === 'tx130') {
    m3Blob(M, [0, 0, 1.0], [5.2, 0, 0], [0, 4.8, 0], [0, 0, 1.8], C.hull, 0.6, 0.8, 12, 7);
    for (const y of [-1, 1]) { m3Cyl(M, [3, y * 2.2, 1.4], [20 - rc * 3.5, y * 2.2, 1.6], 0.75, 0.65, C.gun, 8); m3Cyl(M, [17.5 - rc * 3.5, y * 2.2, 1.55], [20.4 - rc * 3.5, y * 2.2, 1.6], 1.0, 1.0, C.dark, 8); }
    m3Block(M, [-1, 0, 2.6], XF, 2.6, 2, 0.5, C.acc, 0.6, 8);
    M.at('muzzle', [21 - rc * 3.5, -2.2, 1.6]); M.at('muzzle2', [21 - rc * 3.5, 2.2, 1.6]);
    return;
  }
  if (kind === 'og9') {
    m3Cyl(M, [0, 0, -0.5], [0, 0, 2], 5.5, 4.8, C.hull2, 14);
    m3Blob(M, [1, 0, 4.2], [5, 0, 0], [0, 3.6, 0], [0, 0, 2.6], C.hull, 0.6, 0.8, 12, 7);
    m3Cyl(M, [5, 0, 4.4], [30 - rc * 5, 0, 5.2], 1.6, 1.25, C.gun, 10);
    m3Cyl(M, [26 - rc * 5, 0, 5.05], [31 - rc * 5, 0, 5.2], 2.0, 1.7, C.dark, 10);
    for (const y of [-1, 1]) m3Cyl(M, [2, y * 4, 2.6], [11, y * 4, 2.6], 0.6, 0.5, C.gun, 6);
    M.at('muzzle', [31.8 - rc * 5, 0, 5.3]);
    return;
  }
}
// ---- aircraft (hd: heading; key: bank b-1/b0/b1) ----
function airModel3(M, kind, key, side) {
  const C = vmats(side), ln = key === 'b-1' ? -1 : key === 'b1' ? 1 : 0;
  const F = frameOf([1, 0, 0], [0, -0.42 * ln, 1]), P = (x, y, z) => inF([0, 0, 0], F, x, y, z);
  const hull = (pts, m) => m3Hull(M, pts.map(p => P(p[0], p[1], p[2])), m);
  if (kind === 'laat') {
    // a gunship: a long troop hull with a glazed nose, two wing pairs with pods, gunner bays in the flanks
    m3Blob(M, P(2, 0, 0), vmul(F.f, 22), vmul(F.l, 6.2), vmul(F.u, 5.2), C.hull, 0.55, 0.75, 16, 9);
    m3Blob(M, P(17, 0, 1.2), vmul(F.f, 6.5), vmul(F.l, 4), vmul(F.u, 3.4), C.glass, 0.7, 0.8, 12, 7);
    m3Block(M, P(-6, 0, 4.6), F, 9, 3.6, 1.4, C.hull2, 0.4, 10);
    for (const y of [-1, 1]) {
      hull([[-2, y * 5, 1.5], [8, y * 5, 1.5], [-6, y * 27, 2.4], [-1, y * 27, 2.4], [-2, y * 5, 2.6], [8, y * 5, 2.6], [-6, y * 27, 3.0], [-1, y * 27, 3.0]], C.hull2);
      m3Blob(M, P(-3.5, y * 27.5, 2.6), vmul(F.f, 5.5), vmul(F.l, 1.6), vmul(F.u, 1.6), C.hull, 0.6, 0.7, 10, 6);
      m3Ball(M, P(-9.2, y * 27.5, 2.6), 1.0, C.light, 6, 4);
      hull([[-14, y * 4, 2], [-8, y * 4, 2], [-18, y * 14, 3.2], [-15, y * 14, 3.2], [-14, y * 4, 3], [-8, y * 4, 3], [-18, y * 14, 3.8], [-15, y * 14, 3.8]], C.hull2);
      m3Block(M, P(0, y * 6.1, -0.6), F, 5, 0.4, 2.6, C.dark, 0.4, 8);                            // the open bay door
      m3Cyl(M, P(0, y * 6.5, -0.4), P(4.5, y * 8.6, -1.2), 0.35, 0.3, C.gun, 5);
      M.at(y < 0 ? 'm1' : 'm2', P(4.8, y * 8.8, -1.2));
      m3Block(M, P(6, y * 5.6, 3.4), F, 4, 0.4, 0.6, C.acc, 0.6, 6);
    }
    m3Hull(M, [P(-20, -0.6, 2), P(-14, -0.6, 3), P(-23, -0.6, 10), P(-20, -0.6, 10), P(-20, 0.6, 2), P(-14, 0.6, 3), P(-23, 0.6, 10), P(-20, 0.6, 10)], C.hull2);   // tail fin
    for (const y of [-1, 1]) { m3Cyl(M, P(-21.5, y * 2.4, 0.4), P(-23.6, y * 2.4, 0.4), 1.6, 1.8, C.dark, 8); M.at(y < 0 ? 'jetR' : 'jetL', P(-24, y * 2.4, 0.4)); }
    return;
  }
  if (kind === 'hmp') {
    m3Blob(M, P(0, 0, 0), vmul(F.f, 18), vmul(F.l, 4.2), vmul(F.u, 3.8), C.hull, 0.6, 0.75, 14, 8);
    m3Blob(M, P(14, 0, 1.2), vmul(F.f, 5), vmul(F.l, 3), vmul(F.u, 2.6), C.hull2, 0.7, 0.8, 10, 6);
    for (const y of [-1, 1]) m3Ball(M, P(18.2, y * 1.2, 1.6), 0.6, C.light, 6, 4);
    for (const y of [-1, 1]) {
      hull([[-6, y * 3.5, 0.5], [6, y * 3.5, 0.5], [-4, y * 25, 1], [1, y * 25, 1], [-6, y * 3.5, 1.4], [6, y * 3.5, 1.4], [-4, y * 25, 1.5], [1, y * 25, 1.5]], C.hull2);
      m3Blob(M, P(-1.5, y * 25, 0.5), vmul(F.f, 4.5), vmul(F.l, 1.5), vmul(F.u, 1.5), C.panel, 0.7, 0.8, 8, 5);
      m3Cyl(M, P(2, y * 13, -0.8), P(9, y * 13, -0.8), 0.45, 0.4, C.gun, 5); M.at(y < 0 ? 'm1' : 'm2', P(9.3, y * 13, -0.8));
      m3Blob(M, P(-2, y * 7, -2.6), vmul(F.f, 4), vmul(F.l, 1.4), vmul(F.u, 1.4), C.dark, 0.7, 0.8, 8, 5);   // missile pods
    }
    for (const y of [-1, 1]) { m3Cyl(M, P(-17, y * 1.6, 0.4), P(-19.4, y * 1.6, 0.4), 1.2, 1.4, C.dark, 8); M.at(y < 0 ? 'jetR' : 'jetL', P(-19.8, y * 1.6, 0.4)); }
    return;
  }
  if (kind === 'vulture') {
    // a droid fighter: a narrow head and two long split wings, one pair above the other
    m3Blob(M, P(4, 0, 0), vmul(F.f, 8), vmul(F.l, 2.2), vmul(F.u, 1.6), C.hull, 0.6, 0.8, 10, 6);
    m3Ball(M, P(11.2, 0, 0.4), 0.55, C.light, 6, 4);
    for (const y of [-1, 1]) for (const z of [-1.1, 1.1]) {
      hull([[-1, y * 1.6, z], [5, y * 1.6, z], [-9, y * 19, z * 1.4], [-6, y * 19, z * 1.4], [-1, y * 1.6, z + 0.5], [5, y * 1.6, z + 0.5], [-9, y * 19, z * 1.4 + 0.4], [-6, y * 19, z * 1.4 + 0.4]], z > 0 ? C.hull2 : C.panel);
      m3Cyl(M, P(-2, y * 9, z * 1.2), P(4.5, y * 9, z * 1.2), 0.25, 0.22, C.gun, 5);
    }
    M.at('m1', P(5, -9, 1.3)); M.at('m2', P(5, 9, 1.3));
    m3Cyl(M, P(-4, 0, 0), P(-6.5, 0, 0), 1.2, 1.4, C.dark, 8); M.at('jetR', P(-7, 0, 0));
    return;
  }
  // a Republic fighter: a slim fuselage, swept wings with gun pods, twin engines
  m3Blob(M, P(2, 0, 0), vmul(F.f, 13), vmul(F.l, 2.4), vmul(F.u, 2.0), C.hull, 0.6, 0.75, 12, 7);
  m3Blob(M, P(5, 0, 1.6), vmul(F.f, 3.4), vmul(F.l, 1.5), vmul(F.u, 1.2), C.glass, 0.7, 0.8, 10, 6);
  for (const y of [-1, 1]) {
    hull([[-6, y * 2, -0.2], [2, y * 2, -0.2], [-10, y * 15, -0.2], [-6.5, y * 15, -0.2], [-6, y * 2, 0.5], [2, y * 2, 0.5], [-10, y * 15, 0.3], [-6.5, y * 15, 0.3]], C.hull2);
    m3Cyl(M, P(-9, y * 15, 0.1), P(3, y * 15, 0.1), 0.45, 0.4, C.gun, 5); M.at(y < 0 ? 'm1' : 'm2', P(3.3, y * 15, 0.1));
    m3Block(M, P(-4, y * 9, 0.45), F, 2.5, 1, 0.15, C.acc, 0.6, 6);
    m3Cyl(M, P(-11, y * 2.2, 0), P(-13, y * 2.2, 0), 1.0, 1.15, C.dark, 8); M.at(y < 0 ? 'jetR' : 'jetL', P(-13.4, y * 2.2, 0));
  }
}
// ---- one picture: part is hull / tur / air, key is the step, recoil or bank; hd one of 16 ----
function vehModel3(kind, pose, hd, side) {
  const [part, key] = pose.split(':'), M = new M3Mesh();
  side = side || (UT[kind] ? UT[kind].side : REP);
  if (part === 'tur') vehTurret(M, kind, key, side);
  else if (part === 'air') airModel3(M, kind, key || 'b0', side);
  else vehHull(M, kind, key || 'st', side);
  if (part === 'hull') { M.grime = 0.55; M.grimeH = VKIND[kind] && VKIND[kind].walk ? 9 : 4; }
  const sc = part !== 'air' && VKIND[kind] && VKIND[kind].sc;
  if (sc) { const V = M.v; for (let i = 0; i < V.length; i += 6) { V[i] *= sc; V[i + 1] *= sc; V[i + 2] *= sc; } for (const n in M.anch) M.anch[n] = vmul(M.anch[n], sc); if (M.grimeH) M.grimeH *= sc; }
  return rotMesh(M, hd);
}
M3JOB.veh = (j) => vehModel3(j.kind, j.pose, j.hd, j.side);
function vehTier(s) { return s * (V.dpr || 1) > 2.4 ? 1 : 0; }
function vehJob(kind, pose, hd, tier, side, dead) {
  return { type: 'veh', kind, pose, hd, side, R: VTIER_R[tier], SS: tier ? 1 : 2, detail: tier ? 0.9 : 0.7, opt: dead ? { tint: [0.1, 0.08, 0.07, 0.62] } : undefined };
}
function vehSprite3(kind, pose, hd, tier, side, dead) {
  const key = 'V|' + kind + '|' + pose + '|' + hd + '|' + tier + '|' + side + (dead ? '|x' : '');
  const S = m3Want(key, vehJob(kind, pose, hd, tier, side, dead));
  if (S) return S;
  return m3Peek('V|' + kind + '|' + pose + '|' + hd + '|' + (1 - tier) + '|' + side + (dead ? '|x' : ''));
}

// ---- drawing a vehicle in the battle ----
const idx16 = (a) => ((Math.round(a / TAU * 16) % 16) + 16) % 16;
// a point on the ground given in sprite pixels from the vehicle's feet → tile offsets
const isoPxToTile = (ax, ay) => [(ax / 16 + ay / 8) / 2, (ay / 8 - ax / 16) / 2];
function vehPose(tac, u, x, y) {
  const VK = VKIND[u.k];
  let moved = 0; if (u.gx !== undefined) moved = Math.hypot(x - u.gx, y - u.gy); u.gx = x; u.gy = y;
  if (moved > 2) moved = 0;   // (a jump in place, not a walk)
  if (VK.walk) {
    if (u.mv || moved > 0.0005) { u.gph = (u.gph || 0) + moved * 16 / (VK.stride * (VK.sc || 1) * 2); u.stillT = 0; return 'w' + m3Step(((Math.floor(u.gph * 8) % 8) + 8) % 8); }
    u.stillT = (u.stillT || 0) + 1;
    if (VK.deploy && ((u.tgt && u.tgt.st === ST_ALIVE) || tac.t - (u.firedT || -9) < 3)) return 'dep';
    // (a walker that has just stopped finishes its step before it stands)
    const k = ((Math.floor((u.gph || 0) * 8) % 8) + 8) % 8;
    return u.stillT < 6 && k % 4 ? 'w' + k : 'st';
  }
  if (VK.roll) {
    u.gph = (u.gph || 0) + moved * 16 / 2.36;
    // its two wheels leave ruts in the ground
    u.rutD = (u.rutD || 0) + moved; const map = tac.map;
    if (u.rutD > 0.45 && GFX.on && (map.footN || 0) < 900) { u.rutD = 0; const a = u.vh || 0; for (const s2 of [-1, 1]) { const wx = u.x - Math.sin(a) * 0.36 * s2, wy = u.y + Math.cos(a) * 0.36 * s2; if (wx > 0 && wy > 0 && wx < MW && wy < MH) { map.footN = (map.footN || 0) + 1; map.craters.push({ x: wx, y: wy, r: 0.09, k: 'rut' }); } } }
    return 'r' + ((Math.floor(u.gph) % 4) + 4) % 4;
  }
  if (VK.lean) {
    const a = u.vh || 0, da = u.vhL === undefined ? 0 : angDiff(a, u.vhL); u.vhL = a;
    u.lean = (u.lean || 0) * 0.82 + clamp(-da * 30, -1, 1) * 0.18;
    return u.lean > 0.3 ? 'b1' : u.lean < -0.3 ? 'b-1' : 'b0';
  }
  return 'st';
}
function vehTurretHeading(tac, u, a) {
  const tg = u.tgt && u.tgt.st === ST_ALIVE ? u.tgt : null;
  const want = tg ? Math.atan2(tg.y - u.y, tg.x - u.x) : a;
  if (u.tva === undefined) u.tva = want;
  u.tva += clamp(angDiff(want, u.tva), -0.05, 0.05);
  return u.tva;
}
function drawVeh3(ctx, tac, u, sx, sy, s, x, y, ghost) {
  const VK = VKIND[u.k], tier = vehTier(s), side = u.side;
  const a = visHeading(u), hd = idx16(a), key = vehPose(tac, u, x, y);
  let H = vehSprite3(u.k, 'hull:' + key, hd, tier, side);
  if (!H && key !== 'st') H = vehSprite3(u.k, 'hull:st', hd, tier, side) || m3Peek('V|' + u.k + '|hull:st|' + hd + '|' + (1 - tier) + '|' + side);
  if (!H) return null;
  const now = performance.now(), hov = VK.hover ? Math.sin(now / 320 + u.id) * 0.9 * s : 0;
  // shadow, and the glow of the repulsors under a hover tank
  const sh = softShadow(), w = 26 * VK.size * s;
  ctx.globalAlpha *= 0.62; ctx.drawImage(sh, sx - w, sy - w * 0.3, w * 2, w * 0.6); ctx.globalAlpha /= 0.62;
  if (VK.hover && !ghost) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.35 + 0.1 * Math.sin(now / 90 + u.id); const r = 15 * VK.size * s; ctx.drawImage(glowSprite(side === REP ? '#8fd0ff' : '#ffb070'), sx - r, sy - r * 0.45, r * 2, r * 0.9); ctx.restore(); }
  m3Draw(ctx, H, sx, sy + hov, s, false);
  // the turret, turned to its target, kicking back when the main gun fires
  const t = tac.t, ft = t - (u.firedT || -9);
  let TS = null, tp = null;
  if (VK.tur && H.anch.tur) {
    const ta = vehTurretHeading(tac, u, a), thd = idx16(ta), rec = u.firedMain && ft >= 0 && ft < 0.2 ? 'r1' : 'r0';
    TS = vehSprite3(u.k, 'tur:' + rec, thd, tier, side) || vehSprite3(u.k, 'tur:r0', thd, tier, side);
    tp = m3Anchor(H, 'tur', sx, sy + hov, s);
    if (TS) m3Draw(ctx, TS, tp[0], tp[1], s, false);
  }
  if (!ghost && ft >= 0 && ft < 0.08) {
    const pts = [];
    if (u.firedMain && TS) { const m = m3Anchor(TS, 'muzzle', tp[0], tp[1], s); if (m) pts.push([m, 7]); const m2 = m3Anchor(TS, 'muzzle2', tp[0], tp[1], s); if (m2) pts.push([m2, 6]); }
    else { const m = m3Anchor(H, (u.shots || u.id) % 2 && H.anch.m2 ? 'm2' : 'm1', sx, sy + hov, s); if (m) pts.push([m, 3.5]); }
    if (pts.length) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (const [m, r0] of pts) { const r = r0 * s; ctx.drawImage(glowSprite(side === REP ? '#cfe8ff' : '#ffb08a'), m[0] - r, m[1] - r, r * 2, r * 2); ctx.drawImage(glowSprite('#ffffff'), m[0] - r * 0.3, m[1] - r * 0.3, r * 0.6, r * 0.6); } ctx.restore(); }
  }
  // dust where a walker's feet come down
  if (VK.walk && key[0] === 'w' && !ghost && GFX.on) {
    const k = +key[1];
    if (u.lastStep !== k && (k === 0 || k === 4)) {
      const f = H.anch[k === 4 ? 'fR' : 'fL'];
      if (f) {
        const o = isoPxToTile(f[0], f[1]), wx = u.x + o[0], wy = u.y + o[1], z = groundH(tac.map, clamp(wx, 0, MW - 1), clamp(wy, 0, MH - 1));
        for (let i = 0; i < (VK.size > 0.8 ? 4 : 2); i++) { const an = Math.random() * TAU; partAdd({ k: 'dust', x: wx, y: wy, z: z + 0.05, vx: Math.cos(an) * 0.9, vy: Math.sin(an) * 0.9, vz: 0.25, r: 0.25 + VK.size * 0.2, t: 0, life: 0.9 }); }
        // and the print it leaves (a few hundred of them at most, over the whole battle)
        const map = tac.map; if ((map.footN || 0) < 900 && wx > 0 && wy > 0 && wx < MW && wy < MH) { map.footN = (map.footN || 0) + 1; map.craters.push({ x: wx, y: wy, r: 0.1 + VK.size * 0.07, k: 'foot' }); }
      }
    }
    u.lastStep = k;
  }
  // a hover craft kicks up a little dust when it moves
  if (VK.hover && !ghost && GFX.on && u.mv && Math.random() < 0.08) { const z = groundH(tac.map, u.x, u.y); partAdd({ k: 'dust', x: u.x - Math.cos(a) * 0.6, y: u.y - Math.sin(a) * 0.6, z: z + 0.05, vx: -Math.cos(a) * 0.6, vy: -Math.sin(a) * 0.6, vz: 0.2, r: 0.3, t: 0, life: 0.8 }); }
  const hp = m3Anchor(H, 'head', sx, sy + hov, s);
  return hp ? hp[1] : sy - 30 * s;
}
// a destroyed vehicle: the burnt hull, slumped; the turret blown off and lying beside it; smoke for a while
function drawVehDead3(ctx, tac, u, sx, sy, s) {
  const VK = VKIND[u.k]; if (!VK) return false;
  const tier = vehTier(s), side = u.side, a = u.vh || 0, hd = idx16(a);
  const H = vehSprite3(u.k, 'hull:dead', hd, tier, side, true);
  if (!H) return false;
  const sh = softShadow(), w = 24 * VK.size * s;
  ctx.globalAlpha *= 0.5; ctx.drawImage(sh, sx - w, sy - w * 0.3, w * 2, w * 0.6); ctx.globalAlpha /= 0.5;
  m3Draw(ctx, H, sx, sy, s, false);
  const age = tac.t - (u.deadT || 0);
  if (VK.tur && H.anch.tur) {
    if (u.turFly === undefined) u.turFly = { a: (u.id * 2.3) % TAU, d: 1.2 + (u.id % 3) * 0.3, spin: 3 + (u.id % 5) };
    const F = u.turFly, f = clamp(age / 0.9, 0, 1), base = m3Anchor(H, 'tur', sx, sy, s);
    const dx = Math.cos(F.a) * F.d * f, dy = Math.sin(F.a) * F.d * f;
    const px = base[0] + (dx - dy) * 16 * s, py = base[1] + (dx + dy) * 8 * s - 34 * s * 4 * f * (1 - f) + (f >= 1 ? (H.anch.tur[1] < 0 ? -H.anch.tur[1] * s * 0.85 : 0) : 0);
    const TS = vehSprite3(u.k, 'tur:r0', idx16(a + F.spin * f), tier, side, true);
    if (TS) m3Draw(ctx, TS, px, py, s, false);
  }
  // it burns for a while, then smoulders
  if (GFX.on && age < 40 && Math.random() < (age < 12 ? 0.35 : 0.12)) {
    const z = groundH(tac.map, u.x, u.y) + 0.6 + VK.size * 0.8;
    partAdd({ k: 'smoke', x: u.x + gauss() * 0.3 * VK.size, y: u.y + gauss() * 0.3 * VK.size, z, vz: 1.2 + Math.random(), vx: 0.2 + gauss() * 0.15, vy: -0.12 + gauss() * 0.15, r: 0.4 + VK.size * 0.35, g: 0.6, t: 0, life: 2.5 + Math.random() * 2, sh: 45 });
    if (age < 14 && Math.random() < 0.5) partAdd({ k: 'fire', x: u.x + gauss() * 0.25 * VK.size, y: u.y + gauss() * 0.25 * VK.size, z: z - 0.3, r: 0.3 + VK.size * 0.25, t: 0, life: 0.45 });
  }
  return true;
}
// ---- aircraft ----
function airPose(a) {
  const da = a.hdL === undefined ? 0 : angDiff(a.hd || 0, a.hdL); a.hdL = a.hd || 0;
  a.lean = (a.lean || 0) * 0.85 + clamp(-da * 40, -1, 1) * 0.15;
  return a.lean > 0.3 ? 'b1' : a.lean < -0.3 ? 'b-1' : 'b0';
}
function drawAir3(ctx, tac, a, s, gx, gy, ax, ay) {
  const tier = vehTier(s * 0.8), hd = idx16(a.hd || 0), key = airPose(a), kind = a.kind;
  const k = 'A|' + kind + '|' + key + '|' + hd + '|' + tier + '|' + a.side;
  const job = { type: 'veh', kind, pose: 'air:' + key, hd, side: a.side, R: VTIER_R[tier], SS: tier ? 1 : 2, detail: tier ? 0.9 : 0.7 };
  const S = m3Want(k, job) || m3Peek('A|' + kind + '|b0|' + hd + '|' + tier + '|' + a.side) || m3Peek('A|' + kind + '|b0|' + hd + '|' + (1 - tier) + '|' + a.side);
  if (!S) return false;
  const big = kind === 'laat' || kind === 'hmp', now = performance.now();
  // its shadow on the ground, and the dust its engines raise when it comes down low
  const sh = softShadow(), w = (big ? 30 : 18) * s, alt = a.z || 6;
  ctx.globalAlpha *= clamp(0.55 - alt * 0.04, 0.15, 0.5); ctx.drawImage(sh, gx - w, gy - w * 0.35, w * 2, w * 0.7); ctx.globalAlpha = 1;
  if (GFX.on && alt < 3 && Math.random() < 0.4) { const z = groundH(tac.map, clamp(a.x, 0, MW - 1), clamp(a.y, 0, MH - 1)); for (let i = 0; i < 2; i++) { const an = Math.random() * TAU; partAdd({ k: 'dust', x: a.x, y: a.y, z: z + 0.05, vx: Math.cos(an) * 2.6, vy: Math.sin(an) * 2.6, vz: 0.15, r: 0.45, t: 0, life: 1.1 }); } }
  m3Draw(ctx, S, ax, ay, s, false);
  // engines, and the door gunners firing
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const n of ['jetL', 'jetR']) { const m = m3Anchor(S, n, ax, ay, s); if (!m) continue; const r = (big ? 5 : 3.6) * s * (0.85 + 0.15 * Math.sin(now / 50 + a.x)); ctx.drawImage(glowSprite(a.side === REP ? '#7fc8ff' : '#ffb060'), m[0] - r, m[1] - r, r * 2, r * 2); }
  if (a.state === 'land' && a.fireT > 0.2) for (const n of ['m1', 'm2']) { const m = m3Anchor(S, n, ax, ay, s); if (!m || Math.random() < 0.5) continue; const r = 3 * s; ctx.drawImage(glowSprite('#cfe8ff'), m[0] - r, m[1] - r, r * 2, r * 2); }
  ctx.restore();
  return true;
}
// what a battle will want first: the hulls and turrets of the vehicles in it, standing and walking
function prebakeVehicles(tac, s) {
  const tier = vehTier(s), seen = new Set();
  for (const u of tac.units) { if (!u.T.veh || !VKIND[u.k] || u.st !== ST_ALIVE) continue; seen.add(u.k + '|' + u.side); }
  const keys = [...seen];
  for (let hd = 0; hd < 16; hd++) for (const ks of keys) {
    const [k, side] = ks.split('|'), VK = VKIND[k];
    const poses = ['hull:st'];
    if (VK.walk) for (let i = 0; i < 8; i++) poses.push('hull:w' + i);
    if (VK.lean) poses.push('hull:b0');
    if (VK.roll) poses.push('hull:r0', 'hull:r1', 'hull:r2', 'hull:r3');
    if (VK.tur) poses.push('tur:r0');
    for (const p of poses) m3Prebake('V|' + k + '|' + p + '|' + hd + '|' + tier + '|' + side, vehJob(k, p, hd, tier, side));
  }
}
