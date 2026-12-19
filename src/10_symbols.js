// ============================================================================
//  MAP SYMBOLS — NATO-style unit counters (APP-6 inspired): Republic units use
//  the rectangle frame, Separatist units the diamond frame.
// ============================================================================
const FONT_C = '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", sans-serif';
const FONT_B = '"Barlow", "Segoe UI", Roboto, sans-serif';

function framePath(ctx, side, x, y, w, h) {
  ctx.beginPath();
  if (side === CIS) { ctx.moveTo(x, y - h * 0.62); ctx.lineTo(x + w * 0.56, y); ctx.lineTo(x, y + h * 0.62); ctx.lineTo(x - w * 0.56, y); ctx.closePath(); }
  else ctx.rect(x - w / 2, y - h / 2, w, h);
}

function drawCounter(ctx, x, y, w, o) {
  const side = o.side, S = FAC[side];
  const h = w * 0.66;
  ctx.save();
  ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
  // drop shadow
  if (!o.flat) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; framePath(ctx, side, x + 1.5, y + 2, w, h); ctx.fill(); }
  framePath(ctx, side, x, y, w, h);
  ctx.fillStyle = o.dim ? S.fillDim : S.fill;
  ctx.fill();
  ctx.lineWidth = o.sel ? 2.5 : Math.max(1, w / 26);
  ctx.strokeStyle = o.sel ? '#ffffff' : '#0b1118';
  if (o.est) ctx.setLineDash([3, 2]);
  ctx.stroke();
  ctx.setLineDash([]);
  // symbol inside
  const iw = side === CIS ? w * 0.5 : w * 0.82, ih = side === CIS ? h * 0.52 : h * 0.78;
  ctx.strokeStyle = '#0b1118'; ctx.fillStyle = '#0b1118';
  ctx.lineWidth = Math.max(1, w / 24);
  drawSymbolGlyph(ctx, o.sym || 'inf', x, y, iw, ih);
  // echelon mark above
  if (o.ech) {
    ctx.font = `700 ${Math.max(8, w * 0.32)}px ${FONT_C}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#e8eef5';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2.5;
    const ey = y - (side === CIS ? h * 0.64 : h / 2) - 1;
    ctx.strokeText(ECH_MARK[o.ech], x, ey); ctx.fillText(ECH_MARK[o.ech], x, ey);
  }
  // strength bar
  if (o.str !== undefined && o.str !== null) {
    const bw = w, by = y + (side === CIS ? h * 0.66 : h / 2) + 2;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - bw / 2, by, bw, 3.5);
    ctx.fillStyle = strColor(o.str); ctx.fillRect(x - bw / 2, by, bw * clamp(o.str, 0, 1), 3.5);
  }
  // label
  if (o.label) {
    ctx.font = `600 ${Math.max(10, w * 0.3)}px ${FONT_C}`;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const lx = x + w * (side === CIS ? 0.62 : 0.56) + 3;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,12,18,0.85)';
    ctx.strokeText(o.label, lx, y - (o.sub ? 6 : 0)); ctx.fillStyle = '#eef3f8'; ctx.fillText(o.label, lx, y - (o.sub ? 6 : 0));
    if (o.sub) { ctx.font = `500 ${Math.max(9, w * 0.26)}px ${FONT_C}`; ctx.strokeText(o.sub, lx, y + 7); ctx.fillStyle = '#b8c4d2'; ctx.fillText(o.sub, lx, y + 7); }
  }
  // status badges
  let bx = x - w / 2 - 2;
  const badge = (txt, col) => { ctx.font = `700 ${Math.max(9, w * 0.3)}px ${FONT_C}`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(txt, bx, y); ctx.fillStyle = col; ctx.fillText(txt, bx, y); bx -= ctx.measureText(txt).width + 3; };
  if (o.pinned) badge('PIN', '#ffcf4a');
  if (o.broken) badge('RTB', '#ff8a7a');
  if (o.nosig) badge('NO SIG', '#ff8a7a');
  if (o.stale) badge('?', '#c9d1db');
  if (o.offmap) badge('AIR', '#9fe0ff');
  ctx.restore();
}
function strColor(f) { return f > 0.66 ? '#5fd38d' : f > 0.33 ? '#f2c14b' : '#ff6a5a'; }

function drawSymbolGlyph(ctx, sym, x, y, iw, ih) {
  ctx.beginPath();
  if (sym === 'inf' || sym === 'droid') {
    ctx.moveTo(x - iw / 2, y - ih / 2); ctx.lineTo(x + iw / 2, y + ih / 2);
    ctx.moveTo(x + iw / 2, y - ih / 2); ctx.lineTo(x - iw / 2, y + ih / 2);
    ctx.stroke();
    if (sym === 'droid') { ctx.beginPath(); ctx.arc(x, y, Math.min(iw, ih) * 0.16, 0, TAU); ctx.fill(); }
  } else if (sym === 'recon') {
    ctx.moveTo(x - iw / 2, y + ih / 2); ctx.lineTo(x + iw / 2, y - ih / 2); ctx.stroke();
  } else if (sym === 'armor') {
    const rw = iw * 0.8, rh = ih * 0.5, r = rh / 2;
    ctx.moveTo(x - rw / 2 + r, y - rh / 2); ctx.lineTo(x + rw / 2 - r, y - rh / 2); ctx.arc(x + rw / 2 - r, y, r, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(x - rw / 2 + r, y + rh / 2); ctx.arc(x - rw / 2 + r, y, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath(); ctx.stroke();
  } else if (sym === 'arty') {
    ctx.arc(x, y, Math.min(iw, ih) * 0.2, 0, TAU); ctx.fill();
  } else if (sym === 'air') {
    ctx.moveTo(x - iw * 0.4, y - ih * 0.3); ctx.lineTo(x, y); ctx.lineTo(x - iw * 0.4, y + ih * 0.3); ctx.closePath();
    ctx.moveTo(x + iw * 0.4, y - ih * 0.3); ctx.lineTo(x, y); ctx.lineTo(x + iw * 0.4, y + ih * 0.3); ctx.closePath(); ctx.fill();
  } else if (sym === 'relay') {
    ctx.moveTo(x - iw * 0.3, y - ih * 0.3); ctx.lineTo(x + iw * 0.05, y - ih * 0.05); ctx.lineTo(x - iw * 0.05, y + ih * 0.05); ctx.lineTo(x + iw * 0.3, y + ih * 0.3); ctx.stroke();
  } else if (sym === 'hq') {
    ctx.moveTo(x - iw * 0.3, y + ih * 0.3); ctx.lineTo(x - iw * 0.3, y - ih * 0.35); ctx.lineTo(x + iw * 0.25, y - ih * 0.2); ctx.lineTo(x - iw * 0.3, y - ih * 0.05); ctx.stroke();
  } else if (sym === 'bn') {
    // battalion counter on strategic maps: infantry + small armor mark
    ctx.moveTo(x - iw / 2, y - ih / 2); ctx.lineTo(x + iw / 2, y + ih / 2);
    ctx.moveTo(x + iw / 2, y - ih / 2); ctx.lineTo(x - iw / 2, y + ih / 2); ctx.stroke();
    ctx.beginPath(); const rw = iw * 0.42, rh = ih * 0.26; ctx.ellipse(x, y, rw / 2, rh / 2, 0, 0, TAU); ctx.stroke();
  }
}

// ---- small iconography for map nodes (planet / theater maps) ----
function drawNodeIcon(ctx, type, x, y, r, owner, opt) {
  opt = opt || {};
  const col = owner ? FAC[owner].col : '#9aa4b0';
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#0b1118'; ctx.fillStyle = col;
  ctx.beginPath();
  if (type === 'city' || type === 'elevator') { ctx.rect(x - r, y - r, r * 2, r * 2); }
  else if (type === 'foundry') { ctx.moveTo(x - r, y + r); ctx.lineTo(x - r, y - r * 0.2); ctx.lineTo(x - r * 0.35, y - r * 0.8); ctx.lineTo(x - r * 0.35, y - r * 0.2); ctx.lineTo(x + r * 0.3, y - r * 0.8); ctx.lineTo(x + r * 0.3, y - r * 0.2); ctx.lineTo(x + r, y - r); ctx.lineTo(x + r, y + r); ctx.closePath(); }
  else if (type === 'lz') { ctx.arc(x, y, r, 0, TAU); }
  else if (type === 'array') { ctx.moveTo(x, y - r * 1.1); ctx.lineTo(x + r, y + r); ctx.lineTo(x - r, y + r); ctx.closePath(); }
  else if (type === 'temple') { ctx.moveTo(x - r * 1.1, y + r); ctx.lineTo(x - r * 0.75, y + r * 0.2); ctx.lineTo(x - r * 0.4, y + r * 0.2); ctx.lineTo(x - r * 0.4, y - r * 0.5); ctx.lineTo(x + r * 0.4, y - r * 0.5); ctx.lineTo(x + r * 0.4, y + r * 0.2); ctx.lineTo(x + r * 0.75, y + r * 0.2); ctx.lineTo(x + r * 1.1, y + r); ctx.closePath(); }
  else if (type === 'hydro') { for (let k = 0; k < 6; k++) { const a = k * TAU / 6; ctx.lineTo(x + Math.cos(a) * r * 1.05, y + Math.sin(a) * r * 1.05); } ctx.closePath(); }
  else if (type === 'rail' || type === 'refinery') { ctx.rect(x - r * 1.1, y - r * 0.75, r * 2.2, r * 1.5); }
  else if (type === 'fort') { for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * TAU / 5; ctx.lineTo(x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1); } ctx.closePath(); }
  else if (type === 'depot') { ctx.rect(x - r, y - r * 0.7, r * 2, r * 1.4); }
  else { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); }
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#0b1118'; ctx.font = `700 ${Math.round(r * 0.95)}px ${FONT_C}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const letter = { lz: 'LZ', city: 'C', foundry: '', array: 'A', fort: 'F', depot: 'D', ridge: 'R', canyon: 'G', oasis: 'O', outpost: 'O', temple: '', river: 'B', hydro: 'H', swamp: 'M', slag: 'S', rail: '≡', elevator: 'E', refinery: 'Rf' }[type] || '';
  if (letter) ctx.fillText(letter, x, y + (type === 'array' ? r * 0.3 : 0.5));
  ctx.restore();
}

