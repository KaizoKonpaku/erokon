// The island: its shape, the ground, grass, trees, rocks and the sea.
import * as THREE from "./lib/three.js";
import { loadBigPicture, loadPicture } from "./files.js";
import { loadThing } from "./models.js";

export const SIZE = 384;
export const CELLS = 256;
export const PLAZA = 22;
const { smoothstep, lerp } = THREE.MathUtils;

const hash = (x, y) => {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b);
};
const cloudy = (x, y, layers = 4) => {
  let sum = 0, size = 0.5;
  for (let i = 0; i < layers; i += 1) { sum += (noise(x, y) - 0.5) * size; x = x * 2.03 + 17; y = y * 2.03 + 31; size *= 0.5; }
  return sum;
};
const hill = (x, z, cx, cz, r, h) => h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * r * r));

const shape = (x, z) => {
  const r = Math.hypot(x, z), a = Math.atan2(z, x);
  const coast = 132 + cloudy(Math.cos(a) * 2.2 + 5, Math.sin(a) * 2.2 + 9) * 62;
  const inland = smoothstep(coast - r, -34, 34);
  let h = lerp(-13, 3.1, inland) + cloudy(x * 0.018 + 3, z * 0.018 + 8) * 3.4 * inland;
  const high = hill(x, z, -62, -58, 25, 27) + hill(x, z, -22, -88, 17, 13) + hill(x, z, 78, -42, 20, 8);
  h += high * (0.8 + cloudy(x * 0.045, z * 0.045, 5) * 1.5) * smoothstep(inland, 0.5, 1);
  h += hill(x, z, 60, 46, 13, -3.6);
  return lerp(3, h, smoothstep(r, PLAZA + 2, PLAZA + 18));
};

const STEP = SIZE / CELLS, N = CELLS + 1;
export const heights = new Float32Array(N * N);
for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1) heights[j * N + i] = shape(i * STEP - SIZE / 2, j * STEP - SIZE / 2);

export const groundAt = (x, z) => {
  const u = THREE.MathUtils.clamp((x + SIZE / 2) / STEP, 0, CELLS - 0.001), v = THREE.MathUtils.clamp((z + SIZE / 2) / STEP, 0, CELLS - 0.001);
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  return lerp(lerp(heights[j * N + i], heights[j * N + i + 1], a), lerp(heights[(j + 1) * N + i], heights[(j + 1) * N + i + 1], a), b);
};
export const slopeAt = (x, z) => Math.hypot(groundAt(x + 1, z) - groundAt(x - 1, z), groundAt(x, z + 1) - groundAt(x, z - 1)) / 2;
const greenAt = (x, z) => {
  const h = groundAt(x, z), patch = cloudy(x * 0.05 + 40, z * 0.05 + 11);
  return smoothstep(h + patch * 1.4, 1.75, 2.6) * (1 - smoothstep(slopeAt(x, z), 0.42, 0.62)) * smoothstep(Math.hypot(x, z), PLAZA + 0.4, PLAZA + 1.6);
};

const WAVES = [[0.8, 0.6, 0.21, 0.13, 1.35], [-0.5, 0.86, 0.34, 0.075, 1.75], [0.98, -0.2, 0.62, 0.038, 2.4], [-0.3, -0.95, 1.1, 0.02, 3.2]];
export const seaAt = (x, z, time) => {
  const calm = 1 - Math.exp(-Math.max(0, -groundAt(x, z)) * 0.45);
  return WAVES.reduce((sum, [dx, dz, k, height, speed]) => sum + Math.sin((dx * x + dz * z) * k + time * speed) * height, 0) * (0.25 + calm);
};

