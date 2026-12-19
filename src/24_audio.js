// ============================================================================
// 24_audio.js — sound and radio chatter. Blasters use a recorded sound (24_audio_data.js); the rest is
// synthesized: cannon, explosions, incoming whistles, gunship engines, lightsabers, a distant battle rumble, wind
// and rain; and the troops' radio callouts ("Contact!", "Grenade!", "Roger, roger.") with speech bubbles.
// In the 🔊 panel the player can load a sound file of their own for any of these; it's kept in the browser.
// Sounds are placed by where they happen on screen (left/right, near/far) and by how close the camera is.
// ============================================================================
const AUD = {
  ctx: null, master: null, sfx: null, amb: null, radio: null, noiseW: null, noiseB: null,
  set: { vol: 0.7, mute: false, voices: true, chatter: 'low' }, chatQ: [], chatT: 0, ordSeen: new Map(), live: 0, frameN: 0, lastT: -1, lastBid: null, heat: 0,
  loops: {}, eng: new Map(), hum: new Map(), whistled: new WeakSet(), bubbles: [], said: {}, sayT: 0,
  prev: new Map(), scanT: 0, spotN: { REP: 0, CIS: 0 }, airN: 0, smokeN: 0, resN: null, vox: null, voxList: [],
};
const CHAT_LVL_KEYS = ['off', 'low', 'normal'];
(function loadAudioSettings() {
  try { const s = JSON.parse(localStorage.getItem('vr_audio') || 'null'); if (s) Object.assign(AUD.set, s); } catch (e) { /* storage may be off */ }
  // (older saves had only an on/off box for the voices)
  if (!AUD.set.chatter || !CHAT_LVL_KEYS.includes(AUD.set.chatter)) AUD.set.chatter = AUD.set.voices === false ? 'off' : 'low';
  AUD.set.voices = AUD.set.chatter !== 'off';
})();
function saveAudioSettings() { try { localStorage.setItem('vr_audio', JSON.stringify(AUD.set)); } catch (e) { /* ignore */ } }

// ---- start-up: browsers only allow sound after the first click or key ----
function audioInit() {
  if (AUD.ctx) { if (AUD.ctx.state === 'suspended') AUD.ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  let c; try { c = AUD.ctx = new AC(); } catch (e) { return; }
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
  AUD.master = c.createGain(); AUD.master.gain.value = AUD.set.mute ? 0 : AUD.set.vol;
  AUD.master.connect(comp); comp.connect(c.destination);
  AUD.sfx = c.createGain(); AUD.sfx.gain.value = 0.9; AUD.sfx.connect(AUD.master);
  AUD.amb = c.createGain(); AUD.amb.gain.value = 0.8; AUD.amb.connect(AUD.master);
  AUD.radio = c.createGain(); AUD.radio.gain.value = 0.5; AUD.radio.connect(AUD.master);
  // noise: white (2 s) and brown (4 s), looped where needed
  const mk = (sec, brown) => {
    const b = c.createBuffer(1, Math.floor(c.sampleRate * sec), c.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
    return b;
  };
  AUD.noiseW = mk(2, false); AUD.noiseB = mk(4, true);
  // ambient beds: a battle rumble, wind, rain (their levels follow what's on screen)
  AUD.loops.rumble = bed(AUD.noiseB, 'lowpass', 140, 0.7);
  AUD.loops.wind = bed(AUD.noiseW, 'bandpass', 420, 0.6);
  AUD.loops.rain = bed(AUD.noiseW, 'highpass', 2600, 0.2);
  if (window.speechSynthesis) { pickVoices(); try { speechSynthesis.onvoiceschanged = pickVoices; } catch (e) { /* ignore */ } }
  loadSamples();
}
['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, () => { try { audioInit(); } catch (e) { /* no sound */ } }, true));
function bed(buf, type, freq, q) {
  const c = AUD.ctx, s = c.createBufferSource(); s.buffer = buf; s.loop = true;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain(); g.gain.value = 0;
  s.connect(f); f.connect(g); g.connect(AUD.amb); s.start();
  return { s, f, g };
}
function audioMuted() { return !AUD.ctx || AUD.set.mute || AUD.set.vol <= 0.001; }
function setAudioVolume(v) { AUD.set.vol = clamp(v, 0, 1); if (AUD.master) AUD.master.gain.setTargetAtTime(AUD.set.mute ? 0 : AUD.set.vol, AUD.ctx.currentTime, 0.05); saveAudioSettings(); }
function toggleMute() { AUD.set.mute = !AUD.set.mute; setAudioVolume(AUD.set.vol); if (AUD.set.mute && window.speechSynthesis) try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } }

// ---- building blocks ----
// a voice: source -> (filter) -> gain -> panner -> bus; it frees itself when done
function voice(bus, pan, gain) {
  const c = AUD.ctx, g = c.createGain(); g.gain.value = 0;
  let out = g;
  if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan || 0, -1, 1); g.connect(p); out = p; }
  out.connect(bus || AUD.sfx);
  AUD.live++;
  return { g, out, done: () => { AUD.live = Math.max(0, AUD.live - 1); try { out.disconnect(); } catch (e) { /* ignore */ } } };
}
function envGain(g, t, peak, att, dec) {
  g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + dec);
}
function osc(type, f0, f1, t, dur, dest) {
  const o = AUD.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  o.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  return o;
}
function noise(buf, t, dur, dest, rate) {
  const s = AUD.ctx.createBufferSource(); s.buffer = buf || AUD.noiseW; if (rate) s.playbackRate.value = rate;
  s.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  return s;
}
function filt(type, f, q, dest) { const b = AUD.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; b.connect(dest); return b; }

// ---- recorded sounds ----
// Each slot is one kind of sound. It plays a recording when it has one (the built-in blaster, or a file the
// player loaded in "Your own sounds") and its synthesized sound otherwise; slots marked none are silent until
// given a file. Voice callouts work the same way, per side and kind of callout, with up to 8 recordings each and
// the words for the speech bubble. gain: level in the mix; rate: pitch of the built-in; fb: borrow that slot's file.
const SND_GROUPS = [['weapons', 'Weapons'], ['gear', 'Gear and effects'], ['REP', 'Clone voices'], ['CIS', 'Droid voices']];
const SND_SLOTS = [
  { id: 'blaster', g: 'weapons', label: 'Clone blaster', def: 'blaster', gain: 0.42 },
  { id: 'blasterD', g: 'weapons', label: 'Droid blaster', def: 'blaster', rate: 1.13, gain: 0.38 },
  { id: 'heavy', g: 'weapons', label: 'Heavy blaster', hint: 'rotary guns, droideka cannons, anti-air', def: 'blaster', rate: 0.8, gain: 0.5 },
  { id: 'sniper', g: 'weapons', label: 'Sniper rifle', def: 'blaster', rate: 0.72, gain: 0.7 },
  { id: 'launcher', g: 'weapons', label: 'Rocket and grenade launcher', hint: 'also mortars and Hailfire missiles', gain: 0.6 },
  { id: 'cannon', g: 'weapons', label: 'Tank and walker cannon', gain: 0.8 },
  { id: 'flame', g: 'weapons', label: 'Flamethrower', gain: 0.5 },
  { id: 'saber', g: 'weapons', label: 'Lightsaber swing', gain: 0.6 },
  { id: 'clash', g: 'weapons', label: 'Lightsaber clash', hint: 'Jedi against Sith', gain: 0.7 },
  { id: 'deflect', g: 'weapons', label: 'Lightsaber blocks a bolt', gain: 0.5 },
  { id: 'throw', g: 'gear', label: 'Grenade thrown', hint: 'frag, ion and smoke grenades', none: 1, gain: 0.5 },
  { id: 'boomS', g: 'gear', label: 'Small explosion', hint: 'grenades and rockets; uses Big explosion if empty', fb: 'boom', gain: 0.85 },
  { id: 'boom', g: 'gear', label: 'Big explosion', hint: 'artillery, bombs, vehicles', gain: 1 },
  { id: 'whistle', g: 'gear', label: 'Incoming shell', gain: 0.5 },
  { id: 'ion', g: 'gear', label: 'Ion grenade and ion blast', gain: 0.6 },
  { id: 'smoke', g: 'gear', label: 'Smoke grenade', hint: 'when the smoke pops', gain: 0.5 },
  { id: 'jet', g: 'gear', label: 'Jetpack', gain: 0.5 },
  { id: 'heal', g: 'gear', label: 'Medic heals a clone', gain: 0.5 },
  { id: 'repair', g: 'gear', label: 'Droid repaired', gain: 0.5 },
  { id: 'rally', g: 'gear', label: 'Sergeant rallies the squad', none: 1, gain: 0.6 },
  { id: 'hitC', g: 'gear', label: 'Clone wounded', none: 1, gain: 0.55 },
  { id: 'dieC', g: 'gear', label: 'Clone killed', none: 1, gain: 0.55 },
  { id: 'hitD', g: 'gear', label: 'Droid knocked out', none: 1, gain: 0.55 },
  { id: 'dieD', g: 'gear', label: 'Droid destroyed', none: 1, gain: 0.55 },
];
const SLOT = Object.fromEntries(SND_SLOTS.map(s => [s.id, s]));
// the callouts, in the order the window lists them (only: one side has it)
const VOICE_CATS = [['contact', 'Enemy spotted'], ['grenade', 'Throwing a grenade'], ['smoke', 'Throwing smoke'], ['incoming', 'Incoming fire'],
  ['medic', 'Wounded, calling for help'], ['down', 'A trooper goes down'], ['tank', 'Enemy armor'], ['jedi', 'Enemy Jedi or Sith'], ['flame', 'Flamethrower close by'],
  ['air', 'Air support coming'], ['reserve', 'Reinforcements arriving'], ['rally', 'Rallying the squad', 'REP'], ['retreat', 'Falling back'], ['kill', 'Enemy vehicle destroyed'], ['ack', 'Answering your orders'], ['infil', 'Spotting infiltrators in clone armour', 'REP']];
