// ============================================================================
//  CAMPAIGN TIMELINE — the overlay behind the header's Timeline button (key T):
//  phases, objectives, scheduled events, history and two charts of the war.
// ============================================================================
const TL = { open: false, hover: null, table: false, last: 0 };
// chart colours (validated: planets all-pairs CVD-safe on the panel surface; factions adjusted into the lightness band)
const TL_PLANET_COL = { tessaro: '#d28e05', mirrin: '#00a888', kelvarek: '#9887ef' };
const TL_SIDE_COL = { REP: '#4a9cf6', CIS: '#f8654a' };
const ROMAN = ['I', 'II', 'III', 'IV'];

function toggleTimeline(on) {
  TL.open = on === undefined ? !TL.open : on;
  $('timeline').classList.toggle('hidden', !TL.open);
  if (TL.open) { TL.hover = null; renderTimeline(true); }
}
function tlViewer() { return PL.observer ? (PL.omni ? null : PL.persp) : PL.side; }
function objStatus(o, phaseIdx) {
  const C = W.campaign, res = C.results[phaseIdx];
  if (res) return res.met[o.side][PHASES[phaseIdx].obj[o.side].indexOf(o)] ? 'met' : 'missed';
  if (phaseIdx > C.phase) return 'later';
  return objMet(o) ? 'holding' : 'open';
}

