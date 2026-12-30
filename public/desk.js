// The desk that opens and closes the drive: a photograph from directly above, by day and by night.
// The picture printed on the sheet is the live road, in the proportions of the screen, so filling the screen with it is seamless.
import * as T from './vendor/three.module.min.js';
import { canvasTex, FONT } from './textures.js';

export const ACES = `vec3 aces(vec3 c){ c*=1.12; mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c=a*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(b*c,0.,1.); }`;
const IW = 16 / 9; // the photo is 16/9 wide and 1 tall, origin at its top left
const SHEET = { day: [.3977, .164, .6023, .648], night: [.3985, .163, .6015, .638] };
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;

export async function buildDesk(picture, bloom) {
  const load = async u => { const t = await new T.TextureLoader().loadAsync(u); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 12; return t; };
  const [day, night] = await Promise.all([load('assets/desk-day.jpg'), load('assets/desk-night.jpg')]);
  const scene = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 10); cam.position.z = 5;
  const photo = new T.Mesh(new T.PlaneGeometry(IW, 1), new T.MeshBasicMaterial({ map: day })); photo.position.set(IW / 2, -.5, 0); scene.add(photo);
  const ink = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ transparent: true })); ink.position.z = 1; scene.add(ink);
  const pic = new T.ShaderMaterial({ uniforms: { map: { value: picture }, bl: { value: bloom }, k: { value: 0 }, lit: { value: new T.Color() } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D map,bl; uniform float k; uniform vec3 lit; ${ACES} void main(){ vec2 q=u-.5; vec3 c=aces((texture2D(map,u).rgb+texture2D(bl,u).rgb)*(1.-dot(q,q)*.34)); gl_FragColor=vec4(mix(c*lit,c,k),1.); }` });
  const frame = new T.Mesh(new T.PlaneGeometry(1, 1), pic); frame.position.z = 2; scene.add(frame);
  let aspect = 1, now = '', pw = 1, ph = 1, cx = 0, cy = 0;
  function layout(which) {
    now = which; const [x0, y0, x1, y1] = SHEET[which], W = (x1 - x0) * IW, H = y1 - y0; photo.material.map = which === 'day' ? day : night;
    pw = Math.min(W * .84, H * .53 * aspect); ph = pw / aspect; const top = H * .235; cx = (x0 + x1) / 2 * IW; cy = -(y0 + top + ph / 2); frame.scale.set(pw, ph, 1); frame.position.set(cx, cy, 2);
    ink.scale.set(W, H, 1); ink.position.set(cx, -(y0 + y1) / 2, 1); ink.material.map?.dispose();
    ink.material.map = canvasTex(1504, 2000, (x, w, h) => { const f = (a, z) => `${a} ${z}px ${FONT}`, L = w * .08; x.clearRect(0, 0, w, h); x.fillStyle = '#15181b'; x.font = f(700, 148); x.fillText('Janmejoy Kar', L - 6, 232); x.font = f(500, 55); x.fillStyle = '#4b5156'; x.fillText('Data and Power BI Engineer', L, 330); x.fillStyle = '#b08d3a'; x.fillRect(L, 385, w * .84, 5);
      const y = (top + ph) / H * h + 100; if (h - y > 300) [['2020', 'Machine Learning Trainee', 'Indian Servers'], ['2020', 'Business Strategist', 'Filing Rabbit'], ['2023', 'Data Analytics Intern', 'Group O'], ['2024', 'Data Analytics Specialist', 'Group O']].slice(-Math.floor((h - y) / 104)).forEach(([a, b, c], i) => { x.fillStyle = '#8f7027'; x.font = f(600, 46); x.fillText(a, L + 92, y + i * 98); x.fillStyle = '#15181b'; x.fillText(b, L + 262, y + i * 98); x.fillStyle = '#5a6066'; x.font = f(500, 46); x.fillText(c, L + 262 + x.measureText(b).width * 1.06 + 26, y + i * 98); }); });
    ink.material.color.set(which === 'day' ? '#fff' : '#d8c8b0');
  }
  return { scene, cam, resize(a) { aspect = a; now = ''; },
    // z: 0 = the whole desk, 1 = the picture fills the screen
    update(z, isNight, side) {
      const w = isNight ? 'night' : 'day'; if (w !== now) layout(w); pic.uniforms.k.value = ss(.4, .97, z); pic.uniforms.lit.value.set(isNight ? '#e6d3bd' : '#f3efe8');
      const h0 = Math.min(1, IW / aspect) * (side ? .84 : 1), h = h0 * (ph / h0) ** z, m = (h - ph) / (h0 - ph), slackX = Math.max(0, (IW - h0 * aspect) / 2), slackY = (1 - h0) / 2;
      const x0 = IW / 2 - Math.min(slackX, side), y0 = -.5 + slackY * .3; cam.left = -h * aspect / 2; cam.right = h * aspect / 2; cam.top = h / 2; cam.bottom = -h / 2; cam.position.x = mix(cx, x0, m); cam.position.y = mix(cy, y0, m); cam.updateProjectionMatrix();
    } };
}
