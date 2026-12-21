// Hats, glasses and other things to put on a person, built to fit their own head.
import * as THREE from "./lib/three.js";

const solid = (color, options = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, ...options });
const metal = (color) => solid(color, { metalness: 1, roughness: 0.25 });
const part = (geometry, material, x = 0, y = 0, z = 0, turn = [0, 0, 0]) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(...turn);
  mesh.castShadow = true;
  return mesh;
};
const GOLD = new THREE.MeshPhysicalMaterial({ color: "#e0b23a", metalness: 1, roughness: 0.25 });
const ellipsoid = (geometry, x, y, z) => geometry.scale(x, y, z);
const outline = (draw, depth, bevel = 0.0012) => {
  const shape = new THREE.Shape();
  draw(shape);
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 20 }).translate(0, 0, -depth / 2);
};
const tube = (points, radius, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), 48, radius, 10, closed);

// f: where things are on this face, measured from the head joint.
const GLASSES = {
  round: (f, c) => frames(f, c, (s, r) => s.absarc(0, 0, r, 0, Math.PI * 2), false),
  square: (f, c) => frames(f, c, (s, r) => s.moveTo(-r, -r * 0.75).lineTo(r, -r * 0.75).lineTo(r * 1.08, r * 0.75).lineTo(-r * 1.08, r * 0.75).closePath(), false),
  shades: (f, c) => frames(f, c, (s, r) => s.moveTo(-r * 1.1, r * 0.7).lineTo(r * 1.15, r * 0.8).quadraticCurveTo(r * 1.1, -r * 0.8, 0, -r * 0.85).quadraticCurveTo(-r * 1.05, -r * 0.8, -r * 1.1, r * 0.7), true),
  aviators: (f) => frames(f, "#c9a24a", (s, r) => s.moveTo(-r * 1.05, r * 0.6).lineTo(r * 1.1, r * 0.7).bezierCurveTo(r * 1.4, -r * 0.6, r * 0.4, -r * 1.3, -r * 0.3, -r * 1.05).bezierCurveTo(-r * 0.9, -r * 0.8, -r * 1.15, 0, -r * 1.05, r * 0.6), true),
  hearts: (f, c) => frames(f, c, (s, r) => s.moveTo(0, -r * 1.05).bezierCurveTo(-r * 2, r * 0.1, -r, r * 1.5, 0, r * 0.6).bezierCurveTo(r, r * 1.5, r * 2, r * 0.1, 0, -r * 1.05), true, c),
  visor: (f, c) => {
    const group = new THREE.Group();
    const band = new THREE.CylinderGeometry(1, 1, 0.034, 48, 1, true, -1.25, 2.5).scale(f.wide * 1.04, 1, f.front - f.middle + 0.012);
    group.add(part(band, solid(c, { emissive: c, emissiveIntensity: 1.6, roughness: 0.1, side: THREE.DoubleSide }), 0, f.eyes, f.middle));
    return group;
  },
  eyepatch: (f, c) => {
    const group = new THREE.Group();
    group.add(part(ellipsoid(new THREE.SphereGeometry(1, 24, 12), 0.021, 0.018, 0.006), solid(c, { roughness: 0.9 }), f.apart, f.eyes, f.eyeFront + 0.008));
    const y = f.eyes + 0.012;
    group.add(part(tube([[f.apart, y, f.eyeFront + 0.01], [f.wide, y + 0.02, f.middle + 0.02], [0, y + 0.045, f.back - 0.004], [-f.wide, y + 0.045, f.middle], [-f.apart, y + 0.03, f.front - 0.004], [0, y + 0.018, f.front + 0.003]], 0.0016, true), solid(c)));
    return group;
  },
};