function renderTimeline(force) {
  if (!TL.open || !W || !W.campaign) return;
  const now = performance.now();
  if (!force && now - TL.last < 1000) return;
  TL.last = now;
  const C = W.campaign, view = tlViewer(), P = curPhase();
  const d = dayOf(W.t), dl = P ? phaseDeadline(C.phase) : 0;
  const held = P ? P.obj.REP.filter(objMet).length : 0;
  let h = `<div class="tlbox"><button class="x" data-act="close-timeline" title="Close (T)">✕</button>`;
  h += `<div class="tlhead"><div><h2>Varn Reach campaign</h2><div class="small">${esc(fmtDate(W.t))} · ${C.reviewed ? 'campaign review done — the war goes on' : P ? `Phase ${ROMAN[C.phase]}: <b>${esc(P.name)}</b> — the Republic holds ${held}/3 of its objectives. The phase ends when it holds all three (or two for most of a day), when the Separatists hold all of theirs for half a day${PHASES[C.phase].maxDays < 50 ? `, or at the latest on ${esc(fmtDate(dl))}` : ''}.` : ''} One campaign day = ${DAY_LEN / 60} minutes at 1×.</div></div>`;
  h += `<div class="small tlview">${view ? `Intel: <b>${FAC[view].short}</b> — enemy plans appear only once they happen` : 'Observer: both sides\' plans shown'}</div></div>`;
  h += tlStrip(view);
  // phase cards
  h += `<div class="tlphases">`;
  PHASES.forEach((Ph, i) => {
    const state = C.results[i] ? 'done' : i === C.phase ? 'now' : 'later';
    const sp = phaseSpan(i);
    h += `<div class="tlph ${state}"><div class="tlph-h"><b>${ROMAN[i]} · ${esc(Ph.name)}</b><span class="small">${state === 'later' ? 'expected ' : ''}${esc(fmtDay(sp.from).replace(' · ', ' '))} → ${state === 'now' ? 'now' : esc(fmtDay(sp.to).replace(' · ', ' '))}</span></div>`;
    for (const s of view ? [view] : SIDES) {
      if (!view) h += `<div class="tlside"><span class="dot ${s}"></span>${FAC[s].short}</div>`;
      if (view || state !== 'later') h += `<div class="small tlbrief">${esc(Ph.brief[s])}</div>`;
      for (const o of Ph.obj[s]) {
        const st = objStatus(o, i);
        const icon = { met: '✓', missed: '✕', holding: '●', open: '○', later: '·' }[st];
        const word = { met: 'met', missed: 'missed', holding: 'on track', open: 'not yet', later: '' }[st];
        h += `<div class="tlobj ${st}"><span class="ic">${icon}</span><span>${esc(o.text)} <span class="small">${esc(objWhere(o))}</span></span>${word ? `<span class="st">${word}</span>` : ''}</div>`;
      }
    }
    const res = C.results[i];
    if (res) h += `<div class="small tlres">Result — Republic ${res.met.REP.filter(Boolean).length}/3 · Separatists ${res.met.CIS.filter(Boolean).length}/3${res.why ? ` (${esc(res.why)})` : ''}</div>`;
    h += `</div>`;
  });
  h += `</div>`;
  // charts
  h += `<div class="tlcharts">${tlChartById('ctl')}${tlChartById('ap')}</div>`;
  h += `<div class="small tltablelink"><button class="link" data-act="tl-table">${TL.table ? 'Hide' : 'Show'} the numbers as a table</button></div>`;
  if (TL.table) h += tlTable();
  // history + upcoming
  const log = C.log.filter(e => !view || !e.side || e.side === view || e.kind === 'phase').slice(-40).reverse();
  const evs = CAMPAIGN_EVENTS.filter(E => (!view || E.side === view) && eventPossible(E));
  h += `<div class="tlcols"><div><div class="ph">Campaign log</div><div class="tllog">${log.length ? log.map(e => `<div class="ev ${e.kind === 'phase' ? 'major' : ''}"><span class="t">${esc(fmtDate(e.t))}</span>${e.side ? `<span class="dot ${e.side}"></span>` : ''}${esc(e.text)}</div>`).join('') : '<div class="small">Nothing yet.</div>'}`;
  h += `<div class="ph" style="margin-top:8px">Worlds</div>` + Object.values(varnW().planets).map(p => { const hold = varnCtl(p.id, REP) >= 0.5 ? REP : CIS; return `<div class="brow lnk" data-act="tl-goto" data-p="${p.id}"><span class="sw" style="background:${TL_PLANET_COL[p.id]}"></span><b>${esc(p.name)}</b> <span class="small">${Math.round(varnCtl(p.id, REP) * 100)}% Republic · orbit ${varnOrbit(p.id, REP) >= 0.6 ? 'Republic' : varnOrbit(p.id, REP) <= -0.6 ? 'Separatist' : 'contested'} · ${FAC[hold].short}-held — open map</span></div>`; }).join('');
  h += `</div></div><div><div class="ph">What could happen now${view ? ` (${FAC[view].short})` : ''}</div>`;
  h += `<div class="small">Nothing is on a fixed date. These events are possible right now because of how the war stands; each has a daily chance.</div>`;
  h += evs.length ? evs.map(E => `<div class="tlnext"><span class="t">~${Math.round(E.odds * 100)}%/day</span><span class="dot ${E.side}"></span><b>${esc(E.name)}</b><div class="small">${esc(E.desc)}</div></div>`).join('') : '<div class="small">Nothing likely right now.</div>';
  for (const s of view ? [view] : SIDES) { const R = W.sides[s].pol && W.sides[s].pol.reinf; if (R) h += `<div class="tlnext"><span class="t">vote ${esc(fmtDate(R.vote).split(' · ')[1])}</span><span class="dot ${s}"></span><b>Reinforcement vote</b><div class="small">${R.n} battalion${R.n > 1 ? 's' : ''} for ${esc(worldName(R.pid))} — ${Math.round(reinfProjection(s).yes * 100)}% yes projected.</div></div>`; }
  h += `<div class="ph" style="margin-top:8px">Weather forecast</div>`;
  const fcs = []; for (const pid in W.planets) for (const f of forecastFor(pid, DAY_LEN)) fcs.push({ pid, f });
  fcs.sort((a, b) => a.f.start - b.f.start);
  h += fcs.length ? fcs.slice(0, 6).map(({ pid, f }) => `<div class="tlnext"><span class="t">${esc(fmtDate(f.start).replace('Day ', 'D'))}</span><span class="sw" style="background:${TL_PLANET_COL[pid]}"></span><b>${esc(f.kind)}</b> on ${esc(W.planets[pid].name)} <span class="small">${Math.round(f.p * 100)}% likely, ~${Math.round((f.end - f.start) / DAY_LEN * 24)} h</span></div>`).join('') : '<div class="small">Clear skies forecast on every world.</div>';
  if (!C.reviewed) h += `<div class="tlnext"><span class="t">${esc(fmtDay(CAMPAIGN_END))}</span><b>Campaign review</b><div class="small">Objectives met, worlds held and home-front support decide the verdict. The war continues afterwards.</div></div>`;
  else if (C.verdict) h += `<div class="tlverdict"><b>${esc(C.verdict.title)}</b><div class="small">${esc(C.verdict.text)}</div></div>`;
  h += `</div></div></div>`;
  setHTML($('timeline'), h);
}