// Everything in a model that's made of the same stuff, as one piece.
const joined = (model) => {
  const stuffs = new Map(), p = new THREE.Vector3(), turn = new THREE.Matrix3();
  model.updateMatrixWorld(true);
  model.traverse((mesh) => { if (!mesh.isMesh) return; if (!stuffs.has(mesh.material)) stuffs.set(mesh.material, []); stuffs.get(mesh.material).push(mesh); });
  return [...stuffs].map(([material, meshes]) => {
    const names = ["position", "normal", "uv", "uv1", "color"].filter((name) => meshes.every(({ geometry }) => geometry.attributes[name])), lists = Object.fromEntries(names.map((name) => [name, []])), index = [];
    let from = 0;
    for (const { geometry: { attributes, index: order }, matrixWorld } of meshes) {
      turn.getNormalMatrix(matrixWorld);
      for (const name of names) {
        const list = attributes[name];
        for (let i = 0; i < list.count; i += 1) {
          if (name === "position") { p.fromBufferAttribute(list, i).applyMatrix4(matrixWorld); lists.position.push(p.x, p.y, p.z); } else if (name === "normal") { p.fromBufferAttribute(list, i).applyMatrix3(turn).normalize(); lists.normal.push(p.x, p.y, p.z); } else for (let k = 0; k < list.itemSize; k += 1) lists[name].push(list.getComponent(i, k));
        }
      }
      for (let i = 0; i < (order ?? attributes.position).count; i += 1) index.push(from + (order ? order.getX(i) : i));
      from += attributes.position.count;
    }
    const geometry = new THREE.BufferGeometry();
    for (const name of names) geometry.setAttribute(name, new THREE.Float32BufferAttribute(lists[name], lists[name].length / from));
    geometry.setIndex(index);
    return [material, geometry];
  });
};

// Everything the ground is painted with.
const PAINTS = ["sand", "grass", "rock", "paving"].flatMap((name) => [{ key: name, file: `${name}-colour.webp`, colour: true }, { key: `${name}Bumps`, file: `${name}-bumps.webp`, colour: false }]);

