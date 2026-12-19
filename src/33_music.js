// ============================================================================
//  33_music.js — music. Holst's The Planets on the start screen and the strategic maps (a playlist: Jupiter,
//  Venus, Mercury, Uranus, Mars); in battle, Mars while things are quiet and "Passage of Arms" when the fighting
//  is heavy, cross-fading as it heats up and cools down. Each mood can be swapped for a file of your own.
//  Music: "Passage Of Arms" by Shane Ivers — https://www.silvermansound.com (CC BY 4.0).
//  The Planets (Gustav Holst), played by the United States Air Force Heritage of America Band (1998), public domain.
// ============================================================================
const MUSIC = {
  tracks: {
    calm: { file: 'music/calm.mp4', name: 'Mars, the Bringer of War', by: 'Holst · The Planets' },
    tense: { file: 'music/tense.mp4', name: 'Passage of Arms', by: 'Shane Ivers' },
    jupiter: { file: 'music/jupiter.mp4', name: 'Jupiter, the Bringer of Jollity', by: 'Holst · The Planets' },
    venus: { file: 'music/venus.mp4', name: 'Venus, the Bringer of Peace', by: 'Holst · The Planets' },
    mercury: { file: 'music/mercury.mp4', name: 'Mercury, the Winged Messenger', by: 'Holst · The Planets' },
    uranus: { file: 'music/uranus.mp4', name: 'Uranus, the Magician', by: 'Holst · The Planets' },
  },
  lobby: ['jupiter', 'venus', 'mercury', 'uranus', 'calm'],
  el: {}, vol: {}, url: {}, bad: {}, own: {}, ownName: {},
  mood: 'lobby', want: 'lobby', lobbyIx: 0, cur: null,
  inten: 0, hold: 0, lastShots: null, lastT: null, gesture: false, loaded: false,
};
const MUSIC_MOODS = [['lobby', 'Start screen and maps'], ['calm', 'Battle, quiet'], ['tense', 'Battle, heavy fighting']];
function musicVol() { return AUD.set.mute ? 0 : clamp(AUD.set.music === undefined ? 0.45 : AUD.set.music, 0, 1); }
// where a track's sound comes from: your own file, the copy inside this file (the one-file version), or next to the page
async function musicSrc(key) {
  if (MUSIC.url[key]) return MUSIC.url[key];
  const holder = document.getElementById('music-' + key);
  if (holder && holder.textContent.length > 100) {
    try { const blob = await (await fetch('data:audio/mp4;base64,' + holder.textContent.trim())).blob(); MUSIC.url[key] = URL.createObjectURL(blob); holder.textContent = ''; return MUSIC.url[key]; } catch (e) { /* fall through */ }
  }
  return (MUSIC.url[key] = MUSIC.tracks[key].file);
}
function musicKeyFor(mood) {
  if (MUSIC.own[mood] && !MUSIC.bad['own:' + mood]) return 'own:' + mood;   // (a file of yours that won't play: the game's own instead)
  if (mood === 'lobby') return MUSIC.lobby[MUSIC.lobbyIx % MUSIC.lobby.length];
  return mood;
}
async function musicEl(key) {
  if (MUSIC.el[key]) return MUSIC.el[key];
  const a = new Audio(); a.preload = 'auto'; a.volume = 0;
  a.loop = !key.startsWith('own:lobby') && key !== 'jupiter' && key !== 'venus' && key !== 'mercury' && key !== 'uranus' && !(key === 'calm' && MUSIC.mood === 'lobby');
  a.addEventListener('ended', () => { if (MUSIC.mood === 'lobby' && !MUSIC.own.lobby) { MUSIC.lobbyIx++; MUSIC.cur = null; } else { a.currentTime = 0; a.play().catch(() => {}); } });
  a.addEventListener('error', () => { MUSIC.bad[key] = true; });
  MUSIC.el[key] = a; MUSIC.vol[key] = 0;
  a.src = key.startsWith('own:') ? MUSIC.own[key.slice(4)] : await musicSrc(key);
  return a;
}
// what should be playing: the playlist off the battlefield; in battle, by how hard the fighting is
function musicMood(dtReal) {
  const hb = typeof hotBattle === 'function' ? hotBattle() : null;
  const inBattle = UI.started && hb && hb.tac && V.scene === 'iso' && !(document.getElementById('roles') && !document.getElementById('roles').classList.contains('hidden'));
  if (!inBattle) { MUSIC.lastShots = null; return 'lobby'; }
  const tac = hb.tac;
  // shots fired across the whole battle, per second of battle: the measure of how hot it is
  if (MUSIC.lastShots === null || MUSIC.lastBid !== hb.id || tac.t < MUSIC.lastT) { MUSIC.lastShots = tac.stats.shots; MUSIC.lastT = tac.t; MUSIC.lastBid = hb.id; MUSIC.inten = MUSIC.mood === 'tense' ? 0.6 : 0.2; }
  else if (tac.t - MUSIC.lastT >= 1) {
    const rate = (tac.stats.shots - MUSIC.lastShots) / (tac.t - MUSIC.lastT);
    const target = clamp((rate - 6) / 45, 0, 1) + (tac.beast && tac.beast.st === ST_ALIVE ? 0.4 : 0) + (tac.crash ? 0.6 : 0);
    MUSIC.inten += (clamp(target, 0, 1) - MUSIC.inten) * 0.18;
    MUSIC.lastShots = tac.stats.shots; MUSIC.lastT = tac.t;
  }
  const cur = MUSIC.mood === 'tense' ? 'tense' : 'calm';
  // (some hysteresis, so it doesn't flip back and forth)
  if (cur === 'calm' && MUSIC.inten > 0.5) { MUSIC.hold += dtReal; if (MUSIC.hold > 3) { MUSIC.hold = 0; return 'tense'; } }
  else if (cur === 'tense' && MUSIC.inten < 0.25) { MUSIC.hold += dtReal; if (MUSIC.hold > 14) { MUSIC.hold = 0; return 'calm'; } }
  else MUSIC.hold = 0;
  return cur;
}
let MUSIC_BUSY = false;
async function musicTick(dtReal) {
  if (MUSIC_BUSY || typeof Audio === 'undefined') return;
  MUSIC_BUSY = true;
  try {
    await musicStep(dtReal);
  } catch (e) { if (!MUSIC.errT || performance.now() - MUSIC.errT > 10000) { MUSIC.errT = performance.now(); console.error(e); } }
  finally { MUSIC_BUSY = false; }
}
async function musicStep(dtReal) {
  {
    // nothing is fetched until the player has clicked or pressed a key: the page opens without waiting on the music
    // (and a browser won't play any sound before that anyway)
    if (!MUSIC.gesture) return;
    if (!MUSIC.loaded) { MUSIC.loaded = true; musicLoadOwn(); }
    const mood = musicMood(dtReal);
    if (mood !== MUSIC.mood) { MUSIC.mood = mood; MUSIC.cur = null; }
    const key = musicKeyFor(MUSIC.mood);
    if (MUSIC.bad[key] && MUSIC.mood === 'lobby' && !MUSIC.own.lobby) { MUSIC.lobbyIx++; if (MUSIC.lobbyIx > 50) return; }
    if (MUSIC.cur !== key) { MUSIC.cur = key; await musicEl(key); }
    const master = musicVol(), fade = Math.min(1, dtReal / 3.2);
    for (const k in MUSIC.el) {
      const a = MUSIC.el[k], want = k === MUSIC.cur && MUSIC.gesture && master > 0 ? 1 : 0;
      MUSIC.vol[k] += (want - MUSIC.vol[k]) * (want ? fade : fade * 1.4);
      if (MUSIC.vol[k] < 0.005 && !want) { MUSIC.vol[k] = 0; if (!a.paused) a.pause(); }
      else if (a.paused && want && !MUSIC.bad[k]) a.play().catch(() => {});
      a.volume = clamp(MUSIC.vol[k] * master, 0, 1);
    }
  }
}
function musicNow() {
  const k = MUSIC.cur; if (!k) return '';
  if (k.startsWith('own:')) return `♪ ${MUSIC.ownName[k.slice(4)] || 'your own music'}`;
  const T = MUSIC.tracks[k]; return T ? `♪ ${T.name} — ${T.by}` : '';
}
// browsers only start sound after a click or a key
if (typeof window !== 'undefined') { const go = () => { MUSIC.gesture = true; }; window.addEventListener('pointerdown', go, { once: true, capture: true }); window.addEventListener('keydown', go, { once: true, capture: true }); }
// ---- your own music (kept in this browser with your sounds) ----
function musicLoadOwn() {
  if (typeof sdbAll !== 'function') return;
  sdbAll().then(list => { for (const v of list) if (v && v.id && v.id.startsWith('music:') && v.bytes) { const m = v.id.slice(6); MUSIC.own[m] = URL.createObjectURL(new Blob([v.bytes], { type: v.type || 'audio/mpeg' })); MUSIC.ownName[m] = v.name; } MUSIC.cur = null; }).catch(() => {});
}
function musicSetOwn(mood, file) {
  if (!file) return;
  if (file.size > 40 * 1024 * 1024) { toast(`${file.name} is too big (40 MB at most).`, 'bad'); return; }
  file.arrayBuffer().then(bytes => {
    const old = MUSIC.el['own:' + mood]; if (old) { old.pause(); delete MUSIC.el['own:' + mood]; }
    MUSIC.own[mood] = URL.createObjectURL(new Blob([bytes], { type: file.type || 'audio/mpeg' })); MUSIC.ownName[mood] = file.name; MUSIC.cur = null;
    sdbPut({ id: 'music:' + mood, name: file.name, type: file.type, bytes }).catch(() => toast('Playing it now, but this browser won\'t keep it after you close the game.'));
    toast(`${file.name}: now the music for ${MUSIC_MOODS.find(m => m[0] === mood)[1].toLowerCase()}`); refreshSoundPanel();
  }).catch(() => toast(`Couldn't read ${file.name}`, 'bad'));
}
function musicResetOwn(mood) {
  const a = MUSIC.el['own:' + mood]; if (a) { a.pause(); delete MUSIC.el['own:' + mood]; }
  delete MUSIC.own[mood]; delete MUSIC.ownName[mood]; MUSIC.cur = null;
  if (typeof sdbDel === 'function') sdbDel('music:' + mood).catch(() => {});
  refreshSoundPanel();
}
function musicPanelHTML() {
  const v = AUD.set.music === undefined ? 0.45 : AUD.set.music;
  return `<div class="ph" style="margin-top:10px">Music</div>
    <label class="srow">Music <input type="range" id="snd-music" min="0" max="100" value="${Math.round(v * 100)}"></label>
    <div class="small">${esc(musicNow()) || '♪ starts with your first click'}</div>
    ${MUSIC_MOODS.map(([m, l]) => `<div class="ownrow"><span class="small" style="flex:1">${esc(l)}: <b>${MUSIC.own[m] ? esc(MUSIC.ownName[m] || 'your file') : m === 'lobby' ? 'The Planets' : m === 'calm' ? 'Mars' : 'Passage of Arms'}</b></span><button class="act" data-mus-own="${m}">Use my own…</button>${MUSIC.own[m] ? `<button class="act" data-mus-reset="${m}">Reset</button>` : ''}</div>`).join('')}
    <div class="small musiccred">“Passage Of Arms” by Shane Ivers — silvermansound.com (CC BY 4.0). Holst, <i>The Planets</i>: the United States Air Force Heritage of America Band (public domain).</div>`;
}
function musicPanelBind(el) {
  const mv = el.querySelector('#snd-music');
  if (mv) mv.oninput = () => { AUD.set.music = mv.value / 100; saveAudioSettings(); };
  for (const b of el.querySelectorAll('[data-mus-own]')) b.onclick = ev => { ev.stopPropagation(); pickFiles(false, fs => musicSetOwn(b.dataset.musOwn, fs[0])); };
  for (const b of el.querySelectorAll('[data-mus-reset]')) b.onclick = ev => { ev.stopPropagation(); musicResetOwn(b.dataset.musReset); };
}