// ---- the strip: days, phases, events, now ------------------------------------------------
function tlStrip(view) {
  const C = W.campaign, Wd = 1100, Ht = 172, x0 = 44, x1 = Wd - 16, d0 = 1, d1 = 16.25;
  const X = d => x0 + (d - d0) / (d1 - d0) * (x1 - x0), mid = 72;
  let s = `<svg class="tlstrip" viewBox="0 0 ${Wd} ${Ht}" role="img" aria-label="Campaign timeline">`;
  PHASES.forEach((Ph, i) => {
    const sp = phaseSpan(i), a = X(sp.from), b = X(Math.min(d1, sp.to)), on = i === C.phase && !C.results[i];
    s += `<rect x="${a}" y="${mid - 15}" width="${b - a - 2}" height="30" rx="4" fill="${on ? 'rgba(242,193,75,0.16)' : i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.08)'}" stroke="${on ? 'rgba(242,193,75,0.6)' : 'none'}"/>`;
    s += `<text x="${(a + b) / 2}" y="${mid + 5}" class="tlph-t">${ROMAN[i]} · ${esc(Ph.name)}</text>`;
  });
  s += `<rect x="${X(CAMPAIGN_END)}" y="${mid - 15}" width="${X(d1) - X(CAMPAIGN_END)}" height="30" rx="4" fill="rgba(255,255,255,0.03)"/><text x="${(X(CAMPAIGN_END) + X(d1)) / 2}" y="${mid + 5}" class="tlph-t dim">after</text>`;
  s += `<text x="8" y="${mid + 33}" class="tlday" text-anchor="start">Day</text>`;
  for (let d = 1; d <= 16; d++) { const x = X(d); s += `<line x1="${x}" x2="${x}" y1="${mid + 16}" y2="${mid + 21}" class="tltick"/><text x="${x}" y="${mid + 33}" class="tlday">${d}</text>`; }
  // scheduled events: Republic above the bar, Separatists below; labels alternate between two rows so they never collide
  const rows = { REP: [], CIS: [] };
  const marks = [];
  for (const e of C.log) if (e.kind === 'event' && (!view || !e.side || e.side === view || true)) marks.push({ t: e.t, side: e.side || REP, name: e.text.split(' — ')[0].split(':')[0], text: e.text });
  for (const s of SIDES) for (const R of ((W.sides[s].pol && W.sides[s].pol.reinfHist) || [])) marks.push({ t: R.t, side: s, name: `Reinf. ${R.res}`, text: `Reinforcement vote: ${R.n} battalions for ${worldName(R.pid)} ${R.res} (${R.pct}% yes)` });
  for (const E of marks) {
    const fired = true;
    const x = X(dayOf(E.t)), up = E.side === REP, col = TL_SIDE_COL[E.side];
    const w = E.name.length * 5.6 + 8, R = rows[E.side];
    let row = R.findIndex(endX => endX < x - w / 2); if (row < 0) row = R.length; R[row] = x + w / 2;
    const y = up ? mid - 26 : mid + 50, ly = up ? y - 10 - row * 13 : y + 17 + row * 13;
    s += `<line x1="${x}" x2="${x}" y1="${up ? y + 5 : mid + 22}" y2="${up ? mid - 16 : y - 5}" stroke="${col}" stroke-width="1" opacity="0.6"/>`;
    s += `<rect x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" transform="rotate(45 ${x} ${y})" fill="${col}" stroke="${col}" stroke-width="2"><title>${esc(fmtDate(E.t))} — ${esc(E.text)}</title></rect>`;
    s += `<text x="${x}" y="${ly}" class="tlev">${esc(E.name)}</text>`;
  }
  // review and now
  s += `<g><line x1="${X(CAMPAIGN_END)}" x2="${X(CAMPAIGN_END)}" y1="${mid - 18}" y2="${mid + 18}" stroke="#dce5ef" stroke-width="2"/><title>Campaign review — ${esc(fmtDay(CAMPAIGN_END))}</title></g>`;
  const xn = X(clamp(dayOf(W.t), d0, d1));
  s += `<g><line x1="${xn}" x2="${xn}" y1="${mid - 20}" y2="${mid + 20}" stroke="#f2c14b" stroke-width="3"/><path d="M${xn - 6} ${mid - 26} L${xn + 6} ${mid - 26} L${xn} ${mid - 19} Z" fill="#f2c14b"/><title>Now: ${esc(fmtDate(W.t))}</title></g>`;
  return s + `</svg>`;
}

