// ============================================================================
//  SCREEN LAYOUT — shrink or hide the panels around the battlefield.
//  Every panel has a – button that folds it to a one-line tab (▸ opens it again);
//  the ▤ button in the top bar has the switches for all of it, and U folds
//  everything at once (U again brings back the layout you had).
// ============================================================================
const LAYOUT = { orders: 1, side: 1, feed: 1, bottom: 1, ladder: 1, tips: 1, keys: 0, crumbs: 0, labels: 'some', hidden: null };
const LAY_PANELS = [['orders', 'Your command'], ['side', 'Selection and orders'], ['feed', 'Reports'], ['bottom', 'Bottom bar'], ['ladder', 'Level ladder (full names)']];
function layoutLoad() {
  try { const s = JSON.parse(localStorage.getItem('vr_layout') || '{}'); for (const k in LAYOUT) if (s[k] !== undefined) LAYOUT[k] = s[k]; } catch (e) { /* ignore */ }
  UI.bottomOpen = !!LAYOUT.bottom;
  layoutApply();
}
function layoutSave() { try { localStorage.setItem('vr_layout', JSON.stringify(LAYOUT)); } catch (e) { /* ignore */ } }
function layoutApply() {
  const B = document.body; if (!B) return;
  B.classList.toggle('ladder-mini', !LAYOUT.ladder);
  B.classList.toggle('no-keys', !LAYOUT.keys);
  B.classList.toggle('crumbs-on', !!LAYOUT.crumbs);
  for (const [p] of LAY_PANELS) if (p !== 'ladder' && p !== 'bottom') B.classList.toggle('min-' + p, !LAYOUT[p]);
  UI.bottomOpen = !!LAYOUT.bottom;
  const b = document.getElementById('laybtn'); if (b) b.classList.toggle('on', !!LAYOUT.hidden);
}
function layoutSet(k, v) {
  LAYOUT[k] = v;
  if (LAY_PANELS.some(p => p[0] === k)) LAYOUT.hidden = null;   // (touching one panel ends "everything folded")
  layoutSave(); layoutApply(); uiDirty(); if (typeof uiTick === 'function') uiTick(true);
  refreshLayoutPanel();
}
// fold every panel, or bring back the layout from before
function toggleAllPanels() {
  if (LAYOUT.hidden) { const h = LAYOUT.hidden; LAYOUT.hidden = null; for (const [p] of LAY_PANELS) LAYOUT[p] = h[p] === undefined ? 1 : h[p]; toast('Panels back'); }
  else { const h = {}; for (const [p] of LAY_PANELS) { h[p] = LAYOUT[p]; LAYOUT[p] = 0; } LAYOUT.hidden = h; toast('Panels folded away — U brings them back'); }
  layoutSave(); layoutApply(); uiDirty(); if (typeof uiTick === 'function') uiTick(true);
  refreshLayoutPanel();
}
// the fold button on a panel, and the one-line tab a folded panel becomes
function minBtn(p) { return `<button class="collapse pmin" data-act="pmin" data-p="${p}" title="Fold this panel away (U folds them all)">–</button>`; }
function minTab(p, title, extra) {
  return `<div class="pmrow" data-act="pmin" data-p="${p}" title="Open the panel"><b>${esc(title)}</b>${extra ? `<span class="small">${extra}</span>` : ''}<span class="pmopen">▸</span></div>`;
}
// the one line the soldier's status folds into: health, nerves, cover and his gun
function botL0Line() {
  const u = focusSoldier(); if (!u) return `<div class="small">No soldier in view.</div>`;
  const hp = clamp(u.hp / u.maxHp, 0, 1), mine = PLC.ref === u;
  const nerve = u.sup > 0.68 ? 'pinned' : u.sup > 0.35 ? 'under fire' : 'calm';
  const cov = u.mv ? 'moving' : u.cov > 0.4 ? 'good cover' : u.cov > 0.15 ? 'some cover' : 'exposed';
  return `<div class="l0line"><b>${esc(soldierName(u))}</b>${bar(hp, hp > 0.5 ? '#5fd38d' : hp > 0.25 ? '#f2c14b' : '#ff6a5a')}<span>${Math.round(u.hp)}/${Math.round(u.maxHp)}</span><span class="small">${nerve} · ${cov} · ${u.cd > 0 ? 'cycling' : 'ready'}${mine && u.side === REP && !u.T.hero ? ` · detonators ${PLC.grenades}` : ''}</span>${mine ? `<span class="kc">✕ ${pcBattleKills(hotBattle().tac)} kills</span>` : ''}</div>`;
}
function layoutPanelHTML() {
  const chk = (k, label, sub) => `<label class="srow"><input type="checkbox" data-lay="${k}" ${LAYOUT[k] ? 'checked' : ''}> <span>${label}${sub ? `<br><span class="small">${sub}</span>` : ''}</span></label>`;
  return `<div class="ph">Screen</div>
    <div class="small">Untick a panel to fold it into a one-line tab (click the tab to open it again). <kbd>U</kbd> folds them all at once.</div>
    ${LAY_PANELS.map(([k, t]) => chk(k, t)).join('')}
    <div class="ph" style="margin-top:10px">Extras</div>
    ${chk('tips', 'Tips', 'the hints under your command')}
    ${chk('keys', 'Key reminders', 'the full key list under your soldier\'s buttons (each button shows its own key)')}
    ${chk('crumbs', 'Path in the top bar', 'galaxy › sector › … › your unit')}
    <div class="srow">Map labels <span class="qrow">${[['all', 'All'], ['some', 'Some'], ['none', 'Few']].map(([k, t]) => `<button data-lab="${k}" class="${LAYOUT.labels === k ? 'on' : ''}">${t}</button>`).join('')}</span></div>
    <div class="small">Some: vehicle names only up close or when picked; squad names only for the company you're looking at. Few: only what you've picked.</div>
    <div class="acts" style="margin-top:8px"><button class="act" data-lay-reset="1">Back to the full layout</button></div>`;
}
function refreshLayoutPanel() { const el = document.getElementById('laypanel'); if (!el) return; el.remove(); toggleLayoutPanel(); }
function toggleLayoutPanel() {
  let el = document.getElementById('laypanel');
  if (el) { el.remove(); return; }
  const snd = document.getElementById('sndpanel'); if (snd) snd.remove();
  el = document.createElement('div'); el.id = 'laypanel'; el.className = 'pan'; el.innerHTML = layoutPanelHTML();
  document.body.appendChild(el);
  for (const c of el.querySelectorAll('[data-lay]')) c.onchange = () => layoutSet(c.dataset.lay, c.checked ? 1 : 0);
  for (const b of el.querySelectorAll('[data-lab]')) b.onclick = (ev) => { ev.stopPropagation(); layoutSet('labels', b.dataset.lab); };
  const r = el.querySelector('[data-lay-reset]'); if (r) r.onclick = (ev) => { ev.stopPropagation(); for (const [p] of LAY_PANELS) LAYOUT[p] = 1; LAYOUT.hidden = null; LAYOUT.tips = 1; LAYOUT.keys = 0; layoutSet('labels', 'some'); };
}
// on-map labels: does this one show?
function labelShows(kind, o) {
  const m = LAYOUT.labels;
  if (m === 'all') return true;
  if (kind === 'veh') return !!(o.sel || (m === 'some' && o.s > 2.2));
  if (kind === 'grp') return !!(o.sel || (m === 'some' && o.foc));
  return m !== 'none';
}
if (typeof document !== 'undefined') setTimeout(layoutLoad, 0);