const VMAX = 8;
AUD.smp = {}; AUD.rec = {}; AUD.voc = {}; AUD.smpLive = 0; AUD.smpAct = []; AUD.sndTab = 'weapons';
AUD.stPrev = new Map(); AUD.thrown = new WeakSet(); AUD.smokeSeen = new WeakSet();
function decodeAudio(ab) {
  return new Promise((res, rej) => { try { const p = AUD.ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); } catch (e) { rej(e); } });
}
// trim the silence at either end (a late start would lag the shot on screen), cap the length, even out the level
function tidyBuffer(b) {
  const n = b.length, ch = b.numberOfChannels, th = 0.0063, sr = b.sampleRate;
  let s0 = n, e0 = -1, peak = 0;
  for (let k = 0; k < ch; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; if (a > th) { if (i < s0) s0 = i; if (i > e0) e0 = i; } } }
  if (e0 < s0) return b;
  s0 = Math.max(0, s0 - Math.round(0.002 * sr)); e0 = Math.min(n - 1, e0 + Math.round(0.02 * sr));
  const len = Math.min(e0 - s0 + 1, Math.round(sr * 8)), out = AUD.ctx.createBuffer(ch, len, sr), g = peak > 0 ? Math.min(4, 0.89 / peak) : 1;
  const fade = Math.min(len, Math.round(sr * 0.015));
  for (let k = 0; k < ch; k++) { const d = b.getChannelData(k), o = out.getChannelData(k); for (let i = 0; i < len; i++) o[i] = d[s0 + i] * g; for (let i = 0; i < fade; i++) o[len - 1 - i] *= i / fade; }
  return out;
}
function b64ToBuf(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
function applySampleDefaults() {
  for (const s of SND_SLOTS) { const cur = AUD.smp[s.id]; if (cur && cur.custom) continue; if (s.def && AUD.rec[s.def]) AUD.smp[s.id] = { buf: AUD.rec[s.def], rate: s.rate || 1, custom: false }; else delete AUD.smp[s.id]; }
}
function loadSamples() {
  if (typeof SND_DATA !== 'undefined') for (const k in SND_DATA) decodeAudio(b64ToBuf(SND_DATA[k])).then(b => { AUD.rec[k] = tidyBuffer(b); applySampleDefaults(); }).catch(() => { /* this browser can't read it: the synthesized sound stays */ });
  sdbAll().then(list => {
    for (const v of list) {
      if (!v || !v.id || !v.bytes) continue;
      if (v.id === 'roger') {   // (the first version kept the droids' "Roger, roger" as a slot of its own)
        const nv = { id: 'v:CIS:ack:' + Date.now().toString(36), slot: 'v:CIS:ack', name: v.name, cap: 'Roger, roger.', type: v.type, bytes: v.bytes, at: Date.now() };
        addVoiceRec(nv).catch(() => {}); sdbPut(nv).then(() => sdbDel('roger')).catch(() => {}); continue;
      }
      if (v.slot && v.slot.startsWith('v:')) addVoiceRec(v).catch(() => {});
      else if (SLOT[v.id]) decodeAudio(v.bytes.slice(0)).then(b => { AUD.smp[v.id] = { buf: tidyBuffer(b), name: v.name, custom: true }; }).catch(() => {});
    }
  }).catch(() => { SDB.ok = false; });
}
function addVoiceRec(v) {
  return decodeAudio(v.bytes.slice(0)).then(b => {
    const L = AUD.voc[v.slot] || (AUD.voc[v.slot] = []), r = { id: v.id, slot: v.slot, name: v.name, cap: v.cap || '', buf: tidyBuffer(b), at: v.at || 0 };
    const k = L.findIndex(x => x.id === v.id); if (k >= 0) L[k] = r; else L.push(r);
    L.sort((a, c) => a.at - c.at);
    return r;
  });
}
// play a buffer through a bus. o: pan, gain, rate (pitch), lp (a lowpass, for distance), delay, endIn (end that many
// seconds from now), track (counts against the limit on how many recordings play at once)
function playBuf(buf, o) {
  const c = AUD.ctx; if (!c || !buf) return null;
  const v = voice(o.bus || AUD.sfx, o.pan || 0, 1), src = c.createBufferSource(); src.buffer = buf;
  const r = o.rate || 1; src.playbackRate.value = r;
  let t = c.currentTime + (o.delay || 0), off = 0;
  if (o.endIn) { const d = buf.duration / r; if (d > o.endIn) off = (d - o.endIn) * r; else t += o.endIn - d; }
  if (o.lp) src.connect(filt('lowpass', o.lp, 0.6, v.g)); else src.connect(v.g);
  v.g.gain.setValueAtTime(o.gain, t);
  const rec = { src, g: v.g, vol: o.vol || 0 }, act = AUD.smpAct;
  let ended = false;
  src.onended = () => { if (ended) return; ended = true; if (o.track) { AUD.smpLive = Math.max(0, AUD.smpLive - 1); const k = act.indexOf(rec); if (k >= 0) act.splice(k, 1); } v.done(); };
  if (o.track) { AUD.smpLive++; act.push(rec); }
  try { src.start(t, off); } catch (e) { src.onended(); return null; }
  return rec;
}
// play a slot's recording. Pitch varies a little shot to shot; far-off sounds are duller.
// Returns false if the slot has no recording (the caller then plays the synthesized sound).
function playSmp(id, pan, vol, rate, endIn) {
  const sl = SLOT[id] || {}; let S = AUD.smp[id];
  if (!S && sl.fb) S = AUD.smp[sl.fb];            // (an empty slot can borrow another's file)
  if (!S || !AUD.ctx) return false;
  const c = AUD.ctx, act = AUD.smpAct;
  if (act.length >= 16) {
    // busy: a nearer sound takes over the faintest one still playing; a fainter one is let go
    let q = null; for (const a of act) if (!q || a.vol < q.vol) q = a;
    if (!q || q.vol >= vol) return true;
    try { q.g.gain.setTargetAtTime(0, c.currentTime, 0.012); q.src.stop(c.currentTime + 0.06); } catch (e) { /* ignore */ }
    act.splice(act.indexOf(q), 1);
  }
  const r = (rate || 1) * (S.custom ? 1 : S.rate || 1) * (0.95 + Math.random() * 0.1);
  playBuf(S.buf, { pan, rate: r, endIn, gain: clamp(vol, 0, 1.5) * (sl.gain || 0.6), lp: 1500 + 15000 * clamp(vol, 0, 1), delay: Math.random() * 0.015, vol, track: true });
  return true;
}
// the slot's recording if it has one, else its synthesized sound (none: silent)
function sfx(id, pan, vol, synth, rate, endIn) { if (!playSmp(id, pan, vol, rate, endIn) && synth) synth(); }
// a recorded callout on the radio: one at a time, like the speech voice
function voiceRecs(side, what) { const L = AUD.voc['v:' + side + ':' + what]; return L && L.length ? L : null; }
function pickRec(L) { if (L.length === 1) return L[0]; let r, n = 0; do { r = L[(Math.random() * L.length) | 0]; } while (r === L.last && ++n < 8); L.last = r; return r; }
function sayRec(rec, side, vol, pan, near) {
  if (!AUD.set.voices || audioMuted()) return false;
  const nowR = performance.now() / 1000; if (nowR - AUD.sayT < 1.2 || nowR < (AUD.voxUntil || 0)) return false;
  try { if (window.speechSynthesis && (speechSynthesis.speaking || speechSynthesis.pending)) return false; } catch (e) { /* ignore */ }
  AUD.sayT = nowR; AUD.voxUntil = nowR + rec.buf.duration + 0.25;
  // (near: an enemy heard where he stands, out in the open, not over our radio)
  if (near) playBuf(rec.buf, { bus: AUD.sfx, pan: pan || 0, gain: 1.5 * clamp(vol || 1, 0, 1.2) });
  else { sndSquelch(side); playBuf(rec.buf, { bus: AUD.radio, pan: pan || 0, gain: 1.4 * clamp(vol || 1, 0, 1), delay: 0.06 }); }
  return true;
}

// ---- the player's own sound files, kept in this browser (IndexedDB) ----
const SDB = { p: null, ok: true };
function sdbOpen() {
  if (!SDB.p) SDB.p = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('varn-reach-sounds', 1);
      r.onupgradeneeded = () => { try { r.result.createObjectStore('s', { keyPath: 'id' }); } catch (e) { /* already there */ } };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
    } catch (e) { rej(e); }
  });
  return SDB.p;
}
function sdbTx(mode, fn) {
  return sdbOpen().then(db => new Promise((res, rej) => {
    const tx = db.transaction('s', mode), req = fn(tx.objectStore('s'));
    tx.oncomplete = () => res(req ? req.result : undefined); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
  }));
}
function sdbAll() { try { return sdbTx('readonly', st => st.getAll()).then(l => l || []); } catch (e) { return Promise.reject(e); } }
function sdbPut(v) { try { return sdbTx('readwrite', st => st.put(v)); } catch (e) { return Promise.reject(e); } }
function sdbDel(id) { try { return sdbTx('readwrite', st => st.delete(id)); } catch (e) { return Promise.reject(e); } }
function sdbEdit(id, fn) { try { return sdbTx('readwrite', st => { const g = st.get(id); g.onsuccess = () => { if (g.result) { fn(g.result); st.put(g.result); } }; return null; }); } catch (e) { return Promise.reject(e); } }
const keepFail = () => { if (SDB.ok) { SDB.ok = false; toast('Loaded, but this browser won\'t keep your sounds after you close the game.'); } renderSoundsWin(); };
// a file for a sound slot
function loadOwnSound(id, file) {
  audioInit(); if (!AUD.ctx || !file || !SLOT[id]) return;
  if (file.size > 4 * 1024 * 1024) { toast(`${file.name} is too big for a sound effect (4 MB at most).`, 'bad'); return; }
  file.arrayBuffer().then(bytes => decodeAudio(bytes.slice(0)).then(b => {
    AUD.smp[id] = { buf: tidyBuffer(b), name: file.name, custom: true };
    previewSlot(id); renderSoundsWin(); refreshSoundPanel();
    sdbPut({ id, name: file.name, type: file.type, bytes }).catch(keepFail);
  })).catch(() => toast(`Couldn't read ${file.name} as sound. Try an mp3, wav or ogg.`, 'bad'));
}
function resetOwnSound(id) {
  delete AUD.smp[id]; applySampleDefaults(); renderSoundsWin(); refreshSoundPanel();
  sdbDel(id).catch(() => {});
}
// recordings for a callout (several at once is fine); the bubble starts out with the game's own words for it
function addOwnVoices(key, files) {
  audioInit(); if (!AUD.ctx) return;
  const [, side, what] = key.split(':'), L = AUD.voc[key] || [], room = VMAX - L.length;
  if (room <= 0) { toast(`That callout already has ${VMAX} recordings.`, 'bad'); return; }
  if (files.length > room) toast(`Only ${room} more fit for that callout (${VMAX} at most).`);
  const words = (CHATTER[side] && CHATTER[side][what] || [''])[0];
  let first = true;
  files.slice(0, room).forEach((file, k) => {
    if (file.size > 4 * 1024 * 1024) { toast(`${file.name} is too big (4 MB at most).`, 'bad'); return; }
    file.arrayBuffer().then(bytes => {
      const v = { id: key + ':' + Date.now().toString(36) + k + Math.random().toString(36).slice(2, 6), slot: key, name: file.name, cap: words, type: file.type, bytes, at: Date.now() + k };
      return addVoiceRec(v).then(r => { if (first) { first = false; playVoiceRec(r.id); } renderSoundsWin(); refreshSoundPanel(); sdbPut(v).catch(keepFail); });
    }).catch(() => toast(`Couldn't read ${file.name} as sound. Try an mp3, wav or ogg.`, 'bad'));
  });
}
function findVoiceRec(id) { for (const k in AUD.voc) { const r = AUD.voc[k].find(x => x.id === id); if (r) return r; } return null; }
function playVoiceRec(id) {
  audioInit(); const r = findVoiceRec(id); if (!r || !AUD.ctx) return;
  if (AUD.ctx.state === 'suspended') AUD.ctx.resume().catch(() => {});
  sndSquelch(r.slot.split(':')[1]); playBuf(r.buf, { bus: AUD.radio, gain: 1.4, delay: 0.06 });
}
function delVoiceRec(id) {
  for (const k in AUD.voc) { const L = AUD.voc[k], i = L.findIndex(x => x.id === id); if (i >= 0) { L.splice(i, 1); if (!L.length) delete AUD.voc[k]; } }
  renderSoundsWin(); refreshSoundPanel(); sdbDel(id).catch(() => {});
}
function setVoiceCap(id, cap) { const r = findVoiceRec(id); if (!r) return; r.cap = String(cap).slice(0, 60); sdbEdit(id, v => { v.cap = r.cap; }).catch(() => {}); }
function previewVoice(key) {
  audioInit(); if (!AUD.ctx) return;
  const [, side, what] = key.split(':'), L = AUD.voc[key];
  if (L && L.length) playVoiceRec(pickRec(L).id);
  else { AUD.sayT = 0; try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* ignore */ } say(((CHATTER[side] || {})[what] || ['…'])[0], side, 1); }
}
function previewSlot(id) {
  audioInit(); if (!AUD.ctx) return;
  if (AUD.ctx.state === 'suspended') AUD.ctx.resume().catch(() => {});
  const syn = {
    blaster: () => sndBlaster(REP, '', 0, 0.8), blasterD: () => sndBlaster(CIS, '', 0, 0.8), heavy: () => sndBlaster(REP, 'heavy', 0, 0.8),
    sniper: () => sndSniper(REP, 0, 0.8), launcher: () => sndCannon(0, 0.5, false), cannon: () => sndCannon(0, 0.8, true), flame: () => sndFlame(0, 0.8),
    saber: () => sndSaber(0, 0.8, false), clash: () => sndSaber(0, 0.8, true), deflect: () => sndDeflect(0, 0.8),
    boomS: () => sndBoom(1, 0, 0.8), boom: () => sndBoom(3, 0, 0.8), whistle: () => sndWhistle(0, 0.8, 1.2), ion: () => sndZap(0, 0.8), smoke: () => sndSmoke(0, 0.8),
    jet: () => sndJet(0, 0.8), heal: () => sndChime(0, 0.7, false), repair: () => sndChime(0, 0.7, true),
  }[id];
  if (!playSmp(id, 0, 0.85)) { if (syn) syn(); else toast('No sound for that yet: load a file for it.'); }
}
function pickFiles(multi, cb, accept) {
  let pick = document.getElementById('snd-file');
  if (!pick) { pick = document.createElement('input'); pick.type = 'file'; pick.id = 'snd-file'; pick.style.display = 'none'; document.body.appendChild(pick); }
  pick.accept = accept || 'audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm';
  pick.multiple = !!multi; pick.value = '';
  pick.onchange = () => { const fs = pick.files ? [...pick.files] : []; if (fs.length) cb(fs); };
  pick.click();
}
// ---- moving your sounds: all of them into one file, and back (another browser, another copy of the game) ----
function bufToB64(ab) { const u = new Uint8Array(ab); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
async function exportSounds() {
  let list = [];
  try { list = await sdbAll(); } catch (e) { list = []; }
  list = list.filter(v => v && v.bytes && (SLOT[v.id] || (v.slot && v.slot.startsWith('v:'))));
  if (!list.length) { toast('No sounds of yours to save yet.'); return; }
  const pack = { format: 'varn-reach-sounds', version: 1, saved: new Date().toISOString(),
    sounds: list.map(v => ({ id: v.id, slot: v.slot || v.id, name: v.name || '', cap: v.cap || '', type: v.type || '', at: v.at || 0, data: bufToB64(v.bytes) })) };
  const json = JSON.stringify(pack), filename = 'varn-reach-sounds.json';
  if (typeof SAVE_DL !== 'undefined' && SAVE_DL) {
    try { await SAVE_DL.save({ filename, data: json }); toast(`Saved ${list.length} sound${list.length > 1 ? 's' : ''} to ${filename}`); }
    catch (e) { const c = e && e.code; toast(c === 'declined' ? 'Download cancelled' : c === 'rate_limited' ? 'A download prompt is already open' : 'Downloads are not available here', c === 'declined' ? '' : 'bad'); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = filename;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  toast(`Saved ${list.length} sound${list.length > 1 ? 's' : ''} to ${filename}`);
}
function importSounds(file) {
  audioInit(); if (!AUD.ctx || !file) return;
  file.text().then(async txt => {
    let pack; try { pack = JSON.parse(txt); } catch (e) { pack = null; }
    if (!pack || pack.format !== 'varn-reach-sounds' || !Array.isArray(pack.sounds)) { toast('That isn\'t a Varn Reach sounds file.', 'bad'); return; }
    let n = 0, skipped = 0;
    for (const s of pack.sounds) {
      try {
        const slot = String(s.slot || ''), bytes = b64ToBuf(String(s.data || ''));
        if (slot.startsWith('v:')) {
          const [, side, what] = slot.split(':'); if (!CHATTER[side] || !CHATTER[side][what]) { skipped++; continue; }
          const L = AUD.voc[slot] || [], id = String(s.id || slot + ':' + Date.now().toString(36) + n);
          if (!L.some(r => r.id === id) && L.length >= VMAX) { skipped++; continue; }
          const v = { id, slot, name: String(s.name || ''), cap: String(s.cap || '').slice(0, 60), type: String(s.type || ''), bytes, at: +s.at || Date.now() };
          await addVoiceRec(v); sdbPut(v).catch(keepFail); n++;
        } else if (SLOT[slot]) {
          const b = await decodeAudio(bytes.slice(0)); AUD.smp[slot] = { buf: tidyBuffer(b), name: String(s.name || ''), custom: true };
          sdbPut({ id: slot, name: String(s.name || ''), type: String(s.type || ''), bytes }).catch(keepFail); n++;
        } else skipped++;
      } catch (e) { skipped++; }
    }
    toast(`Loaded ${n} sound${n === 1 ? '' : 's'}${skipped ? ` (${skipped} skipped)` : ''}.`); renderSoundsWin(); refreshSoundPanel();
  }).catch(() => toast('Couldn\'t read that file.', 'bad'));
}
// ---- the "Your own sounds" window ----
function ownSoundCount(g) {
  if (g === 'REP' || g === 'CIS') return VOICE_CATS.reduce((n, [w]) => n + ((AUD.voc['v:' + g + ':' + w] || []).length), 0);
  if (g) return SND_SLOTS.filter(s => s.g === g && AUD.smp[s.id] && AUD.smp[s.id].custom).length;
  return SND_GROUPS.reduce((n, [k]) => n + ownSoundCount(k), 0);
}
function openSoundsWin(tab) {
  audioInit();
  if (tab) AUD.sndTab = tab;
  let el = document.getElementById('sounds');
  if (!el) {
    el = document.createElement('div'); el.id = 'sounds'; el.className = 'overlay'; document.body.appendChild(el);
    el.addEventListener('mousedown', ev => { if (ev.target === el) closeSoundsWin(); });
    el.addEventListener('click', ev => {
      const b = ev.target.closest('[data-snd]'); if (!b) return; ev.stopPropagation();
      const a = b.dataset.snd, v = b.dataset.v;
      if (a === 'close') closeSoundsWin();
      else if (a === 'tab') { AUD.sndTab = v; renderSoundsWin(true); }
      else if (a === 'play') previewSlot(v);
      else if (a === 'load') pickFiles(false, f => loadOwnSound(v, f[0]));
      else if (a === 'reset') resetOwnSound(v);
      else if (a === 'vplay') previewVoice(v);
      else if (a === 'vadd') pickFiles(true, fs => addOwnVoices(v, fs));
      else if (a === 'rplay') playVoiceRec(v);
      else if (a === 'rdel') delVoiceRec(v);
      else if (a === 'export') exportSounds();
      else if (a === 'import') pickFiles(false, f => importSounds(f[0]), '.json,application/json');
    });
    el.addEventListener('change', ev => { const t = ev.target; if (t && t.dataset && t.dataset.vcap) setVoiceCap(t.dataset.vcap, t.value); });
  }
  renderSoundsWin(true);
}
function closeSoundsWin() { const el = document.getElementById('sounds'); if (el) el.remove(); }
window.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('sounds')) { closeSoundsWin(); e.stopPropagation(); e.preventDefault(); } }, true);
function renderSoundsWin(top) {
  const el = document.getElementById('sounds'); if (!el) return;
  const old = el.querySelector('.sndlist'), scroll = !top && old ? old.scrollTop : 0, tab = AUD.sndTab;
  let h = `<div class="hbox sndbox"><button class="x" data-snd="close" title="Close (Esc)">✕</button><h2>Your own sounds</h2>
    <div class="small">Load sound files (mp3, wav or ogg) from your computer. Anything without a file of yours keeps the game's own sound. ${SDB.ok ? 'The game keeps your files in this browser.' : 'This browser won\'t keep them after you close the game.'}</div>
    <div class="tabs">${SND_GROUPS.map(([g, l]) => { const n = ownSoundCount(g); return `<button class="tab ${tab === g ? 'on' : ''}" data-snd="tab" data-v="${g}">${l}${n ? ` · ${n}` : ''}</button>`; }).join('')}</div><div class="sndlist">`;
  if (tab === 'REP' || tab === 'CIS') {
    h += `<div class="small" style="margin:2px 0 6px">Each callout can have up to ${VMAX} recordings; one is picked at random each time. The words next to a file are what its speech bubble shows. Without recordings, the computer voice says the lines shown.</div>`;
    for (const [w, label, only] of VOICE_CATS) {
      if (only && only !== tab) continue;
      const key = 'v:' + tab + ':' + w, L = AUD.voc[key] || [], lines = (CHATTER[tab] && CHATTER[tab][w]) || [];
      h += `<div class="vrow"><div class="vh"><div><b>${esc(label)}</b><small>${L.length ? `${L.length} recording${L.length > 1 ? 's' : ''}` : lines.map(x => '“' + esc(x) + '”').join('  ')}</small></div><button data-snd="vplay" data-v="${key}" title="Play one">▶</button><button data-snd="vadd" data-v="${key}" ${L.length >= VMAX ? 'disabled' : ''}>Add…</button></div>`;
      for (const r of L) h += `<div class="vf"><input type="text" maxlength="60" value="${esc(r.cap)}" placeholder="${esc(lines[0] || 'Words for the speech bubble')}" data-vcap="${esc(r.id)}" title="What the speech bubble shows"><small title="${esc(r.name)}">${esc(r.name)}</small><button data-snd="rplay" data-v="${esc(r.id)}" title="Play">▶</button><button data-snd="rdel" data-v="${esc(r.id)}" title="Remove">✕</button></div>`;
      h += `</div>`;
    }
  } else {
    for (const sl of SND_SLOTS.filter(s => s.g === tab)) {
      const S = AUD.smp[sl.id], B = sl.fb && AUD.smp[sl.fb] && AUD.smp[sl.fb].custom;
      const st = S && S.custom ? esc(S.name || 'your file') : S ? 'built-in recording' : B ? 'uses ' + esc(SLOT[sl.fb].label) : sl.none ? 'no sound' : 'synthesized';
      h += `<div class="srow2"><div><b>${esc(sl.label)}</b><small title="${S && S.custom ? esc(S.name) : ''}">${st}${sl.hint ? ' · ' + esc(sl.hint) : ''}</small></div><button data-snd="play" data-v="${sl.id}" title="Play it">▶</button><button data-snd="load" data-v="${sl.id}">Load…</button>${S && S.custom ? `<button data-snd="reset" data-v="${sl.id}" title="Back to the game's own sound">✕</button>` : '<span></span>'}</div>`;
    }
  }
  h += `</div><div class="sndfoot"><button data-snd="export" ${ownSoundCount() ? '' : 'disabled'}>Save my sounds to a file</button><button data-snd="import">Load sounds from a file</button><span class="small">All your sounds in one file: to keep a copy, or to move them to another browser or another copy of the game.</span></div></div>`;
  el.innerHTML = h;
  const nl = el.querySelector('.sndlist'); if (nl) nl.scrollTop = scroll;
}

