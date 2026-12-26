// Stars, dust, rings and words that fly off whatever gets hit.
import * as THREE from "../suck/lib/three.js";
import { make } from "../suck/panel.js";
import { BIT_SHAPES, starShape } from "./pals.js";

const V = THREE.Vector3;
const { clamp } = THREE.MathUtils;

class Bits {
  constructor(scene, shape, material, most) {
    this.mesh = new THREE.InstancedMesh(shape, material, most);
    this.mesh.frustumCulled = false;
    this.all = Array.from({ length: most }, () => ({ left: 0, at: new V(), way: new V(), turn: new THREE.Euler(), spin: new V(), size: 0, long: 1, pull: 9 }));
    this.next = 0;
    this.place = new THREE.Matrix4();
    this.turn = new THREE.Quaternion();
    this.scale = new V();
    this.all.forEach((_, i) => { this.mesh.setMatrixAt(i, this.place.makeScale(0, 0, 0)); this.mesh.setColorAt(i, new THREE.Color("#fff")); });
    scene.add(this.mesh);
  }
  throw(at, { colour, size = 0.12, speed = 4, up = 4, long = 0.7, pull = 13, wide = 0.1 }) {
    const i = this.next, bit = this.all[i], a = Math.random() * Math.PI * 2, out = Math.random();
    this.next = (i + 1) % this.all.length;
    bit.at.copy(at).add(new V(Math.cos(a) * wide, 0, Math.sin(a) * wide));
    bit.way.set(Math.cos(a) * speed * (0.4 + out * 0.6), up * (0.5 + Math.random() * 0.7), Math.sin(a) * speed * (0.4 + out * 0.6));
    bit.turn.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    bit.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(18);
    Object.assign(bit, { size: size * (0.7 + Math.random() * 0.6), long: long * (0.75 + Math.random() * 0.5), pull });
    bit.left = bit.long;
    this.mesh.setColorAt(i, new THREE.Color(colour));
    this.mesh.instanceColor.needsUpdate = true;
  }
  update(delta) {
    this.all.forEach((bit, i) => {
      if (bit.left <= 0) return;
      bit.left -= delta;
      bit.way.y -= bit.pull * delta;
      bit.at.addScaledVector(bit.way, delta);
      bit.turn.x += bit.spin.x * delta; bit.turn.y += bit.spin.y * delta; bit.turn.z += bit.spin.z * delta;
      const k = clamp(bit.left / bit.long, 0, 1);
      this.mesh.setMatrixAt(i, this.place.compose(bit.at, this.turn.setFromEuler(bit.turn), this.scale.setScalar(bit.size * Math.min(1, k * 2.4))));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Effects {
  constructor(scene, camera, words) {
    Object.assign(this, { scene, camera, box: words, words: [], rings: [], puffs: [], arcs: [], kind: "stars" });
    this.stars = new Bits(scene, starShape, new THREE.MeshStandardMaterial({ roughness: 0.35, emissive: "#ffffff", emissiveIntensity: 0.12, side: THREE.DoubleSide }), 120);
    this.chips = new Bits(scene, new THREE.BoxGeometry(1, 0.16, 0.6), new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), 260);
    this.sparks = new Bits(scene, new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.2, 3.2) }), 90);
    const shape = new THREE.RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i += 1) { const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); mesh.visible = false; mesh.renderOrder = 4; scene.add(mesh); this.rings.push({ mesh, time: 9, long: 1, size: 1 }); }
    const soft = document.createElement("canvas"), pen = Object.assign(soft, { width: 64, height: 64 }).getContext("2d"), fade = pen.createRadialGradient(32, 32, 2, 32, 32, 31);
    fade.addColorStop(0, "rgba(255,255,255,.95)");
    fade.addColorStop(0.5, "rgba(255,255,255,.5)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(soft);
    // Lightning is a chain of thin boxes that keeps changing its mind.
    this.zaps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.6, 9) }), 90);
    this.zaps.frustumCulled = false;
    this.zaps.count = 0;
    scene.add(this.zaps);
    for (let i = 0; i < 40; i += 1) { const mesh = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); mesh.visible = false; mesh.renderOrder = 3; scene.add(mesh); this.puffs.push({ mesh, left: 0, long: 1, size: 1, way: new V() }); }
  }

  setKind(kind) { this.kind = kind; if (kind !== "mix") this.stars.mesh.geometry = BIT_SHAPES[kind]; }
  zap(from, to) { this.arcs.push({ from: from.clone(), to: to.clone(), left: 0.34, path: [] }); }
  burst(at, { count = 8, colour = "#ffd23e", ...rest } = {}) { if (this.kind === "mix") this.stars.mesh.geometry = Object.values(BIT_SHAPES)[Math.floor(Math.random() * 6)]; for (let i = 0; i < count; i += 1) this.stars.throw(at, { colour, ...rest }); }
  confetti(at, count = 60) { const colours = ["#ff4a30", "#ffc93c", "#2f6bff", "#f4f4ef", "#22b573"]; for (let i = 0; i < count; i += 1) this.chips.throw(at, { colour: colours[i % 5], size: 0.16, speed: 5.5, up: 9, long: 2.1, pull: 9 }); }
  spark(at, count = 2, colour = "#ffb347") { for (let i = 0; i < count; i += 1) this.sparks.throw(at, { colour, size: 0.03, speed: 1.6, up: 2, long: 0.32, pull: 7, wide: 0.01 }); }
  ring(at, { size = 1.3, colour = "#ffffff", long = 0.36, strong = 0.8 } = {}) {
    const one = this.rings.reduce((a, b) => (b.time / b.long > a.time / a.long ? b : a));
    Object.assign(one, { time: 0, size, long, strong });
    one.mesh.position.copy(at);
    one.mesh.material.color.set(colour);
    one.mesh.visible = true;
  }
  dust(at, { count = 5, size = 0.6, colour = "#ffffff", strong = 0.5, speed = 1.6, long = 0.5, up = 0.8 } = {}) {
    for (const puff of this.puffs.filter(({ left }) => left <= 0).slice(0, count)) {
      const a = Math.random() * Math.PI * 2;
      Object.assign(puff, { long: long * (0.7 + Math.random() * 0.6), size: size * (0.7 + Math.random() * 0.6), strong });
      puff.left = puff.long;
      puff.way.set(Math.cos(a) * speed, up * (0.4 + Math.random()), Math.sin(a) * speed);
      puff.mesh.position.copy(at).addScaledVector(puff.way, 0.06);
      puff.mesh.material.color.set(colour);
      puff.mesh.visible = true;
    }
  }
  pop(text, at, { big = false, tone = "", colour = "" } = {}) {
    const element = make("p", { className: `pop${big ? " pop--big" : ""}${tone ? ` pop--${tone}` : ""}${colour ? " pop--theirs" : ""}` }, make("span", {}, text));
    if (colour) { const { r, g, b } = new THREE.Color(colour); element.style.setProperty("--theirs", colour); element.style.setProperty("--on-theirs", 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? "#101010" : "#fff"); }
    this.box.append(element);
    this.words.push({ element, at: at.clone(), time: 0 });
    if (this.words.length > 12) this.words.shift().element.remove();
  }
  clear() { for (const { element } of this.words) element.remove(); this.words = []; }

  drawArcs(delta) {
    const place = new THREE.Matrix4(), way = new V(), turn = new THREE.Quaternion(), size = new V(), ahead = new V(1, 0, 0);
    let n = 0;
    this.arcs = this.arcs.filter((arc) => (arc.left -= delta) > 0);
    for (const { from, to, path, left } of this.arcs) {
      path.length = 0;
      const steps = 8, far = from.distanceTo(to);
      for (let i = 0; i <= steps; i += 1) { const t = i / steps, loose = i && i < steps ? far * 0.07 + 0.1 : 0; path.push(new V().lerpVectors(from, to, t).add(new V((Math.random() - 0.5) * loose, Math.sin(t * Math.PI) * far * 0.16 + (Math.random() - 0.5) * loose, (Math.random() - 0.5) * loose))); }
      const thin = 0.05 * Math.min(1, left / 0.2) + 0.012;
      for (let i = 0; i < steps && n < 90; i += 1) { way.copy(path[i + 1]).sub(path[i]); const long = way.length(); turn.setFromUnitVectors(ahead, way.normalize()); this.zaps.setMatrixAt(n++, place.compose(path[i].clone().lerp(path[i + 1], 0.5), turn, size.set(long + 0.03, thin, thin))); }
    }
    this.zaps.count = n;
    if (n) this.zaps.instanceMatrix.needsUpdate = true;
  }

  update(delta, w, h) {
    this.drawArcs(delta);
    this.stars.update(delta);
    this.chips.update(delta);
    this.sparks.update(delta);
    for (const ring of this.rings) {
      if (!ring.mesh.visible) continue;
      ring.time += delta;
      const t = ring.time / ring.long;
      if (t >= 1) { ring.mesh.visible = false; continue; }
      ring.mesh.scale.setScalar(0.1 + ring.size * (1 - (1 - t) ** 3));
      ring.mesh.material.opacity = ring.strong * (1 - t) ** 1.4;
    }
    for (const puff of this.puffs) {
      if (puff.left <= 0) continue;
      puff.left -= delta;
      const t = 1 - puff.left / puff.long;
      puff.mesh.visible = puff.left > 0;
      puff.way.multiplyScalar(Math.exp(-delta * 4));
      puff.mesh.position.addScaledVector(puff.way, delta);
      puff.mesh.scale.setScalar(puff.size * (0.4 + t));
      puff.mesh.material.opacity = puff.strong * (1 - t) ** 1.3;
    }
    const taken = [], spot = new V();
    this.words = this.words.filter((word) => {
      word.time += delta;
      if (word.time > 1.1) { word.element.remove(); return false; }
      spot.copy(word.at);
      spot.y += word.time * 0.6;
      spot.project(this.camera);
      const wide = (word.wide ??= word.element.firstElementChild.offsetWidth / 2 + 4), x = clamp(((spot.x + 1) / 2) * w, wide + 4, w - wide - 4);
      let y = clamp(((1 - spot.y) / 2) * h, 56, h - 40);
      while (taken.some((one) => Math.abs(one.x - x) < one.wide + wide && Math.abs(one.y - y) < 30)) y -= 30;
      taken.push({ x, y, wide });
      word.element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      return true;
    });
  }
}
