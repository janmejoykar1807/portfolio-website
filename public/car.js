// "Car Concept" by Eric Chadwick / Darmstadt Graphics Group for Khronos, CC BY 4.0, from a CC0 model by Unity Fan. Trimmed and compressed.
import * as T from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { canvasTex, FONT } from './textures.js';

export async function loadCar(url, glow) {
  const g = await new GLTFLoader().loadAsync(url), root = new T.Group(), body = new T.Group(); root.add(body); const m = g.scene; m.rotation.y = Math.PI; body.add(m);
  const box = new T.Box3().setFromObject(m), size = box.getSize(new T.Vector3()), k = 4.7 / Math.max(size.x, size.z); m.scale.multiplyScalar(k);
  const lamps = { tail: [], head: [] }, spin = [];
  m.traverse(o => { if (/^Wheel(Front|Rear)[LR]$/.test(o.name)) o.children.forEach(c => { if (!/Pad/.test(c.name)) spin.push(c); });
    if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; const a = o.material, n = a.name || '';
    if (/Brakelight|Signallight/.test(n)) { a.emissive.set('#ff1c10'); lamps.tail.push(a); } if (/Headlight/.test(n)) { a.emissive.set('#eef4ff'); lamps.head.push(a); }
    if (/^Paint 1/.test(n)) { a.color.set('#5b656e'); a.metalness = .78; a.roughness = .3; a.clearcoat = 1; a.clearcoatRoughness = .03; a.iridescence = 0; }
    if (/^Paint 2/.test(n)) { a.color.set('#0c0e10'); a.roughness = .25; a.iridescence = 0; }
    if (/^Interior 3/.test(n)) a.color.set('#8a6a45');
    if (a.transmission) { a.transmission = 0; a.transparent = true; a.opacity = .55; a.color.set('#0b1013'); a.roughness = .04; a.metalness = 0; a.envMapIntensity = 1.6; } });
  box.setFromObject(m); m.position.y -= box.min.y; m.position.x -= (box.min.x + box.max.x) / 2; m.position.z -= (box.min.z + box.max.z) / 2;
  const shadow = new T.Mesh(new T.PlaneGeometry(3.1, 6).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: glow, color: '#000', transparent: true, opacity: 1, depthWrite: false })); shadow.position.y = .012; shadow.renderOrder = 1; root.add(shadow);
  return { root, body, size: size.multiplyScalar(k), names: g.scene, update(t, d, speed, lean) { for (const w of spin) w.rotation.x = d / .36; body.rotation.z = lean * .22; body.position.y = Math.sin(t * 11) * .003 * Math.min(1, speed * .1); }, light(n) { for (const a of lamps.tail) a.emissiveIntensity = .25 + n * 4; for (const a of lamps.head) a.emissiveIntensity = .8 + n * 5; } };
}
