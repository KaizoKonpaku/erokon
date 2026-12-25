// Where the keyboard is: the ground, what lies around, and the weather.
import * as THREE from "../suck/lib/three.js";
import { joined, put, starShape } from "./pals.js";

const { lerp } = THREE.MathUtils;
const V = THREE.Vector3;
const LOW = -0.98;
const QUARTER = Math.PI / 2;
// The same every time, so a place doesn't look different on every visit.
const dice = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };
const ball = new THREE.SphereGeometry(1, 22, 14), pebble = new THREE.SphereGeometry(1, 10, 7), drum = new THREE.CylinderGeometry(1, 1, 1, 28), cone = new THREE.ConeGeometry(1, 1, 24), box = new THREE.BoxGeometry(1, 1, 1), hoop = new THREE.TorusGeometry(1, 0.2, 12, 36);
const THING = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), SMOOTH = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.2 });
const both = (run) => [-1, 1].flatMap(run);
// The small keyboard needs less room, so there everything moves closer to it.
let here = { half: 7.6, deep: 2.6, pocket: false };
const near = (x, z) => (!here.pocket ? [x, z] : Math.abs(z) < 4 && Math.abs(x) > 8 ? [x - Math.sign(x) * 5, z * 1.4] : [x * 0.5, z + Math.sign(z) * 2]);
const scaled = () => (here.pocket ? 0.75 : 1);

const sheet = (size, paint, tile, more = {}) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
  paint(canvas.getContext("2d"), size);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.setScalar(162 / tile);
  map.anisotropy = 8;
  return Object.assign(map, more);
};
const speckle = (pen, size, roll, colours, n, [small, large]) => { for (let i = 0; i < n; i += 1) { pen.fillStyle = colours[Math.floor(roll() * colours.length)]; pen.globalAlpha = 0.25 + roll() * 0.5; const r = small + roll() * (large - small), x = roll() * size, y = roll() * size; for (const [dx, dy] of [[0, 0], [size, 0], [0, size], [size, size]]) { pen.beginPath(); pen.ellipse(x - (dx && x > size / 2 ? size : dx && -size), y - (dy && y > size / 2 ? size : dy && -size), r, r * (0.5 + roll() * 0.5), roll() * 3, 0, 7); pen.fill(); } } pen.globalAlpha = 1; };
const ground = (map, more = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.95, envMapIntensity: 0.8, ...more });
const thing = (parts, x, z, { turn = 0, size = 1, up = 0, material = THING, loose = false } = {}) => { const mesh = new THREE.Mesh(joined(parts), material), [px, pz] = loose ? [x, z] : near(x, z), k = loose ? 1 : scaled(); mesh.position.set(px, LOW + up * k, pz); mesh.rotation.y = turn; mesh.scale.setScalar(size * k); mesh.castShadow = mesh.receiveShadow = true; return mesh; };
const tinted = (material) => (name, look) => material.color.set(look.tint);
const many = (shape, material, count, set) => { const mesh = new THREE.InstancedMesh(shape, material, count), place = new THREE.Matrix4(), turn = new THREE.Quaternion(), at = new V(), size = new V(), colour = new THREE.Color(); for (let i = 0; i < count; i += 1) { const one = set(i); mesh.setMatrixAt(i, place.compose(at.set(...one.at), turn.setFromEuler(new THREE.Euler(...(one.turn ?? [0, 0, 0]))), typeof one.size === "number" ? size.setScalar(one.size) : size.set(...one.size))); mesh.setColorAt(i, colour.set(one.colour ?? "#ffffff")); } mesh.frustumCulled = false; mesh.receiveShadow = true; return mesh; };
// Anywhere you can see, but not under the keyboard.
const around = (roll, [x0, x1] = [-17, 17], [z0, z1] = [-13, 7], room = 0.4) => { const { half, deep, pocket } = here, k = pocket ? 0.6 : 1; for (;;) { const x = lerp(x0 * k, x1 * k, roll()), z = lerp(z0 - (pocket ? 3 : 0), z1 + (pocket ? 2.5 : 0), roll()); if (Math.abs(x) > half + 0.5 + room || Math.abs(z) > deep + 0.6 + room) return [x, z]; } };

