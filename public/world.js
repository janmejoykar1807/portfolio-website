// The road, the city around it, the signs and the clock gates. Static geometry is merged per 60 m chunk.
import * as T from './vendor/three.module.min.js';
import { FONT, canvasTex, noiseTex, facades, timber, paving, leaves, blades, glowTex } from './textures.js';

export const GATES = [130, 330, 600, 860, 1010];
export const GATE_NAMES = ['Morning', 'Afternoon', 'Evening', 'Dusk', 'Night'];
export const RING = 8, RING_Y = 4.3;
const D0 = -60, D1 = 1440, BAYS = 5;
export const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const mix = (a, b, t) => a + (b - a) * t;

// ---- the road is an analytic curve: d is distance along it ----
const flat = d => 1 - ss(570, 625, d) * (1 - ss(850, 900, d));
export const X = d => 26 * Math.sin(d / 95) + 4 * Math.sin(d / 47);
export const Y = d => (3 * Math.sin(d / 70) + 1.2 * Math.sin(d / 33)) * flat(d);
const slope = d => X(d + .5) - X(d - .5);
export const yaw = d => -Math.atan(slope(d));
export const pitch = d => Math.atan(Y(d + .5) - Y(d - .5));
export const bend = d => slope(d + 4) - slope(d - 4);
export function place(d, o = 0, y = 0, v = new T.Vector3()) { const a = yaw(d); return v.set(X(d) + Math.cos(a) * o, Y(d) + y, -d - Math.sin(a) * o); }
export function forward(d, v = new T.Vector3()) { const a = yaw(d); return v.set(-Math.sin(a), 0, -Math.cos(a)); }

let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + (b - a) * R(), pick = a => a[Math.floor(R() * a.length)];
const hillAmt = d => 1.5 - .95 * ss(110, 150, d) - .35 * ss(310, 350, d) + .5 * ss(600, 640, d) - .5 * ss(850, 880, d) + .3 * ss(1010, 1040, d);
const sea = (d, o) => ss(612, 640, d) * (1 - ss(828, 856, d)) * ss(12, 24, o);
export function height(d, o) {
  const a = Math.abs(o), n = 6 + 6 * Math.sin(d / 47 + o / 39) + 4 * Math.sin(o / 23 - d / 71 + 2) + 1.2 * Math.sin(d / 11 + o / 13);
  const h = ss(24, 130, a) * Math.max(-1, n) * hillAmt(d) + ss(9, 24, a) * .35 * Math.sin(d / 9 + o / 5) * (1 - urban(d)) + (a > 7.6 ? .1 : -.14), s = sea(d, o);
  return s ? mix(h, -9 - Y(d), s) : h;
}
const urban = d => ss(228, 236, d) * (1 - ss(318, 326, d)) + ss(338, 348, d) * (1 - ss(584, 594, d)) + ss(866, 876, d) * (1 - ss(1000, 1008, d)) + ss(1168, 1182, d);

// ---- merging builder, with texture coordinates ----
const C = new T.Color(), M = new T.Matrix4(), L = new T.Matrix4(), V = new T.Vector3(), Q = new T.Quaternion(), EU = new T.Euler(), SC = new T.Vector3();
const cache = {}, geo = (k, f) => cache[k] || (cache[k] = (g => g.index ? g.toNonIndexed() : g)(f()));
const BOX = () => geo('box', () => new T.BoxGeometry(1, 1, 1).translate(0, .5, 0)), CYL = () => geo('cyl', () => new T.CylinderGeometry(.5, .5, 1, 16).translate(0, .5, 0));
export class Builder {
  constructor(chunk = 60) { this.chunk = chunk; this.c = new Map(); this.key = 0; this.M = new T.Matrix4(); }
  at(d, o = 0, ry = 0, y = 0) { this.key = Math.floor(d / this.chunk); this.M.makeRotationY(yaw(d) + ry).setPosition(place(d, o, y)); return this; }
  get b() { let b = this.c.get(this.key); if (!b) this.c.set(this.key, b = { p: [], c: [], u: [] }); return b; }
  add(g, col, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    M.multiplyMatrices(this.M, L.compose(V.set(x, y, z), Q.setFromEuler(EU.set(rx, ry, rz)), SC.set(sx, sy, sz))); const b = this.b, p = g.attributes.position; C.set(col);
    for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(M); b.p.push(V.x, V.y, V.z); b.c.push(C.r, C.g, C.b); b.u.push(0, 0); } return this;
  }
  box(c, x, y, z, w, h, l, ry = 0) { return this.add(BOX(), c, x, y, z, w, h, l, 0, ry, 0); }
  cyl(c, x, y, z, r, h) { return this.add(CYL(), c, x, y, z, r * 2, h, r * 2); }
  // four corners (local if m, else world), counter-clockwise from lower left
  quad(P, uv, col = '#fff', local = true) { const b = this.b; C.set(col); for (const i of [0, 1, 2, 0, 2, 3]) { V.copy(P[i]); if (local) V.applyMatrix4(this.M); b.p.push(V.x, V.y, V.z); b.c.push(C.r, C.g, C.b); b.u.push(...uv[i]); } return this; }
  // a wall centred at x,z facing ry, w wide and h tall, textured in whole bays
  wall(x, y, z, w, h, ry, u0, v0, u1, v1, col) { const c = Math.cos(ry) * w / 2, s = -Math.sin(ry) * w / 2; return this.quad([new T.Vector3(x - c, y, z - s), new T.Vector3(x + c, y, z + s), new T.Vector3(x + c, y + h, z + s), new T.Vector3(x - c, y + h, z - s)], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], col); }
  build(mat, parent, shadow = true) { for (const b of this.c.values()) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = shadow; m.matrixAutoUpdate = false; parent.add(m); } }
}

