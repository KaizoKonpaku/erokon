// The desk, the light, the camera and the final look of the picture.
import * as THREE from "../suck/lib/three.js";

const V = THREE.Vector3;
const { clamp, lerp, degToRad } = THREE.MathUtils;
const smooth = (t) => t * t * (3 - 2 * t);

const LIGHTS = {
  day: { paper: "#ecece8", line: "#cbcbc6", sun: 2.3, colour: "#fffaf3", around: 0.4, glow: 0.5, bloom: 0.16, from: 1.7, exposure: 0.98, tint: "#ffffff", at: [-6, 15, 7.5] },
  evening: { paper: "#ead7bd", line: "#c9ad8a", sun: 2.45, colour: "#ffc08a", around: 0.33, glow: 0.95, bloom: 0.28, from: 1.35, exposure: 1.02, tint: "#ffeedd", at: [-13, 7.5, 3.5] },
  night: { paper: "#26262b", line: "#4a4a52", sun: 0.75, colour: "#a9bcff", around: 0.2, glow: 1.7, bloom: 0.42, from: 0.85, exposure: 1.12, tint: "#7f8bc4", at: [-6, 15, 7.5] },
  party: { paper: "#1b1a22", line: "#4d3f66", sun: 1.15, colour: "#ff6fd0", around: 0.17, glow: 2, bloom: 0.55, from: 0.8, exposure: 1.14, tint: "#8d7cc8", at: [-5, 14, 7] },
};
const LEVELS = [
  { pixels: 1, samples: 2, ao: false, bloom: false, shadow: 1024 },
  { pixels: 1.5, samples: 4, ao: false, bloom: true, shadow: 2048 },
  { pixels: 2, samples: 0, ao: true, bloom: true, shadow: 4096 },
];

// A small photo studio: big soft lamps in a grey room, only used for reflections.
const studio = (renderer) => {
  const room = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
  const wall = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: "#8d8d92", side: THREE.BackSide }));
  wall.scale.set(40, 24, 40);
  room.add(wall);
  for (const [x, y, z, w, h, d, power] of [[-9, 11, 4, 12, 0.2, 9, 7], [10, 11, -5, 7, 0.2, 12, 4], [0, 7, 17, 16, 5, 0.2, 2.2], [-18, 3, -4, 0.2, 7, 12, 1.6]]) {
    const lamp = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power) }));
    lamp.position.set(x, y, z);
    lamp.scale.set(w, h, d);
    room.add(lamp);
  }
  const maker = new THREE.PMREMGenerator(renderer), { texture } = maker.fromScene(room, 0.03);
  maker.dispose();
  return texture;
};

export const LIGHT_NAMES = Object.keys(LIGHTS);

