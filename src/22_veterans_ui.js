// ============================================================================
//  22_veterans_ui.js — the Veterans window: the roster of named clone veterans (trait, kills, battles, medals,
//  where they serve) and the memorial wall for the ones who fell. Opened from the top bar or with V.
// ============================================================================
const VETW = { tab: 'roster' };
function openVeterans(tab) {
  if (tab) VETW.tab = tab;
  let el = document.getElementById('vetwin');
  if (!el) {
    el = document.createElement('div'); el.id = 'vetwin'; el.className = 'overlay'; document.body.appendChild(el);
    el.addEventListener('mousedown', ev => { if (ev.target === el) closeVeterans(); });
    el.addEventListener('click', ev => {
      const b = ev.target.closest('[data-vw]'); if (!b) return; ev.stopPropagation();
      if (b.dataset.vw === 'close') closeVeterans();
      else if (b.dataset.vw === 'tab') { VETW.tab = b.dataset.v; renderVeterans(); }
    });
  }
  renderVeterans();
}
function closeVeterans() { const el = document.getElementById('vetwin'); if (el) el.remove(); }
function toggleVeterans() { if (document.getElementById('vetwin')) closeVeterans(); else openVeterans(); }
function allVeterans() {
  const L = [];
  for (const bn of Object.values(W.battalions || {})) if (bn.side === REP && !bn.destroyed && bn.vets) for (const v of bn.vets) L.push({ v, bn });
  return L.sort((a, b) => b.v.kills - a.v.kills);
}
function youCardHTML() {
  const C = PL.career; if (!C && PL.lvl !== 0) return '';
  const c = C || { kills: 0, battles: 0, best: 0, deaths: 0 }, mv = myVet(PL.side);
  let h = `<div class="youcard"><div class="yt">You</div>`;
  if (mv) { const T = VET_TRAITS[vetTrait(mv.v)]; h += `<div><b>${esc(mv.v.nm)}</b> · veteran · <span title="${esc(T.tip)}">${esc(T.name)}</span> <small>(${esc(T.tip)})</small> · ${esc(mv.bn.name)} ${medalSpans(mv.v.medals)}</div>`; }
  else h += `<div>${PL.soldier && PL.soldier.nm ? `<b>${esc(PL.soldier.nm)}</b> · ` : ''}not a named veteran yet — four kills in one battle, a ${PL.side === CIS ? 'clone walker or tank' : 'tank or walker'}, a ${PL.side === CIS ? 'Jedi' : 'Sith'}, three mates saved, or the last of your squad standing, and the trooper you are earns a name.</div>`;
  h += `<div class="ys"><span><b>${c.kills}</b> kills in the war</span><span><b>${c.best}</b> most in one battle</span><span><b>${c.battles}</b> battles</span><span><b>${c.deaths}</b> times ${PL.side === CIS ? 'destroyed' : 'killed'}</span>${c.vehK ? `<span><b>${c.vehK}</b> vehicles</span>` : ''}${c.heroK ? `<span><b>${c.heroK}</b> ${PL.side === CIS ? 'Jedi' : 'Sith'}</span>` : ''}</div>`;
  if (c.fallen && c.fallen.length) h += `<div class="small">Names you lost: ${c.fallen.slice(-5).reverse().map(f => `${esc(vetNick(f))} (${f.kills} kills, fell at ${esc(String(f.where || '').replace('Battle of ', ''))})`).join(' · ')}</div>`;
  return h + `</div>`;
}
function medalSpans(medals) { return (medals || []).map(k => `<span class="md" title="${esc(MEDALS[k] + ': ' + MEDAL_WHY[k])}">${MEDAL_GLYPH[k] || ''}</span>`).join(''); }
function vetDay(t) { return `Day ${Math.floor(dayOf(t))}`; }
function renderVeterans() {
  const el = document.getElementById('vetwin'); if (!el) return;
  const tab = VETW.tab, live = allVeterans(), fallen = (W.fallenVets || []).slice().reverse();
  const enemy = !PL.observer && PL.side === CIS;
  let h = `<div class="hbox vetbox"><button class="x" data-vw="close" title="Close (Esc)">✕</button><h2>${enemy ? 'Clone aces' : 'Veterans'}</h2>
    <div class="small">${enemy ? 'What your intelligence knows about the enemy\'s named clones: the troopers to watch for, and the ones you have killed.' : 'Clones who made a name for themselves: four kills in a battle, a tank, a Sith, three mates saved, or the last man of a squad still fighting. They keep their name, their trait and their medals from battle to battle.'}</div>
    <div class="tabs"><button class="tab ${tab === 'roster' ? 'on' : ''}" data-vw="tab" data-v="roster">Roster · ${live.length}</button><button class="tab ${tab === 'wall' ? 'on' : ''}" data-vw="tab" data-v="wall">Memorial wall · ${fallen.length}</button></div><div class="vetlist">`;
  if (tab === 'roster') {
    if (!PL.observer) h += youCardHTML();
    if (!live.length) h += `<div class="note">No named veterans yet. They earn their names in battles you watch (and some in the ones you don't).</div>`;
    else {
      h += `<div class="vrow2 vhead"><span>Name</span><span>Known for</span><span>Battalion</span><span>Kills</span><span>Battles</span><span>Medals</span></div>`;
      for (const { v, bn } of live) {
        const T = VET_TRAITS[vetTrait(v)];
        h += `<div class="vrow2${v.pc ? ' you' : ''}"><span><b>${esc(vetNick(v))}${v.pc ? ' <em>(you)</em>' : ''}</b><small>${esc(v.nm.replace(/\s*“.*”/, ''))}${v.k && UT[v.k] ? ' · ' + esc(UT[v.k].name.replace('Clone ', '')) : ''}</small></span><span title="${esc(T.tip)}">${esc(T.name)}<small>${esc(T.tip)}</small></span><span>${esc(bn.name)}</span><span class="num">${v.kills}</span><span class="num">${v.battles}</span><span class="mds">${medalSpans(v.medals) || '<small>—</small>'}</span></div>`;
      }
    }
  } else {
    if (!fallen.length) h += `<div class="note">No named veteran has fallen yet.</div>`;
    else {
      h += `<div class="wall">`;
      for (const f of fallen) {
        const T = VET_TRAITS[f.trait || ''] || null;
        h += `<div class="plaque"><b>${esc(vetNick(f))}</b><small>${esc(f.nm.replace(/\s*“.*”/, ''))}${f.bn ? ' · ' + esc(f.bn) : ''}</small>${T ? `<i>${esc(T.name)}</i>` : ''}<div class="pl2">${f.kills} kills${f.battles ? ` · ${f.battles} battles` : ''} ${medalSpans(f.medals)}</div><small>fell at ${esc(String(f.where || '').replace('Battle of ', ''))}${f.t !== undefined ? ', ' + vetDay(f.t) : ''}</small></div>`;
      }
      h += `</div>`;
    }
  }
  h += `</div><div class="small vetkey">${Object.keys(MEDALS).map(k => `<span class="md">${MEDAL_GLYPH[k]}</span> ${esc(MEDALS[k])} <span class="dim">(${esc(MEDAL_WHY[k])})</span>`).join(' · ')}</div></div>`;
  el.innerHTML = h;
}
window.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('vetwin')) { closeVeterans(); e.stopPropagation(); e.preventDefault(); } }, true);