export const buildLand = async (stage) => {
  const { scene } = stage;
  // The ground starts out with small pictures, so nobody waits for the big ones.
  const pictures = Object.fromEntries(PAINTS.map(({ key }) => [key, { value: null }])), ripples = { value: null };
  const painted = Promise.all([
    ...PAINTS.map(async ({ key, file, colour }) => { pictures[key].value = await loadPicture(`ground/small/${file}`, { colour, repeat: 1 }); }),
    loadPicture("ground/ripples.webp", { colour: false, repeat: 1 }).then((texture) => { ripples.value = texture; }),
  ]);
  painted.catch(() => {});

  // Height and greenery, for the grass and the water.
  const facts = new Float32Array(N * N * 4);
  for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1) facts.set([heights[j * N + i], greenAt(i * STEP - SIZE / 2, j * STEP - SIZE / 2), 0, 1], (j * N + i) * 4);
  const half = Uint16Array.from(facts, (value) => THREE.DataUtils.toHalfFloat(value));
  const map = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const shared = { map: { value: map }, time: { value: 0 }, eye: { value: new THREE.Vector3() }, feet: { value: new THREE.Vector3() }, wind: { value: 1 }, pull: { value: new THREE.Vector4() } };
  const MAP = `uniform sampler2D map2; vec4 factsAt( vec2 p ) { return texture2D( map2, ( ( p / ${SIZE}.0 + 0.5 ) * ${CELLS}.0 + 0.5 ) / ${N}.0 ); }\n`;

  const geometry = new THREE.PlaneGeometry(SIZE, SIZE, CELLS, CELLS).rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i += 1) p.setY(i, heights[i]);
  geometry.computeVertexNormals();
  const ground = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  ground.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, pictures, { map2: shared.map });
    shader.vertexShader = `varying vec3 place; varying vec3 up;\n${shader.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nplace = position; up = normal;");
    shader.fragmentShader = `varying vec3 place; varying vec3 up; uniform sampler2D sand, grass, rock, paving, sandBumps, grassBumps, rockBumps, pavingBumps; vec4 mixing; float damp; ${MAP}
      vec3 dx, dy;
      vec3 one( sampler2D t, vec2 p, vec2 a, vec2 b, float k ) { return textureGrad( t, p * k, a * k, b * k ).rgb; }
      vec3 twice( sampler2D t, vec2 p, vec2 a, vec2 b, float k ) { return mix( one( t, p, a, b, k ), textureGrad( t, p.yx * k * 0.27 + 0.4, a.yx * k * 0.27, b.yx * k * 0.27 ).rgb, 0.38 ); }
      vec2 cliff( vec3 p ) { vec3 n = abs( up ); return n.x > n.z ? p.zy : p.xy; }
      ${shader.fragmentShader}`
      .replace("#include <map_fragment>", `
        dx = dFdx( place ); dy = dFdy( place );
        float big = texture2D( grass, place.xz * 0.011 ).g * 2.0, small = texture2D( sand, place.xz * 0.09 ).r;
        float green = factsAt( place.xz ).g; float steep = 1.0 - normalize( up ).y;
        float stone = smoothstep( 0.2, 0.3, steep + ( small - 0.5 ) * 0.12 ) * smoothstep( 0.4, 1.6, place.y );
        float paved = 1.0 - smoothstep( ${PLAZA}.0 - 0.08, ${PLAZA}.0 + 0.08, length( place.xz ) );
        float lawn = smoothstep( 0.3, 0.62, green + ( small - 0.5 ) * 0.5 ) * ( 1.0 - paved );
        stone *= 1.0 - paved; lawn *= 1.0 - stone; mixing = vec4( max( 0.0, 1.0 - lawn - stone - paved ), lawn, stone, paved );
        vec3 base = vec3( 0.0 );
        if ( mixing.x > 0.004 ) base += twice( sand, place.xz, dx.xz, dy.xz, 0.24 ) * mixing.x * vec3( 1.5, 1.32, 1.08 );
        if ( mixing.y > 0.004 ) base += twice( grass, place.xz, dx.xz, dy.xz, 0.4 ) * mixing.y * mix( vec3( 0.42, 0.62, 0.22 ), vec3( 0.78, 0.86, 0.36 ), clamp( big, 0.0, 1.0 ) );
        if ( mixing.z > 0.004 ) base += mix( twice( rock, place.xz, dx.xz, dy.xz, 0.16 ), twice( rock, cliff( place ), cliff( dx ), cliff( dy ), 0.16 ), smoothstep( 0.3, 0.6, steep ) ) * mixing.z;
        if ( mixing.w > 0.004 ) base += one( paving, place.xz, dx.xz, dy.xz, 0.3 ) * mixing.w;
        damp = ( 1.0 - smoothstep( 0.12, 0.5, place.y + ( small - 0.5 ) * 0.25 ) ) * mixing.x;
        diffuseColor.rgb = base * mix( 1.0, 0.48, damp );`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix( mix( 0.96, 0.72, mixing.w ), 0.32, damp );")
      .replace("#include <normal_fragment_maps>", `
        vec3 b = vec3( 0.0 );
        if ( mixing.x > 0.004 ) b += ( one( sandBumps, place.xz, dx.xz, dy.xz, 0.24 ) * 2.0 - 1.0 ) * mixing.x * ( 1.0 - damp * 0.7 );
        if ( mixing.y > 0.004 ) b += ( one( grassBumps, place.xz, dx.xz, dy.xz, 0.4 ) * 2.0 - 1.0 ) * mixing.y;
        if ( mixing.z > 0.004 ) { bool wall = steep > 0.45; b += ( one( rockBumps, wall ? cliff( place ) : place.xz, wall ? cliff( dx ) : dx.xz, wall ? cliff( dy ) : dy.xz, 0.16 ) * 2.0 - 1.0 ) * mixing.z * 1.4; }
        if ( mixing.w > 0.004 ) b += ( one( pavingBumps, place.xz, dx.xz, dy.xz, 0.3 ) * 2.0 - 1.0 ) * mixing.w;
        vec3 wn = normalize( up ); vec3 tx = normalize( cross( wn, vec3( 0.0, 0.0, 1.0 ) ) ) * -1.0; vec3 tz = normalize( cross( wn, tx ) );
        normal = normalize( ( viewMatrix * vec4( normalize( wn * max( b.z, 0.2 ) - tx * b.x - tz * b.y ), 0.0 ) ).xyz );`);
  };
  const terrain = new THREE.Mesh(geometry, ground);
  terrain.receiveShadow = true;
  terrain.castShadow = true;
  scene.add(terrain);

  // ---- the sea
  const water = new THREE.MeshPhysicalMaterial({ color: "#0b3f4c", roughness: 0.07, transparent: true, depthWrite: false, envMapIntensity: 1.1, specularIntensity: 1 });
  water.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { map2: shared.map, time: shared.time, ripples });
    const waves = WAVES.map(([dx, dz, k, height, speed]) => `w = ( p.x * ${dx.toFixed(3)} + p.y * ${dz.toFixed(3)} ) * ${k.toFixed(3)} + time * ${speed.toFixed(3)}; h += vec3( cos( w ) * ${(k * height * dx).toFixed(5)}, sin( w ) * ${height.toFixed(4)}, cos( w ) * ${(k * height * dz).toFixed(5)} );`).join(" ");
    const SEA = `uniform float time; ${MAP} vec3 swell( vec2 p ) { vec3 h = vec3( 0.0 ); float w; ${waves} float deep = abs( p.x ) > ${SIZE / 2 - 1}.0 || abs( p.y ) > ${SIZE / 2 - 1}.0 ? 13.0 : max( 0.0, -factsAt( p ).r ); return h * ( 1.25 - exp( -deep * 0.45 ) ); }\n`;
    shader.vertexShader = `varying vec3 place; ${SEA}${shader.vertexShader}`.replace("#include <begin_vertex>", "vec3 transformed = position; vec4 spot = modelMatrix * vec4( position, 1.0 ); transformed.y += swell( spot.xz ).y; place = vec3( spot.x, transformed.y, spot.z );");
    shader.fragmentShader = `varying vec3 place; uniform sampler2D ripples; ${SEA}${shader.fragmentShader}`
      .replace("#include <map_fragment>", `
        float outside = max( abs( place.x ), abs( place.z ) ) > ${SIZE / 2 - 1}.0 ? 1.0 : 0.0;
        float deep = mix( max( 0.0, place.y - factsAt( place.xz ).r ), 14.0, outside );
        vec3 lagoon = vec3( 0.05, 0.36, 0.36 ), ocean = vec3( 0.006, 0.05, 0.085 );
        diffuseColor.rgb = mix( lagoon, ocean, 1.0 - exp( -deep * 0.2 ) );
        vec2 r1 = texture2D( ripples, place.xz * 0.11 + time * vec2( 0.016, 0.011 ) ).xy, r2 = texture2D( ripples, place.zx * 0.37 - time * vec2( 0.031, 0.02 ) ).xy;
        float lace = ( r1.x + r2.y ) * 0.5;
        float edge = 1.0 - smoothstep( 0.0, 0.55, deep );
        float line = smoothstep( 0.6, 1.0, sin( deep * 9.0 + time * 1.1 + lace * 5.0 ) ) * ( 1.0 - smoothstep( 0.2, 1.3, deep ) );
        float foam = clamp( smoothstep( 0.42, 0.62, lace + edge * 0.32 ) * edge * 1.2 + line * smoothstep( 0.42, 0.6, lace ) * 0.75, 0.0, 1.0 );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.9, 0.9 ), foam );
        diffuseColor.a = max( clamp( 1.0 - exp( -deep * 0.75 ), 0.0, 0.97 ) * smoothstep( 0.0, 0.05, deep ), foam * 0.9 );`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix( 0.06, 0.7, foam );")
      .replace("#include <normal_fragment_maps>", `
        vec3 s = swell( place.xz ); float far = smoothstep( 140.0, 20.0, length( vViewPosition ) );
        vec2 bumps = ( ( r1 - 0.5 ) * 0.55 + ( r2 - 0.5 ) * 0.45 * far ) * mix( 0.45, 1.0, far );
        normal = normalize( ( viewMatrix * vec4( normalize( vec3( -s.x - bumps.x, 1.0, -s.z - bumps.y ) ), 0.0 ) ).xyz );`);
  };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400, 300, 300).rotateX(-Math.PI / 2), water);
  const s = sea.geometry.attributes.position;
  for (let i = 0; i < s.count; i += 1) { const x = s.getX(i) / 1200, z = s.getZ(i) / 1200; s.setX(i, x * Math.abs(x) ** 1.3 * 1200); s.setZ(i, z * Math.abs(z) ** 1.3 * 1200); }
  sea.renderOrder = 1;
  sea.frustumCulled = false;
  sea.receiveShadow = true;
  scene.add(sea);

  // ---- grass, drawn only around the camera
  const blades = [], TILE = 58;
  const position = [], index = [], bend = [];
  for (let b = 0; b < 7; b += 1) {
    const a = b * 2.4 + 0.3, away = 0.04 + 0.17 * hash(b, 3), lean = 0.12 + 0.3 * hash(b, 9), tall = 0.7 + 0.5 * hash(b, 5), at = position.length / 3;
    const cx = Math.cos(a) * away, cz = Math.sin(a) * away, sx = -Math.sin(a + 0.7), sz = Math.cos(a + 0.7);
    for (const [t, w] of [[0, 0.011], [0.5, 0.0085], [1, 0]]) for (const side of w ? [-1, 1] : [0]) { position.push(cx + sx * w * side + Math.cos(a) * lean * t * t * tall, t * tall, cz + sz * w * side + Math.sin(a) * lean * t * t * tall); bend.push(t); }
    index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2, at + 2, at + 3, at + 4);
  }
  const tuft = new THREE.InstancedBufferGeometry();
  tuft.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  tuft.setAttribute("normal", new THREE.Float32BufferAttribute(bend.flatMap(() => [0, 1, 0]), 3));
  tuft.setAttribute("bend", new THREE.Float32BufferAttribute(bend, 1));
  tuft.setIndex(index);
  const most = 130000, seeds = new Float32Array(most * 4);
  for (let i = 0; i < seeds.length; i += 1) seeds[i] = Math.random();
  tuft.setAttribute("seed", new THREE.InstancedBufferAttribute(seeds, 4));
  const lawn = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  lawn.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { map2: shared.map, time: shared.time, eye: shared.eye, feet: shared.feet, wind: shared.wind, pull: shared.pull });
    shader.vertexShader = `uniform vec4 pull; attribute float bend; attribute vec4 seed; uniform float time; uniform vec3 eye; uniform vec3 feet; uniform float wind; varying float vBend; varying float vDry; ${MAP}${shader.vertexShader}`.replace("#include <begin_vertex>", `
      vec2 base = seed.xy * ${TILE}.0; vec2 spot = base + floor( ( eye.xz - base ) / ${TILE}.0 + 0.5 ) * ${TILE}.0;
      vec4 facts = factsAt( spot ); float near = 1.0 - smoothstep( ${(TILE * 0.34).toFixed(2)}, ${(TILE * 0.5).toFixed(2)}, distance( spot, eye.xz ) );
      float patchy = 0.5 + 0.5 * sin( spot.x * 0.21 + sin( spot.y * 0.17 ) * 2.0 );
      float grown = step( 0.45, facts.g + ( seed.z - 0.5 ) * 0.5 ) * near * ( 0.13 + 0.2 * seed.w + 0.16 * patchy );
      float turn = seed.z * 6.283; mat2 spin = mat2( cos( turn ), sin( turn ), -sin( turn ), cos( turn ) );
      vec3 transformed = vec3( spin * position.xz * ( grown > 0.0 ? 1.0 : 0.0 ), position.y * grown ).xzy;
      float gust = ( sin( time * 1.6 + spot.x * 0.32 + spot.y * 0.21 ) + 0.5 * sin( time * 3.7 + spot.x * 0.9 ) ) * 0.06 * wind;
      transformed.xz += vec2( 1.0, 0.5 ) * gust * bend * bend * grown * 3.0;
      vec2 pushed = spot - feet.xz; float close = 1.0 - smoothstep( 0.1, 0.75, length( pushed ) );
      transformed.xz += normalize( pushed + 0.001 ) * close * 0.22 * bend; transformed.y *= 1.0 - close * 0.65;
      vec2 drawn = pull.xz - spot; float tug = pull.w * ( 1.0 - smoothstep( 0.5, 7.0, length( drawn ) ) );
      transformed.xz += normalize( drawn + 0.001 ) * tug * bend * ( 0.16 + 0.07 * sin( time * 40.0 + seed.z * 40.0 ) );
      transformed += vec3( spot.x, facts.r - 0.015, spot.y ); vBend = bend; vDry = patchy * 0.5 + seed.w * 0.5;`);
    shader.fragmentShader = `varying float vBend; varying float vDry;\n${shader.fragmentShader}`.replace("#include <map_fragment>", "diffuseColor.rgb = mix( vec3( 0.045, 0.07, 0.016 ), mix( vec3( 0.16, 0.24, 0.05 ), vec3( 0.34, 0.31, 0.11 ), vDry * vDry ), vBend );")
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); vec3 nonPerturbedNormal = normal;");
  };
  const grass = new THREE.Mesh(tuft, lawn);
  grass.frustumCulled = false;
  grass.receiveShadow = true;
  scene.add(grass);

  // ---- trees, rocks and plants
  const solids = [];
  const random = ((seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(4242);
  const taken = [];
  const scatter = (count, accept, gap) => {
    const spots = [];
    for (let tries = 0; spots.length < count && tries < count * 60; tries += 1) {
      const x = (random() - 0.5) * 270, z = (random() - 0.5) * 270;
      if (!accept(x, z) || taken.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + gap)) continue;
      taken.push([x, z, gap]);
      spots.push([x, z]);
    }
    return spots;
  };
  const clear = (x, z) => Math.hypot(x, z) > PLAZA + 5 && !(Math.abs(x) < 7 && z > 0) && !(x > 24 && x < 100 && Math.abs(z) < 24);
  const sway = (material, amount) => {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { time: shared.time, wind: shared.wind });
      shader.vertexShader = `uniform float time; uniform float wind;\n${shader.vertexShader}`.replace("#include <project_vertex>", `
        vec4 rooted = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          rooted = instanceMatrix * rooted;
          float up = max( 0.0, rooted.y - instanceMatrix[3].y ); float t = time * 1.3 + instanceMatrix[3].x * 0.4;
          rooted.xyz += wind * ${amount.toFixed(4)} * up * vec3( sin( t ) + 0.35 * sin( t * 2.7 + rooted.z * 1.4 ), 0.12 * sin( t * 3.1 + rooted.x * 1.7 ), 0.6 * cos( t * 0.8 ) );
        #endif
        vec4 mvPosition = modelViewMatrix * rooted; gl_Position = projectionMatrix * mvPosition;`);
    };
    material.customProgramCacheKey = () => `sway${amount}`;
    return material;
  };
  // Everything that grows stands in plots, so whatever is behind you or too far away to see isn't drawn. Far away, trees get by with fewer leaves.
  const plots = [], NEAR = { low: 0, medium: 30, high: 50, ultra: 90 };
  const plant = async (name, spots, { size = [1, 1], sink = 0, swaying = 0, tilt = 0, shadow = true, level = false, plot = 90, seen = 1e6, lighter = "" } = {}) => {
    // Before anything loads, so it comes out the same for everyone.
    const places = spots.map(([x, z]) => {
      const scale = size[0] + random() * (size[1] - size[0]);
      const normal = new THREE.Vector3(groundAt(x - 1, z) - groundAt(x + 1, z), 2, groundAt(x, z - 1) - groundAt(x, z + 1)).normalize();
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * 7);
      if (level) turn.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal));
      if (tilt) turn.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((random() - 0.5) * tilt, 0, (random() - 0.5) * tilt)));
      return { matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, groundAt(x, z) - sink * scale, z), turn, new THREE.Vector3(scale, scale, scale)), x, z, scale };
    });
    const [model, far] = await Promise.all([loadThing(name), lighter ? loadThing(lighter) : null]);
    const groups = new Map();
    for (const place of places) { const key = `${Math.floor(place.x / plot)} ${Math.floor(place.z / plot)}`; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(place); }
    const fill = (from) => {
      const meshes = joined(from).map(([material, geometry]) => [geometry, swaying ? sway(material, swaying) : material]);
      return (group) => meshes.map(([geometry, material]) => {
        const many = new THREE.InstancedMesh(geometry, material, group.length);
        group.forEach(({ matrix }, i) => many.setMatrixAt(i, matrix));
        many.matrixAutoUpdate = false;
        many.castShadow = shadow;
        many.receiveShadow = true;
        many.computeBoundingSphere();
        many.boundingSphere.radius += 0.6;
        scene.add(many);
        return many;
      });
    };
    const near = fill(model), light = far && fill(far);
    for (const group of groups.values()) {
      const x = group.reduce((sum, one) => sum + one.x, 0) / group.length, z = group.reduce((sum, one) => sum + one.z, 0) / group.length;
      plots.push({ x, z, r: Math.max(...group.map((one) => Math.hypot(one.x - x, one.z - z))), seen, near: near(group), far: light ? light(group) : [], close: false });
    }
    return places;
  };
  const green = (x, z) => clear(x, z) && greenAt(x, z) > 0.7 && slopeAt(x, z) < 0.34;
  const groves = scatter(44, (x, z) => green(x, z) && cloudy(x * 0.02 + 2, z * 0.02 + 6) > -0.12, 5.5);
  const stones = scatter(34, (x, z) => clear(x, z) && groundAt(x, z) > 0.2, 3), boulders = scatter(26, (x, z) => clear(x, z) && groundAt(x, z) > -2.5 && groundAt(x, z) < 30, 4), mossy = scatter(22, (x, z) => green(x, z), 2.5);
  const jobs = [
    plant(stage.level.trees === "far" ? "tree-far" : "tree", groves, { size: [1.5, 2.7], sink: 0.03, swaying: 0.009, plot: 45, lighter: stage.level.trees === "far" ? "" : "tree-far" }).then((all) => { for (const { x, z, scale } of all) solids.push({ kind: "post", x, z, y: groundAt(x, z), r: 0.17 * scale, h: 2 * scale }); }),
    plant("quiver_tree_02", scatter(9, (x, z) => clear(x, z) && groundAt(x, z) > 7 && slopeAt(x, z) < 0.5, 5), { size: [0.9, 1.4], sink: 0.05 }).then((all) => { for (const { x, z, scale } of all) solids.push({ kind: "post", x, z, y: groundAt(x, z), r: 0.22 * scale, h: 2.4 * scale }); }),
    plant("namaqualand_boulder_03", stones, { size: [0.5, 1.5], sink: 0.2, tilt: 0.4, level: true }).then((all) => solids.push({ kind: "rocks", name: "namaqualand_boulder_03", all })),
    plant("namaqualand_boulder_05", boulders, { size: [0.7, 2.1], sink: 0.2, tilt: 0.3, level: true }).then((all) => solids.push({ kind: "rocks", name: "namaqualand_boulder_05", all })),
    plant("rock_moss_set_01", mossy, { size: [0.6, 1.1], sink: 0.04, level: true, seen: 120 }),
    plant("shrub_03", scatter(70, green, 1.4), { size: [0.7, 1.3], swaying: 0.03, plot: 55, seen: 110 }),
    plant("fern_02", scatter(110, (x, z) => green(x, z), 1), { size: [0.8, 1.6], swaying: 0.03, shadow: false, plot: 55, seen: 75 }),
    plant("flower_empodium", scatter(90, green, 0.8), { size: [0.9, 1.5], swaying: 0.05, shadow: false, plot: 55, seen: 45 }),
    plant("flower_gazania", scatter(90, green, 0.8), { size: [1, 1.7], swaying: 0.05, shadow: false, plot: 55, seen: 50 }),
  ];
  await Promise.all([painted, ...jobs]);

  const setGrass = (count) => { tuft.instanceCount = count; };
  setGrass(stage.level.grass);
  let sharp = null;
  return {
    terrain, sea, solids, shared, setGrass,
    // The full pictures, where there's room for them. One at a time, so nothing stutters.
    sharpen() {
      if (sharp || !["high", "ultra"].includes(stage.quality) || navigator.connection?.saveData) return;
      sharp = (async () => {
        for (const { key, file, colour } of PAINTS) {
          const texture = await loadBigPicture(`ground/${file}`, { colour }), small = pictures[key].value;
          stage.renderer.initTexture(texture);
          texture.image.close();
          pictures[key].value = texture;
          small.dispose();
          await new Promise((done) => { setTimeout(done, 200); });
        }
      })().catch((problem) => console.warn("ground", problem));
    },
    update(delta, feet) {
      shared.time.value += delta;
      shared.eye.value.copy(stage.camera.position);
      shared.feet.value.copy(feet);
      const { x, z } = stage.camera.position, detail = NEAR[stage.quality] ?? 50;
      for (const plot of plots) {
        const away = Math.max(0, Math.hypot(plot.x - x, plot.z - z) - plot.r), shown = away < plot.seen;
        // A little slack, so nothing flickers right on the line.
        plot.close = away < detail + (plot.close ? 4 : 0);
        for (const mesh of plot.near) mesh.visible = shown && (plot.close || !plot.far.length);
        for (const mesh of plot.far) mesh.visible = shown && !plot.close;
      }
      sea.position.set(Math.round(stage.camera.position.x / 4) * 4, 0, Math.round(stage.camera.position.z / 4) * 4);
    },
  };
};
