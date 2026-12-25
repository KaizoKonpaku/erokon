// What you hit them with. Every hit gets its own, so quick fingers never wait for one.
import * as THREE from "../suck/lib/three.js";

const { clamp, lerp } = THREE.MathUtils;
const LONG = 2.5;
const WIND = -1.25;
export const FALL = 0.055;

// Everything is held at 0 and hits at -LONG, with its lowest point at -0.5.
const lathe = (points, around = 32) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), around);
const along = (shape) => shape.rotateZ(Math.PI / 2);
const ball = new THREE.SphereGeometry(1, 28, 20);
const plastic = (color, more = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.3, ...more });
const CREAM = plastic("#fff3dc", { clearcoat: 0.2 }), STEEL = plastic("#2b2c31", { roughness: 0.3, metalness: 0.4 }), GREY = plastic("#8f949e", { roughness: 0.35, metalness: 0.5 }), INK = plastic("#141416", { roughness: 0.2 }), PINK = plastic("#ff8fa6", { roughness: 0.55 }), CRUST = plastic("#d08a3c", { roughness: 0.75, clearcoat: 0.1 }), CRUMB = plastic("#f2cf8f", { roughness: 0.85, clearcoat: 0.05 }), YELLOW = plastic("#ffd23e");

const SHAPES = {
  head: lathe([[0, -0.5], [0.33, -0.5], [0.385, -0.47], [0.4, -0.41], [0.4, -0.3], [0.375, -0.27], [0.375, 0.27], [0.4, 0.3], [0.4, 0.41], [0.385, 0.47], [0.33, 0.5], [0, 0.5]], 36),
  band: new THREE.CylinderGeometry(0.408, 0.408, 0.1, 36, 1, true),
  handle: along(lathe([[0, -1.3], [0.09, -1.29], [0.115, -1.2], [0.1, -1], [0.082, -0.4], [0.075, 0.6], [0.075, 1.24]], 16)),
  bellows: lathe([[0, -0.34], [0.3, -0.34], ...Array.from({ length: 11 }, (_, i) => [i % 2 ? 0.27 : 0.39, -0.3 + i * 0.06]), [0.3, 0.34], [0, 0.34]], 32),
  plate: lathe([[0, 0], [0.36, 0], [0.42, 0.05], [0.42, 0.13], [0.36, 0.17], [0, 0.17]], 32),
  pan: lathe([[0, -0.5], [0.62, -0.5], [0.74, -0.45], [0.83, -0.24], [0.79, -0.24], [0.7, -0.4], [0.6, -0.44], [0, -0.44]], 40),
  bat: along(lathe([[0, -2.62], [0.11, -2.6], [0.12, -2.5], [0.07, -2.42], [0.075, -1.7], [0.13, -0.9], [0.24, -0.1], [0.29, 0.5], [0.28, 0.72], [0.18, 0.82], [0, 0.84]], 28)),
  loaf: along(new THREE.CapsuleGeometry(0.3, 2.5, 10, 24)),
  tube: along(new THREE.CapsuleGeometry(0.1, 2.3, 8, 16)),
  grip: along(new THREE.CylinderGeometry(0.13, 0.13, 0.75, 20)),
  arm: along(new THREE.CapsuleGeometry(0.22, 2.1, 8, 20)),
  weight: new THREE.CylinderGeometry(0.42, 0.72, 0.8, 4, 1).rotateY(Math.PI / 4),
  loop: new THREE.TorusGeometry(0.2, 0.07, 10, 24),
  fin: (() => { const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.quadraticCurveTo(0.35, 0.12, 0.62, 0.46); shape.quadraticCurveTo(0.5, 0.1, 0.52, 0); shape.quadraticCurveTo(0.5, -0.1, 0.62, -0.46); shape.quadraticCurveTo(0.35, -0.12, 0, 0); return new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }).translate(0, 0, -0.03); })(),
};