export class Scene {
  constructor(canvas) {
    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false }));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    Object.assign(this, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(28, 1, 1, 160), calm: matchMedia("(prefers-reduced-motion: reduce)") });
    this.scene.environment = studio(renderer);

    this.sun = new THREE.DirectionalLight("#fff", 2);
    this.sun.position.set(-6, 15, 7.5);
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 2, far: 40 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 3;
    this.bang = new THREE.PointLight("#ffb070", 0, 16, 1.6);
    this.scene.add(this.sun, this.bang);

    // The desk is the same squared paper as the rest of the site.
    this.sheet = document.createElement("canvas");
    this.sheet.width = this.sheet.height = 256;
    this.grid = new THREE.CanvasTexture(this.sheet);
    this.grid.colorSpace = THREE.SRGBColorSpace;
    this.grid.wrapS = this.grid.wrapT = THREE.RepeatWrapping;
    this.grid.repeat.setScalar(90);
    this.grid.anisotropy = 8;
    this.desk = new THREE.Mesh(new THREE.PlaneGeometry(162, 162), new THREE.MeshStandardMaterial({ map: this.grid, roughness: 0.95, envMapIntensity: 0.9 }));
    this.desk.rotation.x = -Math.PI / 2;
    this.desk.position.y = -0.98;
    this.desk.receiveShadow = true;
    this.scene.add(this.desk);

    // A soft shadow right under the keyboard, so it sits on whatever is there.
    const soft = document.createElement("canvas"), brush = Object.assign(soft, { width: 256, height: 128 }).getContext("2d");
    for (let i = 0; i < 40; i += 1) { const inset = 4 + i * 0.75; brush.fillStyle = "rgba(0,0,0,.045)"; brush.beginPath(); brush.roundRect(inset, inset, 256 - inset * 2, 128 - inset * 2, 30 - i * 0.4); brush.fill(); }
    const under = (this.under = new THREE.Mesh(new THREE.PlaneGeometry(20.6, 9.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(soft), transparent: true, opacity: 0.75, depthWrite: false })));
    under.position.set(0.25, -0.972, 0.15);
    under.renderOrder = -1;
    this.scene.add(under);
    // Hides what is still under the desk when the desk itself is only a picture.
    this.lid = new THREE.Mesh(new THREE.PlaneGeometry(14, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false }));
    this.lid.position.set(0, -0.985, -6.5);
    this.lid.renderOrder = -9;
    this.lid.visible = false;
    this.scene.add(this.lid);

    Object.assign(this, { base: { at: new V(0, 14, 12), look: new V() }, range: { x: [-8, 8], z: [-3, 3] }, hurt: 0, clock: 0, lean: 0, leanTo: 0, intro: 1, times: [], close: 0, closeAt: new V(), edges: { top: 0, bottom: 0, left: 0, right: 0 }, tall3: null, picture: null, place: null, view: 47, calmer: 1, party: 0, quality: "auto", turn: 0, turnTo: 0 });
    this.level = matchMedia("(pointer: coarse)").matches ? 1 : 2;
    this.light = "day";
    this.build();
  }

  build() {
    const { renderer, scene, camera } = this, level = LEVELS[this.level];
    this.composer?.dispose();
    this.sun.shadow.mapSize.setScalar(level.shadow);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    const composer = (this.composer = new THREE.EffectComposer(renderer));
    composer.renderTarget1.samples = composer.renderTarget2.samples = level.samples;
    if (level.ao) {
      const ao = new THREE.N8AOPass(scene, camera, 100, 100);
      Object.assign(ao.configuration, { aoRadius: 0.55, distanceFalloff: 0.5, intensity: 2.4, gammaCorrection: false, halfRes: true, depthAwareUpsampling: true });
      ao.setQualityMode("Medium");
      composer.addPass(ao);
    } else composer.addPass(new THREE.RenderPass(scene, camera));
    this.bloom = level.bloom ? new THREE.UnrealBloomPass(new THREE.Vector2(100, 100), LIGHTS[this.light].bloom, 0.5, LIGHTS[this.light].from) : null;
    if (this.bloom) composer.addPass(this.bloom);
    composer.addPass(new THREE.OutputPass());
    if (!level.samples) composer.addPass(new THREE.SMAAPass());
    this.resize();
  }

  setLight(name) {
    this.light = name;
    const look = LIGHTS[name], pen = this.sheet.getContext("2d");
    this.lamp = look;
    pen.fillStyle = look.paper;
    pen.fillRect(0, 0, 256, 256);
    pen.fillStyle = look.line;
    pen.fillRect(0, 0, 256, 5);
    pen.fillRect(0, 0, 5, 256);
    this.grid.needsUpdate = true;
    this.scene.background = this.picture ?? this.place?.sky?.(name) ?? new THREE.Color(look.paper);
    this.place?.light?.(name, look);
    this.sun.position.set(...look.at);
    this.sun.intensity = look.sun;
    this.sun.color.set(look.colour);
    this.scene.environmentIntensity = look.around;
    this.renderer.toneMappingExposure = look.exposure;
    this.glow = look.glow;
    if (this.bloom) Object.assign(this.bloom, { strength: look.bloom, threshold: look.from });
  }

  resize(smoothly = false) {
    const { clientWidth, clientHeight } = this.renderer.domElement.parentElement;
    const w = Math.max(1, clientWidth), h = Math.max(1, clientHeight), pixels = Math.min(devicePixelRatio, LEVELS[this.level].pixels);
    Object.assign(this, { w, h });
    this.renderer.setPixelRatio(pixels);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pixels);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.cover();
    this.fit(this.range, smoothly);
  }

  get free() { return { w: Math.max(120, this.w - this.edges.left - this.edges.right), h: Math.max(120, this.h - this.edges.top - this.edges.bottom) }; }
  get tall() { const { w, h } = this.free; return w / h < 0.8; }

  // Moves back until everything in range is in the picture, with room for the words on top.
  // Panels at the side count too, so the keyboard is in the middle of what is left.
  fit(range = this.range, smoothly = false) {
    this.range = range;
    const { camera, w, h, tall, edges } = this, up = degToRad(clamp((range.up ?? this.view) + (tall ? 11 : 0), 14, 80)), way = new V(Math.sin(range.side ?? 0) * Math.cos(up), Math.sin(up), Math.cos(range.side ?? 0) * Math.cos(up)), [over, under] = range.air ?? [62, 52];
    const corners = range.x.flatMap((x) => range.z.flatMap((z) => [-0.7, 1.5].map((y) => new V(x, y, z)))).concat(range.also ?? []);
    const top = 1 - ((tall && !range.air ? 120 : over) + edges.top) / (h / 2), bottom = -1 + (under + edges.bottom) / (h / 2), left = -1 + edges.left / (w / 2), right = 1 - edges.right / (w / 2), look = new V(0, 0, 0), spot = new V();
    let far = 24;
    for (let turn = 0; turn < 16; turn += 1) {
      camera.position.copy(look).addScaledVector(way, far);
      camera.lookAt(look);
      camera.updateMatrixWorld();
      let l = 9, r = -9, b = 9, t = -9;
      for (const corner of corners) { spot.copy(corner).project(camera); l = Math.min(l, spot.x); r = Math.max(r, spot.x); b = Math.min(b, spot.y); t = Math.max(t, spot.y); }
      const high = far * Math.tan(degToRad(camera.fov / 2));
      look.x += ((l + r) / 2 - (left + right) / 2) * high * (w / h);
      // In the middle, or as low as `range.low` says: 1 is all the way down.
      look.z -= (lerp((b + t) / 2 - (top + bottom) / 2, b - bottom, range.low ?? 0) * high) / Math.sin(up);
      far = clamp(far * Math.max((r - l) / ((right - left) * 0.965), (t - b) / (top - bottom)), range.near ?? 9, 90);
    }
    this.goal = { look, at: look.clone().addScaledVector(way, far) };
    if (!smoothly) { this.base.look.copy(this.goal.look); this.base.at.copy(this.goal.at); }
  }

  // The small keyboard has its shadow and its light somewhere else.
  setSize(half, deep) {
    const { under, lid, sun: { shadow: { camera } } } = this, long = deep > 4;
    under.scale.set((half * 2 + 5.4) / 20.6, 1, (deep * 2 + 4.4) / 9.6);
    lid.position.z = -deep - 3.9;
    Object.assign(camera, long ? { left: -9, right: 9, top: 13, bottom: -10 } : { left: -11, right: 11, top: 9, bottom: -9 });
    camera.updateProjectionMatrix();
  }

  // What the keyboard is on. A place brings its own ground and things, a picture only gets the shadow.
  setPlace(place) {
    this.place = place;
    this.picture = null;
    this.setGround();
    this.setLight(this.light);
  }
  setGround() {
    this.shade ??= new THREE.ShadowMaterial({ opacity: 0.42 });
    this.paper ??= this.desk.material;
    this.desk.material = this.picture ? this.shade : this.place?.ground ?? this.paper;
    this.desk.visible = Boolean(this.picture) || !this.place?.empty;
    this.under.visible = this.desk.visible;
  }
  setPicture(picture) {
    this.picture = picture;
    if (picture) this.place = null;
    this.setGround();
    if (picture) { picture.colorSpace = THREE.SRGBColorSpace; picture.matrixAutoUpdate = true; }
    this.setLight(this.light);
    this.cover();
  }
  cover() {
    const { picture, w, h } = this;
    if (!picture) return;
    const wide = picture.image.width / picture.image.height, here = w / h;
    picture.repeat.set(Math.min(1, here / wide), Math.min(1, wide / here));
    picture.offset.set((1 - picture.repeat.x) / 2, (1 - picture.repeat.y) / 2);
  }

  // Gets the graphics card ready for everything that is in the picture now. The first time
  // that takes Safari some seconds, so the page keeps working while it happens.
  async prepare() {
    const { renderer, composer, scene, camera } = this, gl = renderer.getContext();
    renderer.setRenderTarget(composer.renderTarget1);
    await Promise.race([renderer.compileAsync(scene, camera), new Promise((done) => setTimeout(done, 12000))]);
    renderer.setRenderTarget(null);
    composer.render(0.016);
    const drawn = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (let i = 0; drawn && i < 400; i += 1) {
      const now = gl.clientWaitSync(drawn, 0, 0);
      if (now !== gl.TIMEOUT_EXPIRED) break;
      await new Promise((done) => setTimeout(done, 40));
    }
    this.times.length = 0;
  }

  shake(amount) { if (!this.calm.matches) this.hurt = Math.min(1.1, this.hurt + amount * this.calmer); }
  flash(at, power = 60, colour = "#ffb070") { this.bang.position.copy(at); this.bang.color.set(colour); this.bang.intensity = power; }
  sweep() { this.intro = this.calm.matches ? 1 : 0; }
  // Goes nearer to one spot for a moment.
  zoom(at, amount) { if (!this.calm.matches) { this.closeAt.copy(at); this.close = amount; } }

  update(real) {
    const { camera, base } = this;
    this.clock += real;
    this.intro = Math.min(1, this.intro + real / 2.3);
    this.lean = lerp(this.lean, this.calm.matches ? 0 : this.leanTo, 1 - Math.exp(-real * 3));
    this.close *= Math.exp(-real * 1.6);
    if (this.goal) { const near = this.calm.matches ? 1 : 1 - Math.exp(-real * 3.2); base.at.lerp(this.goal.at, near); base.look.lerp(this.goal.look, near); }
    const at = base.at.clone(), look = base.look.clone();
    // Lights that change with the music.
    if (this.light === "party" || this.party > 0.01) {
      // Every colour at a party, only warm ones while everything counts double.
      const t = this.clock * 0.9 + (this.beat ? Math.floor(this.beat) * 0.21 : 0), all = this.light === "party", hue = all ? t : 0.99 + Math.sin(t * 5) * 0.12;
      this.sun.color.set(this.lamp.colour).lerp((this.mix ??= new THREE.Color()).setHSL(((hue % 1) + 1) % 1, 0.75, 0.62), all ? 0.85 : this.party * 0.6);
    } else this.sun.color.set(this.lamp.colour);
    this.turn = lerp(this.turn, this.calm.matches ? 0 : this.turnTo, 1 - Math.exp(-real * 2.2));
    // A picture stays where it is, so the camera does too.
    at.x += this.lean * (this.picture ? 0.12 : 0.5) + (this.calm.matches || this.picture ? 0 : Math.sin(this.clock * 0.37) * 0.12);
    look.x += this.lean * 0.16;
    // Round the middle of the keyboard, so it stays where it is in the picture.
    if (Math.abs(this.turn) > 0.001) { const c = Math.cos(this.turn), s = Math.sin(this.turn); for (const spot of [at, look]) { const { x, z } = spot; spot.x = x * c + z * s; spot.z = z * c - x * s; } }
    if (this.intro < 1) {
      // Starts down between the keys and swings up to where you play from.
      const t = 1 - (1 - smooth(this.intro)) ** 1.6;
      at.lerpVectors(new V(-8.5, 1.9, 7.5), at, t);
      look.lerpVectors(new V(0.5, 0.2, -0.6), look, t);
      at.y += Math.sin(t * Math.PI) * 1.2;
    }
    if (this.close > 0.002) { const c = smooth(Math.min(1, this.close)); at.lerp(new V().copy(this.closeAt).addScaledVector(at.clone().sub(look).normalize(), 9), c * 0.6); look.lerp(this.closeAt, c * 0.6); }
    camera.position.copy(at);
    camera.lookAt(look);
    this.hurt = Math.max(0, this.hurt - real * 2.4);
    const jolt = this.hurt * this.hurt * 0.028, c = this.clock * 41;
    if (jolt > 0.00005) { camera.rotateX(Math.sin(c) * jolt); camera.rotateY(Math.sin(c * 1.27 + 2) * jolt); camera.rotateZ(Math.sin(c * 0.83 + 4) * jolt); }
    camera.updateMatrixWorld();
    this.bang.intensity *= Math.exp(-real * 8);
  }

  setQuality(name) {
    this.quality = name;
    const level = { auto: matchMedia("(pointer: coarse)").matches ? 1 : 2, light: 0, normal: 1, best: 2 }[name];
    if (level !== this.level) { this.level = level; this.build(); }
  }

  render(real) {
    this.composer.render(real);
    // Too slow for this device: leave out the expensive parts.
    this.times.push(real);
    // A place that was just built takes a moment, and that says nothing about how fast this is.
    if (this.quality !== "auto" || performance.now() < (this.settling ?? 0)) { this.times.length = 0; return; }
    if (this.times.length < 90) return;
    const middle = this.times.sort((a, b) => a - b)[45];
    this.times.length = 0;
    if (middle > 0.026 && this.level > 0 && !document.hidden) { this.level -= 1; this.build(); }
  }
}
