// A thing with a face. It can do everything a person can: stand, run, fall over, wear a hat and be shot out of a slingshot.
import { dressUp } from "../suck/extras.js";
import { solidMaterial } from "../suck/fabric.js";
import * as THREE from "../suck/lib/three.js";
import { loadThing } from "../suck/models.js";
import { bake } from "./animal-moves.js";
import { BONES, PARENTS } from "./animal-shape.js";
import { library } from "./library.js";
import { faceFor, limbsFor } from "./thing-parts.js";
import { gather, HEIGHTS, layOut, ringAt, shapeUp, shareAt, views } from "./thing-shape.js";
import { cleanThing, PATTERNS, REAL } from "./things.js";
import { TOYS } from "./toys.js";

const V = THREE.Vector3, Q = THREE.Quaternion;
const { clamp, degToRad, lerp } = THREE.MathUtils;
const NONE = new Q(), ACROSS = new V(1, 0, 0), SIDES = ["l", "r"], id = Object.fromEntries(BONES.map((name, i) => [name, i]));
const BACK_BONES = HEIGHTS.map(([name]) => name), BENDS = BACK_BONES.slice(1);

export const DOING = [["idle", "stand"], ["sitting_idle", "sit"], ["lie", "lie down"], ["sleep", "sleep"], ["dance", "dance"], ["prance", "march"], ["wiggle", "wiggle"], ["bounce", "bounce"], ["spin", "spin round"], ["robot", "robot"]];
export const TRICKS = [["wave", "wave"], ["bow", "bow"], ["shake", "shake"], ["stretch", "stretch"], ["beg", "beg"], ["pounce", "jump forward"], ["kick", "kick"], ["punch_cross", "punch"], ["backflip", "backflip"], ["sideflip", "side flip"], ["cartwheel", "roll over"], ["breakdance", "spin on your head"], ["handstand", "handstand"], ["laugh", "laugh"], ["death01", "play dead"]];
const HABITS = {
  bored: [["shake", 0], ["wave", 0], ["sitting_idle", 5], ["stretch", 0], ["spin", 2.8], ["idle_talking", 4], ["wiggle", 2.5], ["bounce", 2.1], ["laugh", 0]], aimed: [["beg", 0], ["crouch_idle", 30], ["wiggle", 30], ["wave", 0]],
  cheers: [["bounce", 2.1], ["dance", 2.4], ["wave", 0], ["spin", 2.8], ["laugh", 0]], sore: [["shake", 0], ["kick", 0], ["hit_head", 0]],
};

// ---- where they come from. Read once, kept for the next one.
const kept = new Map();
const sourceOf = ({ thing, model, turn, upright }) => {
  const key = [thing, model, turn, upright].join(" ");
  if (!kept.has(key)) {
    const real = REAL[thing], made = (async () => {
      if (thing === "own") return gather((await library.find(model)).scene, { turn, tip: upright });
      return real ? gather(await loadThing(real.file), { ...real, turn, tip: upright }) : gather(TOYS[thing](), { asItIs: true, turn, tip: upright });
    })();
    if (kept.size > 16) kept.delete(kept.keys().next().value);
    kept.set(key, made);
    made.catch(() => kept.delete(key));
  }
  return kept.get(key);
};
// The colour a picture has on the whole, for eyelids that match.
const sample = document.createElement("canvas");
const overall = (material) => {
  const colour = material.color ? material.color.clone() : new THREE.Color("#888"), image = material.map?.image;
  if (!image) return colour;
  try {
    sample.width = sample.height = 6;
    const ctx = sample.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 6, 6);
    const { data } = ctx.getImageData(0, 0, 6, 6), sum = [0, 0, 0];
    let many = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 40) { for (let k = 0; k < 3; k += 1) sum[k] += data[i + k]; many += 1; }
    if (many) colour.multiply(new THREE.Color().setRGB(...sum.map((n) => n / many / 255), THREE.SRGBColorSpace));
  } catch { /* some pictures can't be read, then plain is fine */ }
  return colour;
};

// ---- paint that goes on top of any material, and lets it wobble
const GIVE = `
  float upTo = clamp( ( transformed.y - floorAt ) / give.w, 0.0, 1.0 );
  transformed.y = floorAt + ( transformed.y - floorAt ) * ( 1.0 + give.x );
  transformed.xz *= 1.0 - give.x * 0.42;
  transformed.xz += give.yz * upTo * upTo;`;
