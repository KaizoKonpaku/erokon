// The big one. He took the esc key, so there is no way out.
import * as THREE from "../suck/lib/three.js";
import { SETS } from "./board.js";
import { joined, Pal, put } from "./pals.js";
import * as sound from "./sounds.js";

const { clamp, lerp } = THREE.MathUtils;
const V = THREE.Vector3;
const SIZE = 4.4, LOW = -0.98, UP = new V(0, 1, 0);
const smooth = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
const ball = new THREE.SphereGeometry(1, 30, 20), pill = new THREE.CapsuleGeometry(0.34, 0.75, 8, 20).rotateX(Math.PI / 2);
const TOE = { points: 20, hits: 1, stay: 1, skin: "toe", colour: "#ffd23e" };

// A key that landed on one of his fingers. For the game it is somebody to hit like everybody else.
class Toe {
  constructor(boss, key) {
    Object.assign(this, { boss, key, kind: "toe", rule: TOE, pals: [], left: 1, state: "on", shown: 0, held: false, gone: false, loose: false, counts: false, cap: { y: 2.1, v: 1 } });
    key.hop = null;
    key.resident = this;
    boss.board.setSkin(key, "toe");
  }
  get open() { return this.state === "on" && !this.held; }
  hit() { this.held = false; this.state = "off"; this.left = 0; this.boss.toeHit(this); return true; }
  scare() {}
  update(delta) {
    const { cap, key } = this, rest = this.boss.fingerTop;
    this.shown += delta;
    cap.v -= 34 * delta;
    cap.y += cap.v * delta;
    if (cap.y < rest) { cap.y = rest; cap.v = Math.abs(cap.v) > 2 ? Math.abs(cap.v) * 0.3 : 0; }
    Object.assign(key, { lift: cap.y, lean: Math.sin(this.shown * 9 + key.x) * 0.05, back: 0.05 });
    if (this.state === "off") this.finish();
  }
  finish(throwIt = 6) {
    if (this.gone) return;
    this.gone = this.loose = true;
    const { key, boss, cap } = this;
    Object.assign(key, { resident: null, lift: 0, lean: 0, back: 0, hop: { y: cap.y, v: throwIt, spin: (Math.random() - 0.5) * 9, nod: (Math.random() - 0.5) * 9, wait: 0, a: 0, b: 0, times: 0, loud: true } });
    boss.board.setSkin(key);
    this.onGone?.(this);
  }
}