function drawShipGlyph(ctx, cls, side, x, y, w, o) {
  // stylised fleet counter: rounded frame + generic hull glyph (no real ship silhouettes)
  o = o || {};
  const S = FAC[side], h = w * 0.55, C = SHIP[cls];
  ctx.save();
  ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
  ctx.beginPath();
  const r = h * 0.35;
  ctx.moveTo(x - w / 2 + r, y - h / 2); ctx.lineTo(x + w / 2 - r, y - h / 2); ctx.quadraticCurveTo(x + w / 2, y - h / 2, x + w / 2, y - h / 2 + r);
  ctx.lineTo(x + w / 2, y + h / 2 - r); ctx.quadraticCurveTo(x + w / 2, y + h / 2, x + w / 2 - r, y + h / 2); ctx.lineTo(x - w / 2 + r, y + h / 2);
  ctx.quadraticCurveTo(x - w / 2, y + h / 2, x - w / 2, y + h / 2 - r); ctx.lineTo(x - w / 2, y - h / 2 + r); ctx.quadraticCurveTo(x - w / 2, y - h / 2, x - w / 2 + r, y - h / 2);
  ctx.fillStyle = S.fill; ctx.fill(); ctx.lineWidth = o.sel ? 2.5 : 1.3; ctx.strokeStyle = o.sel ? '#fff' : '#0b1118'; ctx.stroke();
  ctx.fillStyle = '#0b1118'; ctx.strokeStyle = '#0b1118'; ctx.lineWidth = 1.3;
  const gw = w * 0.62, gh = h * 0.5;
  ctx.beginPath();
  if (C.cls === 'capital') { ctx.moveTo(x - gw / 2, y - gh / 3); ctx.lineTo(x + gw / 2, y); ctx.lineTo(x - gw / 2, y + gh / 3); ctx.closePath(); ctx.fill(); if (C.control) { ctx.beginPath(); ctx.arc(x - gw * 0.1, y, gh * 0.55, 0, TAU); ctx.stroke(); } }
  else if (C.cls === 'transport') { ctx.rect(x - gw / 2, y - gh / 3, gw, gh * 0.66); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - gw / 4, y); ctx.lineTo(x + gw / 4, y); ctx.stroke(); }
  else { ctx.moveTo(x - gw / 2, y); ctx.lineTo(x + gw / 2, y); ctx.moveTo(x + gw / 4, y - gh / 3); ctx.lineTo(x + gw / 2, y); ctx.lineTo(x + gw / 4, y + gh / 3); ctx.stroke(); }
  if (o.hull !== undefined) {
    const by = y + h / 2 + 2;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - w / 2, by, w, 5);
    ctx.fillStyle = strColor(o.hull); ctx.fillRect(x - w / 2, by, w * clamp(o.hull, 0, 1), 2.5);
    if (o.shield !== undefined && o.shield !== null) { ctx.fillStyle = '#7fd4ff'; ctx.fillRect(x - w / 2, by + 2.5, w * clamp(o.shield, 0, 1), 2.5); }
  }
  if (o.label) { ctx.font = `600 ${Math.max(10, w * 0.32)}px ${FONT_C}`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(o.label, x, y - h / 2 - 2); ctx.fillStyle = '#e6edf5'; ctx.fillText(o.label, x, y - h / 2 - 2); }
  ctx.restore();
}

function textOutlined(ctx, txt, x, y, opt) {
  opt = opt || {};
  ctx.font = opt.font || `600 12px ${FONT_C}`;
  ctx.textAlign = opt.align || 'center'; ctx.textBaseline = opt.base || 'middle';
  ctx.lineWidth = opt.lw || 3; ctx.strokeStyle = opt.stroke || 'rgba(6,10,15,0.85)';
  ctx.strokeText(txt, x, y);
  ctx.fillStyle = opt.color || '#e8eef5'; ctx.fillText(txt, x, y);
}
