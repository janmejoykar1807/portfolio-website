// Every surface is drawn here at load time, so colour, gloss and night lighting line up exactly.
import * as T from './vendor/three.module.min.js';

let seed = 11; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + (b - a) * R();
export const FONT = 'Archivo, "Helvetica Neue", Arial, sans-serif';
export function canvasTex(w, h, draw, srgb = true, wrap = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 12; return t;
}
const grain = (x, w, h, a, n = 1) => { const d = x.getImageData(0, 0, w, h), p = d.data; for (let i = 0; i < p.length; i += 4) { const v = (Math.random() - .5) * a; p[i] += v; p[i + 1] += v; p[i + 2] += v; } x.putImageData(d, 0, 0); };

// tileable value noise, for ground, stone and asphalt
export function noiseTex(size = 512, cells = 8, oct = 6, gain = .55) {
  const f = new Float32Array(size * size); let amp = 1, tot = 0, c = cells;
  for (let o = 0; o < oct; o++, c *= 2, amp *= gain) { const g = Float32Array.from({ length: c * c }, () => Math.random()); tot += amp;
    for (let y = 0; y < size; y++) { const v = y / size * c, y0 = v | 0, fy = v - y0, sy = fy * fy * (3 - 2 * fy), a = y0 % c * c, b = (y0 + 1) % c * c; for (let x = 0; x < size; x++) { const u = x / size * c, x0 = u | 0, fx = u - x0, sx = fx * fx * (3 - 2 * fx), i = x0 % c, j = (x0 + 1) % c; f[y * size + x] += amp * ((g[a + i] * (1 - sx) + g[a + j] * sx) * (1 - sy) + (g[b + i] * (1 - sx) + g[b + j] * sx) * sy); } } }
  const d = new Uint8Array(size * size * 4); for (let i = 0; i < f.length; i++) { const v = Math.min(255, Math.max(0, (f[i] / tot - .5) * 330 + 128)); d[i * 4] = v; d[i * 4 + 1] = Math.random() * 255; d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  const t = new T.DataTexture(d, size, size); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// ---- facades: 5 x 5 bays, drawn three times (colour, gloss + metal, lights at night) ----
const N = 5;
function facade(size, cell) {
  const mk = bg => { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, size, size); return x; };
  const A = mk('#777'), M = mk('#00d000'), L = mk('#000'), s = size / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { for (const x of [A, M, L]) { x.save(); x.translate(i * s, j * s); x.beginPath(); x.rect(0, 0, s, s); x.clip(); } cell(A, M, L, s, i, j); for (const x of [A, M, L]) x.restore(); }
  grain(A, size, size, 9);
  const t = (x, srgb) => { const q = new T.CanvasTexture(x.canvas); if (srgb) q.colorSpace = T.SRGBColorSpace; q.wrapS = q.wrapT = T.RepeatWrapping; q.anisotropy = 12; return q; };
  const mr = t(M, false);
  return { map: t(A, true), roughnessMap: mr, metalnessMap: mr, emissiveMap: t(L, true) };
}
const GLOSS = '#0014d8', MATTE = '#00d400', METAL = '#005ac0', BLIND = '#006030';
// a pane of glass with whatever is behind it
function pane(A, M, L, x, y, w, h, o = {}) {
  const lit = R() < (o.lit ?? .42), g = A.createLinearGradient(x, y, x + w * .4, y + h), v = rr(-8, 8); g.addColorStop(0, `rgb(${74 + v},${92 + v},${106 + v})`); g.addColorStop(1, `rgb(${40 + v},${52 + v},${63 + v})`); A.fillStyle = g; A.fillRect(x, y, w, h);
  M.fillStyle = GLOSS; M.fillRect(x, y, w, h);
  if (lit) { const warm = R() < .72, k = rr(.55, 1), c = warm ? [255, 206, 146] : [226, 236, 255]; const e = L.createLinearGradient(0, y, 0, y + h); e.addColorStop(0, `rgba(${c},${k})`); e.addColorStop(.35, `rgba(${c},${k * .62})`); e.addColorStop(1, `rgba(${c},${k * .3})`); L.fillStyle = e; L.fillRect(x, y, w, h);
    L.fillStyle = `rgba(255,248,232,${k})`; for (let q = 0; q < 2; q++) L.fillRect(x + w * (.14 + q * .42), y + h * .07, w * .28, Math.max(1.5, h * .022)); // ceiling lights
    L.fillStyle = 'rgba(16,14,16,.62)'; for (let q = 0; q < 3; q++) { const a = rr(0, .8), b = rr(.12, .3); L.fillRect(x + w * a, y + h * (1 - b), w * rr(.1, .3), h * b); } }
  if (R() < (o.blind ?? .3)) { const d = h * rr(.12, .6); A.fillStyle = 'rgba(206,205,198,.8)'; A.fillRect(x, y, w, d); A.fillStyle = 'rgba(120,120,116,.35)'; for (let q = 0; q < d; q += Math.max(3, h * .03)) A.fillRect(x, y + q, w, 1); M.fillStyle = BLIND; M.fillRect(x, y, w, d); L.fillStyle = 'rgba(0,0,0,.45)'; L.fillRect(x, y, w, d); }
}
const both = (A, M, L, c, m, x, y, w, h) => { A.fillStyle = c; A.fillRect(x, y, w, h); M.fillStyle = m; M.fillRect(x, y, w, h); L.fillStyle = '#000'; L.fillRect(x, y, w, h); };
const shade = (A, x, y, w, h, d) => { let g = A.createLinearGradient(0, y, 0, y + d); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); A.fillStyle = g; A.fillRect(x, y, w, d); g = A.createLinearGradient(x, 0, x + d * .7, 0); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); A.fillStyle = g; A.fillRect(x, y, d * .7, h); };