const frames = (f, tint, draw, dark, glassTint = "#0b0d10") => {
  const group = new THREE.Group();
  const r = f.apart * 0.74, z = f.eyeFront + 0.014, rim = tint === "#c9a24a" ? metal(tint) : solid(tint, { roughness: 0.25, clearcoat: 0.8 });
  for (const side of [-1, 1]) {
    const line = new THREE.Shape();
    draw(line, r);
    const points = line.getSpacedPoints(48).map((p) => [p.x * side, p.y, 0]);
    points.pop();
    const ring = part(tube(points, 0.0018, true), rim, side * f.apart, f.eyes, z, [0, side * 0.1, 0]);
    const glass = part(outline((s) => draw(s, r * 0.98), 0.0008, 0), solid(glassTint, { transparent: true, opacity: dark ? 0.82 : 0.1, roughness: 0.03, clearcoat: 1 }), side * f.apart, f.eyes, z, [0, side * 0.1, 0]);
    if (side < 0) glass.scale.x = -1;
    glass.material.side = THREE.DoubleSide;
    group.add(ring, glass);
    const hinge = f.apart + r * 1.02;
    group.add(part(tube([[side * hinge, f.eyes + r * 0.3, z], [side * (f.wide + 0.004), f.eyes + r * 0.35, z - 0.03], [side * (f.wide + 0.005), f.eyes + 0.004, f.ears], [side * f.wide, f.eyes - 0.022, f.ears - 0.014]], 0.0017), rim));
  }
  group.add(part(tube([[-f.apart + r, f.eyes + r * 0.25, z + 0.001], [0, f.eyes + r * 0.45, z + 0.006], [f.apart - r, f.eyes + r * 0.25, z + 0.001]], 0.0017), rim));
  return group;
};