const JOBS = [400, 455, 510, 565]; // where the employer signs stand
export function buildWorld(scene, small) {
  const noise = noiseTex(small ? 256 : 512), F = facades(small ? 800 : 1280);
  // fine surface variation in world space, so nothing reads as a flat colour
  const worn = (m, body, rough = '') => { m.onBeforeCompile = s => { s.uniforms.nz = { value: noise }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D nz;').replace('#include <color_fragment>', '#include <color_fragment>\n' + body).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough); }; m.customProgramCacheKey = () => body + rough; return m; };
  const std = o => new T.MeshStandardMaterial({ vertexColors: true, ...o });
  const mats = {
    solid: worn(std({ roughness: .86, side: T.DoubleSide }), 'vec2 q=vW.xz+vW.y*vec2(.7,.4); diffuseColor.rgb*=.86+.16*texture2D(nz,q*.11).r+.12*texture2D(nz,q*.9).r;'),
    metal: std({ roughness: .34, metalness: .88, side: T.DoubleSide }),
    ground: worn(std({ roughness: .96 }), `float a=texture2D(nz,vW.xz*.011).r,b=texture2D(nz,vW.xz*.09).r,c=texture2D(nz,vW.xz*.7).r,e=texture2D(nz,vW.xz*2.7).g;
      diffuseColor.rgb*=.5+.42*b+.34*c+.2*e; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.32,1.12,.74),smoothstep(.42,.75,a)*.6);`),
    road: worn(std({ roughness: .8 }), 'float a=texture2D(nz,vW.xz*.05).r,c=texture2D(nz,vW.xz*.6).r,e=texture2D(nz,vW.xz*3.1).g; diffuseColor.rgb*=.66+.3*a+.16*c+.24*e;', 'roughnessFactor=mix(.42,.95,smoothstep(.3,.62,texture2D(nz,vW.xz*.045).r));'),
    pave: std({ roughness: .8, map: paving() }), timber: std({ roughness: .62, map: timber() }),
    bulb: new T.MeshBasicMaterial({ vertexColors: true }), signs: [], facade: [],
  };
  const s = new Builder(), mt = new Builder(), pv = new Builder(), rd = new Builder(), tb = new Builder(), bulb = new Builder(), fb = {};
  for (const k in F) { mats[k] = std({ ...F[k], roughness: 1, metalness: 1, emissive: '#fff', emissiveIntensity: 0, side: T.DoubleSide }); mats.facade.push(mats[k]); fb[k] = new Builder(); }
  const glows = [], pools = [], trees = [], tufts = [], far = d => GATES.every(g => Math.abs(d - g) > 10);
  const face = o => o > 0 ? -Math.PI / 2 : Math.PI / 2;

  // ---- terrain: smooth, continuous normals ----
  const stops = [['#6d7a3c', -60], ['#66803c', 160], ['#7d8450', 340], ['#8a7d4a', 620], ['#65664c', 880], ['#3f5236', 1030], ['#3f5236', 1500]].map(([c, d]) => [new T.Color(c), d]);
  const grass = d => { let i = 0; while (i < stops.length - 2 && d > stops[i + 1][1]) i++; return new T.Color().copy(stops[i][0]).lerp(stops[i + 1][0], ss(stops[i][1], stops[i + 1][1], d)); };
  const cols = [-240, -190, -150, -120, -96, -76, -60, -48, -38, -30, -24, -19, -15, -11, -7.6, 7.6, 11, 13, 15, 17, 19, 21, 24, 30, 38, 48, 60, 76, 96, 120, 150, 190, 240], sand = new T.Color('#a08a68');
  for (let d0 = D0; d0 < D1; d0 += 60) {
    const p = [], c = [], n = [], ix = [], W = cols.length, S = 15, a = new T.Vector3(), b = new T.Vector3(), e = new T.Vector3(), g = new T.Vector3();
    for (let r = 0; r <= S; r++) for (const o of cols) { const d = d0 + r * 4; place(d, o, height(d, o), a); p.push(a.x, a.y, a.z); place(d, o + .8, height(d, o + .8), b).sub(place(d, o - .8, height(d, o - .8), e)); place(d + .8, o, height(d + .8, o), e).sub(place(d - .8, o, height(d - .8, o), g)); b.cross(e).normalize(); n.push(b.x, b.y, b.z); const k = grass(d); if (Math.abs(o) < 30) k.lerp(C.set('#77736a'), urban(d) * .9); const w = sea(d, o); if (w > .02) k.lerp(sand, Math.min(1, w * 4)); c.push(k.r, k.g, k.b); }
    for (let r = 0; r < S; r++) for (let i = 0; i < W - 1; i++) { const q = r * W + i; ix.push(q, q + 1, q + W, q + 1, q + W + 1, q + W); }
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); G.setAttribute('color', new T.Float32BufferAttribute(c, 3)); G.setIndex(ix); const m = new T.Mesh(G, mats.ground); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
  }

  // ---- road, kerbs, paving, markings ----
  const strip = (B, a, b, y, c, d, l, k = 2) => { B.key = Math.floor(d / 60); B.quad([place(d, a, y), place(d, b, y), place(d + l, b, y), place(d + l, a, y)], [[a / k, d / k], [b / k, d / k], [b / k, (d + l) / k], [a / k, (d + l) / k]], c, false); };
  const drop = (B, o, y0, y1, c, d, l) => { B.key = Math.floor(d / 60); const P = [place(d, o, y0), place(d + l, o, y0), place(d + l, o, y1), place(d, o, y1)]; B.quad(o < 0 ? P : [P[1], P[0], P[3], P[2]], [[0, 0], [1, 0], [1, 1], [0, 1]], c, false); };
  for (let d = D0; d < D1; d += 2) {
    strip(rd, -5.2, 5.2, .02, '#54565b', d, 2);
    for (const k of [-1, 1]) { const u = urban(d) > .5, a = k * 5.42, b = k * (u ? 13.6 : 7.7), seaSide = k > 0 && d > 612 && d < 856; strip(pv, Math.min(a, b), Math.max(a, b), .17, '#fff', d, 2); strip(s, Math.min(k * 5.2, a), Math.max(k * 5.2, a), .18, '#b9b5ac', d, 2); drop(s, k * 5.2, 0, .18, '#8f8b84', d, 2); if (seaSide) drop(s, 7.7, -9, .17, '#8b8579', d, 2); strip(s, k * 4.7 - .06, k * 4.7 + .06, .035, '#dcdcd8', d, 2); }
    if (d % 10 === 0) strip(s, -.07, .07, .035, '#e6e6e2', d, 4);
  }

  // ---- lamps ----
  const lamp = (d, side, warm = '#ffe0b4') => { const k = -side; mt.at(d, side * 6.3); mt.box('#23272a', 0, .17, 0, .13, 7.2, .13); mt.box('#23272a', k * .95, 7.3, 0, 2.05, .07, .16); mt.box('#23272a', 0, .17, 0, .3, .12, .3); bulb.at(d, side * 6.3).box(warm, k * 1.45, 7.275, 0, .85, .03, .12); glows.push([place(d, side * 4.85, 7.2), warm, 2.6]); pools.push([d, side * 4.4, 11, warm]); };

  // ---- buildings ----
  const block = (d, o, w, l, fl, type, col = '#fff') => {
    if (!far(d)) return; const gy = Math.min(height(d, o), .15) - .1, bw = Math.max(2, Math.round(w / 3.2)), bl = Math.max(2, Math.round(l / 3.2)), k = o > 0 ? 1 : -1, y1 = 4.3, H = fl * 3.35, f = fb[type], ry = face(o), u = Math.floor(R() * 5) / BAYS, v = Math.floor(R() * 5) / BAYS;
    const walls = (B, y, h, sw, sl, ub, ul, uv0, vv0, vh, c) => { for (const [x, z, ww, a, n] of [[0, sl / 2, sw, 0, ub], [sw / 2, 0, sl, Math.PI / 2, ul], [-sw / 2, 0, sl, -Math.PI / 2, ul], [0, -sl / 2, sw, Math.PI, ub]]) B.wall(x, y, z, ww, h, a, uv0, vv0, uv0 + n / BAYS, vv0 + vh / BAYS, c); };
    fb.shop.at(d, o, ry, gy); walls(fb.shop, .35, y1 - .35, w - .5, l - .5, bw, bl, u, v, 1, '#fff');
    s.at(d, o, ry, gy); s.box('#8d8a84', 0, -1.4, 0, w - .3, 1.75, l - .3); mt.at(d, o, ry, gy); mt.box('#2a2d30', 0, y1, 0, w + .12, .5, l + .12);
    f.at(d, o, ry, gy); walls(f, y1 + .5, H, w, l, bw, bl, u, v, fl, col); s.box(type === 'brick' ? '#6b5a50' : '#b8b4ac', 0, y1 + .5 + H, 0, w + .1, .7, l + .1);
    let top = y1 + .5 + H + .7;
    if (fl > 10) { const g = Math.round(fl * .35), W2 = w * .72, L2 = l * .72; walls(f, top, g * 3.35, W2, L2, Math.round(W2 / 3.2), Math.round(L2 / 3.2), u, v, g, col); top += g * 3.35; mt.box('#3a3e42', 0, top, 0, W2 + .1, .5, L2 + .1); if (R() < .4) mt.box('#4a4e52', 0, top, 0, .16, 9, .16); }
    s.box('#6f6d6a', w * .12, top, -l * .08, w * .34, 1.8, l * .3); mt.box('#565a5e', -w * .24, top, l * .1, w * .18, 1, l * .2);
  };
  const villa = (d, o, flip = R() < .5 ? 1 : -1) => {
    if (!far(d)) return; const ry = face(o), gy = height(d, o) - .05, W = '#dedbd4'; s.at(d, o, ry, gy); mt.at(d, o, ry, gy); tb.at(d, o, ry, gy); fb.shop.at(d, o, ry, gy);
    const u = Math.floor(R() * 5) / 5, v = Math.floor(R() * 5) / 5, k = o > 0 ? 1 : -1;
    s.box(W, 0, -1.2, 0, 12, 4.3, 8); s.box('#c6c2ba', 0, 3.1, .3, 12.7, .28, 9); fb.shop.wall(-flip * 1.9, .15, 4.03, 6.6, 2.75, 0, u, v, u + .4, v + .2); s.box('#54402f', flip * 3.2, 0, 4.02, 1.15, 2.4, .1);
    fb.shop.wall(k * 6.02, .15, .2, 4.4, 2.75, k * Math.PI / 2, u, v, u + .4, v + .2);
    const x = flip * 1.7, w = 8.2, l = 7.2, h = 3; // timber upper floor, reaching out over the entrance
    for (const [a, b, ww, r] of [[x, .7 + l / 2, w, 0], [x + w / 2, .7, l, Math.PI / 2], [x - w / 2, .7, l, -Math.PI / 2], [x, .7 - l / 2, w, Math.PI]]) tb.wall(a, 3.38, b, ww, h, r, 0, 0, ww / 3, h / 3);
    s.box('#b9b5ad', x, 6.38, .7, w + .5, .24, l + .5); s.box('#8a867e', x, 3.3, .7, w, .1, l); fb.shop.wall(x, 4.05, .7 + l / 2 + .03, 5.4, 1.75, 0, u + .2, v, u + .6, v + .2); fb.shop.wall(x + k * (w / 2 + .03), 4.05, .9, 3, 1.75, k * Math.PI / 2, u, v, u + .2, v + .2);
    pv.at(d, o, ry, gy).quad([new T.Vector3(-3, .06, 4), new T.Vector3(3, .06, 4), new T.Vector3(3, .06, 9.4), new T.Vector3(-3, .06, 9.4)].reverse(), [[0, 0], [3, 0], [3, 2.6], [0, 2.6]]);
    for (const q of [-5.2, 5.2]) trees.push([d + q * (o > 0 ? 1 : -1), o - k * 6.4, .42, 2]);
  };
  const tree = (d, o, z = 1, kind = 0) => trees.push([d, o, z, kind]);

  // ---- lettering ----
  const FT = (w, z) => `${w} ${z}px ${FONT}`, fit = (x, t, w, z, f) => { do { x.font = FT(f, z); z -= 2; } while (x.measureText(t).width > w && z > 10); return z; };
  const sign = (d, o, y, w, h, ry, tex, two, see) => { const m = new T.MeshBasicMaterial({ map: tex, side: two ? T.DoubleSide : T.FrontSide, transparent: !!see }); const q = new T.Mesh(new T.PlaneGeometry(w, h), m); q.position.copy(place(d, o, y)); q.rotation.y = yaw(d) + ry; q.matrixAutoUpdate = false; q.updateMatrix(); scene.add(q); mats.signs.push(m); return q; };
  const INK = '#101418', PAPER = '#f1efe9', GOLD = '#d3b15c';

  // ---- 1. sunrise: open country road ----
  for (let i = 0; i < 150; i++) { const sd = R() < .5 ? -1 : 1, d = rr(-20, 126), o = sd * ((sd < 0 && d < 100 ? 52 : 15) + 100 * R() ** 1.5); tree(d, o, rr(1.1, 1.9), R() < .25 ? 1 : 0); }
  for (let d = 10; d < 126; d += 13) { tree(d, 11.5 + rr(-.6, .6), rr(1.2, 1.5)); if (d > 90) tree(d + 5, -11.5, rr(1.2, 1.5)); }
  villa(88, 30); villa(108, -24);
  const meadow = (a, b, n, lo = -26, hi = 26) => { for (let i = 0; i < n; i++) { const d = rr(a, b), sd = R() < .5 ? -1 : 1, o = sd * (7.9 + 18 * R() ** 1.7); if (o > lo && o < hi) tufts.push([d, o, rr(.7, 1.5)]); } };
  meadow(0, 128, small ? 2500 : 6500); meadow(134, 226, small ? 900 : 2600); meadow(1014, 1168, small ? 1500 : 4200); meadow(606, 856, small ? 900 : 2600, -26, 0);

  // ---- 2. morning: modern homes, then a street of studios ----
  for (let d = 150; d < 224; d += 18) { villa(d, 18.5); villa(d + 8, -18.5); }
  for (let d = 156; d < 326; d += 22) { if (d < 226) { villa(d, 44); villa(d + 9, -44); } }
  for (let d = 142; d < 226; d += 9) { tree(d, 9.6, 1.05); tree(d + 4.5, -9.6, 1.05); }
  for (let d = 238; d < 322; d += 14.6) { block(d, 19.2, 14, 10, pick([1, 2, 2]), pick(['brick', 'stone', 'ribbon'])); block(d + 3, -19.2, 14, 10, pick([1, 2, 3]), pick(['brick', 'stone', 'ribbon'])); block(d, 36, 14, 13, pick([4, 6]), 'glass'); block(d + 5, -36, 14, 13, pick([4, 5]), 'stone'); }
  for (let d = 234; d < 324; d += 13) { tree(d, 8.6, 1); tree(d + 6, -8.6, 1); }
  ['Python', 'SQL', 'PySpark', 'Microsoft Fabric', 'Power BI', 'A/B testing', 'R', 'Tableau', 'AWS', 'Databricks'].forEach((t, i) => { const sd = i % 2 ? -1 : 1, d = 250 + i * 7.4; mt.at(d, sd * 11.6).box('#23272a', sd * .1, 4.0, -.05, 2.9, .84, .08).box('#23272a', sd * 1.55, 4.38, -.05, .5, .07, .07); sign(d, sd * 11.7, 4.42, 2.74, .68, 0, canvasTex(512, 127, (x, w, h) => { x.fillStyle = INK; x.fillRect(0, 0, w, h); x.fillStyle = PAPER; x.textAlign = 'center'; x.textBaseline = 'middle'; fit(x, t, 440, 62, 600); x.fillText(t, w / 2, h / 2 + 4); }), 1); });

  // ---- 3. afternoon: the business district ----
  for (let d = 346; d < 592; d += 16.6) { block(d, 21, 16, 13, pick([5, 6, 8, 9]), pick(['stone', 'glass', 'ribbon', 'brick'])); block(d + 4, -21, 16, 13, pick([4, 6, 7, 9]), pick(['glass', 'stone', 'brick', 'ribbon'])); block(d + 5, 42, 16, 16, pick([12, 15, 19]), pick(['glass', 'glass', 'stone'])); block(d, -43, 16, 16, pick([13, 16, 21]), pick(['glass', 'ribbon'])); }
  for (let d = 344; d < 592; d += 11) if (far(d)) { tree(d, 8.9, 1.15); tree(d + 5.5, -8.9, 1.15); }
  [['Indian Servers', '2020', JOBS[0]], ['Filing Rabbit', '2020 to 2021', JOBS[1]], ['Group O', '2023, intern', JOBS[2]], ['Group O', '2024 to present', JOBS[3]]].forEach(([t, y, d]) => { mt.at(d, 8.3).box('#1a1e21', 0, .17, -.22, 4.3, 5.7, .36); bulb.at(d, 8.3).box('#e0bf6c', -1.93, .17, -.03, .05, 5.7, .02); sign(d, 8.3, 3.3, 3.7, 3.7, 0, canvasTex(1024, 1024, (x, w, h) => { x.fillStyle = '#12161a'; x.fillRect(0, 0, w, h); x.fillStyle = GOLD; x.font = FT(500, 92); x.fillText(y, 60, 330); x.fillStyle = PAPER; const W2 = t.split(' '); const z = Math.min(...W2.map(q => fit(x, q, 890, 210, 700))); x.font = FT(700, z); if (W2[1].length < 3) x.fillText(t, 60, 330 + z * 1.15); else W2.forEach((q, j) => x.fillText(q, 60, 330 + z * (1.15 + j * 1.05))); })); });

  // ---- 4. evening: the coast road and eight project screens ----
  const line = (x, a, c, w) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); a.forEach(p => x.lineTo(...p)); x.stroke(); };
  const axes = x => { for (let i = 0; i < 5; i++) line(x, [[0, i * 80], [430, i * 80]], 'rgba(255,255,255,.13)', 1.5); line(x, [[0, 0], [0, 320], [430, 320]], 'rgba(255,255,255,.5)', 2.5); };
  const art = {
    detect(x) { x.strokeStyle = 'rgba(255,255,255,.2)'; x.lineWidth = 1.5; for (let i = 0; i < 6; i++) { x.strokeRect(i * 72, 0, 72, 320); } for (let i = 0; i < 4; i++) line(x, [[0, i * 107], [432, i * 107]], 'rgba(255,255,255,.2)', 1.5); x.fillStyle = '#b3322b'; x.beginPath(); for (let i = 0; i < 8; i++) x.lineTo(216 + 118 * Math.cos(Math.PI / 8 + i * Math.PI / 4), 160 + 118 * Math.sin(Math.PI / 8 + i * Math.PI / 4)); x.fill(); x.fillStyle = PAPER; x.font = FT(700, 78); x.textAlign = 'center'; x.fillText('STOP', 216, 188); for (const [a, b] of [[80, 24], [352, 24], [80, 296], [352, 296]]) line(x, [[a, b + (b < 99 ? 40 : -40)], [a, b], [a + (a < 99 ? 40 : -40), b]], GOLD, 5); },
    logit(x) { axes(x); const f = u => 300 - 280 / (1 + Math.exp(-(u - .5) * 11)); line(x, Array.from({ length: 61 }, (_, i) => [i / 60 * 430, f(i / 60)]), GOLD, 5); x.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 46; i++) { const u = R(), y = R() < 1 / (1 + Math.exp(-(u - .5) * 11)) ? 20 : 300; x.beginPath(); x.arc(u * 430, y + rr(-9, 9), 4, 0, 7); x.fill(); } },
    cluster(x) { axes(x); [[GOLD, 100, 90], ['#7fb2c9', 300, 120], ['#e6e3da', 190, 245]].forEach(([c, a, b]) => { x.fillStyle = c; for (let i = 0; i < 30; i++) { const r = 62 * Math.sqrt(R()), t = rr(0, 6.3); x.beginPath(); x.arc(a + r * Math.cos(t) * 1.2, b + r * Math.sin(t) * .8, 4.6, 0, 7); x.fill(); } }); },
    match(x) { [.92, .7, .82, .55, .76, .4].forEach((v, i) => { x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(0, i * 56 + 6, 430, 20); x.fillStyle = i % 2 ? PAPER : GOLD; x.fillRect(0, i * 56 + 6, 430 * v, 20); }); },
    aging(x) { axes(x); [250, 170, 112, 66, 38].forEach((v, i) => { x.fillStyle = i ? 'rgba(241,239,233,.82)' : GOLD; x.fillRect(26 + i * 80, 320 - v, 52, v); }); },
    stock(x) { axes(x); const p = []; for (let i = 0; i < 4; i++) p.push([i * 107, 50 + i * 6], [i * 107 + 107, 236 + (i % 2) * 14]); line(x, p, PAPER, 4); x.setLineDash([10, 8]); line(x, [[0, 206], [430, 206]], GOLD, 4); x.setLineDash([]); },
    flow(x) { axes(x); ['rgba(241,239,233,.8)', '#7fb2c9', GOLD].forEach((c, n) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, 320); for (let i = 0; i <= 40; i++) x.lineTo(i * 10.75, 320 - (i / 40) ** (1 + n * .22) * (290 - n * 62) - 5 * Math.sin(i * .9 + n)); x.lineTo(430, 320); x.fill(); }); },
    spike(x) { axes(x); const p = Array.from({ length: 60 }, (_, i) => [i * 7.3, i === 38 ? 40 : 205 + 26 * Math.sin(i / 4) + rr(-13, 13)]); x.fillStyle = 'rgba(255,255,255,.1)'; x.beginPath(); p.forEach(([a], i) => x.lineTo(a, 160 + 26 * Math.sin(i / 4))); [...p].reverse().forEach(([a], i) => x.lineTo(a, 250 + 26 * Math.sin((59 - i) / 4))); x.fill(); line(x, p, PAPER, 3.5); x.strokeStyle = GOLD; x.lineWidth = 4; x.beginPath(); x.arc(38 * 7.3, 40, 20, 0, 7); x.stroke(); },
  };
  [['Traffic sign\nrecognition', 'Published 2021', 'detect'], ['Hepatitis C\nprediction', 'Clinical statistics', 'logit'], ['Data mining\nin Python and R', 'Machine learning', 'cluster'], ['AI resume\noptimizer', 'Language models', 'match'], ['Finance\nanalytics', 'Group O', 'aging'], ['Supply chain\nand warehouse', 'Group O', 'stock'], ['Leadership and\nsales reporting', 'Group O', 'spike'], ['Agile delivery\nmetrics', 'Group O', 'flow']].forEach(([t, m, k], i) => {
    const d = 663 + i * 25, o = 13.4, a = -.2; mt.at(d, o, a); for (const x of [-4.6, 4.6]) mt.box('#2a2e32', x, -9, -.3, .3, 13, .3); mt.box('#1a1d20', 0, 3.55, -.22, 12.7, 6.5, .34);
    sign(d, o, 6.8, 12.4, 6.2, a, canvasTex(1280, 640, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#0f151b'); g.addColorStop(1, '#1b2731'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = GOLD; x.font = FT(500, 38); x.fillText(m, 76, 214); x.fillStyle = PAPER; let z = 90; const q = t.split('\n'); x.font = FT(650, z); while (Math.max(...q.map(b => x.measureText(b).width)) > 590) x.font = FT(650, --z); q.forEach((b, j) => x.fillText(b, 72, 322 + j * z * 1.08)); x.translate(764, 158); x.lineJoin = x.lineCap = 'round'; art[k](x); }));
  });
  for (let d = 616; d < 852; d += 21) { villa(d, -21); tree(d + 9, -10.6, 1.3); tree(d + 2, -11, 1.2, 1); if (R() < .7) villa(d + 6, -46); }
  for (let d = 616; d < 854; d += 2.5) { mt.at(d, 7.45); mt.box('#3c4246', 0, .17, 0, .05, 1.05, .05); mt.box('#565d62', 0, 1.2, -1.25, .08, .05, 2.5); for (const y of [.45, .7, .95]) mt.box('#8b9195', 0, y, -1.25, .015, .015, 2.5); }

  // ---- 5. dusk: the avenue of certifications, oldest first ----
  for (let d = 874; d < 1002; d += 14.8) { block(d, 20, 14.4, 12, pick([3, 4, 5, 6]), pick(['brick', 'stone', 'brick'])); block(d + 3, -20, 14.4, 12, pick([3, 4, 6]), pick(['stone', 'brick', 'ribbon'])); block(d + 4, 40, 15, 15, pick([8, 11, 14]), 'glass'); block(d, -40, 15, 15, pick([9, 12, 15]), pick(['glass', 'ribbon'])); }
  for (let d = 872; d < 1002; d += 12) if (far(d)) { tree(d, 9.2, 1.1); tree(d + 6, -9.2, 1.1); }
  [['2020', 'Architecting on AWS', 'Amazon Web Services'], ['2020', 'AWS Cloud Practitioner', 'Amazon Web Services'], ['2021', 'Business Analytics', 'IBM'], ['2022', 'Microsoft Azure', 'Microsoft'], ['2022', 'Python Level 1', 'Cambridge'], ['2023', 'Azure Fundamentals', 'Microsoft'], ['2024', 'Fabric Analytics Engineer', 'Microsoft'], ['2024', 'Azure Data Scientist', 'Microsoft'], ['2025', 'Power BI Data Analyst', 'Microsoft']].forEach(([y, t, by], i) => {
    const sd = i % 2 ? -1 : 1, d = 896 + i * 11.4; mt.at(d, sd * 7.3).box('#15181b', 0, 3.6, -.1, 3.3, 1.86, .14).box('#23272a', sd * 1.45, .17, -.1, .1, 5.3, .1);
    sign(d, sd * 7.3, 4.53, 3.16, 1.72, 0, canvasTex(768, 418, (x, w, h) => { x.fillStyle = '#0e1216'; x.fillRect(0, 0, w, h); x.fillStyle = GOLD; x.font = FT(600, 84); x.fillText(y, 44, 122); x.fillStyle = PAPER; fit(x, t, 680, 74, 650); x.fillText(t, 44, 236); x.fillStyle = 'rgba(241,239,233,.7)'; x.font = FT(500, 44); x.fillText(by, 44, 318); x.fillStyle = GOLD; x.fillRect(44, 362, 680 * (i + 1) / 9, 5); }));
  });
  for (let d = 880; d < 1000; d += 15) for (let i = 0; i <= 22; i++) { const u = i / 22, o = mix(-13.6, 13.6, u), y = 10.4 - 2.6 * (1 - (2 * u - 1) ** 2); bulb.at(d, o).box('#ffd9a0', 0, y, 0, .09, .11, .09); glows.push([place(d, o, y + .05), '#ffbf78', .8]); if (i < 22) mt.at(d, o).box('#1a1c1e', .62, y + .12, 0, 1.26, .02, .02); }

  // ---- 6. night: the hill above the city ----
  for (let i = 0; i < 150; i++) { const sd = R() < .5 ? -1 : 1; tree(rr(1020, 1165), sd * (12 + 90 * R() ** 1.5), rr(1.2, 1.9), R() < .3 ? 1 : 0); }
  villa(1040, 21); villa(1062, -20); villa(1090, 24);
  for (let d = 1200; d < 1430; d += 19) for (const o of [21, -21, 43, -43, 66, -66, 90, -90]) if (R() < .9) block(d + rr(-1, 1), o, rr(14, 17), rr(12, 16), Math.round(rr(5, 11) + (d - 1190) / 22 + (Math.abs(o) < 70 ? 3 : 0)), pick(['glass', 'glass', 'stone', 'ribbon']), '#aab');
  { const d = 1131, o = 10.8, a = -.14; mt.at(d, o, a).box('#14181b', 0, .1, -.22, 7.6, 4.6, .34); sign(d, o, 2.5, 7.3, 4.2, a, canvasTex(1280, 736, (x, w, h) => { x.fillStyle = '#0d1115'; x.fillRect(0, 0, w, h); x.fillStyle = PAPER; x.font = FT(650, 172); x.fillText('Open to', 84, 300); x.fillText('new roles', 84, 480); x.fillStyle = GOLD; x.fillRect(90, 556, 210, 8); })); pools.push([d - 5, o - 2, 12, '#c9d6ff']); }

  for (let d = 140; d < 1190; d += 24) if (far(d) && Math.abs(d - 1122) > 14 && !JOBS.some(q => d > q - 18 && d < q + 2)) lamp(d, d > 616 && d < 856 ? -1 : Math.round(d / 24) % 2 ? 1 : -1, d > 600 ? '#ffd7a2' : '#fff0d8');

  s.build(mats.solid, scene); mt.build(mats.metal, scene); pv.build(mats.pave, scene); rd.build(mats.road, scene); tb.build(mats.timber, scene); bulb.build(mats.bulb, scene, false); for (const k in fb) fb[k].build(mats[k], scene);

  // ---- trees: a branching trunk with leaf cards, lit as one soft volume ----
  const leafMat = new T.MeshStandardMaterial({ map: leaves(), alphaTest: .42, side: T.DoubleSide, roughness: .8 }), bark = new T.MeshStandardMaterial({ color: '#5a4c40', roughness: .95 });
  const crown = kind => { const p = [], n = [], u = [], ix = [], blobs = [], cy = kind === 2 ? .9 : kind === 1 ? 3 : 3.5; const B = kind === 1 ? 11 : 10; for (let i = 0; i < B; i++) { const a = i * 2.4, h = i / (B - 1); blobs.push(kind === 1 ? [Math.cos(a) * .28, .9 + h * 4.6, Math.sin(a) * .28, .62 * (1.15 - h * .75)] : [Math.cos(a) * rr(.55, 1.15) * Math.sin(Math.PI * (.2 + h * .7)), cy - 1.05 + h * 2.1, Math.sin(a) * rr(.55, 1.15) * Math.sin(Math.PI * (.2 + h * .7)), rr(.7, .92)]); }
    const e = new T.Euler(), v = new T.Vector3(); for (const [bx, by, bz, br] of blobs) for (let k = 0; k < (small ? 12 : 20); k++) { const t = Math.acos(rr(-1, 1)), f = rr(0, 6.283), r = br * rr(.6, 1), x = bx + r * Math.sin(t) * Math.cos(f), y = by + r * Math.cos(t) * .85, z = bz + r * Math.sin(t) * Math.sin(f), S = rr(.38, .56) * (small ? 1.25 : 1); e.set(rr(0, 6), rr(0, 6), rr(0, 6)); const b = p.length / 3; for (const [q, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(q * S, w * S, 0).applyEuler(e); p.push(x + v.x, y + v.y, z + v.z); v.set(x, (y - cy) * .9 + .55, z).normalize(); n.push(v.x, v.y, v.z); u.push((q + 1) / 2, (w + 1) / 2); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; };
  const trunk = kind => { const b = new Builder(1e9); b.M.identity(); if (kind !== 2) { b.add(new T.CylinderGeometry(.055, .12, kind ? 3.4 : 2.9, 8).toNonIndexed(), '#fff', 0, kind ? 1.6 : 1.35, 0, 1, 1, 1); if (!kind) for (let i = 0; i < 5; i++) { const a = i * 1.3; b.add(new T.CylinderGeometry(.018, .05, 1.5, 6).toNonIndexed(), '#fff', Math.cos(a) * .38, 2.75, Math.sin(a) * .38, 1, 1, 1, Math.sin(a) * .6, 0, -Math.cos(a) * .6); } } const g = new T.BufferGeometry(), q = b.b; g.setAttribute('position', new T.Float32BufferAttribute(q.p, 3)); g.computeVertexNormals(); return g; };
  const lots = new Map(); for (const [d, o, z, k] of trees) { if (Math.abs(o) < 13 && !far(d)) continue; if (o > 0 && o < 24 && (JOBS.some(q => d > q - 24 && d < q + 3) || (d > 1086 && d < 1137))) continue; if (sea(d, o) > .05) continue; const key = `${k}:${Math.floor(d / 90)}`; (lots.get(key) || lots.set(key, []).get(key)).push([d, o, z]); }
  const CR = [crown(0), crown(1), crown(2)], TR = [trunk(0), trunk(1), null];
  for (const [key, a] of lots) { const k = +key[0]; for (const [g, m] of [[CR[k], leafMat], [TR[k], bark]]) { if (!g) continue; const im = new T.InstancedMesh(g, m, a.length); a.forEach(([d, o, z], i) => { const r = (i * 2.399 + d) % 6.283, j = .9 + ((i * 7.13 + d) % 1) * .25; L.compose(place(d, o, height(d, o) - .08), Q.setFromEuler(EU.set(0, r, 0)), SC.set(z * j, z * (1.9 - j) * 1.02, z * j)); im.setMatrixAt(i, L); if (m === leafMat) im.setColorAt(i, C.setHSL(.24 + ((i * 3.7) % 1) * .035, .1, .86 + ((i * 5.3) % 1) * .14)); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); } }
  { const g = new T.PlaneGeometry(.95, .42).translate(0, .19, 0), up = g.attributes.normal; for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0); const m = new T.MeshStandardMaterial({ map: blades(), alphaTest: .35, side: T.DoubleSide, roughness: .95 }), by = new Map(); for (const t of tufts) { const k = Math.floor(t[0] / 40); (by.get(k) || by.set(k, []).get(k)).push(t); }
    for (const a of by.values()) { const im = new T.InstancedMesh(g, m, a.length); a.forEach(([d, o, z], i) => { L.compose(place(d, o, height(d, o) - .03), Q.setFromEuler(EU.set(0, i * 1.7, 0)), SC.set(z, z * (.7 + (i * .37) % .8), z)); im.setMatrixAt(i, L); im.setColorAt(i, C.copy(grass(d)).multiplyScalar(2.1)); }); im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); } }

  // ---- light: glows and pools ----
  const gt = glowTex(), gg = new T.BufferGeometry(), gp = [], gc = [], gs = []; for (const [p, c, z] of glows) { gp.push(p.x, p.y, p.z); C.set(c); gc.push(C.r, C.g, C.b); gs.push(z); }
  gg.setAttribute('position', new T.Float32BufferAttribute(gp, 3)); gg.setAttribute('color', new T.Float32BufferAttribute(gc, 3)); gg.setAttribute('sz', new T.Float32BufferAttribute(gs, 1));
  mats.glow = new T.PointsMaterial({ map: gt, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, size: 1, fog: false }); mats.glow.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('uniform float size;', 'uniform float size; attribute float sz;').replace('gl_PointSize = size;', 'gl_PointSize = size * sz;'); };
  const pts = new T.Points(gg, mats.glow); pts.frustumCulled = false; scene.add(pts);
  mats.pool = new T.MeshBasicMaterial({ map: gt, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const im = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mats.pool, pools.length); pools.forEach(([d, o, z, c], i) => { L.compose(place(d, o, .22), Q.setFromEuler(new T.Euler(pitch(d), yaw(d), 0, 'YXZ')), SC.set(z, 1, z)); im.setMatrixAt(i, L); im.setColorAt(i, C.set(c)); }); im.frustumCulled = false; scene.add(im);

  // ---- sea ----
  mats.sea = new T.ShaderMaterial({ clipping: true, fog: false, side: T.DoubleSide, uniforms: { t: { value: 0 }, nz: { value: noise }, water: { value: new T.Color() }, hor: { value: new T.Color() }, top: { value: new T.Color() }, sunC: { value: new T.Color() }, sunD: { value: new T.Vector3() } },
    vertexShader: `#include <common>
    #include <clipping_planes_pars_vertex>
    varying vec3 w; varying float z; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; vec4 mvPosition=viewMatrix*p; z=-mvPosition.z; gl_Position=projectionMatrix*mvPosition;
    #include <clipping_planes_vertex>
    }`,
    fragmentShader: `#include <common>
    #include <clipping_planes_pars_fragment>
    uniform float t; uniform sampler2D nz; uniform vec3 water,hor,top,sunC,sunD; varying vec3 w; varying float z;
    float H(vec2 p){ return texture2D(nz,p*.021+vec2(t*.006,t*.004)).r+.55*texture2D(nz,p*.067-vec2(t*.009,-t*.007)).r+.28*texture2D(nz,p*.19+vec2(-t*.02,t*.016)).r; }
    void main(){
    #include <clipping_planes_fragment>
      vec3 v=normalize(w-cameraPosition); float e=.25+z*.004,h=H(w.xz); vec3 n=normalize(vec3((h-H(w.xz+vec2(e,0.)))*1.1,e*1.6,(h-H(w.xz+vec2(0.,e)))*1.1)); n=normalize(mix(n,vec3(0.,1.,0.),smoothstep(30.,260.,z)*.55));
      float f=.03+.97*pow(1.-max(0.,-dot(v,n)),5.); vec3 r=reflect(v,n); r.y=abs(r.y); float s=max(0.,dot(r,normalize(sunD)));
      vec3 sky=mix(hor,top,pow(clamp(r.y*1.5,0.,1.),.6)); vec3 col=mix(water,sky,f); col+=sunC*(pow(s,900.)*9.+pow(s,60.)*.5); col=mix(hor,col,exp(-pow(z*.0022,2.))); gl_FragColor=vec4(col,1.); }` });
  const wp = []; for (let d = 604; d < 864; d += 10) for (const [a, b] of [[8, 60], [60, 150], [150, 420]]) { const P = (dd, o) => { const v = place(dd, o); v.y = -3.1; return v; }, A = P(d, a), B = P(d, b), G = P(d + 10, a), D = P(d + 10, b); for (const v of [A, B, G, B, D, G]) wp.push(v.x, v.y, v.z); }
  const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wp, 3)); scene.add(new T.Mesh(wg, mats.sea));

  // ---- clock gates: a machined bezel across the road ----
  const gates = GATES.map((d, i) => {
    const g = new T.Group(); g.position.copy(place(d, 0, RING_Y)); g.rotation.y = yaw(d); scene.add(g); const q = new Builder(1e9), e = new Builder(1e9), st = new Builder(1e9); for (const b of [q, e, st]) b.M.identity();
    const lathe = (a, b, z0, z1, c, B = q) => B.add(new T.LatheGeometry([[a, z0], [b, z0], [b, z1], [a, z1], [a, z0]].map(p => new T.Vector2(...p)), 128).toNonIndexed(), c, 0, 0, 0, 1, 1, 1, Math.PI / 2);
    lathe(RING, RING + .2, -.5, .5, '#8f9498'); lathe(RING + .2, RING + 1.06, -.36, .36, '#2a2e32'); lathe(RING + 1.06, RING + 1.18, -.46, .46, '#8f9498'); lathe(RING - .015, RING + .015, -.12, .12, '#fff1d8', e);
    for (let k = 0; k < 120; k++) { const a = k / 120 * Math.PI * 2, big = k % 10 === 0, mid = k % 2 === 0, l = big ? .56 : mid ? .26 : .14, r = RING + .96 - l / 2; for (const z of [.365, -.365]) e.add(BOX(), big ? '#f4f1ea' : '#8e9296', Math.sin(a) * (r - l / 2), Math.cos(a) * (r - l / 2), z, big ? .1 : .03, l, .02, 0, 0, -a); }
    const a = [8.5, 13, 17.5, 19.75, 21.5][i] / 12 * Math.PI * 2; e.add(BOX(), '#ffb94a', Math.sin(a) * (RING + .3), Math.cos(a) * (RING + .3), .38, .2, .68, .04, 0, 0, -a);
    for (const x of [-1, 1]) { st.box('#4c4f52', x * 8.1, -RING_Y - 1, 0, 2.2, 3.3, 1.9); q.box('#6e7377', x * 8.1, -RING_Y + 2.3, 0, 2.3, .06, 2); }
    q.box('#1f2326', 0, RING + 1.5, 0, 6.4, 1.15, .3); q.build(mats.metal, g); st.build(mats.solid, g); e.build(mats.bulb, g, false);
    const m = new T.MeshBasicMaterial({ map: canvasTex(1024, 176, (x, w, h) => { x.fillStyle = '#12161a'; x.fillRect(0, 0, w, h); x.fillStyle = PAPER; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = FT(600, 104); x.fillText(GATE_NAMES[i], w / 2, h / 2 + 6); }) }); mats.signs.push(m);
    const p = new T.Mesh(new T.PlaneGeometry(6.2, 1.06), m); p.position.set(0, RING + 2.075, .16); g.add(p);
    const disc = new T.Mesh(new T.CircleGeometry(RING, 128), null); g.add(disc); return { d, group: g, disc, pos: g.position.clone(), n: forward(d) };
  });
  return { mats, gates, glowTex: gt, noise };
}