const PLACES = {
  desk() {
    const roll = dice(11), planks = sheet(1024, (pen, size) => {
      const wide = size / 4;
      for (let p = 0; p < 4; p += 1) {
        pen.fillStyle = ["#b07a4a", "#a87143", "#b98352", "#ab7646"][p];
        pen.fillRect(0, p * wide, size, wide);
        for (let i = 0; i < 46; i += 1) { const y = p * wide + roll() * wide, wave = roll() * 9; pen.strokeStyle = roll() < 0.6 ? `rgba(70,38,16,${0.06 + roll() * 0.16})` : "rgba(255,220,170,.1)"; pen.lineWidth = 0.6 + roll() * 2.4; pen.beginPath(); for (let x = 0; x <= size; x += 32) pen.lineTo(x, Math.min(p * wide + wide - 2, Math.max(p * wide + 2, y + Math.sin((x / size) * Math.PI * 2 + wave) * 7))); pen.stroke(); }
        pen.fillStyle = "rgba(40,20,8,.55)";
        pen.fillRect(0, p * wide, size, 3);
      }
    }, 17), wood = ground(planks, { roughness: 0.55 }), group = new THREE.Group(), leaf = (x, y, z, turn, tilt, size = 1) => [ball, roll() < 0.5 ? "#3f8f4f" : "#57a85f", put(x, y, z, 0.24 * size, 0.045, 0.6 * size, tilt, turn, 0)];
    const cup = new THREE.LatheGeometry([[0, 0], [0.62, 0], [0.7, 0.06], [0.74, 1.5], [0.68, 1.5], [0.64, 0.2], [0, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 40);
    group.add(
      thing([[cup, "#f6f4ec", put(0, 0, 0)], [drum, "#4a2a18", put(0, 1.22, 0, 0.67, 0.04, 0.67)], [hoop, "#f6f4ec", put(0.86, 0.78, 0, 0.36, 0.42, 0.5)], [drum, "#ff4a30", put(0, 0.5, 0, 0.735, 0.12, 0.735)]], 6.6, -5.5, { turn: -0.5, material: SMOOTH }),
      thing([[new THREE.CylinderGeometry(0.95, 0.7, 1.3, 32), "#d9d2c4", put(0, 0.65, 0)], [drum, "#3a2a20", put(0, 1.28, 0, 0.86, 0.06, 0.86)], ...Array.from({ length: 17 }, (_, i) => { const a = i * 2.4, r = 0.25 + (i % 5) * 0.13; return leaf(Math.sin(a) * r * 1.6, 1.75 + (i % 6) * 0.17, Math.cos(a) * r * 1.6, a, -0.5 - (i % 3) * 0.25, 1.1); })], 10.2, -7.4),
      thing([[box, "#26262b", put(0, 0.12, 0, 4.4, 0.24, 3)], [box, "#fbfaf4", put(0.06, 0.16, 0, 4.3, 0.2, 2.9)], ...Array.from({ length: 9 }, (_, i) => [box, "#c4d4e6", put(0.2, 0.263, -1.1 + i * 0.28, 3.6, 0.004, 0.016)]), [box, "#ff8a7a", put(-1.65, 0.264, 0, 0.016, 0.004, 2.8)]], -0.9, -5.9, { turn: 0.1 }),
      thing([[drum, "#ffc93c", put(0, 0.11, 0, 0.1, 2.5, 0.1, 0, 0, QUARTER)], [cone, "#f0d3a4", put(-1.41, 0.11, 0, 0.1, 0.32, 0.1, 0, 0, QUARTER)], [cone, "#26262b", put(-1.53, 0.11, 0, 0.034, 0.1, 0.034, 0, 0, QUARTER)], [drum, "#ff8fa6", put(1.36, 0.11, 0, 0.1, 0.24, 0.1, 0, 0, QUARTER)], [drum, "#b9bec8", put(1.2, 0.11, 0, 0.106, 0.12, 0.106, 0, 0, QUARTER)]], -0.2, -5.2, { turn: -0.35, up: 0.26 }),
      ...[["#ffe06b", 3.5, -5.1, 0.16], ["#ffb3cf", 4.05, -6.1, -0.2]].map(([colour, x, z, turn]) => thing([[box, colour, put(0, 0.03, 0, 1.15, 0.03, 1.15, 0.03)], ...[0.2, 0, -0.2].map((line) => [box, "#8a7a4a", put(-0.05, 0.052, line, 0.7, 0.004, 0.02)])], x, z, { turn })),
    );
    const soft = sheet(64, (pen) => { const fade = pen.createRadialGradient(32, 32, 2, 32, 32, 31); fade.addColorStop(0, "rgba(255,255,255,.8)"); fade.addColorStop(1, "rgba(255,255,255,0)"); pen.fillStyle = fade; pen.fillRect(0, 0, 64, 64); }, 162), [cupX, cupZ] = near(6.6, -5.5), tall = scaled(), steam = [0, 1, 2].map((i) => { const one = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false })); one.userData.from = i / 3; group.add(one); return one; });
    return { ground: wood, group, light: tinted(wood), update(delta, t) { for (const one of steam) { const k = (t * 0.28 + one.userData.from) % 1; one.position.set(cupX + Math.sin(t * 1.3 + k * 5) * 0.16, LOW + (1.5 + k * 2.1) * tall, cupZ); one.scale.setScalar((0.5 + k * 1.1) * tall); one.material.opacity = Math.sin(k * Math.PI) * 0.3; } } };
  },

  garden() {
    const roll = dice(23), wind = { value: 0 };
    const lawn = ground(sheet(512, (pen, size) => { pen.fillStyle = "#6fa544"; pen.fillRect(0, 0, size, size); speckle(pen, size, roll, ["#5c9339", "#83b953", "#4f8531", "#97c766"], 900, [2, 11]); }, 9)), group = new THREE.Group();
    const blade = new THREE.BufferGeometry();
    blade.setAttribute("position", new THREE.Float32BufferAttribute([-0.05, 0, 0, 0.05, 0, 0, -0.036, 0.4, 0.02, 0.036, 0.4, 0.02, 0, 0.8, 0.09], 3));
    blade.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0.4, 0, 1, 0.4, 0, 1, 0.3, 0, 1, 0.3, 0, 1, 0.2], 3));
    blade.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
    const green = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
    green.onBeforeCompile = (shader) => { shader.uniforms.wind = wind; shader.vertexShader = `uniform float wind;\n${shader.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed.x += (sin(wind * 1.7 + instanceMatrix[3].x * 0.5 + instanceMatrix[3].z * 0.3) * 0.16 + sin(wind * 4.1 + instanceMatrix[3].x * 2.0) * 0.04) * position.y * position.y;"); };
    group.add(many(blade, green, 13500, (i) => { const [x, z] = i < 7000 ? around(roll, [-17, 17], [-12, 6.8], 0.05) : around(roll, [-30, 30], [-27, 7.5], 0.05); return { at: [x, LOW, z], turn: [0, roll() * 6.3, 0], size: [1, 0.55 + roll() * 0.75, 1], colour: ["#6fae3f", "#86c04e", "#5a9636", "#a2cf62"][Math.floor(roll() * 4)] }; }));
    const flower = joined([[drum, "#4f8a35", put(0, 0.4, 0, 0.022, 0.8, 0.022)], [pebble, "#5a9a3b", put(0.1, 0.22, 0, 0.13, 0.02, 0.05, 0, 0, 0.5)], ...Array.from({ length: 6 }, (_, i) => [pebble, "#ffffff", put(Math.cos(i * 1.047) * 0.15, 0.82, Math.sin(i * 1.047) * 0.15, 0.115, 0.035, 0.08, 0, -i * 1.047, 0)]), [pebble, "#ffc93c", put(0, 0.845, 0, 0.085, 0.055, 0.085)]]);
    const bed = many(flower, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), 46, () => { const [x, z] = around(roll, [-13, 13], [-9.5, 5.2], 0.35); return { at: [x, LOW, z], turn: [0.2 * roll(), roll() * 6, 0.2 * roll()], size: 0.75 + roll() * 0.55, colour: ["#ffffff", "#ff9ecb", "#ffe06b", "#b79bff", "#ff8a6b"][Math.floor(roll() * 5)] }; });
    bed.castShadow = true;
    group.add(bed);
    for (const [x, z, size] of [[6.9, -5.2, 1], [7.7, -5.7, 0.65], [-2.6, -5.5, 0.75]]) group.add(thing([[drum, "#fff3dc", put(0, 0.4, 0, 0.2, 0.8, 0.2)], [new THREE.SphereGeometry(1, 28, 14, 0, 7, 0, QUARTER), "#e2453c", put(0, 0.72, 0, 0.72, 0.52, 0.72)], [drum, "#ffe8cf", put(0, 0.72, 0, 0.68, 0.03, 0.68)], ...[[0.1, 0.5], [1.5, 0.35], [2.7, 0.52], [4, 0.4], [5.2, 0.5]].map(([a, r]) => [pebble, "#ffffff", put(Math.cos(a) * r, 0.72 + Math.sqrt(1 - (r / 0.72) ** 2) * 0.52, Math.sin(a) * r, 0.11, 0.04, 0.11)])], x, z, { size }));
    group.add(thing([[ball, "#9aa0a3", put(0, 0.3, 0, 1.1, 0.62, 0.8)], [ball, "#8a9094", put(0.95, 0.16, 0.3, 0.55, 0.36, 0.45)], [ball, "#7fa84f", put(-0.1, 0.72, -0.06, 0.62, 0.22, 0.45)]], 2.6, -6.6));
    // A fence and some bushes, so it ends somewhere.
    const fence = here.pocket ? -15 : -12.6, post = joined([[box, "#fdfcf6", put(0, 0.8, 0, 0.4, 1.6, 0.1)], [new THREE.ConeGeometry(0.5, 1, 4).rotateY(Math.PI / 4), "#fdfcf6", put(0, 1.78, 0, 0.56, 0.36, 0.14)]]), pickets = many(post, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), 84, (i) => ({ at: [(i - 41.5) * 0.66, LOW, fence], turn: [0, 0, (roll() - 0.5) * 0.05], size: [1, 0.94 + roll() * 0.12, 1] }));
    pickets.castShadow = true;
    const rails = new THREE.Mesh(joined([0.5, 1.2].map((y) => [box, "#f1efe4", put(0, y, 0, 56, 0.16, 0.08)])), THING), bushes = many(ball, new THREE.MeshStandardMaterial({ roughness: 0.9 }), 40, () => ({ at: [(roll() - 0.5) * 58, LOW + 0.3, fence - 2.2 - roll() * 5], size: [1.6 + roll() * 1.9, 1.3 + roll() * 1.9, 1.5 + roll()], colour: ["#3f7a35", "#4f8f3d", "#356a34", "#5f9d45"][Math.floor(roll() * 4)] }));
    rails.position.set(0, LOW, fence - 0.1);
    rails.castShadow = rails.receiveShadow = bushes.castShadow = true;
    group.add(pickets, rails, bushes);
    const wings = ["#ff8a3d", "#6fb7ff", "#ffe06b"].map((colour, i) => { const one = new THREE.Group(), wing = new THREE.CircleGeometry(0.24, 14).rotateX(-QUARTER).translate(0.2, 0, 0), paint = new THREE.MeshStandardMaterial({ color: colour, side: THREE.DoubleSide, roughness: 0.6 }), l = new THREE.Mesh(wing, paint), r = new THREE.Mesh(wing, paint); r.rotation.y = Math.PI; const body = new THREE.Mesh(pebble, THING); body.geometry = joined([[pebble, "#26262b", put(0, 0, 0, 0.03, 0.03, 0.2)]]); one.add(l, r, body); one.userData = { l, r, i }; group.add(one); return one; });
    const wide = here.half + 1.4, back = -here.deep - 3;
    return { ground: lawn, group, light: tinted(lawn), update(delta, t) { wind.value = t; for (const one of wings) { const { l, r, i } = one.userData, a = t * 0.35 + i * 2.1, flap = Math.sin(t * 17 + i) * 1.05; one.position.set(Math.sin(a) * wide + Math.sin(t * 1.7 + i) * 0.7, 1.4 + Math.sin(t * 2.3 + i * 2) * 0.5, back + Math.cos(a * 1.7) * 2.1); one.rotation.y = -a + 1.6; l.rotation.z = flap; r.rotation.z = -flap; } } };
  },

  beach() {
    const roll = dice(37), sand = ground(sheet(512, (pen, size) => { pen.fillStyle = "#ecd09a"; pen.fillRect(0, 0, size, size); speckle(pen, size, roll, ["#e2c186", "#f5deb0", "#d9b577", "#fae8c4"], 1500, [0.8, 5]); pen.strokeStyle = "rgba(190,150,90,.22)"; pen.lineWidth = 5; for (let y = 16; y < size; y += 64) { pen.beginPath(); for (let x = 0; x <= size; x += 16) pen.lineTo(x, y + Math.sin((x / size) * Math.PI * 4 + y) * 9); pen.stroke(); } }, 10)), group = new THREE.Group();
    // The sea comes and goes behind the keyboard.
    const water = sheet(512, (pen, size) => { const deep = pen.createLinearGradient(0, 0, 0, size); deep.addColorStop(0, "#1f8fb5"); deep.addColorStop(0.72, "#4fc3cf"); deep.addColorStop(0.95, "#a6ece4"); deep.addColorStop(1, "#ffffff"); pen.fillStyle = deep; pen.fillRect(0, 0, size, size); pen.strokeStyle = "rgba(255,255,255,.35)"; for (let i = 0; i < 26; i += 1) { const y = roll() * size * 0.92, x = roll() * size; pen.lineWidth = 1 + roll() * 3; pen.beginPath(); pen.moveTo(x, y); pen.quadraticCurveTo(x + 40, y - 8, x + 80 + roll() * 60, y); pen.stroke(); } }, 162);
    water.repeat.set(5.6, 1);
    water.wrapT = THREE.ClampToEdgeWrapping;
    const FAR = 90, wavy = new THREE.PlaneGeometry(130, FAR, 150, 1), at = wavy.attributes.position, shore = -here.deep;
    // Only the first bit gets lighter towards the sand, the rest is deep.
    for (let i = 0; i <= 150; i += 1) wavy.attributes.uv.setY(i, FAR / 22);
    const sea = new THREE.Mesh(wavy, new THREE.MeshPhysicalMaterial({ map: water, roughness: 0.18, clearcoat: 0.7, clearcoatRoughness: 0.1 }));
    sea.rotation.x = -QUARTER;
    sea.position.set(0, LOW + 0.03, shore - 4.1 - FAR / 2);
    sea.receiveShadow = true;
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(130, 1.1), new THREE.MeshStandardMaterial({ color: "#c9ab74", transparent: true, opacity: 0.4, depthWrite: false }));
    foam.rotation.x = -QUARTER;
    foam.position.y = LOW + 0.012;
    group.add(foam, sea);
    const tower = (x, z, high) => [[drum, "#e6c587", put(x, high / 2, z, 0.42, high, 0.42)], [drum, "#efd19a", put(x, high, z, 0.5, 0.16, 0.5)], ...Array.from({ length: 6 }, (_, i) => [box, "#efd19a", put(x + Math.cos(i * 1.05) * 0.42, high + 0.17, z + Math.sin(i * 1.05) * 0.42, 0.18, 0.2, 0.18, 0, -i * 1.05)])];
    const slice = (i, colour) => [new THREE.SphereGeometry(1, 8, 18, (i / 6) * Math.PI * 2, Math.PI / 3), colour, put(0, 0.85, 0, 0.86)];
    group.add(
      thing([[box, "#e0bd7c", put(0, 0.35, 0, 1.9, 0.7, 1.3)], ...tower(-0.95, 0.5, 1.15), ...tower(0.95, 0.5, 1.15), ...tower(0, -0.5, 1.7), [box, "#8a6a3a", put(0, 0.24, 0.66, 0.42, 0.5, 0.03)], [drum, "#7a5a34", put(0, 2.2, -0.5, 0.025, 0.9, 0.025)], [cone, "#ff4a30", put(0.24, 2.5, -0.5, 0.16, 0.44, 0.02, 0, 0, -QUARTER)]], 6.4, -4.9, { turn: -0.25 }),
      thing(["#ff4a30", "#ffffff", "#2f6bff", "#ffffff", "#ffc93c", "#ffffff"].map((colour, i) => slice(i, colour)), 1.9, -4.8, { material: SMOOTH }),
      thing([[new THREE.CylinderGeometry(0.62, 0.45, 0.95, 28), "#2f6bff", put(0, 0.48, 0)], [drum, "#1f4fc0", put(0, 0.94, 0, 0.66, 0.08, 0.66)], [drum, "#e6c587", put(0, 0.955, 0, 0.58, 0.08, 0.58)], [box, "#ff4a30", put(0.2, 1.45, 0, 0.09, 1.1, 0.09, 0, 0, -0.25)], [hoop, "#ff4a30", put(0.35, 2.05, 0, 0.15, 0.15, 0.3)]], -1.2, -5.1, { material: SMOOTH }),
      thing([[starShape, "#ff8a5c", put(0, 0.1, 0, 0.6, 0.6, 0.4, -QUARTER)]], 10.1, 1.2, { turn: 0.5 }), thing([[starShape, "#ffb08a", put(0, 0.08, 0, 0.42, 0.42, 0.35, -QUARTER)]], -10.6, 3.6, { turn: 1.1 }),
      many(joined([[ball, "#ffffff", put(0, 0.08, 0, 0.2, 0.09, 0.17)], ...[-0.1, 0, 0.1].map((x) => [ball, "#ffd9cf", put(x, 0.1, 0.02, 0.025, 0.085, 0.15)])]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), 34, () => { const [x, z] = around(roll, [-13, 13], [-5.6, 6], 0.5); return { at: [x, LOW, z], turn: [0, roll() * 6, 0], size: 0.7 + roll() * 0.9, colour: ["#ffffff", "#ffd0c0", "#ffe9c9", "#e4c9ff"][Math.floor(roll() * 4)] }; }),
    );
    // Where the cable goes into the sand.
    const [holeX, holeZ] = here.pocket ? [-3.06, -here.deep - 3.2] : [-8.5, -5.8];
    group.add(thing([[ball, "#e6c587", put(0, 0.02, 0, 0.75, 0.24, 0.6)], [ball, "#dfba7a", put(0.4, 0, 0.35, 0.4, 0.14, 0.36)], [ball, "#edd09a", put(-0.5, 0, 0.1, 0.45, 0.16, 0.4)]], holeX, holeZ, { loose: true, size: scaled() }));
    const crab = new THREE.Group(), legs = [];
    crab.scale.setScalar(scaled());
    crab.add(thing([[ball, "#ff5a3c", put(0, 0.36, 0, 0.42, 0.26, 0.32)], ...both((s) => [[drum, "#ff5a3c", put(s * 0.14, 0.66, 0.12, 0.025, 0.24, 0.025)], [pebble, "#ffffff", put(s * 0.14, 0.82, 0.12, 0.085)], [pebble, "#141416", put(s * 0.14, 0.84, 0.19, 0.045)], [ball, "#ff7a5c", put(s * 0.52, 0.5, 0.24, 0.17, 0.13, 0.12, 0, 0, s * 0.5)]])], 0, 0, { up: -LOW, loose: true }));
    for (const s of [-1, 1]) for (const z of [-0.16, 0.02, 0.2]) { const leg = new THREE.Mesh(joined([[drum, "#e2452c", put(s * 0.2, 0, 0, 0.035, 0.42, 0.035, 0, 0, s * 0.95)]]), THING); leg.position.set(s * 0.28, 0.22, z); crab.add(leg); legs.push(leg); }
    group.add(crab);
    const path = here.pocket ? [0, 1.8, here.deep + 1.5] : [-6.2, 2.6, 4.5];
    return { ground: sand, group, buried: true, light: (name, look) => { sand.color.set(look.tint); sea.material.color.set(look.tint); }, update(delta, t) {
      const tide = Math.sin(t * 0.55), edge = shore - 4.1 + tide * 0.9;
      for (let i = 151; i < 302; i += 1) at.setY(i, -FAR / 2 + Math.sin(i * 0.78 + t * 0.9) * 0.13 + Math.sin(i * 0.26 - t * 0.5) * 0.3);
      at.needsUpdate = true;
      sea.position.z = edge - FAR / 2;
      foam.position.z = shore - 3.6;
      water.offset.x = Math.sin(t * 0.12) * 0.05;
      const walk = Math.sin(t * 0.33), moving = Math.abs(Math.cos(t * 0.33)) > 0.25;
      crab.position.set(path[0] + walk * path[1], LOW, path[2]);
      crab.rotation.y = Math.sin(t * 0.33 + 1) * 0.2;
      legs.forEach((leg, i) => { leg.rotation.z = moving ? Math.sin(t * 16 + i * 1.3) * 0.35 : 0; });
    } };
  },

  snow() {
    const roll = dice(53), white = ground(sheet(512, (pen, size) => { pen.fillStyle = "#eef4fb"; pen.fillRect(0, 0, size, size); speckle(pen, size, roll, ["#dfe9f5", "#ffffff", "#d3e0f0"], 420, [6, 30]); speckle(pen, size, roll, ["#ffffff"], 300, [0.8, 1.8]); }, 14), { roughness: 0.85 }), group = new THREE.Group();
    const tree = joined([[drum, "#6b4a32", put(0, 0.3, 0, 0.17, 0.6, 0.17)], ...[[1.15, 0.95, 1.2], [0.92, 1.75, 1.1], [0.64, 2.45, 1]].flatMap(([wide, y, high]) => [[cone, "#2f6b4c", put(0, y, 0, wide, high, wide)], [cone, "#f6faff", put(0, y + high * 0.22, 0, wide * 0.62, high * 0.6, wide * 0.62)]])]);
    const wood = many(tree, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 26, (i) => { const x = (i < 13 ? -1 : 1) * (i % 13 < 6 ? 9.8 + roll() * 5 : roll() * 14), z = i % 13 < 6 ? -8 + roll() * 11 : -9.4 - roll() * 4, [px, pz] = near(x, z); return { at: [px, LOW, pz], turn: [0, roll() * 6, 0], size: (0.75 + roll() * 0.6) * scaled() }; });
    wood.castShadow = true;
    const gift = (colour, ribbon, w, h, d) => [[box, colour, put(0, h / 2, 0, w, h, d)], [box, ribbon, put(0, h / 2, 0, w * 1.02, h * 1.02, d * 0.16)], [box, ribbon, put(0, h / 2, 0, w * 0.16, h * 1.02, d * 1.02)], ...both((s) => [[ball, ribbon, put(s * 0.17, h + 0.1, 0, 0.18, 0.1, 0.08, 0, 0, s * 0.5)]])];
    group.add(wood, many(ball, new THREE.MeshStandardMaterial({ color: "#f3f8ff", roughness: 0.9 }), 16, () => { const [x, z] = around(roll, [-15, 15], [-11, 6], 1.4); return { at: [x, LOW - 0.1, z], size: [1.1 + roll() * 1.8, 0.24 + roll() * 0.4, 0.9 + roll()] }; }),
      thing([[ball, "#ffffff", put(0, 0.75, 0, 0.92, 0.86, 0.92)], [ball, "#ffffff", put(0, 1.95, 0, 0.64)], [ball, "#ffffff", put(0, 2.82, 0, 0.46)], [cone, "#ff8a2a", put(0, 2.8, 0.6, 0.08, 0.5, 0.08, QUARTER)], ...both((s) => [[pebble, "#1a1a1a", put(s * 0.16, 2.95, 0.41, 0.06)], [drum, "#6b4a32", put(s * 0.92, 2.15, 0.1, 0.035, 1, 0.035, 0, 0, s * -1)]]), ...[1.75, 2, 2.25].map((y) => [pebble, "#1a1a1a", put(0, y, 0.6, 0.06)]), [hoop, "#e2453c", put(0, 2.42, 0, 0.42, 0.42, 0.5, QUARTER)], [box, "#e2453c", put(0.22, 2.1, 0.55, 0.17, 0.56, 0.08, -0.1)], [drum, "#26262b", put(0, 3.2, 0, 0.5, 0.06, 0.5)], [drum, "#26262b", put(0, 3.45, 0, 0.33, 0.5, 0.33)]], 6.7, -5.6, { turn: -0.35, size: 0.82 }),
      thing(gift("#e2453c", "#ffe9b0", 1.1, 0.8, 1.1), 1.1, -4.9, { turn: 0.3 }), thing(gift("#3f8f6b", "#ffffff", 0.8, 1.05, 0.8), 2.35, -5.3, { turn: -0.2 }), thing(gift("#6f8fd8", "#ffc93c", 1.3, 0.5, 0.9), -0.6, -5.2, { turn: -0.4 }));
    return { ground: white, group, light: tinted(white), weather: "snow" };
  },

  space() {
    const roll = dice(71), group = new THREE.Group(), sky = sheet(1024, (pen, size) => { pen.fillStyle = "#07070f"; pen.fillRect(0, 0, size, size); for (const [x, y, r, colour] of [[0.2, 0.25, 0.5, "88,52,160"], [0.8, 0.3, 0.45, "32,76,160"], [0.55, 0.85, 0.55, "150,46,110"], [0.05, 0.8, 0.35, "30,110,130"]]) { const fade = pen.createRadialGradient(x * size, y * size, 0, x * size, y * size, r * size); fade.addColorStop(0, `rgba(${colour},.5)`); fade.addColorStop(0.5, `rgba(${colour},.16)`); fade.addColorStop(1, `rgba(${colour},0)`); pen.fillStyle = fade; pen.fillRect(0, 0, size, size); } }, 162);
    sky.repeat.setScalar(1);
    const stars = many(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.4, 2.6) }), 620, () => ({ at: [(roll() - 0.5) * 130, -22 - roll() * 40, (roll() - 0.5) * 120 - 16], size: 0.05 + roll() ** 3 * 0.2, colour: ["#ffffff", "#ffe6b8", "#bcd4ff"][Math.floor(roll() * 3)] }));
    const bands = sheet(256, (pen, size) => { for (let y = 0; y < size; y += 1) { const k = Math.sin(y * 0.09) * 0.5 + Math.sin(y * 0.23 + 1) * 0.3 + Math.sin(y * 0.51) * 0.2; pen.fillStyle = `hsl(${26 + k * 16} 74% ${62 + k * 13}%)`; pen.fillRect(0, y, size, 1); } }, 162);
    bands.repeat.setScalar(1);
    const planet = new THREE.Mesh(new THREE.SphereGeometry(7, 64, 40), new THREE.MeshStandardMaterial({ map: bands, roughness: 0.9 })), rings = new THREE.Mesh(new THREE.RingGeometry(9, 13.5, 90), new THREE.MeshStandardMaterial({ color: "#ffd9a8", side: THREE.DoubleSide, transparent: true, opacity: 0.5 })), moon = new THREE.Mesh(new THREE.SphereGeometry(1.7, 32, 22), new THREE.MeshStandardMaterial({ color: "#b8c4dc", roughness: 1 }));
    planet.position.set(...(here.pocket ? [7, -20, -20] : [15.5, -17, -17]));
    rings.position.copy(planet.position);
    rings.rotation.set(-1.15, 0.35, 0);
    planet.rotation.set(0.4, 0, 0.3);
    moon.position.set(...(here.pocket ? [-6, -12, -14] : [-14, -11, -13]));
    const rock = new THREE.IcosahedronGeometry(1, 2), at = rock.attributes.position;
    for (let i = 0; i < at.count; i += 1) { const v = new V().fromBufferAttribute(at, i), k = 1 + Math.sin(v.x * 3.1 + 1) * 0.12 + Math.sin(v.y * 4.3) * 0.1 + Math.sin(v.z * 5.7 + 2) * 0.08; at.setXYZ(i, v.x * k, v.y * k, v.z * k); }
    rock.computeVertexNormals();
    const stones = Array.from({ length: 15 }, () => { const [x, z] = around(roll, [-15, 15], [-11, 6], 1.3), mesh = new THREE.Mesh(rock, new THREE.MeshStandardMaterial({ color: ["#8d8797", "#a3937f", "#6f7488"][Math.floor(roll() * 3)], roughness: 0.95 })); mesh.position.set(x, -2.5 + roll() * 2.2, z); mesh.scale.set(0.25 + roll() * 0.55, 0.22 + roll() * 0.4, 0.25 + roll() * 0.5); mesh.castShadow = mesh.receiveShadow = true; mesh.userData = { y: mesh.position.y, a: roll() * 6, spin: (roll() - 0.5) * 0.8 }; group.add(mesh); return mesh; });
    group.add(stars, planet, rings, moon);
    return { empty: true, float: 1, group, sky: () => sky, light() {}, update(delta, t) { planet.rotation.y += delta * 0.04; for (const one of stones) { one.rotation.x += delta * one.userData.spin; one.rotation.y += delta * 0.2; one.position.y = one.userData.y + Math.sin(t * 0.6 + one.userData.a) * 0.25; } } };
  },

  neon() {
    const roll = dice(97), lines = sheet(256, (pen, size) => { pen.fillStyle = "#000"; pen.fillRect(0, 0, size, size); pen.fillStyle = "#ff3fd0"; pen.fillRect(0, 0, size, 7); pen.fillStyle = "#39d6ff"; pen.fillRect(0, 0, 7, size); }, 2.6), floor = new THREE.MeshStandardMaterial({ color: "#14101f", roughness: 0.32, metalness: 0.3, emissive: "#ffffff", emissiveMap: lines, emissiveIntensity: 0.85 }), group = new THREE.Group();
    const windows = sheet(128, (pen, size) => { pen.fillStyle = "#0c0a16"; pen.fillRect(0, 0, size, size); for (let y = 8; y < size; y += 20) for (let x = 8; x < size; x += 20) { pen.fillStyle = roll() < 0.62 ? "#ffffff" : "#2a2440"; pen.fillRect(x, y, 11, 11); } }, 162);
    windows.repeat.setScalar(1);
    const spots = Array.from({ length: 44 }, (_, i) => (i < 26 ? [-15.5 + (i % 13) * 2.55 + roll() * 0.5, -8 - Math.floor(i / 13) * 2.6 - roll()] : [(i % 2 ? 1 : -1) * (10.8 + roll() * 4), -6 + Math.floor((i - 26) / 2) * 1.45])).map(([x, z]) => near(x, z)).map(([x, z]) => ({ x, z, high: (1 + roll() ** 1.6 * 3.4) * scaled(), wide: (1.1 + roll() * 0.7) * (here.pocket ? 0.62 : 1), late: roll() }));
    const city = many(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ map: windows }), spots.length, (i) => ({ at: [spots[i].x, LOW, spots[i].z], size: [spots[i].wide, spots[i].high, spots[i].wide], colour: ["#ff5fd2", "#5fd8ff", "#b58bff", "#ffd45f"][i % 4] })), place = new THREE.Matrix4(), none = new THREE.Quaternion(), at = new V(), size = new V();
    group.add(city);
    return { ground: floor, group, light: (name) => { floor.emissiveIntensity = { day: 0.55, evening: 0.7, night: 0.9, party: 1.1 }[name]; }, update(delta, t, beat) {
      lines.offset.y = (t * 0.22) % 1;
      const hit = beat === null ? 0.5 + 0.5 * Math.sin(t * 3) : (1 - (beat % 1)) ** 2;
      spots.forEach(({ x, z, high, wide, late }, i) => city.setMatrixAt(i, place.compose(at.set(x, LOW, z), none, size.set(wide, high * (0.8 + hit * 0.5 * (i % 3 ? late : 1)), wide))));
      city.instanceMatrix.needsUpdate = true;
    } };
  },
};
export const PLACE_NAMES = ["paper", ...Object.keys(PLACES)];

// ---- what falls, floats and glows
const leafShape = (() => { const s = new THREE.Shape(); s.moveTo(0, -1); s.quadraticCurveTo(0.75, -0.1, 0, 1); s.quadraticCurveTo(-0.75, -0.1, 0, -1); return new THREE.ShapeGeometry(s, 5); })();
const matt = (more) => new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, ...more });
const WEATHER = {
  snow: { count: 260, shape: () => new THREE.SphereGeometry(1, 7, 5), paint: () => matt({ emissive: "#ffffff", emissiveIntensity: 0.25 }), size: [0.03, 0.075], fall: 1.5, sway: 0.8, colours: ["#ffffff"] },
  rain: { count: 240, shape: () => new THREE.CylinderGeometry(0.18, 0.18, 14, 4), paint: () => new THREE.MeshBasicMaterial({ color: "#bcd6ee", transparent: true, opacity: 0.5, depthWrite: false }), size: [0.035, 0.05], fall: 17, sway: 0, straight: true, colours: ["#ffffff"] },
  petals: { count: 110, shape: () => leafShape, paint: matt, size: [0.1, 0.17], fall: 0.9, sway: 1.5, spin: 2.4, colours: ["#ffc2d9", "#ffd9e6", "#ff9ec0"] },
  leaves: { count: 80, shape: () => leafShape, paint: matt, size: [0.16, 0.28], fall: 1.15, sway: 1.9, spin: 2.8, colours: ["#d9702b", "#e8a23a", "#b5432a", "#c98a2e"] },
  fireflies: { count: 60, shape: () => new THREE.SphereGeometry(1, 8, 6), paint: () => new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 4.2, 1.4) }), size: [0.028, 0.05], fall: 0, sway: 1.6, blink: true, colours: ["#ffffff"] },
  bubbles: { count: 60, shape: () => new THREE.SphereGeometry(1, 20, 14), paint: () => new THREE.MeshPhysicalMaterial({ roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.34, depthWrite: false, envMapIntensity: 2.4 }), size: [0.1, 0.32], fall: -0.75, sway: 0.7, colours: ["#ffd9f0", "#d9f0ff", "#e9ffd9"] },
};

export class Places {
  constructor(scene, board) {
    Object.assign(this, { scene, board, built: new Map(), name: "paper", key: "paper-full", now: null, skies: new Map(), sky: null, skyName: "none", clock: 0, turn: 0 });
  }
  // Resolves when it can be seen. Safari needs a moment for new materials, so that happens out of sight.
  async setPlace(name) {
    const { half, deep, size } = this.board, key = `${name}-${size}`;
    if (key === this.key) return;
    Object.assign(this, { name, key });
    const turn = (this.turn += 1);
    if (name !== "paper" && name !== "picture" && !this.built.has(key)) {
      here = { half, deep, pocket: size === "pocket" };
      const place = PLACES[name]();
      this.built.set(key, place);
      if (this.scene.lamp) place.light?.(this.scene.light, this.scene.lamp);
      place.update?.(0, this.clock, null);
      const { renderer, camera, scene } = this.scene, group = new THREE.Group();
      group.add(place.group);
      if (place.ground) { const sample = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), place.ground); sample.receiveShadow = true; group.add(sample); }
      await Promise.race([renderer.compileAsync(group, camera, scene).catch(() => {}), new Promise((done) => setTimeout(done, 4000))]);
      group.clear();
    }
    if (turn !== this.turn) return;
    if (this.now) this.scene.scene.remove(this.now.group);
    this.now = this.built.get(key) ?? null;
    if (this.now) this.scene.scene.add(this.now.group);
    this.scene.settling = performance.now() + 2500;
    if (name !== "picture") this.scene.setPlace(this.now);
    this.board.float = this.now?.float ?? 0;
    this.board.cable.visible = !this.now?.empty;
    this.board.layWire(Boolean(this.now?.buried));
  }
  setWeather(name) {
    if (name === this.skyName) return;
    this.skyName = name;
    if (this.sky) this.sky.mesh.visible = false;
    this.sky = null;
    const rule = WEATHER[name];
    if (!rule) return;
    if (!this.skies.has(name)) {
      const mesh = new THREE.InstancedMesh(rule.shape(), rule.paint(), rule.count), colour = new THREE.Color(), bits = Array.from({ length: rule.count }, (_, i) => { mesh.setColorAt(i, colour.set(rule.colours[i % rule.colours.length])); return { x: (Math.random() - 0.5) * 30, y: Math.random() * 10 - 1, z: Math.random() * 19 - 12, size: lerp(...rule.size, Math.random()), a: Math.random() * 6.3, quick: 0.7 + Math.random() * 0.6 }; });
      mesh.frustumCulled = false;
      this.scene.scene.add(mesh);
      this.skies.set(name, { mesh, bits, rule });
    }
    this.sky = this.skies.get(name);
    this.sky.mesh.visible = true;
  }

  // Whether anything here moves by itself.
  get moves() { return Boolean(this.now?.update || this.sky); }

  update(delta, beat) {
    this.clock += delta;
    this.now?.update?.(delta, this.clock, beat);
    if (!this.sky) return;
    const { mesh, bits, rule } = this.sky, t = this.clock, place = (this.place ??= new THREE.Matrix4()), turn = (this.spin ??= new THREE.Quaternion()), angle = (this.angle ??= new THREE.Euler()), at = (this.at ??= new V()), size = (this.size ??= new V());
    bits.forEach((bit, i) => {
      bit.y -= rule.fall * bit.quick * delta;
      if (bit.y < LOW) { bit.y = 9; bit.x = (Math.random() - 0.5) * 30; }
      if (bit.y > 9.2) { bit.y = LOW; bit.x = (Math.random() - 0.5) * 30; }
      const x = bit.x + Math.sin(t * 0.7 * bit.quick + bit.a) * rule.sway, y = rule.fall ? bit.y : 0.6 + Math.sin(t * 0.5 + bit.a * 3) * 1.5, z = bit.z + Math.cos(t * 0.5 * bit.quick + bit.a) * rule.sway * 0.6;
      if (rule.spin) angle.set(t * rule.spin * bit.quick + bit.a, bit.a * 2, t * rule.spin * 0.6 + bit.a); else angle.set(0, 0, rule.straight ? 0.06 : 0);
      const k = rule.blink ? Math.max(0, Math.sin(t * 1.4 * bit.quick + bit.a * 5)) : 1;
      if (rule.straight) size.set(bit.size * 0.5, bit.size, bit.size * 0.5); else size.setScalar(bit.size * k);
      mesh.setMatrixAt(i, place.compose(at.set(x, y, z), turn.setFromEuler(angle), size));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
}