const dome = (f, fit, height, from = 0) => ellipsoid(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2 - from), f.wide * fit, (f.top - f.brow) * height, f.deep * fit);
const peak = (f, long) => {
  const around = 28, out = 8, places = [], index = [];
  for (const under of [0, 1]) for (let j = 0; j <= out; j += 1) for (let i = 0; i <= around; i += 1) {
    const a = (i / around - 0.5) * 2.5, t = j / out, side = Math.sin(a);
    places.push(side * f.wide * (1.12 + t * 0.06), 0.004 - t * 0.012 - side * side * (0.004 + t * 0.016) - under * 0.003, Math.cos(a) * f.deep * 1.12 + t * long * Math.cos(a) ** 0.6);
  }
  for (const under of [0, 1]) for (let j = 0; j < out; j += 1) for (let i = 0; i < around; i += 1) {
    const a = (under * (out + 1) + j) * (around + 1) + i, b = a + around + 1;
    index.push(...(under ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1]));
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
};
const HATS = {
  cap: (f, c, backwards) => {
    const group = new THREE.Group(), cloth = solid(c, { roughness: 0.95, side: THREE.DoubleSide });
    group.add(part(dome(f, 1.14, 1.16), cloth));
    group.add(part(peak(f, 0.075), cloth), part(new THREE.TorusGeometry(1, 0.035, 10, 60).rotateX(Math.PI / 2).scale(f.wide * 1.13, 0.1, f.deep * 1.13), cloth), part(new THREE.SphereGeometry(0.008, 16, 8), cloth, 0, (f.top - f.brow) * 1.16, 0));
    if (backwards) group.rotation.y = Math.PI;
    group.position.set(0, f.brow + 0.008, f.middle);
    return group;
  },
  beanie: (f, c) => {
    const group = new THREE.Group(), wool = solid(c, { roughness: 1, sheen: 1, sheenColor: new THREE.Color(c), side: THREE.DoubleSide });
    const ribs = dome(f, 1.13, 1.24);
    const p = ribs.attributes.position;
    for (let i = 0; i < p.count; i += 1) { const a = Math.atan2(p.getZ(i), p.getX(i)), bump = 1 + 0.012 * Math.sin(a * 40); p.setX(i, p.getX(i) * bump); p.setZ(i, p.getZ(i) * bump); }
    ribs.computeVertexNormals();
    group.add(part(ribs, wool), part(new THREE.TorusGeometry(1, 0.17, 14, 60).rotateX(Math.PI / 2).scale(f.wide * 1.1, 0.085, f.deep * 1.1), wool, 0, 0.008, 0), part(new THREE.IcosahedronGeometry(0.03, 3), wool, 0, (f.top - f.brow) * 1.28, 0));
    group.position.set(0, f.brow + 0.004, f.middle);
    return group;
  },
  "top hat": (f, c) => brimmed(f, c, [[0, 0.17], [0.98, 0.17], [1.02, 0.165], [0.97, 0.09], [1.05, 0.004], [1.6, 0.008], [1.64, 0.014], [1.6, 0]], 0.4),
  bucket: (f, c) => brimmed(f, c, [[0, 0.1], [0.8, 0.1], [0.86, 0.095], [1.06, 0.02], [1.5, -0.035], [1.5, -0.038], [1.05, 0.012]], 0.95),
  fedora: (f, c) => brimmed(f, c, [[0, 0.105], [0.5, 0.11], [0.86, 0.1], [0.94, 0.08], [1.06, 0.004], [1.5, 0.012], [1.68, 0.03], [1.7, 0.028], [1.5, 0.006]], 0.85),
  "party hat": (f, c) => {
    const group = new THREE.Group();
    group.add(part(new THREE.ConeGeometry(f.wide * 0.72, 0.17, 40, 1, true), solid(c, { side: THREE.DoubleSide }), 0, 0.085, 0), part(new THREE.IcosahedronGeometry(0.022, 2), solid("#f4f4ef", { roughness: 1 }), 0, 0.175, 0));
    group.position.set(0, f.top - 0.03, f.middle);
    return group;
  },
  crown: (f) => {
    const group = new THREE.Group(), gold = metal("#e6b52e"), n = 8;
    const band = new THREE.CylinderGeometry(1.12, 1.06, 0.06, 80, 6, true), p = band.attributes.position;
    for (let i = 0; i < p.count; i += 1) if (p.getY(i) > 0) p.setY(i, p.getY(i) * (0.6 + 2.2 * Math.abs(((Math.atan2(p.getZ(i), p.getX(i)) / Math.PI / 2 + 1) * n) % 1 - 0.5)));
    band.computeVertexNormals();
    gold.side = THREE.DoubleSide;
    group.add(part(band.scale(f.wide, 1, f.deep), gold));
    for (let i = 0; i < n; i += 1) { const a = (i / n) * Math.PI * 2; group.add(part(new THREE.OctahedronGeometry(0.007), solid(i % 2 ? "#d02040" : "#2060d0", { roughness: 0.05, clearcoat: 1 }), Math.cos(a) * f.wide * 1.11, -0.01, Math.sin(a) * f.deep * 1.11)); }
    group.position.set(0, f.top - 0.02, f.middle);
    return group;
  },
  headphones: (f, c) => {
    const group = new THREE.Group(), shell = solid(c, { roughness: 0.3, clearcoat: 0.6 }), pad = solid("#17171a", { roughness: 0.9 });
    const arc = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [Math.cos(a) * (f.wide + 0.012), Math.sin(a) * (f.top - f.eyes + 0.02) + f.eyes - 0.01, f.ears + 0.012]; });
    group.add(part(tube(arc, 0.006), shell));
    for (const side of [-1, 1]) group.add(part(new THREE.CylinderGeometry(0.036, 0.034, 0.022, 32).rotateZ(Math.PI / 2), shell, side * (f.wide + 0.018), f.eyes - 0.012, f.ears + 0.006), part(new THREE.TorusGeometry(0.027, 0.01, 12, 32).rotateY(Math.PI / 2), pad, side * (f.wide + 0.004), f.eyes - 0.012, f.ears + 0.006));
    return group;
  },
  halo: (f) => {
    const ring = part(new THREE.TorusGeometry(0.1, 0.008, 12, 60).rotateX(Math.PI / 2), solid("#fff3c0", { emissive: "#ffe28a", emissiveIntensity: 4 }), 0, f.top + 0.07, f.middle);
    return new THREE.Group().add(ring);
  },
  horns: (f, c) => {
    const group = new THREE.Group();
    for (const side of [-1, 1]) for (let i = 0; i < 12; i += 1) { const t = i / 12, r = 0.015 * (1 - t) + 0.002; group.add(part(new THREE.SphereGeometry(r, 14, 10), solid(c, { roughness: 0.35 }), side * (f.wide * 0.55 + 0.045 * Math.sin(t * 2)), f.top - 0.025 + t * 0.09, f.middle + 0.035 + 0.03 * t * t)); }
    return group;
  },
  "bunny ears": (f, c) => ears(f, c, 0.032, 0.11, 0.14),
  "cat ears": (f, c) => {
    const group = new THREE.Group();
    for (const side of [-1, 1]) group.add(part(new THREE.ConeGeometry(0.03, 0.055, 4).rotateY(Math.PI / 4).scale(1, 1, 0.45), solid(c, { roughness: 0.9 }), side * f.wide * 0.62, f.top + 0.002, f.middle + 0.01, [0, 0, -side * 0.28]), part(new THREE.ConeGeometry(0.018, 0.036, 4).rotateY(Math.PI / 4).scale(1, 1, 0.45), solid("#f0a0a8"), side * f.wide * 0.62, f.top, f.middle + 0.018, [0, 0, -side * 0.28]));
    group.add(part(tube(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [Math.cos(a) * (f.wide + 0.004), Math.sin(a) * (f.top - f.eyes + 0.005) + f.eyes, f.middle]; }), 0.003), solid("#17171a")));
    return group;
  },
  "space helmet": (f) => {
    const group = new THREE.Group(), r = Math.max(f.wide, f.deep) * 1.75, y = (f.top + f.chin) / 2;
    group.add(part(new THREE.SphereGeometry(r, 48, 32), solid("#dfefff", { transparent: true, opacity: 0.16, roughness: 0.02, clearcoat: 1, depthWrite: false }), 0, y, f.middle), part(new THREE.TorusGeometry(r * 0.72, 0.016, 14, 60).rotateX(Math.PI / 2), solid("#e8e8ea", { roughness: 0.3 }), 0, y - r * 0.7, f.middle));
    return group;
  },
  propeller: (f, c) => {
    const group = HATS.cap(f, c), blades = new THREE.Group();
    blades.add(part(new THREE.BoxGeometry(0.15, 0.002, 0.022), solid("#e8c02a"), 0, 0, 0, [0.25, 0, 0]), part(new THREE.SphereGeometry(0.007), solid("#d02030")));
    blades.position.y = (f.top - f.brow) * 1.16 + 0.03;
    blades.userData.spin = 9;
    group.add(blades, part(new THREE.CylinderGeometry(0.002, 0.002, 0.03), metal("#999"), 0, (f.top - f.brow) * 1.16 + 0.014, 0));
    return group;
  },
};
const ears = (f, c, w, h, lean) => {
  const group = new THREE.Group();
  for (const side of [-1, 1]) group.add(part(ellipsoid(new THREE.SphereGeometry(1, 20, 16), w * 0.62, h * 0.62, 0.008), solid(c, { roughness: 1 }), side * f.wide * 0.45, f.top + h * 0.5, f.middle, [0, 0, -side * lean]), part(ellipsoid(new THREE.SphereGeometry(1, 20, 16), w * 0.36, h * 0.48, 0.008), solid("#f0a8b0"), side * f.wide * 0.45, f.top + h * 0.48, f.middle + 0.004, [0, 0, -side * lean]));
  return group;
};
const brimmed = (f, c, profile, rough) => {
  const group = new THREE.Group();
  const shape = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 64).scale(f.wide * 1.08, 1, f.deep * 1.08);
  group.add(part(shape, solid(c, { roughness: rough, side: THREE.DoubleSide })), part(new THREE.CylinderGeometry(1.07, 1.1, 0.02, 64, 1, true).scale(f.wide * 1.08, 1, f.deep * 1.08), solid("#151515", { side: THREE.DoubleSide }), 0, 0.016, 0));
  group.position.set(0, f.brow + 0.012, f.middle);
  return group;
};