// ---- line charts (2px lines, end labels, hairline grid, crosshair + tooltip on hover) ----
function tlChartById(id) {
  if (id === 'ctl') return tlChart('ctl', 'Republic share of each world', 'Objectives held, weighted by value', Object.keys(varnW().planets).map(pid => ({ key: pid, name: varnW().planets[pid].name, col: TL_PLANET_COL[pid], get: r => r.c[pid] })));
  return tlChart('ap', 'Home-front support', 'Senate approval and Separatist Council confidence', [{ key: 'REP', name: 'Senate approval', col: TL_SIDE_COL.REP, get: r => r.ap.REP / 100 }, { key: 'CIS', name: 'Council confidence', col: TL_SIDE_COL.CIS, get: r => r.ap.CIS / 100 }]);
}
function tlRefreshChart(id) { const el = $('timeline').querySelector(`.tlchart[data-chart="${id}"]`); if (el) el.outerHTML = tlChartById(id); }
function tlChart(id, title, sub, series) {
  const H = W.ctlHistory, Wd = 520, Ht = 200, L = 40, R = 92, T = 12, B = 28;
  const d0 = 1.25, dNow = Math.max(dayOf(W.t), d0 + 0.5), d1 = Math.max(CAMPAIGN_END, dNow);
  const X = d => L + (d - d0) / (d1 - d0) * (Wd - L - R), Y = v => T + (1 - v) * (Ht - T - B);
  let s = `<div class="tlchart" data-chart="${id}"><div class="tlc-h"><b>${esc(title)}</b><span class="small">${esc(sub)}</span></div>`;
  s += `<div class="tllegend">` + series.map(se => `<span><i style="background:${se.col}"></i>${esc(se.name)}</span>`).join('') + `</div>`;
  s += `<svg viewBox="0 0 ${Wd} ${Ht}" class="tlsvg" data-chart="${id}" data-l="${L}" data-r="${R}" data-w="${Wd}" data-d0="${d0}" data-d1="${d1}">`;
  for (const v of [0, 0.25, 0.5, 0.75, 1]) s += `<line x1="${L}" x2="${Wd - R}" y1="${Y(v)}" y2="${Y(v)}" class="${v === 0 ? 'tlbase' : 'tlgrid'}"/><text x="${L - 6}" y="${Y(v) + 4}" class="tlaxis" text-anchor="end">${v * 100}%</text>`;
  for (let d = 2; d <= Math.floor(d1); d += d1 > 20 ? 4 : 2) s += `<text x="${X(d)}" y="${Ht - 8}" class="tlaxis" text-anchor="middle">D${d}</text>`;
  for (let i = 0; i < PHASES.length; i++) { const x = X(Math.min(16.25, phaseSpan(i).to)); s += `<line x1="${x}" x2="${x}" y1="${T}" y2="${Ht - B}" class="tlgrid"/>`; }
  if (id === 'ap') s += `<line x1="${L}" x2="${Wd - R}" y1="${Y(0.25)}" y2="${Y(0.25)}" class="tlwarn"/><text x="${Wd - R - 4}" y="${Y(0.25) - 4}" class="tlaxis" text-anchor="end">below 25%: production halves</text>`;
  const ends = [];
  for (const se of series) {
    if (!H.length) break;
    const pts = H.map(r => [X(dayOf(r.t)), Y(clamp(se.get(r), 0, 1))]);
    s += `<polyline points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" stroke="${se.col}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const last = pts[pts.length - 1];
    s += `<circle cx="${last[0]}" cy="${last[1]}" r="4" fill="${se.col}" stroke="#0e141c" stroke-width="2"/>`;
    ends.push({ y: last[1], x: last[0], name: se.name, v: se.get(H[H.length - 1]) });
  }
  // end labels with leader lines when they would collide
  ends.sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].ly = (ends[i - 1].ly || ends[i - 1].y) + 13;
  for (const e of ends) { const ly = e.ly || e.y; if (e.ly) s += `<line x1="${e.x + 5}" y1="${e.y}" x2="${e.x + 12}" y2="${ly}" class="tlleader"/>`; s += `<text x="${e.x + 14}" y="${ly + 4}" class="tlend">${esc(e.name.split(' ')[0])} ${Math.round(e.v * 100)}%</text>`; }
  // hover crosshair + tooltip
  const hv = TL.hover && TL.hover.chart === id ? TL.hover : null;
  if (hv && H.length) {
    let best = H[0], bd = 1e9; for (const r of H) { const dd = Math.abs(dayOf(r.t) - hv.d); if (dd < bd) { bd = dd; best = r; } }
    const x = X(dayOf(best.t));
    s += `<line x1="${x}" x2="${x}" y1="${T}" y2="${Ht - B}" class="tlcross"/>`;
    for (const se of series) s += `<circle cx="${x}" cy="${Y(clamp(se.get(best), 0, 1))}" r="4" fill="${se.col}" stroke="#0e141c" stroke-width="2"/>`;
    const tx = x > Wd / 2 ? x - 150 : x + 10, rows = series.length;
    s += `<g class="tltip"><rect x="${tx}" y="${T + 4}" width="140" height="${22 + rows * 15}" rx="5"/><text x="${tx + 8}" y="${T + 19}" class="tltip-h">${esc(fmtDate(best.t))}</text>`;
    series.forEach((se, k) => { s += `<rect x="${tx + 8}" y="${T + 27 + k * 15}" width="8" height="8" rx="2" fill="${se.col}"/><text x="${tx + 22}" y="${T + 35 + k * 15}" class="tltip-r">${esc(se.name.split(' ')[0])}: ${Math.round(clamp(se.get(best), 0, 1) * 100)}%</text>`; });
    s += `</g>`;
  }
  s += `<rect x="${L}" y="${T}" width="${Wd - L - R}" height="${Ht - T - B}" fill="transparent" class="tlhit"/></svg></div>`;
  return s;
}
function tlTable() {
  const H = W.ctlHistory, rows = [];
  let lastDay = -1;
  for (const r of H) { const d = Math.floor(dayOf(r.t) * 2) / 2; if (d !== lastDay) { lastDay = d; rows.push(r); } }
  if (H.length) rows.push(H[H.length - 1]);
  return `<div class="tltable"><table class="tbl"><thead><tr><th>Date</th><th>Tessaro</th><th>Mirrin</th><th>Kelvarek</th><th>Senate approval</th><th>Council confidence</th></tr></thead><tbody>` +
    rows.slice(-40).reverse().map(r => `<tr><td>${esc(fmtDate(r.t))}</td><td>${Math.round(r.c.tessaro * 100)}%</td><td>${Math.round(r.c.mirrin * 100)}%</td><td>${Math.round(r.c.kelvarek * 100)}%</td><td>${Math.round(r.ap.REP)}%</td><td>${Math.round(r.ap.CIS)}%</td></tr>`).join('') + `</tbody></table></div>`;
}
function bindTimeline() {
  const el = $('timeline');
  el.addEventListener('pointermove', e => {
    const svg = e.target.closest && e.target.closest('svg.tlsvg');
    if (!svg) { if (TL.hover) { const c = TL.hover.chart; TL.hover = null; tlRefreshChart(c); } return; }
    const b = svg.getBoundingClientRect(), W_ = +svg.dataset.w, sx = (e.clientX - b.left) / b.width * W_;
    const L = +svg.dataset.l, R = +svg.dataset.r, d0 = +svg.dataset.d0, d1 = +svg.dataset.d1;
    const f = clamp((sx - L) / (W_ - L - R), 0, 1);
    const prev = TL.hover && TL.hover.chart;
    TL.hover = { chart: svg.dataset.chart, d: d0 + f * (d1 - d0) };
    if (prev && prev !== TL.hover.chart) tlRefreshChart(prev);
    tlRefreshChart(TL.hover.chart);
  });
  el.addEventListener('pointerleave', () => { if (TL.hover) { const c = TL.hover.chart; TL.hover = null; tlRefreshChart(c); } });
  el.addEventListener('pointerdown', e => { if (e.target === el) toggleTimeline(false); });
}