// Each one gives its parts to the arm, and says which part gives way when it lands.
const TOOLS = {
  mallet: ({ add, paint, grip }) => { const head = add(SHAPES.head, paint, -LONG); for (const y of [-0.16, 0.16]) add(SHAPES.band, CREAM, -LONG, y); add(SHAPES.handle, grip, -LONG / 2); return head; },
  toy: ({ add, paint, group }) => {
    const head = group(-LONG, 0);
    add(SHAPES.bellows, paint, 0, 0, 0, head);
    add(SHAPES.plate, YELLOW, 0, -0.5, 0, head);
    add(SHAPES.plate, YELLOW, 0, 0.33, 0, head);
    add(SHAPES.handle, YELLOW, -LONG / 2);
    return Object.assign(head, { soft: 2.4 });
  },
  pan: ({ add, grip }) => { const head = add(SHAPES.pan, STEEL, -LONG); add(SHAPES.tube, STEEL, -0.95, -0.3).scale.set(0.62, 0.8, 0.8); add(SHAPES.grip, grip, -0.15, -0.3); return head; },
  fish: ({ add, paint, group }) => {
    const body = group(-LONG + 0.15, -0.14), skin = add(ball, paint, 0, 0, 0, body), belly = add(ball, CREAM, -0.05, -0.05, 0, body);
    skin.scale.set(1.05, 0.36, 0.27);
    belly.scale.set(0.92, 0.312, 0.25);
    for (const side of [-1, 1]) { const eye = add(ball, CREAM, -0.7, 0.07, side * 0.17, body), dot = add(ball, INK, -0.72, 0.08, side * 0.235, body); eye.scale.setScalar(0.1); dot.scale.setScalar(0.055); const fin = add(SHAPES.fin, paint, -0.1, -0.02, side * 0.25, body); fin.scale.setScalar(0.55); fin.rotation.y = side * -0.7; }
    const back = add(SHAPES.fin, paint, -0.25, 0.28, 0, body);
    back.scale.set(0.9, 0.5, 1);
    back.rotation.z = 0.5;
    const tail = add(SHAPES.fin, paint, 0.92, 0, 0, body);
    tail.scale.setScalar(1.15);
    return Object.assign(body, { floppy: tail, soft: 1.3 });
  },
  bat: ({ add, paint }) => { const stick = add(SHAPES.bat, paint, -LONG + 0.05, -0.21); add(SHAPES.grip, INK, -0.35, -0.21).scale.set(1.1, 0.72, 0.72); return stick; },
  paw: ({ add, paint, group }) => {
    const paw = group(-LONG, -0.14);
    add(ball, paint, 0, 0, 0, paw).scale.set(0.52, 0.36, 0.52);
    for (const z of [-0.32, -0.11, 0.11, 0.32]) { add(ball, paint, -0.42 + Math.abs(z) * 0.35, -0.08, z, paw).scale.set(0.2, 0.2, 0.15); add(ball, PINK, -0.5 + Math.abs(z) * 0.35, -0.21, z, paw).scale.set(0.1, 0.09, 0.09); }
    add(SHAPES.arm, paint, -1.15, -0.05);
    return Object.assign(paw, { soft: 1.7 });
  },
  bread: ({ add, group }) => {
    const loaf = group(-LONG + 0.95, -0.2);
    add(SHAPES.loaf, CRUST, 0, 0, 0, loaf);
    for (const x of [-1, -0.5, 0, 0.5, 1]) { const cut = add(ball, CRUMB, x, 0.2, 0, loaf); cut.scale.set(0.09, 0.13, 0.2); cut.rotation.y = 0.6; }
    return Object.assign(loaf, { soft: 0.7 });
  },
  light: ({ add, glow }) => { const stick = add(SHAPES.tube, glow, -LONG + 0.35, -0.4); add(SHAPES.grip, STEEL, -0.35, -0.4); add(SHAPES.grip, GREY, -0.72, -0.4).scale.set(0.14, 1.18, 1.18); return stick; },
  weight: ({ add, group }) => { const iron = group(-LONG, 0); add(SHAPES.weight, STEEL, 0, -0.1, 0, iron).scale.set(1.15, 1, 1.15); add(SHAPES.loop, GREY, 0, 0.42, 0, iron); return Object.assign(iron, { soft: 0.4, drops: true }); },
};
export const TOOL_NAMES = Object.keys(TOOLS);