const BACKS = {
  wings: (c) => wings(c, false), "dark wings": () => wings("#1c1c20", true),
  backpack: (c) => {
    const group = new THREE.Group(), cloth = solid(c, { roughness: 0.9 });
    const box = (w, h, d, x, y, z) => { const g = new THREE.SphereGeometry(1, 28, 20), p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const s = (v) => Math.sign(v) * Math.abs(v) ** 0.45; p.setXYZ(i, s(p.getX(i)) * w / 2, s(p.getY(i)) * h / 2, s(p.getZ(i)) * d / 2); } g.computeVertexNormals(); return part(g, cloth, x, y, z); };
    group.add(box(0.3, 0.42, 0.16, 0, -0.06, -0.2), box(0.22, 0.17, 0.07, 0, -0.14, -0.29), part(tube([[0, 0.14, -0.18], [0, 0.185, -0.2], [0, 0.14, -0.24]], 0.007), solid("#222")));
    for (const side of [-1, 1]) group.add(part(tube([[side * 0.09, 0.12, -0.13], [side * 0.11, 0.165, -0.02], [side * 0.115, 0.1, 0.1], [side * 0.12, -0.06, 0.12], [side * 0.13, -0.2, -0.12]], 0.011), solid("#222", { roughness: 0.95 })));
    return group;
  },
  jetpack: (c) => {
    const group = new THREE.Group(), shell = solid(c, { roughness: 0.25, metalness: 0.4, clearcoat: 1 });
    for (const side of [-1, 1]) {
      group.add(part(new THREE.CapsuleGeometry(0.062, 0.26, 10, 24), shell, side * 0.085, -0.05, -0.19), part(new THREE.CylinderGeometry(0.03, 0.052, 0.07, 24, 1, true), metal("#777"), side * 0.085, -0.28, -0.19));
      const flame = part(new THREE.ConeGeometry(0.034, 0.22, 18).rotateX(Math.PI), solid("#ffb040", { emissive: "#ff7a20", emissiveIntensity: 6, transparent: true, opacity: 0.8 }), side * 0.085, -0.42, -0.19);
      flame.userData.flame = true;
      flame.castShadow = false;
      flame.visible = false;
      group.add(flame);
    }
    return group;
  },
  balloon: (c) => {
    const group = new THREE.Group(), skin = solid(c, { roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.92 });
    group.add(part(new THREE.SphereGeometry(0.17, 32, 24).scale(1, 1.15, 1), skin, 0.05, 1.05, -0.2), part(tube([[0, -0.05, -0.14], [0.02, 0.3, -0.2], [0.05, 0.86, -0.2]], 0.0015), solid("#eee")));
    group.userData.sway = true;
    return group;
  },
};
const wings = (c, ragged) => {
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    for (let row = 0; row < 3; row += 1) for (let i = 0; i < 13; i += 1) {
      const t = i / 12, long = (0.5 - row * 0.13) * (0.55 + Math.sin(t * 2.6) * 0.55), a = 1.9 - t * 1.75 + (ragged ? Math.sin(i * 7) * 0.06 : 0);
      const feather = part(ellipsoid(new THREE.SphereGeometry(1, 10, 8), 0.032, long / 2, 0.005), solid(c, { roughness: 0.8, sheen: 0.6 }), 0.06 + t * 0.42 + Math.sin(a) * long * 0.42, 0.16 + Math.sin(t * 2.2) * 0.17 - Math.cos(a) * -long * 0.12 - (1 - t) * long * 0.3, -row * 0.008 - t * 0.05, [0, 0, -a + Math.PI / 2 + 1.57]);
      wing.add(feather);
    }
    wing.scale.x = side;
    wing.userData.flap = side;
    wing.position.set(side * 0.03, 0.02, -0.13);
    group.add(wing);
  }
  return group;
};