export class Boss {
  constructor({ scene, board, effects, invite, addGuest, keys, cheer }) {
    Object.assign(this, { scene, board, effects, invite, addGuest, keys, cheer, on: false });
    this.holder = new THREE.Group();
    this.holder.position.set(0, LOW, 0);
    this.holder.scale.setScalar(SIZE);
    this.pal = new Pal(this.holder);
    this.hat = board.makeCap("esc");
    this.hat.scale.setScalar(1.02);
    this.holder.add(this.hat);
    const crack = new THREE.Shape();
    for (let i = 0; i <= 26; i += 1) { const a = (i / 26) * Math.PI * 2, r = 0.44 + (i % 2) * 0.1 + Math.sin(i * 5.3) * 0.03; crack[i ? "lineTo" : "moveTo"](Math.cos(a) * r * 1.12, Math.sin(a) * r * 0.86); }
    this.hole = new THREE.Mesh(new THREE.ShapeGeometry(crack).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#0b0a0d" }));
    this.hole.position.set(0, LOW + 0.016, 0);
    this.arms = [-1, 1].map((side) => {
      const paw = new THREE.Mesh(ball, this.pal.shape.material), arm = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 1, 24), this.pal.shape.material);
      for (const part of [paw, arm]) { part.castShadow = part.receiveShadow = true; part.visible = false; board.group.add(part); }
      return { side, paw, arm, at: new V(), to: new V(), home: new V(), from: new V() };
    });
    this.place();
    scene.scene.add(this.holder, this.hole);
    this.hide();
  }
  // Right behind the keyboard, whichever one it is.
  place() {
    const { deep } = this.board;
    this.back = -deep - 3.1;
    this.hole.position.z = this.back;
    for (const { side, at, to, home } of this.arms) { home.set(side * 2.2, -2.2, -deep - 2.2); at.copy(home); to.copy(home); }
  }
  // The phone was turned in the middle of it.
  moved() { this.dropToes(); this.place(); if (this.on && ["raising", "slamming", "holding"].includes(this.step)) { this.thrown = 0; this.go("throwing"); } }
  hide() { this.on = false; this.step = "gone"; this.holder.visible = this.hole.visible = false; for (const { paw, arm } of this.arms) paw.visible = arm.visible = false; this.scene.lid.visible = false; }
  get dizzy() { return this.on && this.step === "dizzy" && this.time > 0.45; }
  get part() { return clamp(this.health / this.most, 0, 1); }
  get fingerTop() { return 0.62; }
  // The top of his head on the keyboard, for the hammer.
  get head() { const at = this.board.group.worldToLocal(this.pal.root.localToWorld(new V(0, 1.02, 0.1))); const wide = Math.min(3, this.board.half - 1); return { x: clamp(at.x + (Math.random() - 0.5) * 1.6, -wide, wide), y: at.y, z: at.z }; }

  begin({ animal, health = 42 }) {
    const { pal, scene } = this;
    this.place();
    Object.assign(this, { on: true, health, most: health, step: "", time: 0, toes: [], count: 0, lean: 0, hatY: 0, hatV: 0, fell: false, thrown: 0, got: 0 });
    pal.dress("mole", animal);
    pal.neck.visible = false;
    pal.prop.visible = false;
    // Paws in his own colour.
    const [, , , fur] = pal.coat, made = joined([[ball, fur, put(0, 0, -0.1, 1.32, 0.42, 0.78)], ...[-1, 0, 1].map((x) => [pill, fur, put(x, -0.04, 0.72)])]);
    for (const { paw, arm } of this.arms) { if (paw.geometry !== ball) paw.geometry.dispose(); paw.geometry = made; paw.material = arm.material = pal.shape.material; if (!arm.geometry.attributes.color) arm.geometry.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(arm.geometry.attributes.position.count * 3), 3)); const tint = new THREE.Color(pal.coat[0]), all = arm.geometry.attributes.color; for (let i = 0; i < all.count; i += 1) all.setXYZ(i, tint.r, tint.g, tint.b); all.needsUpdate = true; }
    this.holder.visible = true;
    this.hat.visible = false;
    this.hole.visible = true;
    this.hole.scale.setScalar(0.001);
    scene.lid.visible = Boolean(scene.picture);
    this.go("coming");
    sound.rumbling(1.3);
  }
  go(step) { this.step = step; this.time = 0; }

  hurt(amount, at) {
    if (!this.on || this.step === "beaten") return;
    this.health -= amount;
    this.pal.hurt(0.75);
    sound.yelp();
    this.pal.want.gape = 1;
    this.sore = 0.35;
    if (at) this.effects.burst(at, { count: 10, colour: "#ffd23e", size: 0.2, up: 6 });
    if (this.health <= 0) this.beaten();
  }
  toeHit(toe) { this.got += 1; const arm = this.arms.find(({ keys }) => keys?.includes(toe.key)); if (arm) arm.kick = 1; this.hurt(1, this.board.spot(toe.key, 1)); }
  beaten() {
    this.health = 0;
    this.dropToes();
    for (const arm of this.arms) arm.to.copy(arm.home);
    this.go("beaten");
    sound.boom();
    Object.assign(this.pal.want, { out: 1, gape: 1, tongue: 0.6, angry: 0, lid: 0 });
    this.pal.dizzyFor = 9;
    this.onBeaten?.();
  }
  // Time is up, and he thinks it's funny.
  laugh() { if (!this.on || this.step === "beaten") return; this.dropToes(); for (const arm of this.arms) arm.to.copy(arm.home); this.go("laughing"); sound.crowd(); this.pal.do("laugh"); }
  dropToes() { for (const toe of this.toes) toe.finish(2); this.toes = []; }

  // Six keys next to each other, three for every paw.
  aim() {
    const { list, size } = this.board, letters = list.filter(SETS.letters), rows = [...new Set(letters.map(({ line }) => line))].map((line) => letters.filter((key) => key.line === line)).filter((row) => row.length > 2);
    // Side by side on the whole keyboard, one behind the other on the small one.
    const first = Math.floor(Math.random() * rows.length), second = (first + 1 + Math.floor(Math.random() * (rows.length - 1))) % rows.length;
    this.arms.forEach((arm, i) => {
      const small = size === "pocket", row = small ? rows[i ? second : first] : rows[Math.floor(Math.random() * rows.length)], half = small ? 0 : Math.floor(row.length / 2);
      // On the small one every arm stays on its own side, so it never lies on the other one's keys.
      const from = small ? i * 2 : i ? half + Math.floor(Math.random() * Math.max(1, row.length - half - 3 + 1)) : Math.floor(Math.random() * Math.max(1, half - 3 + 1));
      arm.keys = row.slice(Math.min(from, row.length - 3), Math.min(from, row.length - 3) + 3);
      const [, middle] = arm.keys;
      arm.over = new V(middle.x, 3.5, middle.z - 1.5);
      arm.down = new V(middle.x, 0.34, middle.z - 0.74);
      arm.from.copy(arm.at);
    });
  }

  update(delta, beat) {
    if (!this.on) return;
    const { pal, board, effects } = this, was = this.time, t = (this.time += delta), rage = 1 - this.part;
    const past = (moment) => was < moment && t >= moment;
    pal.beat = beat;
    if (this.sore > 0 && (this.sore -= delta) <= 0) Object.assign(pal.want, { gape: 0, angry: 0.3 + rage * 0.4 });

    if (this.step === "coming") {
      if (t < 1.4) { this.scene.shake(delta * 2.6); for (const key of board.list) if (Math.random() < delta * 6) key.rattle = 0.12; }
      this.hole.scale.setScalar(Math.max(0.001, smooth((t - 0.7) / 0.35)) * SIZE);
      if (past(0.8)) { sound.boom(); effects.dust(new V(0, LOW + 0.4, this.back), { count: 12, size: 2.4, colour: "#cfc7b8", strong: 0.75, speed: 6, long: 1, up: 3 }); board.scatter({ x: 0, z: -board.deep - 1.4 }, 8); }
      pal.up = t < 0.95 ? 0 : 1.12 * smooth((t - 0.95) / 0.45) - 0.12 * smooth((t - 1.4) / 0.25);
      if (past(1.45)) { this.hat.visible = true; this.hatY = 1.4; this.hatV = 0; }
      if (past(1.75)) { sound.roar(); Object.assign(pal.want, { gape: 1.4, angry: 0.7, lid: 0.25 }); this.scene.shake(0.9); board.knock({ x: 0, z: -2 }, 2.4); }
      if (t > 2.75) { pal.want.gape = 0; this.go("throwing"); this.throws = 3; }
    } else if (this.step === "throwing") {
      const each = lerp(0.95, 0.6, rage);
      pal.up = lerp(pal.up, 0.94, 1 - Math.exp(-delta * 6));
      if (t > 0.35 + this.thrown * each && this.thrown < this.throws) {
        this.thrown += 1;
        const free = this.keys(), key = free[Math.floor(Math.random() * free.length)], roll = Math.random();
        if (key) { pal.do("flex"); pal.want.gape = 0.8; this.sore = 0.25; sound.swish(); this.invite(key, roll < 0.24 + rage * 0.1 ? "bomb" : roll > 0.93 ? "gold" : roll > 0.87 ? "clock" : "mole", lerp(2.6, 1.5, rage), { from: board.group.worldToLocal(this.holder.localToWorld(new V((Math.random() - 0.5) * 0.7, 0.62, 0.3))) }); }
      }
      if (t > 0.35 + this.throws * each + 1.1) { this.thrown = 0; this.aim(); this.go("raising"); sound.rumbling(0.6); Object.assign(pal.want, { angry: 0.8, lid: 0.3 }); }
    } else if (this.step === "raising") {
      const long = lerp(0.95, 0.62, rage), k = smooth(t / long);
      pal.up = lerp(pal.up, 1.06, 1 - Math.exp(-delta * 6));
      for (const arm of this.arms) { arm.at.lerpVectors(arm.from, arm.over, k); arm.at.y += Math.sin(k * Math.PI) * 1.2; arm.to.copy(arm.at); for (const key of arm.keys) if (!key.resident) key.rattle = 0.06; if (Math.random() < delta * 5) board.wave(arm.keys[1], "#ffb800", 0.8); }
      if (t > long + 0.1) this.go("slamming");
    } else if (this.step === "slamming") {
      const k = Math.min(1, t / 0.09);
      for (const arm of this.arms) { arm.at.lerpVectors(arm.over, arm.down, k * k); arm.to.copy(arm.at); }
      if (k === 1) {
        sound.slam();
        this.scene.shake(1);
        this.got = 0;
        for (const arm of this.arms) {
          const [, middle] = arm.keys, at = board.spot(middle, 0.3);
          board.knock(middle, 2.6);
          board.scatter(middle, 6);
          effects.ring(at, { size: 4, colour: "#ffffff", long: 0.45 });
          effects.dust(at, { count: 6, size: 1.2, strong: 0.5, speed: 4 });
          for (const key of arm.keys) { key.resident?.finish(); const toe = new Toe(this, key); this.toes.push(toe); this.addGuest(toe); }
        }
        this.cheer(this.count ? "" : "His fingers! Hit the yellow keys!");
        this.count += 1;
        this.go("holding");
      }
    } else if (this.step === "holding") {
      const left = this.toes.filter(({ state }) => state === "on").length;
      pal.want.angry = 0.5;
      if (!left || t > lerp(5.4, 3.3, rage)) {
        const enough = this.got >= 5;
        this.dropToes();
        for (const arm of this.arms) arm.to.copy(arm.home);
        if (enough) { this.go("dizzy"); sound.spin(); Object.assign(pal.want, { out: 1, tongue: 0.7, gape: 0.7, angry: 0 }); pal.dizzyFor = 4.2; this.cheer("He’s dizzy! Hit anything!"); } else { this.go("throwing"); this.throws = 3 + Math.floor(rage * 3); if (left > 2) { sound.giggle(0.05); pal.do("laugh"); } }
      }
    } else if (this.step === "dizzy") {
      this.lean = smooth(t / 0.45);
      if (past(0.45)) { sound.slam(); this.scene.shake(0.8); board.knock({ x: 0, z: -2 }, 2.6); board.scatter({ x: 0, z: this.back + 3.7 }, 5); effects.ring(board.spot({ x: 0, z: this.back + 3.7 }, 0.4), { size: 5, long: 0.5 }); }
      if (t > 3.7) { this.go("rising"); Object.assign(pal.want, { out: 0, tongue: 0, gape: 0, angry: 0.6 }); }
    } else if (this.step === "rising") {
      this.lean = 1 - smooth(t / 0.5);
      if (t > 0.6) { this.go("throwing"); this.throws = 3 + Math.floor(rage * 3); }
    } else if (this.step === "beaten") {
      this.lean = lerp(this.lean, 0, 1 - Math.exp(-delta * 5));
      pal.turn += delta * lerp(3, 26, smooth(t / 1.1));
      if (past(1.1)) { this.fell = true; this.hatV = 3; sound.deflate(); effects.confetti(new V(0, 4, this.back + 1), 120); this.way = new V(1.4, 2.2, 0); pal.free = true; }
      if (t > 1.1) {
        const k = clamp((t - 1.1) / 1.5, 0, 1);
        this.way.x += Math.sin(t * 15) * 26 * delta;
        this.way.y += (Math.cos(t * 11) * 9 + 1.5) * delta;
        this.way.multiplyScalar(Math.exp(-delta * 1.2));
        pal.root.position.addScaledVector(this.way, delta);
        pal.root.rotation.z += Math.sin(t * 12) * 16 * delta;
        pal.root.scale.setScalar(Math.max(0.01, 1 - k ** 1.3));
        if (Math.random() < delta * 26) effects.dust(pal.root.getWorldPosition(new V()), { count: 1, size: 1.3, strong: 0.5 });
        if (k === 1 && pal.root.visible) { pal.leave(); sound.twinkle(); }
      }
    } else if (this.step === "laughing") {
      if (t > 1.5) pal.up = Math.max(0, 1 - smooth((t - 1.5) / 0.5));
      if (t < 1.5 && !pal.act) pal.do("laugh");
      if (pal.up === 0) this.hat.visible = false;
    }

    pal.update(delta);
    pal.eyes.forEach(({ gaze }) => { gaze.rotation.x += 0.35; });
    this.holder.rotation.set(this.lean * 0.92, 0, 0);
    this.holder.position.z = this.back + this.lean * 0.5;
    this.holder.position.y = LOW + this.lean * 0.55;
    // The esc key rides on his head like all the others do.
    if (this.fell) {
      this.hatV -= 3.4 * delta;
      this.hat.position.y = Math.max(0.03, this.hat.position.y + this.hatV * delta);
      this.hat.position.z = lerp(this.hat.position.z, 0.1, 1 - Math.exp(-delta * 2));
      if (this.hat.position.y <= 0.03 && this.hatV < -0.8) { this.hatV *= -0.34; this.scene.shake(0.5); sound.slam(); } else if (this.hat.position.y <= 0.03) this.hatV = 0;
      this.hat.rotation.set(this.hat.position.y > 0.04 ? this.hat.rotation.x + delta * 2 : lerp(this.hat.rotation.x, Math.round(this.hat.rotation.x / Math.PI / 2) * Math.PI * 2, 0.2), 0, 0);
    } else {
      const rest = pal.top;
      this.hatV -= 7 * delta;
      this.hatY += this.hatV * delta;
      if (this.hatY < rest) { if (this.hatV < -1.4) { pal.pressing += 4; sound.tock(); } this.hatY = rest; this.hatV = 0; }
      this.hat.position.set(0, this.hatY, -0.12);
      this.hat.rotation.set(pal.bow, pal.turn, pal.body.rotation.z * 0.9);
    }

    // Arms reach from his shoulders to wherever the paws are.
    for (const arm of this.arms) {
      const { side, paw, arm: limb, at, to, home } = arm;
      arm.kick = Math.max(0, (arm.kick ?? 0) - delta * 5);
      if (!["raising", "slamming"].includes(this.step)) at.lerp(to, 1 - Math.exp(-delta * 9));
      paw.visible = limb.visible = at.distanceTo(home) > 0.25 && this.step !== "coming";
      pal.paws[side < 0 ? 0 : 1].visible = !paw.visible;
      paw.position.copy(at);
      paw.position.y += Math.sin(arm.kick * Math.PI) * 0.3;
      paw.rotation.x = clamp((at.y - 0.4) * 0.24, 0, 0.8);
      const shoulder = new V(side * 1.45, 2.05, -board.deep - 2.6), wrist = paw.position.clone().add(new V(0, 0.1, -0.35)), way = wrist.clone().sub(shoulder), long = way.length();
      limb.position.copy(shoulder).addScaledVector(way, 0.5);
      limb.scale.set(1, long, 1);
      limb.quaternion.setFromUnitVectors(UP, way.normalize());
    }
  }
  end() { this.dropToes(); this.pal.leave(); this.hide(); Object.assign(this.arms[0].at, this.arms[0].home); Object.assign(this.arms[1].at, this.arms[1].home); this.arms.forEach((arm) => arm.to.copy(arm.home)); }
}