export const facades = size => ({
  // curtain wall
  glass: facade(size, (A, M, L, s) => { pane(A, M, L, 0, 0, s, s, { blind: .22 }); both(A, M, L, '#2c3338', METAL, 0, s * .84, s, s * .16); both(A, M, L, '#454d53', METAL, 0, s * .835, s, s * .012); for (const x of [0, .5]) { both(A, M, L, '#1f2427', METAL, s * x - s * .012, 0, s * .024, s); A.fillStyle = 'rgba(255,255,255,.22)'; A.fillRect(s * x + s * .012, 0, 1, s); } both(A, M, L, '#1f2427', METAL, s * .988, 0, s * .012, s); }),
  // limestone grid, deep windows
  stone: facade(size, (A, M, L, s) => { const v = rr(-5, 5) | 0; both(A, M, L, `rgb(${196 + v},${190 + v},${178 + v})`, MATTE, 0, 0, s, s); A.fillStyle = 'rgba(70,62,50,.22)'; for (const y of [0, .5]) A.fillRect(0, s * y, s, 1.2); A.fillRect(0, 0, 1.2, s); const x = s * .17, w = s * .66, y = s * .13, h = s * .72; pane(A, M, L, x, y, w, h); shade(A, x, y, w, h, s * .1); both(A, M, L, '#25282b', METAL, x + w / 2 - s * .01, y, s * .02, h); for (const q of [[x, y, w, s * .018], [x, y + h - s * .018, w, s * .018], [x, y, s * .018, h], [x + w - s * .018, y, s * .018, h]]) both(A, M, L, '#25282b', METAL, ...q); both(A, M, L, '#d8d2c4', MATTE, x - s * .03, y + h, w + s * .06, s * .03); }),
  // dark brick, tall windows
  brick: facade(size, (A, M, L, s) => { both(A, M, L, '#4b3a34', MATTE, 0, 0, s, s); const bh = s / 34, bw = s / 9; for (let j = 0; j < 34; j++) for (let i = -1; i < 9; i++) { const v = rr(-13, 13); A.fillStyle = `rgb(${92 + v},${66 + v * .8},${56 + v * .7})`; A.fillRect(i * bw + (j % 2) * bw / 2 + .7, j * bh + .7, bw - 1.4, bh - 1.4); } const x = s * .23, w = s * .54, y = s * .1, h = s * .76; pane(A, M, L, x, y, w, h, { blind: .2 }); shade(A, x, y, w, h, s * .09); for (const q of [[x, y, w, s * .024], [x, y, s * .024, h], [x + w - s * .024, y, s * .024, h], [x + w / 2 - s * .012, y, s * .024, h], [x, y + h * .32, w, s * .02], [x, y + h - s * .024, w, s * .024]]) both(A, M, L, '#17191b', METAL, ...q); both(A, M, L, '#8d8478', MATTE, x - s * .04, y - s * .05, w + s * .08, s * .05); both(A, M, L, '#8d8478', MATTE, x - s * .03, y + h, w + s * .06, s * .03); }),
  // concrete with ribbon windows
  ribbon: facade(size, (A, M, L, s, i) => { both(A, M, L, '#a9a8a4', MATTE, 0, 0, s, s); const y = s * .24, h = s * .52; pane(A, M, L, 0, y, s, h, { blind: .35 }); shade(A, 0, y, s, h, s * .08); both(A, M, L, '#2b2f32', METAL, 0, y, s, s * .016); both(A, M, L, '#2b2f32', METAL, 0, y + h - s * .016, s, s * .016); for (const x of [0, .5]) both(A, M, L, '#2b2f32', METAL, s * x, y, s * .018, h); A.fillStyle = 'rgba(40,40,40,.3)'; A.fillRect(0, s * .985, s, 1.5); if (i % 2 === 0) A.fillRect(0, 0, 1.5, y); }),
  // street-level glazing, and the big windows of the houses
  shop: facade(size, (A, M, L, s) => { pane(A, M, L, 0, 0, s, s, { lit: .8, blind: .08 }); both(A, M, L, '#1b1e20', METAL, 0, 0, s, s * .035); both(A, M, L, '#1b1e20', METAL, 0, s * .95, s, s * .05); both(A, M, L, '#1b1e20', METAL, 0, 0, s * .03, s); }),
});