const NECKS = {
  chain: (c, f) => new THREE.Group().add(...f.collar(0.03, -0.1, 0.005, 64, 0.095).map((place, i) => part(new THREE.TorusGeometry(0.0058, 0.0019, 8, 14).rotateY(i % 2 ? Math.PI / 2 : 0).rotateX(i % 2 ? 0 : Math.PI / 2), GOLD, ...place, [0, (i / 60) * Math.PI * 2, 0]))),
  scarf: (c, f) => {
    const wool = solid(c, { roughness: 1, sheen: 1, sheenColor: new THREE.Color(c) });
    const group = new THREE.Group().add(part(tube(f.collar(0.045, 0.02, 0.018, 28, 0.075), 0.026, true), wool), part(tube(f.collar(0.025, -0.02, 0.02, 28, 0.085), 0.028, true), wool));
    const front = f.collar(0.02, -0.06, 0.028)[0][2];
    for (const [x, long] of [[0.03, 0.34], [0.062, 0.27]]) {
      const tail = new THREE.BoxGeometry(0.06, long, 0.012, 6, 18, 1), p = tail.attributes.position;
      for (let i = 0; i < p.count; i += 1) { const down = 0.5 - p.getY(i) / long; p.setZ(i, p.getZ(i) + 0.045 * Math.sin(down * 1.9) + 0.004 * Math.sin(p.getX(i) * 130)); }
      tail.computeVertexNormals();
      group.add(part(tail, wool, x, -0.03 - long / 2, front));
    }
    return group;
  },
  "bow tie": (c, f) => {
    const silk = solid(c, { roughness: 0.4 }), group = new THREE.Group(), z = f.collar(0, -0.035, 0.01)[0][2];
    for (const side of [-1, 1]) group.add(part(outline((s) => s.moveTo(0, 0.004).bezierCurveTo(0.012, 0.014, 0.03, 0.024, 0.044, 0.02).lineTo(0.044, -0.02).bezierCurveTo(0.03, -0.024, 0.012, -0.014, 0, -0.004), 0.008), silk, 0, -0.035, z, [-0.1, side > 0 ? 0 : Math.PI, 0]));
    return group.add(part(new THREE.SphereGeometry(0.0085), silk, 0, -0.035, z + 0.004));
  },
  medal: (c, f) => {
    const ring = f.collar(0.02, -0.2, 0.004);
    return new THREE.Group().add(part(tube(ring, 0.004, true), solid(c)), part(new THREE.CylinderGeometry(0.034, 0.034, 0.006, 40).rotateX(Math.PI / 2 - 0.15), GOLD, 0, ring[0][1] - 0.034, ring[0][2] + 0.006));
  },
  flowers: (c, f) => {
    const group = new THREE.Group();
    f.collar(0.02, -0.16, 0.01, 30).forEach((place, i) => {
      const flower = new THREE.Group(), petal = solid(["#e85a8a", "#f4c542", "#f4f4ef", "#d0405a"][i % 4], { roughness: 0.8, sheen: 0.5 });
      for (let k = 0; k < 5; k += 1) { const a = (k / 5) * Math.PI * 2; flower.add(part(ellipsoid(new THREE.SphereGeometry(1, 10, 8), 0.009, 0.012, 0.004), petal, Math.cos(a) * 0.011, Math.sin(a) * 0.011, 0, [0, 0, a - Math.PI / 2])); }
      flower.add(part(new THREE.SphereGeometry(0.005, 8, 6), solid("#f0c030"), 0, 0, 0.004));
      flower.position.set(...place);
      flower.rotation.set(-0.4, (i / 30) * Math.PI * 2, i);
      group.add(flower);
    });
    return group;
  },
};

export const dressUp = (look, f) => ({
  head: [look.glasses !== "none" && GLASSES[look.glasses]?.(f, look.glassesColour), look.hat !== "none" && (look.hat === "cap backwards" ? HATS.cap(f, look.hatColour, true) : HATS[look.hat]?.(f, look.hatColour))].filter(Boolean),
  chest: [look.back !== "none" && BACKS[look.back]?.(look.backColour)].filter(Boolean),
  neck: [look.neck !== "none" && NECKS[look.neck]?.(look.neckColour, f)].filter(Boolean),
});