// The blur behind a swing.
const smear = (() => {
  const turns = 14, at = [], colour = [], index = [];
  for (let i = 0; i <= turns; i += 1) {
    const t = i / turns, a = lerp(WIND * 0.92, 0, t);
    for (const [r, strong] of [[LONG - 0.42, 0], [LONG, 1], [LONG + 0.42, 0]]) { at.push(-Math.cos(a) * r, -Math.sin(a) * r, 0); colour.push(1, 1, 1, strong * t * t * 0.75); }
    if (i) for (const k of [0, 1]) { const b = i * 3 + k; index.push(b - 3, b, b - 2, b - 2, b, b + 1); }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  shape.setAttribute("color", new THREE.Float32BufferAttribute(colour, 4));
  shape.setIndex(index);
  return shape;
})();

class Hammer {
  constructor(parent, tool, paints) {
    Object.assign(this, { root: new THREE.Group(), arm: new THREE.Group(), time: 9, busy: false, tool, parent });
    const add = (shape, material, x = 0, y = 0, z = 0, where = this.arm) => { const part = new THREE.Mesh(shape, material); part.position.set(x, y, z); part.castShadow = true; where.add(part); return part; };
    const group = (x, y) => { const made = new THREE.Group(); made.position.set(x, y, 0); this.arm.add(made); return made; };
    this.head = TOOLS[tool]({ add, group, ...paints });
    this.smear = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: tool === "light" ? paints.colour : "#ffffff" });
    this.blur = new THREE.Mesh(smear, this.smear);
    this.root.add(this.arm, this.blur);
    this.root.visible = false;
    parent.add(this.root);
  }
  remove() { this.busy = false; this.parent.remove(this.root); this.smear.dispose(); }
  swing({ x, z, height, from, land, big }) {
    // Never twice from exactly the same side.
    const turn = (from === "left" ? Math.PI + 0.62 : -0.62) + (Math.random() - 0.5) * 0.5;
    Object.assign(this, { x, z, height, land, time: 0, busy: true, landed: false, turn, big, roll: (Math.random() - 0.5) * 0.3 });
    this.root.rotation.y = this.head.drops ? (Math.random() - 0.5) * 0.7 : turn;
    this.root.visible = true;
    this.update(0);
  }
  update(delta) {
    if (!this.busy) return;
    const was = this.time, { head, big } = this;
    this.time += delta;
    const t = this.time;
    if (was < FALL && t >= FALL && !this.landed) { this.landed = true; this.land(); }
    const down = clamp(t / FALL, 0, 1), back = clamp((t - FALL - 0.05) / 0.2, 0, 1), gone = clamp((t - FALL - 0.13) / 0.14, 0, 1), after = t - FALL;
    const pressed = after >= 0 && after < 0.12 ? Math.sin((after / 0.12) * Math.PI) : 0, soft = head.soft ?? 1;
    head.scale.set(1 + pressed * 0.12 * soft, 1 - pressed * 0.2 * soft, 1 + pressed * 0.12 * soft);
    if (head.floppy) { head.rotation.z = Math.sin(t * 34) * 0.16 * Math.exp(-Math.max(0, after) * 5); head.floppy.rotation.y = Math.sin(t * 40) * 0.6; }
    const size = Math.max(0.001, Math.min(1, 0.75 + down * 0.25) * (1 - gone ** 2)) * big, y = this.height() + 0.5 * size;
    this.root.scale.setScalar(size);
    if (head.drops) {
      this.arm.rotation.z = 0;
      this.arm.rotation.x = after > 0 ? Math.sin(after * 30) * 0.12 * Math.exp(-after * 9) : 0;
      this.root.position.set(this.x + Math.cos(this.root.rotation.y) * LONG * size, y + (1 - down * down) * 3.4 + back * 0.5, this.z - Math.sin(this.root.rotation.y) * LONG * size);
      this.blur.visible = false;
    } else {
      this.arm.rotation.z = t < FALL ? WIND * (1 - down * down) : WIND * 0.55 * (1 - (1 - back) ** 2);
      this.arm.rotation.x = this.roll * back;
      // Shrinks into its own head, so it leaves from where it hit.
      this.root.position.set(this.x + Math.cos(this.turn) * LONG * size, y, this.z - Math.sin(this.turn) * LONG * size);
      this.smear.opacity = t < FALL ? down : Math.max(0, 1 - after / 0.1);
    }
    if (gone === 1) { this.busy = false; this.root.visible = false; }
  }
}

export class Hammers {
  constructor(parent) { Object.assign(this, { parent, pools: new Map(), paints: new Map(), look: { tool: "mallet", grip: "#c9935a", big: 1 }, grip: plastic("#c9935a", { roughness: 0.5 }) }); }
  setLook({ tool, grip, big }) {
    this.look = { tool, grip, big };
    this.grip.color.set(grip);
    // Old ones in other colours would only pile up.
    if (this.pools.size > 14) { for (const pool of this.pools.values()) for (const hammer of pool) hammer.remove(); this.pools.clear(); for (const { paint, glow } of this.paints.values()) { paint.dispose(); glow.dispose(); } this.paints.clear(); }
  }
  pool(tool, colour) {
    const name = `${tool}${colour}`;
    if (!this.paints.has(colour)) this.paints.set(colour, { colour, paint: plastic(colour, { roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2 }), glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(2.6).addScalar(0.35) }), grip: this.grip });
    if (!this.pools.has(name)) this.pools.set(name, []);
    return this.pools.get(name);
  }
  // Gives back which one it was, for the sound.
  swing({ x, z, height, from, colour, land, big = 1, tool = this.look.tool }) {
    const which = tool === "mix" ? TOOL_NAMES[Math.floor(Math.random() * TOOL_NAMES.length)] : tool, pool = this.pool(which, colour);
    let free = pool.find(({ busy }) => !busy);
    if (!free) { if (pool.length < 7) pool.push((free = new Hammer(this.parent, which, this.paints.get(colour)))); else free = pool.reduce((a, b) => (b.time > a.time ? b : a)); }
    if (free.busy && !free.landed) free.land();
    free.swing({ x, z, height, from, land: () => land(which), big: big * this.look.big });
    return which;
  }
  update(delta) { for (const pool of this.pools.values()) for (const hammer of pool) hammer.update(delta); }
}
