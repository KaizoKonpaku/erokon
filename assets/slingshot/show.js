// What makes a shot feel good: slow motion, shaking, a camera that goes along, trails, rings and words in the air.
import * as THREE from "../suck/lib/three.js";
import * as noise from "../suck/noise.js";
import { make } from "../suck/panel.js";
import { smooth } from "./flight.js";

const V = THREE.Vector3;
const { clamp, lerp } = THREE.MathUtils;
const LONG = 48;

// A strip behind something that flies, thinner and fainter the older it is.
class Trail {
  constructor(scene, from, { colour = "#ffffff", wide = 0.12, long = 0.4, strong = 0.5 }) {
    Object.assign(this, { from, wide, long, strong, spots: [], colour: new THREE.Color(colour) });
    const geometry = new THREE.BufferGeometry(), index = [];
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(LONG * 9), 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(LONG * 12), 4));
    for (let i = 0; i < LONG - 1; i += 1) for (const k of [0, 1]) { const a = i * 3 + k; index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
  }
  update(delta, eye) {
    const at = this.from?.();
    if (!at) this.from = null;
    else if (!this.spots[0] || this.spots[0].at.distanceTo(at) > 0.03) this.spots.unshift({ at: at.clone(), age: 0 });
    for (const spot of this.spots) spot.age += delta;
    this.spots = this.spots.filter(({ age }) => age < this.long).slice(0, LONG);
    const { position, color } = this.mesh.geometry.attributes, count = this.spots.length, way = new V(), side = new V();
    this.spots.forEach(({ at: spot, age }, i) => {
      const old = age / this.long, wide = this.wide * (1 - old), faint = this.strong * (1 - old) ** 1.5 * Math.min(1, i / 2);
      way.copy(this.spots[Math.max(0, i - 1)].at).sub(this.spots[Math.min(count - 1, i + 1)].at);
      side.crossVectors(way, eye.clone().sub(spot)).normalize().multiplyScalar(wide);
      // Bright in the middle and nothing at the edges.
      for (const k of [0, 1, 2]) { position.setXYZ(i * 3 + k, spot.x + side.x * (k - 1), spot.y + side.y * (k - 1), spot.z + side.z * (k - 1)); color.setXYZW(i * 3 + k, this.colour.r, this.colour.g, this.colour.b, k === 1 ? faint : 0); }
    });
    position.needsUpdate = color.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, Math.max(0, count - 1) * 12);
    this.mesh.visible = count > 1;
    return Boolean(this.from) || count > 1;
  }
}

export class Show {
  constructor({ stage, area, pops }) {
    Object.assign(this, { stage, area, pops, calm: matchMedia("(prefers-reduced-motion: reduce)"), speed: 1, slowLeft: 0, slowTo: 0.14, hurt: 0, kicked: 0, clock: 0, view: null, mix: 0, from: null, fromTime: 0, rush: 0, words: [], trails: new Set(), rings: new Set() });
    this.eye = { at: new V(), look: new V(), fov: 36 };
    this.now = { at: new V(0, 3, 18), look: new V(0, 1.5, 5), fov: 36 };
    this.light = new THREE.PointLight("#ffb070", 0, 26, 1.8);
    stage.scene.add(this.light);
    this.ringShape = new THREE.RingGeometry(0.95, 1, 64);
  }

  // ---- time
  slow(seconds, to = 0.14) {
    if (this.calm.matches) return;
    if (this.slowLeft <= 0 && this.speed > 0.7) noise.slowDown();
    this.slowLeft = Math.max(this.slowLeft, seconds);
    this.slowTo = to;
    this.area.classList.add("is-slow");
  }

  // ---- shaking and kicking
  shake(amount) { if (!this.calm.matches) this.hurt = Math.min(1, this.hurt + amount); }
  kick(amount) { if (!this.calm.matches) this.kicked = amount; }
  flash(at, power = 30, colour = "#ffb070") { this.light.position.copy(at); this.light.color.set(colour); this.light.intensity = power; }