const PAINT = `
  uniform vec3 tint; uniform float tintMuch; uniform int pattern; uniform vec3 patternColour; uniform vec2 repeat; uniform float patternMuch; varying vec3 vSpot;
  float toss( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
  float cloud( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( toss( i ), toss( i + vec2( 1, 0 ) ), f.x ), mix( toss( i + vec2( 0, 1 ) ), toss( i + 1.0 ), f.x ), f.y ); }
  vec3 painted( vec3 base ) {
    float light = dot( base, vec3( 0.3, 0.59, 0.11 ) );
    base = mix( base, tint * ( 0.3 + light * 1.5 ), tintMuch );
    if ( pattern == 0 ) return base;
    vec2 q = vec2( atan( vSpot.x, vSpot.z ) / 6.28318, vSpot.y ) * repeat, w = vec2( fwidth( vSpot.x ) + fwidth( vSpot.z ), fwidth( vSpot.y ) ) * repeat.y + 0.0001;
    vec3 colour = patternColour;
    float a = 0.0;
    if ( pattern == 1 ) a = smoothstep( -w.y, w.y, abs( fract( q.y ) - 0.5 ) - 0.25 );
    else if ( pattern == 2 ) a = smoothstep( -w.x, w.x, abs( fract( q.x ) - 0.5 ) - 0.25 );
    else if ( pattern == 3 ) a = mod( floor( q.x ) + floor( q.y ), 2.0 );
    else if ( pattern == 4 ) { vec2 c = vec2( q.x + 0.5 * mod( floor( q.y ), 2.0 ), q.y ); a = 1.0 - smoothstep( 0.27, 0.27 + w.x * 1.5, length( fract( c ) - 0.5 ) ); }
    else if ( pattern == 5 ) a = smoothstep( -w.y * 2.0, w.y * 2.0, abs( fract( q.y + abs( fract( q.x ) - 0.5 ) ) - 0.5 ) - 0.25 );
    else if ( pattern == 6 ) { vec3 p = vSpot * repeat.y * 0.9; float n = cloud( p.xy + p.z ) * 0.62 + cloud( p.zy * 2.3 + p.x * 1.7 + 7.0 ) * 0.38; a = n < 0.42 ? 0.0 : 1.0; if ( n > 0.6 ) colour *= 0.4; }
    else if ( pattern == 7 ) { vec2 c = fract( vec2( q.x + 0.5 * mod( floor( q.y ), 2.0 ), q.y ) ) - 0.5; float t = atan( c.x, c.y ); a = 1.0 - smoothstep( -w.x, w.x, length( c ) - 0.19 - 0.13 * cos( 5.0 * t ) ); }
    else { colour = 0.5 + 0.5 * cos( 6.28318 * ( q.y * 0.35 + vec3( 0.0, 0.33, 0.67 ) ) ); colour *= colour; a = 1.0; }
    return mix( base, colour * ( 0.4 + 0.75 * sqrt( light ) ), a * patternMuch );
  }`;
const coated = (from, shared, plain = false) => {
  const material = from.isShaderMaterial ? new THREE.MeshPhysicalMaterial({ color: "#c9c5bb", roughness: 0.6 }) : plain ? from : from.clone();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = `uniform vec4 give; uniform float floorAt; attribute vec3 spot; varying vec3 vSpot;\n${shader.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>\nvSpot = spot;${GIVE}`);
    if (!plain) shader.fragmentShader = `${PAINT}\n${shader.fragmentShader}`.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = painted( diffuseColor.rgb );");
  };
  material.customProgramCacheKey = () => (plain ? "thing-solid" : "thing");
  return material;
};

// ---- movements for something whose shape isn't known yet
const movesOf = (look, lay) => bake({
  made: { joints: Float32Array.from(BONES.flatMap((name) => lay.at[name])), limbs: { D: Math.min(lay.D, lay.H) * 0.8, W: lay.W, L: lay.H, R: lay.S * 0.2, t: lay.legThick, neck: 0.1, snout: 0 }, ballToe: lay.at.ball_l, middle: [0, lay.up + lay.H * 0.5, 0] },
  look: { stand: 2, nose: "none", arms: lay.reaches, gait: { roll: "walk", float: "walk" }[look.gait] ?? look.gait, shape: { legs: lay.walks ? lay.hipY : lay.up, upright: 90, neck: lay.H * 0.2, neckUp: 90, headTilt: 0, snout: 0, tailUp: 0 } },
});
let starter = null;
const starterMoves = () => {
  if (starter) return starter;
  const at = { Root: [0, 0, 0] }, up = 0.3;
  for (const name of BONES) at[name] ??= [0, up + 0.7, 0];
  for (const [name, t] of HEIGHTS) at[name] = [0, up + t * 0.8, 0];
  for (const [s, x] of [["l", 1], ["r", -1]]) for (const [name, spot] of Object.entries({ upperarm: [0.25, 0.7, 0], lowerarm: [0.32, 0.5, 0], hand: [0.35, 0.3, 0.03], thigh: [0.12, 0.32, 0], calf: [0.12, 0.17, 0.02], foot: [0.12, 0.05, 0], ball: [0.12, 0.01, 0.08] })) at[[name, s].join("_")] = [spot[0] * x, spot[1], spot[2]];
  starter = movesOf({ gait: "walk" }, { at, up, W: 0.5, H: 0.8, D: 0.5, S: 0.6, walks: true, reaches: true, hipY: 0.32, legThick: 0.03 });
  return starter;
};
export const thingKit = (look, { quality, eye } = {}) => ({ Form: Solid, moves: starterMoves(), quality, eye, clean: cleanThing, habits: HABITS, doing: DOING, tricks: TRICKS });

// Parts that are gone are cleared away a little later, so what replaces them can use the same shaders.
const clear = (nodes) => { for (const node of nodes) node.removeFromParent(); setTimeout(() => { for (const node of nodes) node.traverse((one) => { one.geometry?.dispose(); if (!one.userData.keep) for (const material of [one.material].flat()) material?.dispose?.(); }); }, 400); };
const WAYS = Array.from({ length: 72 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 72, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });

export class Solid extends THREE.Group {
  constructor(kit) {
    super();
    this.kit = kit;
    this.bones = BONES.map((name) => Object.assign(new THREE.Bone(), { name }));
    this.bone = Object.fromEntries(this.bones.map((bone) => [bone.name, bone]));
    this.bones.forEach((bone, i) => (PARENTS[i] < 0 ? this : this.bones[PARENTS[i]]).add(bone));
    this.skeleton = new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4()));
    this.joints = BONES.map(() => new V());
    Object.assign(this, { isAnimal: true, isThing: true, body: [], limbParts: new Map(), coats: new Map(), worn: [], lively: [], mood: { blink: 0, smile: 0, open: 0, up: 0, down: 0, kiss: 0, sad: 0 }, blinkIn: 1 + Math.random() * 4, glanceIn: 2, glance: [0, 0], gaze: [0, 0], sole: 0, fit: 1, ticket: 0, tall: 1, rolled: 0, time: 0, legs: 0.4 });
    this.shared = { give: { value: new THREE.Vector4(0, 0, 0, 1) }, floorAt: { value: 0 }, tint: { value: new THREE.Color() }, tintMuch: { value: 0 }, pattern: { value: 0 }, patternColour: { value: new THREE.Color() }, repeat: { value: new THREE.Vector2(6, 2) }, patternMuch: { value: 1 } };
    this.pull = { at: new V(), speed: new V(), off: new V(), rate: new V() };
    this.chain = BACK_BONES.map(() => ({ q: new Q(), p: new V() }));
    this.held = [new Q(), new Q()];
    // Whatever sits on the surface hangs on one of these.
    this.holders = Object.fromEntries(["face", "hat", "neck", "back"].map((name) => { const holder = new THREE.Group(); holder.name = name; this.add(holder); return [name, { holder, anchor: new V(0, 0.5, 0) }]; }));
  }

  async dress(look) {
    const ticket = (this.ticket += 1), source = await sourceOf(look);
    if (this.ticket !== ticket) return false;
    this.look = { ...look };
    if (this.source !== source || this.solid !== `${look.madeOf} ${look.madeColour}`) this.newCoats(source);
    this.build();
    return true;
  }
  // Every material the object came with, ready to be painted over.
  newCoats(source) {
    const { look } = this, old = [...this.coats.values()], solid = look.madeOf !== "skin";
    this.source = source;
    this.solid = `${look.madeOf} ${look.madeColour}`;
    this.coats = new Map(source.parts.map(({ material }) => [material, solid ? coated(solidMaterial(look.madeOf, look.madeColour), this.shared, true) : coated(material, this.shared)]));
    this.skinColour = overall([...source.parts].sort((a, b) => b.index.length - a.index.length)[0].material);
    setTimeout(() => { for (const material of old) material.dispose(); }, 400);
  }
  // Puts the whole body together. Quick enough to run while a slider is dragged.
  build(rough = false) {
    const { look, source } = this, shaped = shapeUp(source, look), seen = views(shaped), lay = layOut(look, shaped, seen), { at, up, H } = lay;
    Object.assign(this, { shaped, seen, lay, legs: lay.walks ? lay.hipY : 0.45, hands: lay.reaches });
    BONES.forEach((name, i) => this.joints[i].set(...at[name]));
    this.bones.forEach((bone, i) => { const parent = PARENTS[i]; bone.position.copy(this.joints[i]); if (parent >= 0) bone.position.sub(this.joints[parent]); this.skeleton.boneInverses[i].makeTranslation(-this.joints[i].x, -this.joints[i].y, -this.joints[i].z); });
    this.shared.floorAt.value = up;
    this.shared.give.value.w = H;

    clear(this.body);
    this.body = source.parts.map((part, n) => {
      const { place, normal, index } = shaped.parts[n], many = place.length / 3, geometry = new THREE.BufferGeometry(), position = new Float32Array(place), bone = new Uint8Array(many * 4), weight = new Float32Array(many * 4);
      for (let i = 0; i < many; i += 1) { const y = place[i * 3 + 1], [first, share] = shareAt(y / H); position[i * 3 + 1] = y + up; bone[i * 4] = id[BACK_BONES[first]]; bone[i * 4 + 1] = id[BACK_BONES[first + 1]]; weight[i * 4] = 1 - share; weight[i * 4 + 1] = share; }
      const set = (name, array, size) => geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
      set("position", position, 3); set("normal", normal, 3); set("uv", part.uv, 2); set("spot", part.place, 3); set("skinIndex", bone, 4); set("skinWeight", weight, 4);
      if (part.colour) set("color", part.colour, 3);
      geometry.setIndex(new THREE.BufferAttribute(index, 1));
      return this.put(geometry, this.coats.get(part.material), true);
    });
    this.makeLimbs();
    this.makeFace();
    this.accessorise();
    this.measure();
    this.paint();
    this.tall = (shaped.high[1] + (lay.walks ? up : 0)) * look.size;
    this.scale.setScalar(look.size);
    clearTimeout(this.later);
    if (rough) this.later = setTimeout(() => this.newMoves(), 140); else this.newMoves();
  }
  newMoves() {
    const { look, lay } = this, key = JSON.stringify([look.gait, lay.up, lay.hipY, lay.reaches, lay.H, lay.W, lay.D, lay.foot]);
    if (key === this.movesFor) return;
    this.movesFor = key;
    this.kit.moves = movesOf(look, lay);
    this.kit.onMoves?.(this.kit.moves);
  }
  put(geometry, material, shadow) {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    Object.assign(mesh, { castShadow: shadow, receiveShadow: true, frustumCulled: false });
    geometry.boundingSphere = new THREE.Sphere(new V(0, 1, 0), 4);
    mesh.userData = { person: this, keep: true };
    mesh.bind(this.skeleton, new THREE.Matrix4());
    this.add(mesh);
    return mesh;
  }
  makeLimbs() {
    const { look, lay } = this, solid = look.madeOf !== "skin", made = limbsFor(look, lay, BONES);
    clear(this.limbMeshes ?? []);
    this.limbInk ??= Object.fromEntries(["arms", "legs", "gloves", "shoes", "soles"].map((name) => [name, new THREE.MeshPhysicalMaterial({ roughness: 0.45, clearcoat: name === "shoes" || name === "gloves" ? 0.5 : 0.25, clearcoatRoughness: 0.3 })]));
    if (solid && this.limbSolid?.key !== this.solid) this.limbSolid = { key: this.solid, material: solidMaterial(look.madeOf, look.madeColour) };
    this.limbMeshes = Object.entries(made).map(([name, geometry]) => this.put(geometry, solid ? this.limbSolid.material : this.limbInk[name], true));
  }
  // Holders follow the skin at one height, so what's on them never comes loose.
  hang(name, y) { const one = this.holders[name]; one.anchor.set(0, y, 0); return one.holder; }
  makeFace() {
    const { look, lay, seen } = this, holder = this.hang("face", lay.up + (look.eyes === "none" ? look.mouthHigh : lerp(look.eyeHigh, look.mouthHigh, 0.4)) * lay.H), { y } = this.holders.face.anchor, lid = this.skinColour.clone();
    if (look.tintMuch > 0) lid.lerp(new THREE.Color(look.tint), look.tintMuch);
    clear([...holder.children]);
    this.face = faceFor(look, lay, seen, lid.multiplyScalar(0.8));
    this.face.group.position.y = -y;
    if (look.madeOf !== "skin" && look.madeOf !== "glass") for (const { lids } of this.face.eyes) for (const one of lids ?? []) { one.material = this.limbSolid.material; one.userData.keep = true; }
    holder.add(new THREE.Group().add(this.face.group));
    this.blinked = -1;
  }

  // Hats, glasses and other things made for people, as big as they need to be here.
  accessorise() {
    const { look, lay, seen, shaped, face } = this, { up, W, H, D, S } = lay, old = this.worn, none = { hat: "none", glasses: "none", neck: "none", back: "none" }, solid = look.madeOf !== "skin" ? this.limbSolid.material : null;
    this.worn = [];
    this.lively = [];
    const wear = (holder, thing, size, x, y, z) => { const box = new THREE.Group().add(thing); box.scale.setScalar(size); box.position.set(x, y, z); holder.add(box); this.worn.push(box); thing.traverse((node) => { if (node.isMesh) { node.receiveShadow = true; if (solid) { node.material = solid; node.userData.keep = true; } } if (["spin", "flap", "flame", "sway"].some((key) => node.userData[key])) this.lively.push(node); }); };
    const usual = { apart: 0.031, eyes: 0, eyeFront: 0, front: 0.012, back: -0.17, top: 0.1, brow: 0, chin: -0.1, wide: 0.078, deep: 0.095, middle: 0, ears: -0.09 };

    if (look.hat !== "none") {
      // Looks for the top of the head. Aerials and stalks don't count.
      const { front, top } = seen, across = (y) => { const row = clamp(Math.round((y - shaped.low[1]) * front.sy), 0, front.n - 1) * front.n; let left = -1, right = -1, many = 0; for (let i = 0; i < front.n; i += 1) if (front.seen[row + i]) { if (left < 0) left = i; right = i; many += 1; } return left < 0 ? null : { x: (front.u(left) + front.u(right)) / 2, half: (front.u(right) - front.u(left)) / 2, full: many / (right - left + 1) }; };
      let tip = H * 0.995, at = null;
      for (; tip > H * 0.45; tip -= H * 0.012) { at = across(tip); if (at && at.half > S * 0.12 && at.full > 0.35) break; }
      const half = (y) => across(y)?.half ?? 0, x = at?.x ?? 0, r = Math.min(half(tip - S * 0.2) * 1.04 || S, S * 0.27) * lerp(0.45, 1.55, look.hatSize), big = r / 0.078;
      // Then it slides down until it's stuck.
      const stuck = (wide) => { let y = tip; while (wide && tip - y < r * 0.85 && half(y - H * 0.01) <= wide * r) y -= H * 0.01; return y; };
      let z = 0, many = 0;
      for (let j = 0; j < top.n; j += 1) for (let i = 0; i < top.n; i += 1) if (top.seen[j * top.n + i] && top.far[j * top.n + i] > tip - S * 0.08 && Math.abs(top.u(i) - x) < Math.max(r, S * 0.1)) { z += top.v(j); many += 1; }
      z = many ? z / many : 0;
      const [wide, low] = { "party hat": [0.7, 0.03], crown: [1, 0.042], halo: [0, 0], horns: [0.6, 0.02], "cat ears": [0.66, 0.018], "bunny ears": [0.5, 0.008] }[look.hat] ?? [0.98, null], y = stuck(wide), holder = this.hang("hat", up + y);
      if (look.hat === "space helmet") { const round = Math.max(W, H, D) * lerp(0.56, 0.8, look.hatSize); for (const thing of dressUp({ ...look, ...none, hat: look.hat }, { ...usual, top: 0, chin: 0, deep: 0.078 }).head) wear(holder, thing, round / (0.078 * 1.75), 0, H * 0.5 - y, 0); }
      else if (look.hat === "headphones") { const at = (face.eyeY ?? up + H * 0.6) - up, [left, right] = seen.sideAt(at), wider = (right - left) / 2, size = clamp(wider / 0.078, 0.8, S * 9); for (const thing of dressUp({ ...look, ...none, hat: look.hat }, { ...usual, wide: wider / size, top: (tip - at) / size + 0.004, ears: 0 }).head) wear(holder, thing, size, (left + right) / 2, at - y, 0); }
      else for (const thing of dressUp({ ...look, ...none, hat: look.hat }, low === null ? { ...usual, deep: 0.086 } : { ...usual, deep: 0.084, top: low, brow: low - 0.1, eyes: low - 0.075 }).head) wear(holder, thing, big, x, low === null ? -0.014 * big : 0, z);
    }
    if (look.glasses !== "none") {
      const { anchor, holder } = this.holders.face, big = Math.max(face.eyeX, face.r * 0.8, 0.03) / 0.031, [left, right] = seen.sideAt(face.eyeY - up), out = face.eyeZ ?? seen.front.at(face.aside, face.eyeY - up), round = look.eyes === "round" || look.eyes === "one" ? 0.95 : 0.35;
      const small = { ...usual, wide: clamp((right - left) / 2 / big, 0.066, 0.16), eyeFront: (out + face.r * round) / big, front: (seen.front.at(face.aside, face.eyeY - up) + face.r * 0.5) / big + 0.01, middle: 0, back: seen.back.at(face.aside, face.eyeY - up) / big, ears: 0 };
      for (const thing of dressUp({ ...look, ...none, glasses: look.glasses }, small).head) wear(holder, thing, big, face.aside, face.eyeY - anchor.y, 0);
    }
    if (look.neck !== "none") {
      const y = clamp((look.mouth === "none" ? look.eyeHigh - 0.2 : look.mouthHigh - 0.13) * H, H * 0.08, H * 0.9), ring = ringAt(shaped, y), round = ring.reduce((sum, r) => sum + r, 0) / ring.length, beads = ["chain", "flowers"].includes(look.neck), big = beads ? round / 0.06 : clamp(S * 2.1, 0.7, 4), holder = this.hang("neck", up + y);
      const collar = (high, low, margin, steps = 28) => Array.from({ length: steps }, (_, i) => { const a = (i / steps) * Math.PI * 2, r = ring[Math.round((i / steps) * ring.length) % ring.length] / big + margin; return [Math.sin(a) * r, high * 0.4 + (Math.max(low, -0.12) - high) * 0.5 * ((1 + Math.cos(a)) / 2) ** 1.6, Math.cos(a) * r]; });
      for (const thing of dressUp({ ...look, ...none, neck: look.neck }, { ...usual, collar }).neck) wear(holder, thing, big, 0, 0, 0);
    }
    if (look.back !== "none") {
      const y = H * 0.56, big = clamp(H / 0.66, 0.5, 2.2), holder = this.hang("back", up + y);
      for (const thing of dressUp({ ...look, ...none, back: look.back }, usual).chest) wear(holder, thing, big, 0, 0, seen.back.most(0, y, S * 0.12) + 0.115 * big);
    }
    clear(old);
  }

  // How big, how heavy and how thick everything is, for falling over and for being hit.
  measure() {
    const { shaped, seen, look } = this, { at, up, W, H, D, S, walks, reaches, legThick, armThick, foot, hand } = this.lay, hip = at.pelvis, head = at.head;
    this.mass = clamp(W * H * D * 230, 5, 240) * look.size ** 3;
    this.round = clamp(Math.max(Math.min(W, D) * 0.5, W * 0.36), 0.09, 0.62);
    this.core = [0, H * 0.4, 0];
    // Four slices, one above the other.
    const slices = [0.125, 0.375, 0.625, 0.875].map((t) => { const y = H * t, [left, right] = seen.sideAt(y), middle = (left + right) / 2, z0 = seen.back.at(middle, y), z1 = seen.front.at(middle, y), r = clamp(Math.min((right - left) / 2, Math.max((z1 - z0) / 2, D * 0.18)), H * 0.1, H * 0.3); return { y: y + up, z: (z0 + z1) / 2, a: Math.min(middle, left + r), b: Math.max(middle, right - r), r }; });
    const slice = ({ y, z, a, b, r }, bone, from) => [bone, [b, y - from[1], z], r, [a, y - from[1], z]];
    this.limbs = [
      ...slices.slice(0, 3).map((one) => slice(one, "pelvis", hip)), slice(slices[3], "head", head),
      ...SIDES.flatMap((s) => [
        ...(reaches ? [[`upperarm_${s}`, `lowerarm_${s}`, armThick * 1.2], [`lowerarm_${s}`, `hand_${s}`, Math.max(armThick * 1.2, hand * 0.6)]] : []),
        ...(walks ? [[`thigh_${s}`, `calf_${s}`, legThick * 1.2], [`calf_${s}`, `foot_${s}`, legThick * 1.2], [`foot_${s}`, `ball_${s}`, foot * 0.16]] : []),
      ]),
    ];
    // The points that stick out furthest are enough to roll and tumble on.
    const best = WAYS.map(() => [-1e9, 0, 0, 0]);
    for (const { place } of shaped.parts) for (let i = 0; i < place.length; i += 3) for (let w = 0; w < WAYS.length; w += 1) { const far = place[i] * WAYS[w][0] + place[i + 1] * WAYS[w][1] + place[i + 2] * WAYS[w][2]; if (far > best[w][0]) best[w] = [far, place[i], place[i + 1], place[i + 2]]; }
    this.hull = Float32Array.from([...new Map(best.map(([, x, y, z]) => [[x, y, z].join(" "), [x, y + up - hip[1], z]])).values()].flat());
    const M = this.mass / look.size ** 3, knee = { axis: [1, 0, 0], limits: [-0.5, 1.9] }, main = ["pelvis", null, [0, H * 0.8, 0], Math.min(W, D) * 0.42, M * 0.76];
    main.hull = this.hull;
    this.floppy = [
      main,
      ...SIDES.flatMap((s) => [
        ...(reaches ? [[`upperarm_${s}`, "pelvis", `lowerarm_${s}`, armThick * 1.1, M * 0.03], [`lowerarm_${s}`, `upperarm_${s}`, `hand_${s}`, Math.max(armThick, hand * 0.45), M * 0.03]] : []),
        ...(walks ? [[`thigh_${s}`, "pelvis", `calf_${s}`, legThick * 1.1, M * 0.03], [`calf_${s}`, `thigh_${s}`, `foot_${s}`, Math.max(legThick, foot * 0.16), M * 0.03, knee]] : []),
      ]),
    ];
    const word = { l: "left", r: "right" };
    this.links = [["spine_01", "middle", "neck_01"], ["head", "top", [0, H * 0.14, 0]], ...SIDES.flatMap((s) => [...(reaches ? [[`upperarm_${s}`, `${word[s]} arm`, `lowerarm_${s}`], [`lowerarm_${s}`, `${word[s]} elbow`, `hand_${s}`], [`hand_${s}`, `${word[s]} hand`, [0, -hand * 1.6, 0]]] : []), ...(walks ? [[`thigh_${s}`, `${word[s]} leg`, `calf_${s}`], [`calf_${s}`, `${word[s]} knee`, `foot_${s}`], [`foot_${s}`, `${word[s]} foot`, `ball_${s}`]] : [])])];
  }

  // Colours only. Nothing gets rebuilt.
  paint(look = this.look) {
    this.look = { ...this.look, ...look };
    const { look: now, shared, limbInk, face, lay } = this, around = Math.PI * Math.max(0.3, (this.source.W + this.source.D) / 2), many = Math.max(2, Math.round(lerp(26, 3, now.patternSize ** 0.6))), even = Math.max(2, many - (many % 2));
    shared.tint.value.set(now.tint);
    shared.tintMuch.value = now.tintMuch;
    shared.pattern.value = PATTERNS.indexOf(now.pattern);
    shared.patternColour.value.set(now.patternColour);
    shared.repeat.value.set(even, even / around);
    shared.patternMuch.value = now.patternMuch;
    limbInk.arms.color.set(now.armColour); limbInk.legs.color.set(now.legColour); limbInk.gloves.color.set(now.gloveColour); limbInk.shoes.color.set(now.shoeColour); limbInk.soles.color.set(now.soleColour);
    for (const { tinted } of face?.eyes ?? []) for (const material of tinted ?? []) material.color.set(now.eyeColour);
    for (const brow of face?.brows ?? []) brow.children[0].material.color.set(now.browColour);
    face?.line?.material.color.set(now.mouthColour);
    face?.hair?.color.set(now.browColour);
    face?.enamel?.color.set(now.teethColour);
    face?.teeth?.color.set(now.teethColour);
    if (face?.nose) face.nose.color.set(now.nose === "carrot" && now.noseColour === "#e0352b" ? "#ef7d22" : now.noseColour);
    if (face?.blush) face.blush.opacity = 0.62 * now.cheeks;
    return lay;
  }
  // A new shape without loading anything.
  async reshape(look) {
    const keys = Object.keys(look);
    this.look = { ...this.look, ...look };
    if (!this.source) return;
    if (keys.length === 1 && keys[0] === "size") { this.tall *= look.size / this.scale.x; this.scale.setScalar(look.size); this.measure(); return; }
    this.build(true);
  }

  // Puts a pose from the animator on the bones.
  wear(pose, place) {
    const { bones, bone, look, lay, joints } = this;
    for (let i = 1; i < bones.length; i += 1) bones[i].quaternion.fromArray(pose, i * 4);
    if (!lay) return;
    // It gives a little everywhere, but it doesn't fold.
    for (const name of BENDS) { const turn = bone[name].quaternion.slerp(NONE, 1 - look.bendy), far = 2 * Math.acos(Math.min(1, Math.abs(turn.w))), most = lerp(0.09, 0.4, look.bendy); if (far > most) turn.slerp(NONE, 1 - most / far); }
    this.held[0].copy(bone.neck_01.quaternion);
    this.held[1].copy(bone.head.quaternion);
    const { pelvis } = bone, { position, quaternion } = pelvis;
    // Without legs it stands on its own bottom.
    position.set(place[0], place[1] + joints[1].y - this.kit.moves.height - (lay.walks ? 0 : lay.up), place[2]);
    if (this.rolled) { const middle = new V(...this.core), by = new Q().setFromAxisAngle(ACROSS, this.rolled); position.add(middle.clone().applyQuaternion(quaternion)); quaternion.multiply(by); position.sub(middle.applyQuaternion(quaternion)); }
    if (look.gait === "float") position.y += 0.1 + 0.045 * Math.sin(this.time * 2.1) + (lay.walks ? 0 : 0.08);
    // Nothing goes through the floor.
    const { hull } = this, { x, y, z, w } = quaternion, a = 2 * (x * y + w * z), b = 1 - 2 * (x * x + z * z), c = 2 * (y * z - w * x);
    let low = 1e9;
    for (let i = 0; i < hull.length; i += 3) low = Math.min(low, hull[i] * a + hull[i + 1] * b + hull[i + 2] * c);
    if (position.y + low < 0) position.y = -low;
  }

  // Where every part of the back is, so faces, hats and arms stay on the skin.
  follow() {
    const { lay, joints, chain, bone, shared: { give: { value: give } } } = this;
    if (!lay) return;
    const [first] = chain, up = lay.up;
    first.q.copy(bone.pelvis.quaternion);
    first.p.copy(bone.pelvis.position);
    for (let i = 1; i < chain.length; i += 1) { const one = bone[BACK_BONES[i]]; chain[i].p.copy(one.position).applyQuaternion(chain[i - 1].q).add(chain[i - 1].p); chain[i].q.copy(chain[i - 1].q).multiply(one.quaternion); }
    const soft = (p) => { const k = clamp((p.y - up) / give.w, 0, 1) ** 2, s = 1 - give.x * 0.42; return p.set(p.x * s + give.y * k, up + (p.y - up) * (1 + give.x), p.z * s + give.z * k); };
    const on = (p, turn) => { const [i, share] = shareAt((p.y - up) / lay.H), a = chain[i], b = chain[i + 1], from = soft(p.clone()), one = from.clone().sub(joints[id[BACK_BONES[i]]]).applyQuaternion(a.q).add(a.p), two = from.sub(joints[id[BACK_BONES[i + 1]]]).applyQuaternion(b.q).add(b.p); turn?.copy(a.q).slerp(b.q, share); return one.lerp(two, share); };
    for (const { holder, anchor } of Object.values(this.holders)) if (holder.children.length) { holder.position.copy(on(anchor, holder.quaternion)); }
    const top = chain[3], back = top.q.clone().invert();
    for (const s of SIDES) bone[`upperarm_${s}`].position.copy(on(joints[id[`upperarm_${s}`]].clone())).sub(top.p).applyQuaternion(back);
  }
  updateMatrixWorld(force) { this.follow(); super.updateMatrixWorld(force); }

  live(delta, time = 0, speed = 0) {
    const { mood, look, bone, face, lay } = this;
    if (!look || !lay) return;
    this.time = time;
    // Turning to look at something is mostly done with the eyes.
    const near = (name, was) => { const extra = bone[name].quaternion.clone().multiply(was.clone().invert()), angle = new THREE.Euler().setFromQuaternion(extra, "YXZ"); bone[name].quaternion.copy(was).slerp(extra.multiply(was), 0.12 + 0.3 * look.bendy); return angle; };
    const one = near("neck_01", this.held[0]), two = near("head", this.held[1]);
    this.held[0].copy(bone.neck_01.quaternion);
    this.held[1].copy(bone.head.quaternion);
    this.glanceIn -= delta;
    if (this.glanceIn < 0) { this.glanceIn = 0.8 + Math.random() * 3; this.glance = Math.random() < 0.45 ? [0, 0] : [(Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.7]; }
    const watching = Math.abs(one.y + two.y) + Math.abs(one.x + two.x) > 0.08, ease = 1 - Math.exp(-delta * 14);
    this.gaze[0] = lerp(this.gaze[0], clamp((one.x + two.x) * 1.1 + (watching ? 0 : this.glance[0]), -0.5, 0.5), ease);
    this.gaze[1] = lerp(this.gaze[1], clamp((one.y + two.y) * 1.1 + (watching ? 0 : this.glance[1]), -0.62, 0.62), ease);

    this.blinkIn -= delta;
    if (this.blinkIn < 0) this.blinkIn = 1.2 + Math.random() * 5;
    const closing = this.blinkIn < 0.16 ? 1 - Math.abs(this.blinkIn - 0.08) / 0.08 : 0, shut = Math.max(closing, mood.blink), sad = Math.max(mood.sad, -look.mood * 0.8), glad = clamp(look.mood + mood.smile - mood.sad * 1.6, -1, 1);
    for (const parts of face.eyes) {
      const { looks, lids, kind, pupil, r, eye } = parts;
      if (lids) for (const lid of lids) { const upper = lid.userData.up > 0, open = upper ? lerp(74, 8, look.lids) + mood.up * 20 - sad * 16 : lerp(70, 34, look.lids); lid.rotation.x = upper ? degToRad(-lerp(open, -8, shut)) : degToRad(180 + lerp(open, 8, shut)); }
      if (kind === "dots") { looks.scale.y = lerp(lerp(1, 0.5, look.lids), 0.08, shut); looks.position.set(this.gaze[1] * r * 0.32, -this.gaze[0] * r * 0.32, 0); } else if (looks && !pupil) looks.rotation.set(this.gaze[0], this.gaze[1], 0);
      if (pupil) this.roll(parts, eye, pupil, r, delta);
    }
    for (const brow of face.brows) { const { side, slant, rest, high } = brow.userData; brow.rotation.set(0, 0, 0); brow.quaternion.copy(face.eyes[Math.min(face.eyes.length - 1, side > 0 ? 0 : 1)].eye.quaternion).multiply(new Q().setFromAxisAngle(new V(0, 0, 1), -side * (slant + sad * 0.35 * (slant < 0 ? 0.3 : 1)))); brow.position.copy(rest); brow.position.y += high * (mood.up * 0.4 - shut * 0.08); }
    const { line, open, grin, tongue, fangs } = face;
    if (line) {
      const wide = clamp(Math.max(mood.open, look.mouth === "open" ? 0.42 + 0.05 * Math.sin(time * 2.3) : 0), 0, 1), shouting = wide > 0.06;
      open.visible = shouting;
      open.scale.set(lerp(0.72, 1, wide), lerp(0.18, 1, wide), 1);
      line.visible = !shouting && !grin;
      if (grin) grin.visible = !shouting;
      if (tongue) tongue.visible = !shouting;
      if (fangs) fangs.visible = !shouting;
      line.morphTargetInfluences[0] = Math.max(0, glad);
      line.morphTargetInfluences[1] = Math.max(0, -glad);
    }
    // Balls roll, and come back upright when they stop.
    if (look.gait === "roll" && speed > 0.4) this.rolled += (Math.min(speed, 12) * delta) / Math.max(0.12, (lay.H * look.size) / 2);
    else if (this.rolled) { const goal = Math.round(this.rolled / (Math.PI * 2)) * Math.PI * 2; this.rolled = lerp(this.rolled, goal, Math.min(1, delta * 7)); if (Math.abs(this.rolled - goal) < 0.004) this.rolled = 0; }
    this.wobble(delta);
    for (const node of this.lively) { const { spin, flap, flame, sway } = node.userData; if (spin) node.rotation.y += delta * (spin + speed * 6); if (flap) node.rotation.y = flap * (0.35 + Math.sin(time * (this.flying ? 11 : 2)) * (this.flying ? 0.6 : 0.12)); if (flame) { node.visible = Boolean(this.flying); node.scale.y = 0.8 + Math.random() * 0.5; } if (sway) { node.rotation.x = 0.05 * Math.sin(time * 1.7) + this.pull.off.z * 2; node.rotation.z = 0.05 * Math.cos(time * 1.3) - this.pull.off.x * 2; } }
  }
  // Googly eyes are just loose discs behind plastic.
  roll(parts, eye, pupil, r, delta) {
    const turn = new Q().setFromRotationMatrix(new THREE.Matrix4().extractRotation(eye.matrixWorld)).invert(), push = new V(0, -9.8, 0).addScaledVector(this.shove ?? new V(), -0.8).applyQuaternion(turn), step = Math.min(delta, 0.03), most = r * 0.4;
    parts.vx = (parts.vx + push.x * r * 11 * step) * Math.exp(-2.6 * step);
    parts.vy = (parts.vy + push.y * r * 11 * step) * Math.exp(-2.6 * step);
    parts.x += parts.vx * step;
    parts.y += parts.vy * step;
    const far = Math.hypot(parts.x, parts.y);
    if (far > most) { const nx = parts.x / far, ny = parts.y / far, into = parts.vx * nx + parts.vy * ny; parts.x = nx * most; parts.y = ny * most; if (into > 0) { parts.vx -= nx * into * 1.45; parts.vy -= ny * into * 1.45; } }
    pupil.position.x = parts.x;
    pupil.position.y = parts.y;
  }
  // Squashes when it lands, stretches when it jumps, and leans against the way it goes.
  wobble(delta) {
    const { pull, look, shared: { give: { value: give } } } = this;
    if (delta <= 0) return;
    const at = new V().setFromMatrixPosition(this.bone.spine_02.matrixWorld), step = Math.min(delta, 1 / 30);
    if (at.distanceTo(pull.at) > 3) { pull.at.copy(at); for (const one of [pull.speed, pull.off, pull.rate]) one.set(0, 0, 0); }
    const speed = at.clone().sub(pull.at).divideScalar(delta), push = speed.clone().sub(pull.speed).divideScalar(delta).clampLength(0, 60), soft = look.madeOf === "jelly" ? Math.max(0.7, look.soft) : look.soft;
    pull.at.copy(at);
    pull.speed.copy(speed);
    this.shove = push.clone();
    push.set(-push.x - speed.x * 1.4, -push.y - speed.y * 0.6, -push.z - speed.z * 1.4);
    pull.rate.addScaledVector(push, step).addScaledVector(pull.off, -(230 - soft * 150) * step).multiplyScalar(Math.max(0, 1 - (15 - soft * 11.5) * step));
    pull.off.addScaledVector(pull.rate, step).clampLength(0, 0.24);
    const local = pull.off.clone().applyQuaternion(this.getWorldQuaternion(new Q()).invert());
    give.set(clamp(local.y * 2.4 * soft, -0.42, 0.5), local.x * 2.2 * soft * give.w, local.z * 2.2 * soft * give.w, give.w);
  }

  dispose() {
    this.ticket += 1;
    clearTimeout(this.later);
    clear([...this.body, ...(this.limbMeshes ?? []), ...this.worn, ...Object.values(this.holders).map(({ holder }) => holder)]);
    const inks = [...this.coats.values(), ...Object.values(this.limbInk ?? {}), this.limbSolid?.material];
    setTimeout(() => { for (const material of inks) material?.dispose(); this.skeleton.dispose(); }, 500);
    this.removeFromParent();
  }
}
