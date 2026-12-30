// Scroll position -> distance along the road -> camera, time of day, and which panel is up.
import * as T from './vendor/three.module.min.js';
import { buildWorld, place, forward, yaw, pitch, bend, GATES, RING_Y, ss, mix } from './world.js';
import { loadCar } from './car.js';
import { buildDesk, ACES } from './desk.js';

const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const root = document.documentElement, canvas = $('#view'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- light, one look per district ----
const E = [
  { top: '#4f7db4', hor: '#ffc78c', fog: '#d9b08a', sun: '#ffb877', si: 5.2, sd: [.5, .17, -1], env: 1.15, r1: '#6c7590', r2: '#5a5f6a', cl: .52, cs: '#8d7f8c', lamp: .25, star: 0, sign: .92, water: '#1b3a4c', clock: [6, 7.2] },
  { top: '#2b69b4', hor: '#cfe3f0', fog: '#bfd2de', sun: '#fff0d6', si: 5.6, sd: [-.6, .75, .7], env: 1, r1: '#7d98ab', r2: '#5e7873', cl: .42, cs: '#a9b7c4', lamp: 0, star: 0, sign: 1, water: '#1d4a60', clock: [8.5, 10.8] },
  { top: '#3672b6', hor: '#ece2cc', fog: '#d3cab8', sun: '#ffe0ac', si: 6, sd: [.42, .8, .5], env: 1, r1: '#96a0a2', r2: '#77806f', cl: .5, cs: '#a7a9a8', lamp: 0, star: 0, sign: 1, water: '#1d4a60', clock: [13, 16.2] },
  { top: '#3f6394', hor: '#ffb877', fog: '#c09a7c', sun: '#ffa262', si: 5, sd: [.6, .12, -1], env: 1.1, r1: '#6a4d5c', r2: '#4a3a48', cl: .6, cs: '#6b5a60', lamp: .55, star: .05, sign: .95, water: '#122a3c', clock: [17.5, 19] },
  { top: '#152c58', hor: '#c39a7e', fog: '#434a66', sun: '#8fa3dc', si: .9, sd: [-.5, .7, .5], env: 1.7, r1: '#35304a', r2: '#221f33', cl: .45, cs: '#232c48', lamp: 1, star: .4, sign: .95, water: '#0c1626', clock: [19.75, 20.7] },
  { top: '#050a1c', hor: '#22365f', fog: '#0e172b', sun: '#a9c0ff', si: .34, sd: [.03, .27, -1], env: 3.6, r1: '#111b33', r2: '#0a1020', cl: .4, cs: '#070c1c', lamp: 1, star: 1, sign: .92, water: '#070e1a', clock: [21.5, 23] },
].map(e => ({ ...e, ...Object.fromEntries(['top', 'hor', 'fog', 'sun', 'r1', 'r2', 'cs', 'water'].map(k => [k, new T.Color(e[k])])), sd: new T.Vector3(...e.sd).normalize() }));
const COLS = ['top', 'hor', 'fog', 'sun', 'r1', 'r2', 'cs', 'water'], NUMS = ['si', 'env', 'lamp', 'star', 'sign', 'cl'], starts = [0, ...GATES], ends = [...GATES, 1140];
const mkEnv = () => ({ ...Object.fromEntries(COLS.map(k => [k, new T.Color()])), sd: new T.Vector3() });
function envAt(i, d, out) { const a = E[i], b = E[Math.min(5, i + 1)], t = .25 * Math.min(1, Math.max(0, (d - starts[i]) / (ends[i] - starts[i]))); for (const k of COLS) out[k].copy(a[k]).lerp(b[k], t); for (const k of NUMS) out[k] = mix(a[k], b[k], t); out.sd.copy(a.sd); return out; }

// ---- stops come from the HTML: data-d is where the car is when the panel is up ----
const stops = $$('.stop:not(#end)').map(el => { const n = k => +(el.dataset[k] ?? 0); return { el, d: n('d'), az: n('az'), look: n('look'), ly: n('ly') || 1.9, dist: n('dist') || 11, h: n('h') || 3.3, ch: n('ch') }; });
const INTRO = 1.5, OUTRO = 1.9, keys = [[INTRO, stops[0].d - 2]]; let sc = INTRO; // screens of scroll spent zooming into the paper, and back out of it
stops.forEach((s, i) => { s.at = sc + .25; keys.push([sc += .55, s.d + 4]); const n = stops[i + 1]; if (n) keys.push([sc += Math.min(1.5, Math.max(.45, (n.d - s.d) / 75)), n.d - 4]); });
const TOWN = sc, LEN = TOWN + OUTRO, zoomAt = u => u < INTRO ? ss(.12, INTRO - .08, u) : 1 - ss(TOWN + .2, LEN - .35, u); // 0 = at the desk, 1 = on the road
const s2d = u => { let i = 1; while (i < keys.length - 1 && u > keys[i][0]) i++; const [a, x] = keys[i - 1], [b, y] = keys[i]; return mix(x, y, Math.min(1, Math.max(0, (u - a) / (b - a)))); };
window.__desk = u => scrollTo(0, (u < 0 ? LEN + u : u) * innerHeight); // jumps, for testing
window.__goto = d => { let i = 1; while (i < keys.length - 1 && d > keys[i][1]) i++; const [a, x] = keys[i - 1], [b, y] = keys[i]; scrollTo(0, (a + (b - a) * (d - x) / (y - x)) * innerHeight); };
const vh = () => innerHeight, sizeTrack = () => { $('#track').style.height = `${(LEN + 1) * 100}vh`; };

// keep every panel clear of the top buttons and the bottom bar, whatever the window height
const fit = () => { if (document.body.classList.contains('page')) return; const room = $('#route').getBoundingClientRect().top - $('header').getBoundingClientRect().bottom - 6, all = $$('.stop:not(.hero)'); for (const e of all) { e.style.maxHeight = ''; e.style.overflowY = ''; } const hs = all.map(e => e.offsetHeight); all.forEach((e, i) => { const k = Math.min(1, Math.max(.74, room / hs[i])); e.style.setProperty('--k', k.toFixed(3)); if (hs[i] * k > room + 1) { e.style.maxHeight = `${room / k}px`; e.style.overflowY = 'auto'; } }); };
addEventListener('resize', fit); document.fonts.ready.then(fit);

// ---- plain page view ----
let back = 0; const setMode = (page, at) => { if (page) back = scrollY / innerHeight; document.body.classList.toggle('page', page); $('#mode').textContent = page ? 'Take the drive' : 'Read as a page'; for (const s of stops) { s.on = null; s.el.classList.remove('on'); } scrollTo(0, page ? 0 : back * innerHeight); at?.scrollIntoView(); fit(); if (!page) boot(); };
let drive = null, renderer = null, booting = false; $('#mode').onclick = () => setMode(!document.body.classList.contains('page'));
async function boot() {
  if (renderer || booting) return; booting = true;
  try { renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch { booting = false; $('#mode').hidden = true; document.body.classList.add('page'); return; }
  try { await Promise.race([Promise.all(['500', '600', '700'].map(w => document.fonts.load(`${w} 40px Archivo`))), new Promise(r => setTimeout(r, 2500))]); } catch { /* fallback font is fine */ }
  try { await start(); } catch (e) { console.error(e); setMode(true); $('#mode').hidden = true; } fit(); root.classList.add('ready');
}

async function start() {
  const small = matchMedia('(max-width: 760px), (pointer: coarse)').matches, HF = T.HalfFloatType, rt = (n = 4) => new T.WebGLRenderTarget(4, 4, { type: HF, samples: n });
  const rtA = rt(), rtB = rt(), rtD = rt(), b1 = rt(0), b2 = rt(0);
  renderer.toneMapping = T.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(); scene.fog = new T.Fog('#fff', 60, 300); const cam = new T.PerspectiveCamera(50, 1, .08, 900);
  const W = buildWorld(scene, small), { mats, gates } = W; const [car, desk] = await Promise.all([loadCar('assets/car.glb', W.glowTex), buildDesk(rtA.texture, b1.texture)]); scene.add(car.root); window.__car = car;

  // ---- sky: gradient, lit cloud layer, sun or moon, stars, hazy ridges ----
  const skyU = { nz: { value: W.noise }, top: { value: new T.Color() }, hor: { value: new T.Color() }, fg: { value: new T.Color() }, r1: { value: new T.Color() }, r2: { value: new T.Color() }, cs: { value: new T.Color() }, sun: { value: new T.Color() }, sd: { value: new T.Vector3() }, star: { value: 0 }, cl: { value: 0 }, t: { value: 0 }, moon: { value: 0 }, bare: { value: 0 } };
  const skyMat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: skyU, vertexShader: 'varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 v; uniform sampler2D nz; uniform vec3 top,hor,fg,r1,r2,cs,sun,sd; uniform float star,t,moon,cl,bare;
    float h(vec3 p){ return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5); }
    float cloud(vec2 p){ p+=vec2(t*.0012,t*.0005); float a=texture2D(nz,p*.05).r, b=texture2D(nz,p*vec2(.11,.17)+a*.05).r, c=texture2D(nz,p*vec2(.35,.46)).r, e=texture2D(nz,p*1.3).r; return a*.46+b*.3+c*.16+e*.08; }
    float ridge(vec2 c,float k){ return texture2D(nz,c*.12*k+k).r*.62+texture2D(nz,c*.4*k+k*2.).r*.26+texture2D(nz,c*1.4*k).r*.12; }
    void main(){ vec3 d=normalize(v); float y=d.y, s=max(dot(d,sd),0.);
      vec3 c=mix(hor,top,pow(clamp(y*1.7,0.,1.),.58)); c=mix(fg,c,smoothstep(-.03,.1,y)); float lo=1.-moon*.8;
      c+=sun*(pow(s,6.)*.2+pow(s,40.)*.3+pow(s,400.)*.9)*lo;
      if(star>0.){ vec3 g=floor(d*210.); float n=h(g); vec3 f=fract(d*210.)-.5; c+=star*step(.9945,n)*smoothstep(.3,.0,length(f))*(.35+.65*fract(n*913.))*smoothstep(.04,.35,y); }
      float R=mix(.99955,.99925,moon), di=smoothstep(R,R+.00016,dot(d,sd));
      if(moon>.5){ vec2 q=(d.xy-sd.xy)*26.; float cr=texture2D(nz,q*.42+.2).r; c=mix(c,vec3(1.25,1.27,1.32)*(.62+.6*cr),di); } else if(sd.y<.5) c+=sun*di*9.;
      if(y>.0){ vec2 p=d.xz/(y+.09)*1.15; float n=cloud(p), m=cloud(p+normalize(sd.xz)*.32), k=smoothstep(1.-cl,1.-cl+.24,n)*smoothstep(.015,.16,y);
        vec3 lit=mix(cs,mix(sun,vec3(1.),.35)*mix(1.05,.2,moon)*mix(.55,1.,lo),clamp((n-m)*4.5+.48,0.,1.)); lit+=sun*pow(s,5.)*.7*lo; c=mix(c,mix(lit,hor,smoothstep(.3,.02,y)*.55),k*.86); }
      vec2 a=normalize(vec2(d.x,-d.z)); float e1=-.004+.13*ridge(a,1.)*ridge(a+3.,.6), e2=-.012+.085*ridge(a+5.,1.6);
      if(bare<.5){ c=mix(c,mix(fg,r1,.42),1.-smoothstep(e1,e1+.0016,y)); c=mix(c,mix(fg,r2,.6),1.-smoothstep(e2,e2+.0016,y)); }
      c=mix(c,fg,smoothstep(.022,-.02,y)*.9); if(bare>.5){ c=mix(c,fg*vec3(.34,.33,.32),smoothstep(.01,-.05,y)); c=mix(c,vec3(dot(c,vec3(.25,.6,.15))),.62); }
      gl_FragColor=vec4(c,1.); }` });
  const sky = new T.Mesh(new T.SphereGeometry(700, 48, 32), skyMat); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
  const setSky = (e, i) => { for (const [u, k] of [['top', 'top'], ['hor', 'hor'], ['fg', 'fog'], ['r1', 'r1'], ['r2', 'r2'], ['cs', 'cs'], ['sun', 'sun'], ['sd', 'sd']]) skyU[u].value.copy(e[k]); skyU.star.value = e.star; skyU.cl.value = e.cl; skyU.moon.value = i === 5 ? 1 : 0; };

  // reflections: each look photographs its own sky, plus a strip of skyline
  const pm = new T.PMREMGenerator(renderer), es = new T.Scene(), sk2 = new T.Mesh(sky.geometry, skyMat); sk2.frustumCulled = false; es.add(sk2); const strips = [];
  for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283, m = new T.Mesh(new T.BoxGeometry(5 + (i * 7) % 6, 10 + (i * 13) % 22, 2), new T.MeshBasicMaterial()); m.position.set(Math.sin(a) * 62, 1, Math.cos(a) * 62); m.lookAt(0, 1, 0); es.add(m); strips.push(m); const w = new T.Mesh(new T.PlaneGeometry(3, 5), new T.MeshBasicMaterial()); w.position.copy(m.position).multiplyScalar(.96); w.position.y = 3 + i % 4; w.lookAt(0, w.position.y, 0); es.add(w); strips.push(w); }
  skyU.bare.value = 1; const envs = E.map((e, i) => { setSky(e, i); strips.forEach((m, k) => { m.visible = i !== 0 && i !== 3; m.material.color.copy(k % 2 ? new T.Color('#ffcf94').multiplyScalar(e.lamp * 2.4) : e.fog).multiplyScalar(k % 2 ? 1 : .42); if (k % 2) m.visible &&= e.lamp > .5; }); return pm.fromScene(es, 0, .1, 900).texture; }); skyU.bare.value = 0; pm.dispose();

  const sun = new T.DirectionalLight(); scene.add(sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 3072); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 240 });
  const beam = new T.SpotLight('#eaf0ff', 0, 70, .46, .75, 1.2); scene.add(beam, beam.target);

  // ---- gates: a disc that shows the same road, rendered again in the next light ----
  const discMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { map: { value: rtB.texture }, res: { value: new T.Vector2() }, al: { value: 0 }, rim: { value: new T.Color() } }, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 u; uniform sampler2D map; uniform vec2 res; uniform float al; uniform vec3 rim; void main(){ float r=length(u); vec2 o=-u*.012*smoothstep(.86,1.,r); vec3 c=texture2D(map,gl_FragCoord.xy/res+o).rgb; c+=rim*smoothstep(.95,1.,r)*.3; gl_FragColor=vec4(c,al); }' });
  gates.forEach(g => { g.disc.material = discMat; g.disc.renderOrder = 5; });

  // ---- finishing: bloom, zoom blur near a gate, film curve, vignette ----
  const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', pass = (uniforms, fragmentShader) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: VS, fragmentShader });
  const blur = pass({ map: { value: null }, st: { value: new T.Vector2() }, px: { value: new T.Vector2() }, th: { value: 0 } }, 'varying vec2 u; uniform sampler2D map; uniform vec2 st,px; uniform float th; vec3 g(vec2 p){ vec3 c=min(texture2D(map,p).rgb,vec3(7.)); return th>0.?c*smoothstep(th,th*2.2,max(c.r,max(c.g,c.b))):c; } void main(){ vec3 o=vec3(0.); float s=0.; for(int i=-10;i<=10;i++){ float w=exp(-float(i*i)/34.); vec2 p=u+st*float(i); vec3 c=th>0.?(g(p+px*vec2(1.,1.))+g(p+px*vec2(-1.,1.))+g(p+px*vec2(1.,-1.))+g(p-px))*.25:g(p); o+=c*w; s+=w; } gl_FragColor=vec4(o/s,1.); }');
  const post = pass({ map: { value: null }, bl: { value: b1.texture }, z: { value: 0 }, raw: { value: 0 } }, `varying vec2 u; uniform sampler2D map,bl; uniform float z,raw; ${ACES}
    void main(){ vec3 o=vec3(0.); float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5); if(z<.003) o=texture2D(map,u).rgb; else { for(int i=0;i<14;i++) o+=min(texture2D(map,mix(u,vec2(.5),(float(i)+j)/14.*z)).rgb,vec3(4.)); o/=14.; }
      if(raw<.5){ vec2 q=u-.5; o=aces((o+texture2D(bl,u).rgb)*(1.-dot(q,q)*.34)); } o+=(j-.5)/190.; gl_FragColor=vec4(o,1.);
      #include <colorspace_fragment>
    }`);
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), post); quad.frustumCulled = false; const qs = new T.Scene(); qs.add(quad); const qc = new T.Camera(), run = (m, t) => { quad.material = m; renderer.setRenderTarget(t); renderer.render(qs, qc); };

  let ratio = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75), w = 0, h = 0;
  const size = () => { w = innerWidth; h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); const a = Math.round(w * ratio), b = Math.round(h * ratio); for (const r of [rtA, rtB, rtD]) r.setSize(a, b); for (const r of [b1, b2]) r.setSize(a >> 2, b >> 2); discMat.uniforms.res.value.set(a, b); desk.resize(w / h); cam.aspect = w / h; sizeTrack(); };
  size(); addEventListener('resize', () => { if (innerWidth !== w || Math.abs(innerHeight - h) > 120) size(); });

  const plane = new T.Plane(new T.Vector3(0, 0, 1), 1e6); renderer.clippingPlanes = [plane];
  const eA = mkEnv(), eB = mkEnv(), tv = new T.Vector3(), cp = new T.Vector3();
  function light(e, i) {
    setSky(e, i); scene.environment = envs[i]; scene.environmentIntensity = e.env; scene.fog.color.copy(e.fog); scene.fog.near = 40; scene.fog.far = [430, 520, 480, 480, 340, 620][i];
    sun.color.copy(e.sun); sun.intensity = e.si; tv.copy(e.sd); tv.y = Math.max(.24, tv.y); sun.target.position.copy(cp); sun.position.copy(cp).addScaledVector(tv.normalize(), 120); sun.target.updateMatrixWorld();
    for (const m of mats.facade) m.emissiveIntensity = e.lamp * e.lamp * 1.25; mats.bulb.color.setScalar(.55 + e.lamp * 3.2); mats.glow.color.setScalar(e.lamp * .55); mats.pool.color.setScalar(e.lamp * e.lamp * .34); for (const m of mats.signs) m.color.setScalar(e.sign * (1 + e.lamp * .25));
    beam.intensity = e.lamp * 42; car.light(e.lamp); const s = mats.sea.uniforms; s.water.value.copy(e.water); s.hor.value.copy(e.hor).lerp(e.fog, .35); s.top.value.copy(e.top); s.sunC.value.copy(e.sun); s.sunD.value.copy(e.sd);
  }

  const cont = (d, k) => { let i = 0; while (i < stops.length - 1 && d > stops[i + 1].d) i++; const a = stops[i], b = stops[Math.min(i + 1, stops.length - 1)]; return a === b ? a[k] : mix(a[k], b[k], ss(a.d, b.d, d)); };
  const clockEl = $('#clock'), partEl = $('#part'), endEl = $('#end'), deskHint = $('#deskhint'), nav = $$('#route a'), mark = $('#mark'), parts = ['Sunrise', 'Morning', 'Afternoon', 'Evening', 'Dusk', 'Night'];
  const fmt = v => { const m = Math.floor(v * 60 / 5) * 5, H = Math.floor(m / 60); return `${(H + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${H < 12 ? 'am' : 'pm'}`; };

  // autopilot
  let auto = false; const go = $('#auto'), setAuto = v => { auto = v; go.textContent = v ? 'Stop' : 'Drive for me'; go.setAttribute('aria-pressed', v); };
  go.onclick = () => { if (!auto && scrollY > LEN * vh() - 9) scrollTo(0, 0); setAuto(!auto); };
  for (const ev of ['wheel', 'touchstart', 'keydown']) addEventListener(ev, e => { if (auto && !e.target.closest?.('#auto')) setAuto(false); }, { passive: true });
  drive = { to(i) { setAuto(false); scrollTo({ top: i ? stops[i].at * vh() : INTRO * vh(), behavior: calm ? 'auto' : 'smooth' }); } };

  const target = () => s2d(Math.min(LEN, scrollY / vh()));
  let su = Math.min(LEN, scrollY / vh()), d = target(), last = performance.now(), spd = 0, slow = 0, frames = 0, chNow = '', yAcc = null;
  if (location.hash) { const i = stops.findIndex(s => s.el.id === location.hash.slice(1)); if (i > 0) { scrollTo(0, stops[i].at * vh()); d = target(); su = stops[i].at; } }

  function frame(now) {
    requestAnimationFrame(frame); if (document.body.classList.contains('page')) { last = now; return; }
    const raw = now - last, dt = Math.min(.06, raw / 1000), t = now / 1000; last = now;
    if (auto) { yAcc = yAcc == null || Math.abs(yAcc - scrollY) > 40 ? scrollY : yAcc; yAcc += dt * vh() * .27; scrollTo(0, yAcc); if (yAcc > LEN * vh()) setAuto(false); } else yAcc = null;
    const snap = window.__snap || calm, od = d; d += (target() - d) * (snap ? 1 : 1 - Math.exp(-dt * 4.5)); if (Math.abs(target() - d) < .002) d = target(); spd = mix(spd, Math.abs(d - od) / Math.max(dt, .001), .15);
    const u = Math.min(LEN, scrollY / vh()); su += (u - su) * (snap ? 1 : 1 - Math.exp(-dt * 5)); if (Math.abs(u - su) < .0004) su = u; const z = zoomAt(su), town = z > .9995, night = su > TOWN;

    place(d, 1.9, .02, cp); car.root.position.copy(cp); car.root.rotation.set(pitch(d), yaw(d), 0, 'YXZ'); car.update(t, d, spd, bend(d) * Math.min(1, .3 + spd * .03));
    const f = forward(d, tv).clone(); beam.position.copy(cp).addScaledVector(f, 2.3); beam.position.y += .75; beam.target.position.copy(cp).addScaledVector(f, 24); beam.target.position.y -= .7; beam.target.updateMatrixWorld(); mats.sea.uniforms.t.value = skyU.t.value = t;

    // camera: centred and level at a gate, off to one side at a stop
    const tall = h > w, dist0 = cont(d, 'dist') * (tall ? 1.12 : 1); let near = 1e9; for (const g of GATES) near = Math.min(near, Math.abs(d - dist0 - g));
    const gate = Math.exp(-((near / 20) ** 2)), free = 1 - gate, az = cont(d, 'az') * free, cd = d - dist0 * Math.cos(az);
    place(cd, 1.2 * free - dist0 * Math.sin(az), mix(RING_Y - .7, cont(d, 'h'), free), cam.position); place(d + 9, cont(d, 'look') * free * (tall ? 1.35 : 1), mix(RING_Y - .9, cont(d, 'ly'), free), tv); cam.lookAt(tv);
    const kick = calm ? 0 : Math.exp(-((near / 9) ** 2)); cam.fov = (tall ? 60 : 43) + kick * 28;
    const sx = tall ? 0 : Math.min(.17, .17 * Math.min(1, w / 1000)) * free, sy = tall ? (d > 610 && d < 856 ? mix(.27, .22, Math.min(1, (d - 610) / 20, (856 - d) / 20)) : .27) * free * ss(28, 60, d) : 0; cam.setViewOffset(w, h, -sx * w, sy * h, w, h); cam.updateMatrixWorld(); sky.position.copy(cam.position);

    let ch = 0; gates.forEach((g, i) => { if (Math.abs(cd - g.d) < 40 ? tv.copy(cam.position).sub(g.pos).dot(g.n) > -.02 : cd > g.d) ch = i + 1; g.disc.visible = false; });
    const nx = gates[ch], gap = nx ? nx.d - cd : 1e9;
    if (nx && gap < 170) { // beyond the gate, in its light
      light(envAt(ch + 1, nx.d, eB), ch + 1); plane.normal.copy(nx.n); plane.constant = -nx.n.dot(nx.pos) + .03; renderer.setRenderTarget(rtB); renderer.render(scene, cam);
      nx.disc.visible = true; discMat.uniforms.al.value = 1 - ss(125, 165, gap); discMat.uniforms.rim.value.copy(eB.sun);
    }
    light(envAt(ch, cd, eA), ch); plane.normal.set(0, 0, 1); plane.constant = 1e6; renderer.setRenderTarget(rtA); renderer.render(scene, cam);
    blur.uniforms.map.value = rtA.texture; blur.uniforms.th.value = 1.15; blur.uniforms.px.value.set(1 / rtA.width, 1 / rtA.height); blur.uniforms.st.value.set(1 / b1.width, 0); run(blur, b2); blur.uniforms.map.value = b2.texture; blur.uniforms.th.value = 0; blur.uniforms.st.value.set(0, 1 / b1.height); run(blur, b1);
    if (!town) { desk.update(z, night, night && !tall ? .16 : 0); renderer.setRenderTarget(rtD); renderer.render(desk.scene, desk.cam); }
    post.uniforms.map.value = town ? rtA.texture : rtD.texture; post.uniforms.raw.value = town ? 0 : 1; post.uniforms.z.value = calm ? 0 : town ? kick * .11 * Math.min(1, spd / 14 + .06) : .05 * Math.sin(Math.PI * ss(.5, 1, z)); run(post, null);

    // panels, clock, route
    for (const s of stops) { const on = !town && z < .98 ? false : s === stops[0] ? d < s.d + 11 : s === stops.at(-1) ? d > s.d - 13 : Math.abs(d - s.d) < 12; if (on !== s.on) { s.on = on; s.el.classList.toggle('on', on); } }
    endEl.classList.toggle('on', night && z < .12); deskHint.classList.toggle('on', !night && z < .05);
    const p = Math.min(1, Math.max(0, (cd - starts[ch]) / (ends[ch] - starts[ch]))), c = town ? fmt(mix(...E[ch].clock, p)) : night ? '11:15 pm' : '5:45 am'; if (clockEl.textContent !== c) clockEl.textContent = c;
    const where = town ? parts[ch] : 'At the desk'; if (where !== chNow) partEl.textContent = chNow = where;
    const sec = Math.max(0, ...stops.map(s => d > s.d - 14 ? s.ch : 0)); nav.forEach((a, i) => a.toggleAttribute('aria-current', i === sec)); const cs = GATES.reduce((n, g) => n + (d > g), 0); mark.style.width = `${Math.min(100, (cs + Math.min(1, Math.max(0, (d - starts[cs]) / (ends[cs] - starts[cs])))) / 6 * 100)}%`;

    // give weak devices a lighter picture
    if (document.visibilityState === 'visible' && ++frames > 40) { slow = raw > 34 ? slow + 1 : Math.max(0, slow - .5); if (slow > 45 && !window.__snap) { slow = 0; if (ratio > .8) { ratio = Math.max(.75, ratio * .75); size(); } else if (sun.castShadow) sun.castShadow = false; } }
  }
  requestAnimationFrame(frame);
}

$$('a[data-go]').forEach(a => a.addEventListener('click', e => { if (document.body.classList.contains('page')) return; e.preventDefault(); drive?.to(stops.findIndex(s => s.el.id === a.getAttribute('href').slice(1))); }));
$$('.full').forEach(b => { b.onclick = () => setMode(true, b.closest('.stop')); });
$('#again').onclick = () => scrollTo({ top: 0, behavior: 'auto' }); sizeTrack();
if (calm) { $('#mode').textContent = 'Take the drive'; document.body.classList.add('page'); } else boot();