  // ---- things in the air
  trail(from, options) { this.trails.add(new Trail(this.stage.scene, from, options)); }
  ring(at, { size = 1.2, colour = "#ffffff", flat = false, long = 0.45, strong = 0.8 } = {}) {
    const mesh = new THREE.Mesh(this.ringShape, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: strong, depthWrite: false, side: THREE.DoubleSide }));
    mesh.position.copy(at);
    if (flat) mesh.rotation.x = -Math.PI / 2;
    mesh.scale.setScalar(0.01);
    mesh.renderOrder = 5;
    this.stage.scene.add(mesh);
    this.rings.add({ mesh, size, flat, long, strong, time: 0 });
  }
  pop(text, at, { big = false } = {}) {
    const element = make("p", { className: `pop${big ? " pop--big" : ""}` }, make("span", {}, text)), close = this.words.filter((word) => word.time < 0.35 && word.at.distanceTo(at) < 2).length;
    this.pops.append(element);
    this.words.push({ element, at: at.clone().add(new V(0, close * 0.42, 0)), time: 0 });
  }

  // ---- the camera
  // view gives { at, look } every frame, and nothing once it's over.
  go(view, { cut = false } = {}) {
    if (this.calm.matches) return;
    this.view = view;
    if (!cut) return;
    const first = view(0);
    if (first) { this.eye.at.copy(first.at); this.eye.look.copy(first.look); this.eye.fov = first.fov ?? this.now.fov; this.mix = 1; }
  }
  stop() { this.view = null; }
  get filming() { return this.mix > 0.01; }
  // The next view starts from where the camera is now, so nothing jumps.
  change() { if (!this.calm.matches) { this.from = { at: this.now.at.clone(), look: this.now.look.clone(), fov: this.now.fov }; this.fromTime = 0; } }

  place(at, look, fov, real, floor) {
    const { camera } = this.stage, { eye, now } = this;
    if (this.from) {
      this.fromTime += real / 0.7;
      if (this.fromTime >= 1) this.from = null;
      else { const t = smooth(this.fromTime); at = this.from.at.clone().lerp(at, t); look = this.from.look.clone().lerp(look, t); fov = lerp(this.from.fov, fov, t); }
    }
    const seen = this.view?.(real) ?? null;
    if (!seen) this.view = null;
    else {
      if (this.mix === 0) { eye.at.copy(at); eye.look.copy(look); eye.fov = fov; }
      const ease = 1 - Math.exp(-real * (seen.quick ?? 6));
      eye.at.lerp(seen.at, ease);
      eye.look.lerp(seen.look, ease);
      eye.fov = lerp(eye.fov, seen.fov ?? fov, ease);
    }
    this.mix = clamp(this.mix + (seen ? real * 4 : -real * 1.35), 0, 1);
    this.rush = lerp(this.rush, seen?.rush ?? 0, 1 - Math.exp(-real * 7));
    const m = smooth(this.mix);
    now.at.copy(at).lerp(eye.at, m);
    now.look.copy(look).lerp(eye.look, m);
    now.fov = lerp(fov, eye.fov, m);
    now.at.y = Math.max(now.at.y, floor(now.at.x, now.at.z) + 0.3);
    camera.position.copy(now.at);
    camera.lookAt(now.look);

    this.clock += real;
    this.hurt = Math.max(0, this.hurt - real * 1.5);
    this.kicked *= Math.exp(-real * 5.5);
    const jolt = this.hurt * this.hurt * 0.05, c = this.clock * 34;
    if (jolt > 0.0001) { camera.rotateX(Math.sin(c) * jolt); camera.rotateY(Math.sin(c * 1.27 + 2) * jolt); camera.rotateZ(Math.sin(c * 0.83 + 4) * jolt * 0.7); }
    const wide = now.fov + this.kicked;
    if (Math.abs(camera.fov - wide) > 0.01) { camera.fov = wide; camera.updateProjectionMatrix(); }
    this.stage.grade.uniforms.streak.value = this.rush * m + this.kicked * 0.05;
  }

  // ---- every frame
  update(real, delta) {
    if (this.slowLeft > 0) { this.slowLeft -= real; if (this.slowLeft <= 0) { this.area.classList.remove("is-slow"); noise.speedUp(); } }
    const goal = this.slowLeft > 0 ? this.slowTo : 1;
    this.speed = lerp(this.speed, goal, 1 - Math.exp(-real * (goal < this.speed ? 26 : 5)));
    if (goal === 1 && this.speed > 0.985) this.speed = 1;
    this.light.intensity *= Math.exp(-delta * 9);
    if (this.light.intensity < 0.02) this.light.intensity = 0;

    const { camera, renderer: { domElement: { clientWidth: w, clientHeight: h } } } = this.stage;
    for (const trail of this.trails) if (!trail.update(delta, camera.position)) { trail.mesh.removeFromParent(); trail.mesh.geometry.dispose(); trail.mesh.material.dispose(); this.trails.delete(trail); }
    for (const ring of this.rings) {
      ring.time += delta / ring.long;
      if (ring.time >= 1) { ring.mesh.removeFromParent(); ring.mesh.material.dispose(); this.rings.delete(ring); continue; }
      ring.mesh.scale.setScalar(0.05 + ring.size * (1 - (1 - ring.time) ** 3));
      ring.mesh.material.opacity = ring.strong * (1 - ring.time) ** 1.5;
      if (!ring.flat) ring.mesh.quaternion.copy(camera.quaternion);
    }
    const taken = [];
    this.words = this.words.filter((word) => {
      word.time += real;
      if (word.time > 1.7) { word.element.remove(); return false; }
      const spot = word.at.clone().setY(word.at.y + 0.35 + word.time * 0.22).project(camera);
      word.element.hidden = spot.z > 1;
      const x = clamp(((spot.x + 1) / 2) * w, 70, w - 70), wide = (word.wide ??= word.element.firstElementChild.offsetWidth / 2 + 6);
      let y = clamp(((1 - spot.y) / 2) * h, 60, h - 90);
      // Words never sit on top of each other.
      while (taken.some((one) => Math.abs(one.x - x) < one.wide + wide && Math.abs(one.y - y) < 32)) y -= 32;
      taken.push({ x, y, wide });
      word.element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      return true;
    });
  }
}
