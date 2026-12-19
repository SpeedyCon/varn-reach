// ============================================================================
//  SIM DRIVER — one clock for the whole war. When a battle is being watched it
//  advances in 0.1 s tactical ticks, otherwise in 0.5 s strategic ticks.
// ============================================================================
const SIM = { acc: 0, stratAcc: 0, lastSteps: 0 };
function hotBattle() { const b = W.hotBattleId ? W.battles[W.hotBattleId] : null; return b && b.tac ? b : null; }
function simAdvance(dt) {
  if (typeof REPLAY !== 'undefined' && REPLAY.on) return;   // (a replay borrows the battle's view: the war waits)
  SIM.acc += dt;
  let guard = 0, steps = 0;
  for (;;) {
    const hb = hotBattle();
    const base = hb ? TAC_DT : STRAT_DT;
    if (SIM.acc < base - 1e-9) break;
    SIM.acc -= base;
    W.t += base;
    if (hb) { if (typeof frontDamp === 'function' && (W.activeSec || 'varn') !== 'varn') frontDamp(() => tacticalStep(hb.tac, base)); else tacticalStep(hb.tac, base); }
    SIM.stratAcc += base;
    if (SIM.stratAcc >= STRAT_DT - 1e-9) { SIM.stratAcc -= STRAT_DT; if (W.mode !== 'last') strategicStep(STRAT_DT); }   // (in Last Stand the war outside stands still)
    processMessages();
    steps++;
    if (++guard > 240) { SIM.acc = 0; break; }
  }
  SIM.lastSteps = steps;
}