export const timber = () => canvasTex(512, 512, (x, w, h) => { for (let i = 0; i < 16; i++) { const v = rr(-12, 12); x.fillStyle = `rgb(${112 + v},${80 + v},${55 + v * .8})`; x.fillRect(i * 32, 0, 31, h); for (let k = 0; k < 26; k++) { x.fillStyle = `rgba(${R() < .5 ? '40,22,10' : '170,130,95'},${rr(.05, .16)})`; x.fillRect(i * 32 + rr(0, 30), rr(-60, h), 1, rr(60, 400)); } x.fillStyle = 'rgba(12,8,6,.85)'; x.fillRect(i * 32 + 30.5, 0, 1.8, h); } }, true, true);
export const paving = () => canvasTex(512, 512, (x, w) => { for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) { const v = rr(-9, 9); x.fillStyle = `rgb(${158 + v},${155 + v},${150 + v})`; x.fillRect(i * 128 + (j % 2) * 64 - (j % 2 && i === 3 ? 0 : 0), j * 64, 128, 64); if (j % 2 && i === 3) x.fillRect(-64, j * 64, 128, 64); } x.fillStyle = 'rgba(52,50,48,.7)'; for (let j = 0; j < 8; j++) { x.fillRect(0, j * 64, w, 1.8); for (let i = 0; i < 4; i++) x.fillRect(i * 128 + (j % 2) * 64, j * 64, 1.8, 64); } grain(x, w, w, 16); }, true, true);
export const leaves = () => canvasTex(256, 256, (x) => { x.clearRect(0, 0, 256, 256); for (let i = 0; i < 120; i++) { const a = rr(0, 6.28), r = 108 * Math.sqrt(R()), px = 128 + Math.cos(a) * r, py = 128 + Math.sin(a) * r, v = rr(-26, 30); x.save(); x.translate(px, py); x.rotate(rr(0, 6.28)); x.fillStyle = `rgb(${112 + v},${138 + v},${70 + v * .6})`; x.beginPath(); x.ellipse(0, 0, 15, 6.4, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(30,44,18,.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-14, 0); x.lineTo(14, 0); x.stroke(); x.restore(); } });
export const blades = () => canvasTex(256, 128, (x, w, h) => { x.clearRect(0, 0, w, h); for (let i = 0; i < 80; i++) { const a = rr(6, w - 6), t = rr(28, 112), b = rr(-16, 16), v = rr(-22, 26); x.fillStyle = `rgb(${132 + v},${148 + v},${86 + v * .6})`; x.beginPath(); x.moveTo(a - 2.2, h); x.quadraticCurveTo(a, h - t * .6, a + b, h - t); x.quadraticCurveTo(a + 2, h - t * .5, a + 2.4, h); x.fill(); } });
export const glowTex = () => canvasTex(128, 128, x => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.2, 'rgba(255,255,255,.36)'); g.addColorStop(.55, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