// ---- the sounds ----
// a blaster bolt: a falling zap; clone rifles are deeper and fuller, droid E-5s thin and buzzy
function sndBlaster(side, kind, pan, vol) {
  if (AUD.live > 40) return;
  const c = AUD.ctx, t = c.currentTime + Math.random() * 0.02, v = voice(AUD.sfx, pan, vol);
  const heavy = kind === 'heavy', rep = side === REP;
  const f0 = (rep ? 1250 : 1700) * (heavy ? 0.62 : 1) * (0.92 + Math.random() * 0.16), f1 = f0 * (heavy ? 0.16 : 0.2), dur = heavy ? 0.2 : 0.15;
  const lp = filt('lowpass', rep ? 3200 : 4200, 1.2, v.g);
  const o = osc(rep ? 'sawtooth' : 'square', f0, f1, t, dur, lp);
  if (heavy) osc('sawtooth', f0 * 0.5, f1 * 0.5, t, dur, lp);
  noise(AUD.noiseW, t, 0.03, filt('highpass', 3000, 0.7, v.g));
  envGain(v.g, t, (rep ? 0.32 : 0.26) * (heavy ? 1.3 : 1), 0.004, dur);
  o.onended = v.done;
}
function sndSniper(side, pan, vol) {
  if (AUD.live > 44) return;
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.sfx, pan, vol);
  noise(AUD.noiseW, t, 0.06, filt('highpass', 1800, 0.6, v.g));
  const o = osc('sawtooth', side === REP ? 2400 : 2900, 260, t, 0.32, filt('lowpass', 5200, 2, v.g));
  envGain(v.g, t, 0.5, 0.002, 0.34); o.onended = v.done;
}
// a tank or walker gun: a heavy thump and a crack
function sndCannon(pan, vol, big) {
  if (AUD.live > 44) return;
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.sfx, pan, vol), dur = big ? 0.9 : 0.55;
  noise(AUD.noiseB, t, dur, filt('lowpass', big ? 700 : 900, 0.8, v.g), 1.4);
  const o = osc('sine', big ? 95 : 120, 38, t, dur, v.g);
  noise(AUD.noiseW, t, 0.05, filt('bandpass', 2400, 1, v.g));
  envGain(v.g, t, big ? 0.9 : 0.65, 0.005, dur); o.onended = v.done;
}
// an explosion: a rolling boom, a sub-bass punch, debris crackle on the big ones
function sndBoom(size, pan, vol) {
  if (AUD.live > 46) return;
  const c = AUD.ctx, t = c.currentTime + Math.random() * 0.03, v = voice(AUD.sfx, pan, vol);
  const dur = 0.5 + size * 0.45, lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
  lp.frequency.setValueAtTime(1600 + size * 300, t); lp.frequency.exponentialRampToValueAtTime(140, t + dur); lp.connect(v.g);
  noise(AUD.noiseB, t, dur, lp, 0.9 + Math.random() * 0.3);
  const o = osc('sine', 75 + Math.random() * 15, 28, t, Math.min(1.2, dur), v.g);
  if (size >= 2) noise(AUD.noiseW, t + 0.05, dur * 0.6, filt('bandpass', 3800, 0.8, v.g), 0.6);
  envGain(v.g, t, Math.min(1.1, 0.45 + size * 0.2), 0.008, dur); o.onended = v.done;
}
// a giant creature's roar: two growling saws an octave and a half apart, and breath
function sndRoar(pan, vol) {
  if (AUD.live > 44) return;
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.sfx, pan, vol), dur = 1.7;
  const lp = filt('lowpass', 850, 1.4, v.g);
  const o1 = osc('sawtooth', 74, 46, t, dur, lp), o2 = osc('sawtooth', 111, 70, t, dur, lp);
  const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 23; lg.gain.value = 9; lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency); lfo.start(t); lfo.stop(t + dur);
  noise(AUD.noiseB, t, dur, filt('bandpass', 420, 0.7, v.g), 0.55);
  envGain(v.g, t, 0.9, 0.18, dur); o1.onended = v.done;
}
// a starship screaming down out of orbit: a rising roar of air and a falling tone
function sndFall(pan, vol, dur) {
  if (AUD.live > 44) return;
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.sfx, pan, vol);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(2600, t + dur); lp.connect(v.g);
  noise(AUD.noiseB, t, dur, lp, 0.8);
  const o = osc('sine', 900, 140, t, dur, v.g);
  const g = v.g.gain; g.setValueAtTime(0.0001, t); g.exponentialRampToValueAtTime(0.7, t + dur * 0.9); g.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
  o.onended = v.done;
}
// a shell (or a turbolaser salvo) coming down
function sndWhistle(pan, vol, dur) {
  if (AUD.live > 46) return;
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.sfx, pan, vol);
  const o = osc('sine', 1900, 420, t, dur, v.g);
  const g = v.g.gain; g.setValueAtTime(0.0001, t); g.linearRampToValueAtTime(0.16, t + dur * 0.7); g.exponentialRampToValueAtTime(0.0001, t + dur);
  o.onended = v.done;
}
function sndFlame(pan, vol) {
  if (AUD.live > 44) return;
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.sfx, pan, vol);
  const s = noise(AUD.noiseW, t, 0.4, filt('bandpass', 700 + Math.random() * 300, 0.9, v.g), 0.7);
  envGain(v.g, t, 0.4, 0.05, 0.35); s.onended = v.done;
}
function sndJet(pan, vol) {
  if (AUD.live > 44) return;
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.sfx, pan, vol);
  const s = noise(AUD.noiseW, t, 0.7, filt('bandpass', 500, 1.1, v.g), 0.6);
  envGain(v.g, t, 0.35, 0.08, 0.6); s.onended = v.done;
}
function sndChime(pan, vol, droid) {
  if (AUD.live > 44) return;
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.sfx, pan, vol);
  const o = osc(droid ? 'square' : 'sine', droid ? 660 : 880, droid ? 990 : 1320, t, 0.25, filt('lowpass', 2500, 1, v.g));
  envGain(v.g, t, 0.12, 0.01, 0.3); o.onended = v.done;
}
function sndZap(pan, vol) {
  if (AUD.live > 44) return;
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.sfx, pan, vol);
  const o = osc('sawtooth', 3200, 90, t, 0.6, filt('bandpass', 1500, 3, v.g));
  envGain(v.g, t, 0.35, 0.005, 0.6); o.onended = v.done;
}
// a lightsaber: a swing, or a clash when it meets a blade or a bolt
function sndSaber(pan, vol, clash) {
  if (AUD.live > 44) return;
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.sfx, pan, vol);
  const lp = filt('lowpass', clash ? 2600 : 900, 2, v.g);
  const o = osc('sawtooth', clash ? 160 : 95, clash ? 90 : 150, t, clash ? 0.35 : 0.3, lp);
  osc('sawtooth', clash ? 163 : 97, clash ? 92 : 155, t, 0.3, lp);
  if (clash) noise(AUD.noiseW, t, 0.12, filt('bandpass', 3200, 2, v.g));
  envGain(v.g, t, clash ? 0.4 : 0.22, 0.01, clash ? 0.35 : 0.3); o.onended = v.done;
}
// a blade catching a bolt: a short bright zing
function sndDeflect(pan, vol) {
  if (AUD.live > 44) return;
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.sfx, pan, vol);
  const o = osc('sawtooth', 420, 170, t, 0.16, filt('bandpass', 1800, 1.4, v.g));
  noise(AUD.noiseW, t, 0.05, filt('bandpass', 4200, 1.5, v.g));
  envGain(v.g, t, 0.28, 0.003, 0.17); o.onended = v.done;
}
// a smoke grenade: a pop, then a hiss
function sndSmoke(pan, vol) {
  if (AUD.live > 44) return;
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.sfx, pan, vol);
  osc('sine', 170, 55, t, 0.08, v.g);
  const s = noise(AUD.noiseW, t + 0.03, 0.9, filt('highpass', 1900, 0.5, v.g), 0.8);
  const g = v.g.gain; g.setValueAtTime(0.0001, t); g.linearRampToValueAtTime(0.3, t + 0.01); g.exponentialRampToValueAtTime(0.09, t + 0.12); g.linearRampToValueAtTime(0.07, t + 0.5); g.exponentialRampToValueAtTime(0.0001, t + 0.95);
  s.onended = v.done;
}
function sndClick() {
  if (audioMuted()) return;
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.sfx, 0, 1);
  const o = osc('square', 1800, 900, t, 0.03, filt('lowpass', 3000, 1, v.g)); envGain(v.g, t, 0.05, 0.001, 0.04); o.onended = v.done;
}
// a radio squelch before a callout
function sndSquelch(side) {
  const c = AUD.ctx, t = c.currentTime, v = voice(AUD.radio, 0, 1);
  const s = noise(AUD.noiseW, t, 0.12, filt('bandpass', side === REP ? 1700 : 2300, 2.5, v.g));
  osc('square', side === REP ? 1100 : 1450, 0, t, 0.05, filt('lowpass', 2000, 1, v.g));
  envGain(v.g, t, 0.18, 0.004, 0.12); s.onended = v.done;
}
// a gunship or fighter going over: an engine drone that follows the craft across the screen
function engineFor(a) {
  const c = AUD.ctx, v = voice(AUD.sfx, 0, 0);
  const heavy = a.kind === 'laat' || a.kind === 'hmp';
  const lp = filt('lowpass', heavy ? 520 : 900, 0.9, v.g);
  const s = c.createBufferSource(); s.buffer = AUD.noiseB; s.loop = true; s.playbackRate.value = heavy ? 1.2 : 1.8; s.connect(lp); s.start();
  const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = heavy ? 62 : 110; o.connect(filt('lowpass', 300, 1, v.g)); o.start();
  return { v, s, o, heavy };
}

// ---- placing a sound: where it is on screen, and how close the camera is ----
function audPlace(x, y, z) {
  if (V.scene !== 'iso') return null;
  const [sx, sy] = isoToScreen(x, y, z || 0);
  const dx = (sx - V.cw / 2) / (V.cw / 2), dy = (sy - V.ch / 2) / (V.ch / 2);
  const off = Math.max(0, Math.hypot(dx * 0.9, dy) - 1.05);
  const zoom = clamp(0.22 + V.cam.iso.s * 0.42, 0.2, 1);
  const g = zoom / (1 + off * 4);
  if (g < 0.03) return null;
  return { pan: clamp(dx * 0.85, -1, 1), g };
}

// ---- every frame: turn what happened in the battle into sound ----
function audioTick(dt) {
  if (!AUD.ctx || AUD.ctx.state !== 'running') return;
  const muted = audioMuted(), hb = typeof hotBattle === 'function' ? hotBattle() : null, tac = hb && hb.tac;
  const now = AUD.ctx.currentTime;
  // ambience: battle rumble (louder the more is going on), wind by the world's weather, rain when it rains
  let rumble = 0, wind = 0, rain = 0;
  if (tac && V.scene === 'iso') {
    rumble = clamp(AUD.heat / 40, 0.05, 0.6) * (0.55 + 0.45 * clamp(1.2 - V.cam.iso.s * 0.35, 0.3, 1));
    const wx = typeof weatherNow === 'function' ? weatherNow(hb.planetId) : null; const kind = wx && wx.kind || '';
    wind = kind === 'Sandstorm' || kind === 'Ash storm' ? 0.34 : kind === 'Fog' ? 0.04 : 0.07; rain = kind === 'Monsoon' ? 0.26 : kind === 'Acid rain' ? 0.18 : 0;
  } else if (V.scene === 'planet' || V.scene === 'orbit') {
    const n = Object.values(W.battles).filter(b => b.status === 'active' && b.planetId === V.planetId).length;
    rumble = n ? 0.06 + Math.min(0.12, n * 0.03) : 0; wind = 0.03;
  }
  if (muted) rumble = wind = rain = 0;
  const L = AUD.loops;
  if (L.rumble) { L.rumble.g.gain.setTargetAtTime(rumble, now, 0.5); L.wind.g.gain.setTargetAtTime(wind, now, 0.8); L.rain.g.gain.setTargetAtTime(rain, now, 0.8); }
  AUD.heat *= Math.pow(0.5, dt / 1.5);
  if (!tac || V.scene !== 'iso') { stopEngines(); stopHums(); AUD.lastT = -1; AUD.lastBid = null; return; }
  if (AUD.lastBid !== hb.id || AUD.lastT > tac.t) { AUD.lastBid = hb.id; AUD.lastT = tac.t; AUD.prev.clear(); AUD.stPrev.clear(); return; }   // a new battle: don't replay its history
  const t0 = AUD.lastT; AUD.lastT = tac.t;
  if (muted) { stopEngines(); stopHums(); chatterScan(tac, hb, t0, true); return; }
  // shots: the closest few of what was fired since last frame
  const shots = [];
  for (const b of tac.fx.bolts) {
    if (b.t0 <= t0) continue;
    AUD.heat += b.heavy ? 1.5 : 0.4;
    const P = audPlace(b.x0, b.y0, b.z0); if (!P) continue;
    shots.push({ b, P });
  }
  shots.sort((a, c) => c.P.g - a.P.g);
  let n = 0;
  for (const { b, P } of shots) {
    if (++n > 7) break;
    const w = b.w ? WPN[b.w] : null;
    if (b.lob && b.mortar) sfx('launcher', P.pan, P.g * 0.75, () => sndCannon(P.pan, P.g * 0.45, false), 0.78);
    else if (b.lob) sfx('launcher', P.pan, P.g * 0.6, () => sndCannon(P.pan, P.g * 0.35, false));
    else if (b.aa) sfx('heavy', P.pan, P.g * 0.5, () => sndBlaster(b.side, 'heavy', P.pan, P.g * 0.5));
    else if (w && w.snipe) sfx('sniper', P.pan, P.g, () => sndSniper(b.side, P.pan, P.g));
    else if (w && w.salvo) sfx('cannon', P.pan, P.g * 0.6, () => sndCannon(P.pan, P.g * 0.6, false), 1.1);
    else if (b.heavy && w && w.at) sfx('cannon', P.pan, P.g, () => sndCannon(P.pan, P.g, w.dmg > 400), w.dmg > 400 ? 0.85 : 1);
    else if (b.heavy && !w) sfx('cannon', P.pan, P.g * 0.8, () => sndCannon(P.pan, P.g * 0.8, false));
    else if (w && w.heavy) sfx('heavy', P.pan, P.g * 0.8, () => sndBlaster(b.side, 'heavy', P.pan, P.g * 0.8));
    else sfx(b.side === REP ? 'blaster' : 'blasterD', P.pan, P.g * 0.7, () => sndBlaster(b.side, '', P.pan, P.g * 0.7));
  }
  // explosions and other bursts
  let m = 0;
  for (const e of tac.fx.booms) {
    if (e.t0 <= t0) continue;
    const P = audPlace(e.x, e.y, groundH(tac.map, e.x, e.y));
    if (e.kind === 'big' || e.kind === 'med') AUD.heat += e.kind === 'big' ? 6 : 2.5;
    if (!P || ++m > 6) continue;
    if (e.kind === 'big' || e.kind === 'med') {
      const sz = e.kind === 'big' ? Math.min(4, e.r) : Math.max(0.8, e.r), small = sz < 2.6;
      sfx(small ? 'boomS' : 'boom', P.pan, P.g * Math.min(1.2, 0.55 + sz * 0.18), () => sndBoom(sz, P.pan, P.g), small && !AUD.smp.boomS ? 1.12 : 1);
    }
    else if (e.kind === 'rally') { sfx('rally', P.pan, P.g, null); const u = nearestAt(tac, REP, e.x, e.y); if (u) chatter(REP, 'rally', u, tac); }
    else if (e.kind === 'flame') { if (Math.random() < 0.25) sfx('flame', P.pan, P.g * 0.8, () => sndFlame(P.pan, P.g * 0.8)); }
    else if (e.kind === 'jet') sfx('jet', P.pan, P.g, () => sndJet(P.pan, P.g));
    else if (e.kind === 'heal' || e.kind === 'repair') sfx(e.kind, P.pan, P.g * 0.7, () => sndChime(P.pan, P.g * 0.7, e.kind === 'repair'));
    else if (e.kind === 'ion') sfx('ion', P.pan, P.g, () => sndZap(P.pan, P.g));
    else if (e.kind === 'push') sfx('boom', P.pan, P.g * 0.6, () => sndBoom(1.2, P.pan, P.g * 0.7), 1.2);
  }
  // grenades leaving a trooper's hand (frag, ion, smoke)
  if (AUD.smp.throw) for (const p of tac.pending) {
    if ((p.kind !== 'grenade' && p.kind !== 'iongren' && p.kind !== 'smoke') || AUD.thrown.has(p)) continue;
    AUD.thrown.add(p);
    const x = p.sx !== undefined ? p.sx : p.x, y = p.sy !== undefined ? p.sy : p.y, P = audPlace(x, y, groundH(tac.map, x, y));
    if (P) playSmp('throw', P.pan, P.g);
  }
  // smoke popping where it lands
  for (const c of tac.fx.smoke) {
    if (AUD.smokeSeen.has(c)) continue; AUD.smokeSeen.add(c);
    if (c.t0 < t0) continue;
    const P = audPlace(c.x, c.y, groundH(tac.map, c.x, c.y)); if (P) sfx('smoke', P.pan, P.g * 0.8, () => sndSmoke(P.pan, P.g * 0.8));
  }
  // troopers hit and killed, droids knocked out and destroyed (only with files for them: none by default)
  let hk = 0;
  const hurt = AUD.smp.hitC || AUD.smp.dieC || AUD.smp.hitD || AUD.smp.dieD;
  for (const u of tac.units) {
    if (!u.T.inf || u.T.hero) continue;
    const was = AUD.stPrev.get(u.id); if (was === u.st) continue;
    AUD.stPrev.set(u.id, u.st);
    if (!hurt || was === undefined || hk >= 3) continue;
    const id = u.st === ST_OFF ? (u.side === REP ? 'hitC' : 'hitD') : u.st === ST_DEAD ? (u.side === REP ? 'dieC' : 'dieD') : null;
    if (!id || !AUD.smp[id]) continue;
    const P = audPlace(u.x, u.y, groundH(tac.map, u.x, u.y)); if (!P) continue;
    playSmp(id, P.pan, P.g * 0.85); hk++;
  }
  // a giant creature roaring; a starship screaming down out of the sky
  const Bs = tac.beast;
  if (Bs && Bs.task && Bs.task.roared > (AUD.roarT || -1) && Bs.task.roared <= tac.t) { AUD.roarT = Bs.task.roared; const P = audPlace(Bs.x, Bs.y, groundH(tac.map, Bs.x, Bs.y)); if (P) sndRoar(P.pan, Math.min(1, P.g * 1.4)); }
  if (Bs && Bs.task && Bs.task.swingT > (AUD.swipeT || -1) && Bs.task.swingT <= tac.t) { AUD.swipeT = Bs.task.swingT; const P = audPlace(Bs.x, Bs.y, 0); if (P) sndBoom(1.4, P.pan, P.g * 0.7); }
  if (tac.crash && !tac.crash.hit && AUD.crashSeen !== tac.crash) { AUD.crashSeen = tac.crash; sndFall(0, 0.85, Math.max(1, tac.crash.t1 - tac.t)); }
  // shells and orbital fire on the way down: a whistle a second before they land
  for (const p of tac.pending) {
    if (AUD.whistled.has(p) || (p.kind !== 'shell' && p.kind !== 'orbital' && p.kind !== 'mshell')) continue;
    const left = p.at - tac.t; if (left > 1.3 || left < 0.2) continue;
    AUD.whistled.add(p);
    const P = audPlace(p.x, p.y, 0); if (P) { const gv = P.g * (p.kind === 'orbital' ? 1 : p.kind === 'mshell' ? 0.45 : 0.6); sfx('whistle', P.pan, gv, () => sndWhistle(P.pan, gv, left), 1, left); }
  }
  // lightsabers: a swing when a hero strikes, a clash when a Jedi meets an acolyte
  for (const u of tac.units) {
    if (!u.T.hero || u.st !== ST_ALIVE) continue;
    const prev = AUD.prev.get(u.id) || {};
    if (u.swingT && u.swingT > t0 && u.swingT !== prev.swing) { const P = audPlace(u.x, u.y, groundH(tac.map, u.x, u.y)); if (P) { const cl = !!(u.tgt && u.tgt.T && u.tgt.T.hero); sfx(cl ? 'clash' : 'saber', P.pan, P.g, () => sndSaber(P.pan, P.g, cl)); } }
    // a bolt caught on the blade (at most a few a second, or a firefight turns into one long buzz)
    const nowR = performance.now() / 1000;
    if (u.deflT && u.deflT > t0 && u.deflT !== prev.defl && nowR - (prev.deflR || 0) > 0.14) { prev.deflR = nowR; const P = audPlace(u.x, u.y, groundH(tac.map, u.x, u.y)); if (P) sfx('deflect', P.pan, P.g * 0.8, () => sndDeflect(P.pan, P.g * 0.8)); }
    prev.swing = u.swingT; prev.defl = u.deflT; AUD.prev.set(u.id, prev);
  }
  enginesTick(tac);
  chatterScan(tac, hb, t0, false);
}
// gunships and fighters over this battle
function enginesTick(tac) {
  const seen = new Set();
  for (const a of tac.air) {
    seen.add(a);
    let e = AUD.eng.get(a);
    const P = audPlace(a.x, a.y, (a.z || 4) * 0.6);
    if (!e) { if (!P) continue; if (AUD.eng.size >= 6) continue; e = engineFor(a); AUD.eng.set(a, e); }
    const g = P ? P.g * (e.heavy ? 0.3 : 0.22) : 0, c = AUD.ctx;
    e.v.g.gain.setTargetAtTime(g, c.currentTime, 0.15);
    if (e.v.out.pan) e.v.out.pan.setTargetAtTime(P ? P.pan : 0, c.currentTime, 0.1);
  }
  for (const [a, e] of AUD.eng) if (!seen.has(a)) { killLoop(e); AUD.eng.delete(a); }
}
function killLoop(e) { const c = AUD.ctx; try { e.v.g.gain.setTargetAtTime(0, c.currentTime, 0.2); e.s.stop(c.currentTime + 0.8); e.o.stop(c.currentTime + 0.8); setTimeout(e.v.done, 900); } catch (x) { /* ignore */ } }
function stopEngines() { for (const e of AUD.eng.values()) killLoop(e); AUD.eng.clear(); }
function stopHums() { AUD.hum.clear(); }

// ============================================================================
// Radio chatter: short callouts from troops on screen. You hear your own side's radio; the enemy's only when
// the camera is close. Each shows as a speech bubble over the trooper who said it.
// ============================================================================
const CHATTER = {
  REP: {
    contact: ['Contact!', 'Clankers, dead ahead!', 'Droids spotted!', 'Enemy contact!'],
    grenade: ['Grenade!', 'Frag out!', 'Fire in the hole!'],
    medic: ['Medic!', 'Man down, need a medic!'],
    down: ['Trooper down!', 'We lost one!', 'Man down!'],
    incoming: ['Incoming!', 'Take cover!', 'Scatter!'],
    air: ['Air support inbound!', 'Gunships on the way!'],
    tank: ['Tank!', 'Armor! Get the rockets up!'],
    jedi: ['Dark Jedi!', 'Watch out, a Sith!'],
    smoke: ['Smoke out!', 'Popping smoke!'],
    reserve: ['Reinforcements moving up!', 'Fresh troops coming in!'],
    retreat: ['Fall back!', 'Pull back, pull back!'],
    kill: ['Target down.', 'Got one!', 'Clanker down!'],
    flame: ['Flamer! Keep your distance!'],
    rally: ['On me! Regroup!', 'Hold the line!', 'Form up on me!'],
    infil: ["Those aren't clones!", 'Infiltrators! Droids in our armour!', 'Wait — that trooper is a droid!'],
    ack: ['Copy that.', 'Yes, sir!', 'Moving.', 'Roger that.'],
  },
  CIS: {
    contact: ['Enemy sighted.', 'Clones! Blast them!', 'Contact, roger roger.'],
    grenade: ['Grenade!', 'Thermal detonator!'],
    medic: ['Repair droid!', 'I need a repair!'],
    down: ['Unit down.', 'Uh oh.'],
    incoming: ['Uh oh.', 'Incoming!', 'Run!'],
    air: ['Air support, roger roger.'],
    tank: ['Enemy armor.', 'Walker! Walker!'],
    jedi: ['Jedi! Jedi!', "It's a Jedi!"],
    smoke: ['Deploying smoke.'],
    reserve: ['Reinforcements, roger roger.'],
    retreat: ['Retreat! Retreat!'],
    kill: ['Target eliminated.', 'Got one.'],
    flame: ['Flame trooper! Back! Back!'],
    ack: ['Roger, roger.', 'Roger, roger.', 'Affirmative.'],
  },
};
const CHAT_CD = { infil: 20, rally: 6, contact: 14, grenade: 6, medic: 7, down: 7, incoming: 5, air: 18, tank: 22, jedi: 30, smoke: 10, reserve: 20, retreat: 15, kill: 9, flame: 20, ack: 1.5 };
// how chatty the troops are: each callout's own wait is stretched, there's a pause between any two lines, and a cap a minute
const CHAT_LVL = { off: { cd: 2.6, gap: 5.5, perMin: 7 }, low: { cd: 2.6, gap: 5.5, perMin: 7 }, normal: { cd: 1.3, gap: 2.6, perMin: 16 } };
function chatLevel() { return CHAT_LVL[AUD.set.chatter] || CHAT_LVL.low; }
function mySide() { return PL.observer ? (viewSide() || REP) : PL.side; }
// say a line: a bubble over the trooper (when there is one on screen); your own side over the radio, the enemy only
// when his trooper is on screen, from where he stands
function chatter(side, what, u, tac, force) {
  const key = side + what, nowR = performance.now() / 1000, CL = chatLevel();
  if (!force && AUD.said[key] && nowR - AUD.said[key] < (CHAT_CD[what] || 8) * CL.cd) return false;
  if (!force && nowR - AUD.chatT < CL.gap * (what === 'ack' ? 0.5 : 1)) return false;
  AUD.chatQ = AUD.chatQ.filter(t => nowR - t < 60);
  if (!force && AUD.chatQ.length >= CL.perMin) return false;
  const lines = CHATTER[side][what]; if (!lines) return false;
  const mine = side === mySide();
  // the enemy: only a trooper on screen is heard (and seen saying it)
  const P = u && tac && V.scene === 'iso' ? audPlace(u.x, u.y, groundH(tac.map, u.x, u.y)) : null;
  if (!mine && (!P || P.g < 0.12)) return false;
  AUD.said[key] = nowR; AUD.chatT = nowR; AUD.chatQ.push(nowR);
  // the player's own recordings for this callout, if any (the bubble shows the words given for that file)
  const L = voiceRecs(side, what), rec = L ? pickRec(L) : null;
  const text = rec ? (rec.cap || lines[0]) : lines[(Math.random() * lines.length) | 0];
  if (u && tac) AUD.bubbles.push({ id: u.id, side, text, t0: nowR, x: u.x, y: u.y });
  if (AUD.bubbles.length > 10) AUD.bubbles.shift();
  if (AUD.set.chatter === 'off') return true;
  if (mine) { if (rec) sayRec(rec, side, 1, P ? P.pan * 0.6 : 0); else say(text, side, 1); }
  else { const vol = clamp(P.g * 1.15, 0.25, 1); if (rec) sayRec(rec, side, vol, P.pan, true); else say(text, side, vol, true); }
  return true;
}
function pickVoices() {
  try { AUD.voxList = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)); } catch (e) { AUD.voxList = []; }
  const L = AUD.voxList, male = L.find(v => /male|daniel|david|alex|fred|guy|george|ryan|mark|aaron/i.test(v.name) && !/female/i.test(v.name));
  AUD.vox = { REP: male || L[0] || null, CIS: L.find(v => /google us english|samantha|zira|female/i.test(v.name)) || L[1] || L[0] || null };
}
function say(text, side, vol, near) {
  if (!AUD.set.voices || audioMuted() || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  const nowR = performance.now() / 1000;
  if (nowR - AUD.sayT < 1.2 || nowR < (AUD.voxUntil || 0)) return;   // one voice at a time
  try {
    if (speechSynthesis.speaking || speechSynthesis.pending) return;
    AUD.sayT = nowR;
    if (!near) sndSquelch(side);   // (the enemy, heard where he stands: no radio click)
    const u = new SpeechSynthesisUtterance(text);
    if (AUD.vox && AUD.vox[side]) u.voice = AUD.vox[side];
    // clones: low and clipped; battle droids: high, fast and flat
    u.pitch = side === REP ? 0.72 : 1.9; u.rate = side === REP ? 1.08 : 1.3; u.volume = clamp(AUD.set.vol * (vol || 1), 0, 1);
    setTimeout(() => { try { speechSynthesis.speak(u); } catch (e) { /* ignore */ } }, 90);
  } catch (e) { /* speech not available */ }
}
// watch the battle for things worth a callout (four times a second)
function chatterScan(tac, hb, t0, quiet) {
  const nowR = performance.now() / 1000;
  if (nowR - AUD.scanT < 0.25) return; AUD.scanT = nowR;
  if (V.cam.iso.s < 0.55 && V.level >= 3) return;          // too far out to hear anyone
  const onScreen = u => { const [sx, sy] = isoToScreen(u.x, u.y, groundH(tac.map, u.x, u.y)); return sx > 40 && sx < V.cw - 40 && sy > 60 && sy < V.ch - 60; };
  const me = mySide();
  for (const u of tac.units) {
    if (u.T.struct) continue;
    const p = AUD.prev.get(u.id) || {};
    const st = u.st;
    if (p.st !== undefined && p.st !== st && onScreen(u)) {
      if (st === ST_OFF && u.T.inf) chatter(u.side, 'medic', u, tac);
      else if (st === ST_DEAD && u.T.inf && !u.T.hero) { const mate = nearestMate(tac, u); if (mate) chatter(u.side, 'down', mate, tac); }
      else if (st === ST_DEAD && u.T.veh) { const foeMate = nearestFoe(tac, u); if (foeMate) chatter(foeMate.side, 'kill', foeMate, tac); }
    }
    if (u.dodge && st === ST_ALIVE && u.dodge !== p.dodge && onScreen(u)) chatter(u.side, 'incoming', u, tac);
    p.st = st; p.dodge = u.dodge; AUD.prev.set(u.id, p);
  }
  // a squad on screen given a new order says so: the enemy's within earshot, and your own squad
  for (const g of tac.groups.values()) {
    if (g.offmap || !g.order || GK[g.kind].veh) continue;
    const k = g.order.type + ((g.order.x / 6) | 0) + ':' + ((g.order.y / 6) | 0), was = AUD.ordSeen.get(g.id);
    if (was === k) continue; AUD.ordSeen.set(g.id, k);
    if (was === undefined || (g.side === me && g.id !== PL.grpId) || Math.random() < 0.4) continue;
    const u = g.members.find(x => x.st === ST_ALIVE && x.T.inf && !x.T.hero && onScreen(x)); if (u) { chatter(g.side, 'ack', u, tac); break; }
  }
  // grenades and missiles going out from troops on screen
  for (const b of tac.fx.bolts) if (b.lob && !b.mortar && b.t0 > t0 - 0.3 && !b.said) { b.said = 1; const u = nearestAt(tac, b.side, b.x0, b.y0); if (u && u.T.inf && onScreen(u)) { chatter(b.side, 'grenade', u, tac); break; } }
  // first contact, armor and Jedi in sight
  for (const side of SIDES) {
    const sp = tac.spotted[side].filter(e => e.st === ST_ALIVE && !e.T.struct);
    const n = sp.length, was = AUD.spotN[side] || 0; AUD.spotN[side] = n;
    if (n > 0 && was === 0) { const u = sideOnScreen(tac, side, onScreen); if (u) chatter(side, 'contact', u, tac); }
    const veh = sp.find(e => e.T.veh && onScreen(e)); if (veh) { const u = nearestAt(tac, side, veh.x, veh.y); if (u && onScreen(u) && Math.hypot(u.x - veh.x, u.y - veh.y) < 30) chatter(side, 'tank', u, tac); }
    const hero = sp.find(e => e.T.hero && onScreen(e)); if (hero) { const u = nearestAt(tac, side, hero.x, hero.y); if (u && !u.T.hero && onScreen(u) && Math.hypot(u.x - hero.x, u.y - hero.y) < 24) chatter(side, 'jedi', u, tac); }
    const fl = tac.flamers && tac.flamers[side] && tac.flamers[side].find(f => f.st === ST_ALIVE && onScreen(f)); if (fl) { const u = nearestAt(tac, side, fl.x, fl.y); if (u && !u.T.hero && Math.hypot(u.x - fl.x, u.y - fl.y) < 12) chatter(side, 'flame', u, tac); }
  }
  // gunships called in, smoke thrown, reserves committed
  const myAir = tac.air.filter(a => a.side === me && a.mode === 'strike').length;
  if (myAir > AUD.airN) { const u = sideOnScreen(tac, me, onScreen); chatter(me, 'air', u, tac); }
  AUD.airN = myAir;
  if (tac.fx.smoke.length > AUD.smokeN) { const c = tac.fx.smoke[tac.fx.smoke.length - 1]; const u = c && nearestAt(tac, c.side || me, c.x, c.y); if (u && onScreen(u)) chatter(u.side, 'smoke', u, tac); }
  AUD.smokeN = tac.fx.smoke.length;
  if (typeof resWaiting === 'function') { const r = resWaiting(tac, me).length; if (AUD.resN !== null && r < AUD.resN) chatter(me, 'reserve', sideOnScreen(tac, me, onScreen), tac); AUD.resN = r; }
  // a squad falling back
  for (const g of tac.groups.values()) if (g.side === me && g.order && g.order.type === 'retreat' && !g.saidRetreat) { g.saidRetreat = 1; const u = g.members.find(x => x.st === ST_ALIVE && onScreen(x)); if (u) chatter(me, 'retreat', u, tac); }
  if (quiet) return;
}
function nearestAt(tac, side, x, y) { let b = null, bd = 1e9; for (const u of tac.units) if (u.side === side && u.st === ST_ALIVE && !u.T.struct) { const d = (u.x - x) ** 2 + (u.y - y) ** 2; if (d < bd) { bd = d; b = u; } } return b; }
function nearestMate(tac, v) { let b = null, bd = 64; for (const u of tac.units) if (u !== v && u.side === v.side && u.st === ST_ALIVE && u.T.inf) { const d = (u.x - v.x) ** 2 + (u.y - v.y) ** 2; if (d < bd) { bd = d; b = u; } } return b; }
function nearestFoe(tac, v) { let b = null, bd = 900; for (const u of tac.units) if (u.side !== v.side && u.st === ST_ALIVE && !u.T.struct) { const d = (u.x - v.x) ** 2 + (u.y - v.y) ** 2; if (d < bd) { bd = d; b = u; } } return b; }
function sideOnScreen(tac, side, onScreen) { for (const u of tac.units) if (u.side === side && u.st === ST_ALIVE && u.T.inf && !u.T.hero && onScreen(u)) return u; return null; }

// speech bubbles over whoever spoke (drawn by the battle renderer)
function drawChatter(ctx, tac, s) {
  if (!AUD.bubbles.length) return;
  const nowR = performance.now() / 1000;
  AUD.bubbles = AUD.bubbles.filter(b => nowR - b.t0 < 2.4);
  ctx.save(); ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const b of AUD.bubbles) {
    const u = tac.units.find(x => x.id === b.id); const x = u ? u.x : b.x, y = u ? u.y : b.y;
    const [sx, sy0] = isoToScreen(x, y, groundH(tac.map, x, y)); const sy = sy0 - 26 * Math.max(0.6, s) - 10;
    const a = clamp(Math.min((nowR - b.t0) * 6, (2.4 - (nowR - b.t0)) * 2.5), 0, 1);
    const w = ctx.measureText(b.text).width + 14;
    ctx.globalAlpha = a;
    ctx.fillStyle = b.side === REP ? 'rgba(232,242,255,0.94)' : 'rgba(255,236,224,0.94)';
    ctx.strokeStyle = b.side === REP ? '#4f8fd0' : '#c8563c'; ctx.lineWidth = 1.2;
    roundRectPath(ctx, sx - w / 2, sy - 10, w, 20, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - 4, sy + 10); ctx.lineTo(sx, sy + 16); ctx.lineTo(sx + 4, sy + 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#17202b'; ctx.fillText(b.text, sx, sy + 0.5);
  }
  ctx.restore();
}
function roundRectPath(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// orders the player gives get a reply on the radio
if (typeof sendOrder === 'function') {
  const _sendOrder = sendOrder;
  sendOrder = function (side, fromLvl, text, apply, opt) {
    const r = _sendOrder.apply(this, arguments);
    try { if (opt && opt.player && !PL.observer) { const hb = hotBattle(); chatter(side, 'ack', null, hb && hb.tac); } } catch (e) { /* ignore */ }
    return r;
  };
}

// ---- the sound settings popover (the speaker button in the top bar) ----
function soundPanelHTML() {
  return `<div class="ph">Sound</div>
    <label class="srow">Volume <input type="range" id="snd-vol" min="0" max="100" value="${Math.round(AUD.set.vol * 100)}"></label>
    <label class="srow"><input type="checkbox" id="snd-mute" ${AUD.set.mute ? 'checked' : ''}> Mute everything</label>
    <div class="srow">Chatter <span class="qrow">${[['off', 'Off'], ['low', 'Low'], ['normal', 'Normal']].map(([k, t]) => `<button data-chat="${k}" class="${(AUD.set.chatter || 'low') === k ? 'on' : ''}">${t}</button>`).join('')}</span></div>
    <div class="small">Sounds come from what's on screen: zoom in to hear the fighting up close. Your own side talks over the radio; the enemy you hear only when his troops are on screen, from where they stand.</div>
    ${ownSoundsHTML()}
    ${typeof musicPanelHTML === 'function' ? musicPanelHTML() : ''}
    <div class="ph" style="margin-top:10px">Graphics</div>
    <div class="qrow">${['high', 'med', 'low'].map(q => `<button data-act="gfx-q" data-v="${q}" class="${GFX.q === q ? 'on' : ''}">${{ high: 'High', med: 'Medium', low: 'Low' }[q]}</button>`).join('')}</div>
    <label class="srow"><input type="checkbox" id="gfx-auto" ${GFX.auto ? 'checked' : ''}> Lower it by itself if the game slows down</label>
    <div class="srow">Battle size <span class="qrow">${Object.entries(BATTLE_SIZES).map(([k, B]) => `<button data-act="bsize" data-v="${k}" class="${BATTLE_SIZE === k ? 'on' : ''}">${B.name}</button>`).join('')}</span></div>
    <div class="small">How many figures stand on the field at once — Small is about 30–40 a side, each standing for more men. Fewer runs smoother; the rest wait in reserve and march in. From the next battle you enter.</div>
    <div class="small">Low is the original flat look, and the fastest. ${Math.round(GFX.fps)} frames a second right now.</div>`;
}
// your own sounds: a line in the popover; the list itself is a window of its own
function ownSoundsHTML() {
  const n = ownSoundCount();
  return `<div class="ownrow"><button class="act" data-own-open="1">Your own sounds…</button><span class="small">${n ? `${n} file${n > 1 ? 's' : ''} of yours in use` : 'weapons, gear and every voice callout'}</span></div>`;
}
function refreshSoundPanel() {
  const el = document.getElementById('sndpanel'); if (!el) return;
  const top = el.scrollTop; el.remove(); toggleSoundPanel(); const n = document.getElementById('sndpanel'); if (n) n.scrollTop = top;
}
function toggleSoundPanel() {
  audioInit();
  let el = document.getElementById('sndpanel');
  if (el) { el.remove(); return; }
  el = document.createElement('div'); el.id = 'sndpanel'; el.className = 'pan'; el.innerHTML = soundPanelHTML();
  document.body.appendChild(el);
  const vol = el.querySelector('#snd-vol'), mute = el.querySelector('#snd-mute');
  vol.oninput = () => { setAudioVolume(vol.value / 100); if (AUD.set.mute && vol.value > 0) { AUD.set.mute = false; mute.checked = false; setAudioVolume(vol.value / 100); } updateSoundBtn(); };
  mute.onchange = () => { AUD.set.mute = mute.checked; setAudioVolume(AUD.set.vol); updateSoundBtn(); };
  const au = el.querySelector('#gfx-auto'); if (au) au.onchange = () => { GFX.auto = au.checked; try { localStorage.setItem('vr_gfx', JSON.stringify({ q: GFX.q, auto: GFX.auto })); } catch (e) { /* ignore */ } };
  for (const b of el.querySelectorAll('[data-chat]')) b.onclick = (ev) => { ev.stopPropagation(); AUD.set.chatter = b.dataset.chat; AUD.set.voices = b.dataset.chat !== 'off'; saveAudioSettings(); if (b.dataset.chat === 'off' && window.speechSynthesis) try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } for (const o of el.querySelectorAll('[data-chat]')) o.classList.toggle('on', o === b); };
  const own = el.querySelector('[data-own-open]'); if (own) own.onclick = (ev) => { ev.stopPropagation(); el.remove(); openSoundsWin(); };
  if (typeof musicPanelBind === 'function') musicPanelBind(el);
}
function updateSoundBtn() { const b = document.getElementById('sndbtn'); if (b) b.textContent = AUD.set.mute || AUD.set.vol <= 0.001 ? '🔇' : '🔊'; }
setTimeout(updateSoundBtn, 0);
