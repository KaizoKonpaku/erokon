// The materials people are made of: skin, hair, cloth and everything painted on them.
import * as THREE from "./lib/three.js";
import { PATTERNS } from "./looks.js";

const colour = (value) => new THREE.Color(value);
const number = (value) => ({ value });

let pores;
const poreBumps = () => {
  if (pores) return pores;
  const size = 256;
  const heights = new Float32Array(size * size);
  for (let n = 0; n < 2600; n += 1) {
    const x = Math.random() * size, y = Math.random() * size, r = 1.2 + Math.random() * 2.2, deep = Math.random();
    for (let j = -4; j <= 4; j += 1) {
      for (let i = -4; i <= 4; i += 1) {
        const at = ((Math.floor(y + j) + size) % size) * size + ((Math.floor(x + i) + size) % size);
        heights[at] -= deep * Math.exp(-(i * i + j * j) / (r * r));
      }
    }
  }
  const data = new Uint8Array(size * size * 4);
  const v = new THREE.Vector3();
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const at = (i, j) => heights[((y + j + size) % size) * size + ((x + i + size) % size)];
      v.set((at(-1, 0) - at(1, 0)) * 0.9, (at(0, -1) - at(0, 1)) * 0.9, 1).normalize();
      data.set([v.x * 127 + 128, v.y * 127 + 128, v.z * 127 + 128, 255], (y * size + x) * 4);
    }
  }
  pores = new THREE.DataTexture(data, size, size);
  pores.wrapS = pores.wrapT = THREE.RepeatWrapping;
  pores.repeat.setScalar(26);
  pores.generateMipmaps = true;
  pores.minFilter = THREE.LinearMipmapLinearFilter;
  pores.magFilter = THREE.LinearFilter;
  pores.anisotropy = 4;
  pores.needsUpdate = true;
  return pores;
};

// Moves a part after the bones have, so hair swings and cloth flutters.
export const swinging = (shader, swing, weight) => {
  Object.assign(shader.uniforms, swing);
  shader.vertexShader = `uniform vec3 swing; uniform float flutter; uniform float swingTime; uniform float wobble;\n${shader.vertexShader}`.replace("#include <skinning_vertex>", `#include <skinning_vertex>
    float loose = ${weight};
    transformed += swing * loose;
    transformed.y += dot( swing.xz, swing.xz ) * loose * 1.6;
    transformed += objectNormal * flutter * sin( swingTime * 11.0 + position.y * 26.0 + position.x * 19.0 );
    transformed += wobble * vec3( sin( swingTime * 7.0 + position.y * 5.0 ), 0.5 * sin( swingTime * 9.0 + position.x * 8.0 ), cos( swingTime * 6.3 + position.y * 6.0 ) );`);
};
export const newSwing = () => ({ swing: number(new THREE.Vector3()), flutter: number(0), swingTime: number(0), wobble: number(0) });

const BLANK = new THREE.DataTexture(new Uint8Array(4), 1, 1);
BLANK.needsUpdate = true;

// Light goes a little way into skin and comes out red, which softens the edge of shadows.
const SOFT_LIGHT = THREE.ShaderChunk.lights_physical_pars_fragment
  .replace("vec3 irradiance = dotNL * directLight.color;", `vec3 irradiance = dotNL * directLight.color;
  vec3 inside = vec3( 0.34, 0.13, 0.08 );
  vec3 softened = saturate( ( dot( geometryNormal, directLight.direction ) + inside ) / ( 1.0 + inside ) ) * directLight.color;`)
  .replace("reflectedLight.directDiffuse += irradiance", "reflectedLight.directDiffuse += softened");

const PAINT = `
  vec2 at = vMapUv;
  vec3 makeup = texture2D( makeupMask, at ).rgb, hairy = texture2D( hairMask, at ).rgb, paint = texture2D( paintMask, at ).rgb;
  diffuseColor.rgb *= 0.84;
  float light = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, skinColour * min( light / skinLight, 1.7 ), skinColouring );
  float spot = fract( sin( dot( floor( at * 420.0 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
  vec2 cell = fract( at * 420.0 ) - 0.5;
  diffuseColor.rgb *= 1.0 - vec3( 0.22, 0.42, 0.5 ) * hairy.b * freckles * step( 0.72, spot ) * smoothstep( 0.45, 0.15, length( cell ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, blush * ( 0.5 + light ), makeup.g * blushAmount * 0.75 );
  diffuseColor.rgb = mix( diffuseColor.rgb, shadow * ( 0.35 + light ), makeup.b * shadowAmount * 0.9 );
  diffuseColor.rgb *= 1.0 - paint.r * smoky * 0.9;
  diffuseColor.rgb = mix( diffuseColor.rgb, lips * ( 0.45 + light ), makeup.r * lipsAmount );
  diffuseColor.rgb = mix( diffuseColor.rgb, noseColour, paint.g * noseAmount );
  diffuseColor.rgb = mix( diffuseColor.rgb, bandColour, smoothstep( 0.4, 0.6, paint.b ) * bandAmount );
  diffuseColor.rgb = mix( diffuseColor.rgb, scalpColour, hairy.g * scalpAmount );
  vec2 root = at * 900.0; float bristle = fract( sin( dot( floor( root ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
  diffuseColor.rgb = mix( diffuseColor.rgb, beardColour * 0.8, hairy.r * stubble * ( 0.45 + 0.55 * step( 0.45, bristle ) * smoothstep( 0.5, 0.2, length( fract( root ) - 0.5 ) ) ) );
  vec4 drawn = texture2D( ink, at );
  diffuseColor.rgb = mix( diffuseColor.rgb, drawn.rgb * ( 0.6 + light * 0.6 ), drawn.a * 0.92 );
  float glossy = makeup.r * ( 0.25 + lipsAmount * 0.6 );
`;

export const skinMaterial = (maps) => {
  const uniforms = {
    makeupMask: number(maps.makeup), hairMask: number(maps.hair), paintMask: number(maps.paint), ink: number(BLANK),
    skinColour: number(colour("#ffffff")), skinColouring: number(0), skinLight: number(0.5), freckles: number(0),
    lips: number(colour("#b03040")), lipsAmount: number(0), blush: number(colour("#e0605a")), blushAmount: number(0),
    shadow: number(colour("#5a4a8a")), shadowAmount: number(0), smoky: number(0), noseColour: number(colour("#e02020")), noseAmount: number(0),
    bandColour: number(colour("#101010")), bandAmount: number(0), scalpColour: number(colour("#101010")), scalpAmount: number(0), beardColour: number(colour("#101010")), stubble: number(0),
  };
  const material = new THREE.MeshPhysicalMaterial({ normalMap: poreBumps(), normalScale: new THREE.Vector2(0.22, 0.22), sheen: 0.25, sheenRoughness: 0.5, sheenColor: colour("#ffd9c4"), specularIntensity: 0.75 });
  const heads = Object.entries(uniforms).map(([name, { value }]) => `uniform ${value?.isTexture ? "sampler2D" : value?.isColor ? "vec3" : "float"} ${name};`).join("\n");
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = `${heads}\n${shader.fragmentShader}`
      .replace("#include <map_fragment>", `#include <map_fragment>\n${PAINT}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.16, glossy );")
      .replace("#include <lights_physical_pars_fragment>", SOFT_LIGHT);
  };
  material.customProgramCacheKey = () => "skin";
  material.userData.paint = (look, skinMap, skinLight, ink) => {
    material.map = skinMap;
    material.roughness = 0.74 - look.shine * 0.45;
    for (const name of ["freckles", "lipsAmount", "blushAmount", "shadowAmount", "smoky", "noseAmount", "bandAmount", "skinColouring"]) uniforms[name].value = look[name];
    for (const name of ["skinColour", "lips", "blush", "shadow", "noseColour"]) uniforms[name].value.set(look[name]);
    uniforms.bandColour.value.set(look.band);
    uniforms.skinLight.value = skinLight;
    uniforms.scalpColour.value.set(look.hairColour);
    uniforms.beardColour.value.set(look.beardColour);
    uniforms.stubble.value = Math.max(look.stubble, look.beard === "full" ? 0.6 : 0);
    uniforms.scalpAmount.value = ["fuzz", "afro01"].includes(look.hair) ? 0.9 : look.hair === "none" ? 0 : 0.55;
    uniforms.ink.value = ink ?? BLANK;
  };
  return material;
};

export const hairMaterial = (map, light, wisps, swing) => {
  const uniforms = { tint: number(colour("#000")), tips: number(colour("#000")), tipsAmount: number(0), gain: number(1 / light), span: number(new THREE.Vector2(0, 1)), hatLine: number(9) };
  const material = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, envMapIntensity: 0.4, ...(wisps ? { transparent: true, depthWrite: false, alphaTest: 0.04 } : { alphaTest: 0.55 }) });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `varying float tall;\n${shader.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\ntall = position.y;");
    swinging(shader, swing, "smoothstep( span.y - 0.04, span.y - 0.5, position.y )");
    shader.vertexShader = `uniform vec2 span;\n${shader.vertexShader}`;
    shader.fragmentShader = `varying float tall; uniform vec3 tint; uniform vec3 tips; uniform float tipsAmount; uniform float gain; uniform vec2 span; uniform float hatLine;\n${shader.fragmentShader}`.replace(
      "#include <map_fragment>",
      `#include <map_fragment>
      if ( tall > hatLine ) discard;
      float strand = pow( dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) * gain, 0.75 );
      vec3 dyed = mix( tint, tips, tipsAmount * smoothstep( span.y, span.x, tall ) );
      diffuseColor.rgb = dyed * clamp( strand, 0.15, 2.4 );`,
    );
  };
  material.customProgramCacheKey = () => "hair";
  material.userData.paint = (look, low, high, hatLine) => {
    uniforms.hatLine.value = hatLine;
    uniforms.tint.value.set(look.hairColour);
    uniforms.tips.value.set(look.tips);
    uniforms.tipsAmount.value = look.tipsAmount;
    uniforms.span.value.set(low, high);
    material.roughness = 0.92 - look.hairShine * 0.5;
  };
  return material;
};

export const clothMaterial = (options, swing) => {
  const uniforms = {
    shirt: number(colour("#fff")), shirtSecond: number(colour("#000")), legs: number(colour("#000")), legsAmount: number(0), pattern: number(0), many: number(1),
    picture: number(BLANK), pictureAt: number(new THREE.Vector4(0, 0, 0, 0)), pictureTurn: number(0),
  };
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.88, ...options });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    swinging(shader, swing, "0.0");
    shader.fragmentShader = `
      uniform vec3 shirt; uniform vec3 shirtSecond; uniform vec3 legs; uniform float legsAmount; uniform int pattern; uniform float many;
      uniform sampler2D picture; uniform vec4 pictureAt; uniform float pictureTurn;
      float toss( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
      float cloud( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( toss( i ), toss( i + vec2( 1, 0 ) ), f.x ), mix( toss( i + vec2( 0, 1 ) ), toss( i + 1.0 ), f.x ), f.y ); }
      vec3 printed( vec2 p ) {
        if ( pictureTurn > 0.5 ) p = vec2( p.y, 1.0 - p.x );
        vec2 q = p * many; vec2 w = fwidth( q ) + 0.0001; float a = 0.0;
        if ( pattern == 1 ) a = smoothstep( -w.y, w.y, abs( fract( q.y ) - 0.5 ) - 0.25 );
        else if ( pattern == 2 ) a = smoothstep( -w.x, w.x, abs( fract( q.x ) - 0.5 ) - 0.3 );
        else if ( pattern == 3 ) a = 0.5 * step( 0.5, fract( q.x ) ) + 0.5 * step( 0.5, fract( q.y ) );
        else if ( pattern == 4 ) a = 1.0 - smoothstep( 0.24, 0.24 + w.x * 1.5, length( fract( q ) - 0.5 ) );
        else if ( pattern == 5 ) { float n = cloud( q * 1.3 ) * 0.65 + cloud( q * 2.9 + 7.0 ) * 0.35; return n < 0.4 ? shirt : n < 0.55 ? shirtSecond : n < 0.68 ? shirt * 0.45 : shirtSecond * 0.55; }
        else if ( pattern == 6 ) a = smoothstep( 0.02, 0.4, p.y );
        else if ( pattern == 7 ) { float n = cloud( q * 0.7 ) + length( p - pictureAt.xy ) * 6.0; return 0.5 + 0.5 * cos( 6.283 * ( n + vec3( 0.0, 0.33, 0.67 ) ) ); }
        else if ( pattern == 8 ) a = smoothstep( -w.y * 2.0, w.y * 2.0, abs( fract( q.y + abs( fract( q.x ) - 0.5 ) ) - 0.5 ) - 0.25 );
        else if ( pattern == 9 ) { vec2 c = fract( q ) - 0.5; float t = atan( c.x, c.y ); a = 1.0 - smoothstep( -w.x, w.x, length( c ) - 0.16 - 0.11 * cos( 5.0 * t ) ); }
        return mix( shirt, shirtSecond, a );
      }
      ${shader.fragmentShader}`.replace(
      "#include <map_fragment>",
      `#include <map_fragment>
      float woven = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );
      if ( diffuseColor.a < 0.75 ) {
        diffuseColor.rgb = printed( vMapUv ) * min( woven / 0.2157, 2.2 );
        vec2 spot = ( vMapUv - pictureAt.xy ) / max( pictureAt.zw, 0.0001 );
        if ( pictureTurn > 0.5 ) spot = vec2( - spot.y, spot.x );
        spot = spot * vec2( 0.5, -0.5 ) + 0.5;
        if ( pictureAt.z > 0.0 && all( greaterThan( spot, vec2( 0.0 ) ) ) && all( lessThan( spot, vec2( 1.0 ) ) ) ) { vec4 print = texture2D( picture, spot ); diffuseColor.rgb = mix( diffuseColor.rgb, print.rgb * min( woven / 0.2157, 1.4 ), print.a ); }
      } else diffuseColor.rgb = mix( diffuseColor.rgb, legs * clamp( woven * 5.0, 0.35, 2.4 ), legsAmount );
      diffuseColor.a = 1.0;`,
    );
  };
  material.customProgramCacheKey = () => "cloth";
  material.userData.paint = (look, front, picture) => {
    uniforms.shirt.value.set(look.shirt);
    uniforms.shirtSecond.value.set(look.shirtSecond);
    uniforms.legs.value.set(look.legs);
    uniforms.legsAmount.value = look.legsAmount;
    uniforms.pattern.value = Math.max(0, PATTERNS.indexOf(look.pattern));
    uniforms.many.value = 14 + (1 - look.patternSize) * 60;
    const size = 0.03 + look.pictureSize * 0.075;
    uniforms.pictureAt.value.set(front?.[0] ?? 0.5, 1 - (front?.[1] ?? 0.17), front && picture ? size : 0, size);
    uniforms.pictureTurn.value = front?.[2] ?? 0;
    uniforms.picture.value = picture ?? BLANK;
  };
  return material;
};

export const shoeMaterial = (map) => {
  const uniforms = { dye: number(colour("#fff")), amount: number(0) };
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.55 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = `uniform vec3 dye; uniform float amount;\n${shader.fragmentShader}`.replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = mix( diffuseColor.rgb, dye * ( 0.35 + 2.0 * dot( diffuseColor.rgb, vec3( 0.33 ) ) ), amount );");
  };
  material.customProgramCacheKey = () => "shoes";
  material.userData.paint = (look) => {
    uniforms.dye.value.set(look.shoesColour);
    uniforms.amount.value = look.shoesAmount;
  };
  return material;
};

export const eyeMaterial = () => {
  const uniforms = { dye: number(colour("#fff")), amount: number(0), glow: number(0) };
  const material = new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = `uniform vec3 dye; uniform float amount; uniform float glow;\n${shader.fragmentShader}`
      .replace("#include <map_fragment>", `#include <map_fragment>
        float most = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
        float iris = 1.0 - smoothstep( 0.28, 0.5, min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, dye * most * 2.2, iris * amount );`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += dye * iris * glow * 6.0 * most;");
  };
  material.customProgramCacheKey = () => "eyes";
  material.userData.paint = (look, map) => {
    material.map = map;
    uniforms.dye.value.set(look.eyeColour);
    uniforms.amount.value = look.eyeColouring;
    uniforms.glow.value = look.eyeGlow;
  };
  return material;
};

// Many thin layers with dots cut out of them look like separate hairs from the side.
export const furMaterial = () => {
  const uniforms = { tint: number(colour("#000")), reach: number(0.01), many: number(900), cut: number(0), hairMask: number(BLANK), channel: number(new THREE.Vector3(1, 0, 0)), whole: number(0), droop: number(0.55) };
  const material = new THREE.MeshStandardMaterial({ roughness: 0.8, envMapIntensity: 0.5, side: THREE.DoubleSide });
  material.defines = { USE_UV: "" };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `attribute float layer; varying float vLayer; uniform float reach; uniform float whole; uniform float droop;\n${shader.vertexShader}`.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nvLayer = layer; float face = step( 0.775, uv.x ) * smoothstep( 0.13, 0.09, abs( uv.y - 0.484 ) ) * whole; float far = reach * ( 1.0 - 0.8 * face ); transformed += objectNormal * layer * far; transformed.y -= layer * layer * far * droop;");
    shader.fragmentShader = `varying float vLayer; uniform vec3 tint; uniform float many; uniform int cut; uniform sampler2D hairMask; uniform vec3 channel; uniform float whole;\n${shader.fragmentShader}`.replace(
      "#include <map_fragment>",
      `vec2 hairs = vUv * many; vec2 root = floor( hairs );
      float own = fract( sin( dot( root, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
      float own2 = fract( own * 57.31 );
      float grows = whole > 0.5 ? 1.0 : smoothstep( 0.12, 0.75, dot( texture2D( hairMask, vUv ).rgb, channel ) );
      float off = abs( vUv.y - 0.484 );
      if ( cut == 2 ) grows *= smoothstep( 0.04, 0.03, off );
      else if ( cut == 3 ) grows *= smoothstep( 0.043, 0.034, off ) * smoothstep( 0.004, -0.004, vUv.x - mix( 0.9, 0.916, smoothstep( 0.02, 0.03, off ) ) );
      else if ( cut == 4 ) grows *= smoothstep( 0.078, 0.092, off );
      else if ( cut == 5 ) grows *= max( smoothstep( 0.944, 0.953, vUv.x ), smoothstep( 0.088, 0.1, off ) );
      else if ( cut == 6 ) grows *= smoothstep( 0.045, 0.058, off );
      else if ( cut == 7 ) grows *= smoothstep( 0.013, 0.008, off ) * smoothstep( 0.918, 0.923, vUv.x ) * smoothstep( 0.945, 0.938, vUv.x );
      float tip = length( fract( hairs ) - 0.5 - ( vec2( own, own2 ) - 0.5 ) * 0.5 );
      if ( vLayer > grows * ( 0.35 + 0.65 * own2 ) || grows < 0.05 + own * 0.5 || ( vLayer > 0.02 && tip > 0.52 - 0.38 * vLayer ) ) discard;
      diffuseColor.rgb = tint * ( 0.35 + 0.75 * vLayer + 0.35 * own );`,
    );
  };
  material.customProgramCacheKey = () => "fur";
  material.userData.paint = (options) => {
    uniforms.tint.value.set(options.colour);
    for (const name of ["reach", "many", "cut", "whole", "droop"]) uniforms[name].value = options[name];
    uniforms.hairMask.value = options.mask;
    uniforms.channel.value.copy(options.channel);
  };
  return material;
};

// A whole person made of something else.
export const solidMaterial = (kind, tint, bumps, swing) => {
  const options = {
    gold: { color: tint, metalness: 1, roughness: 0.22 }, chrome: { color: "#e8ecf0", metalness: 1, roughness: 0.04 },
    stone: { color: "#8c8a84", roughness: 0.95 }, clay: { color: tint, roughness: 0.6, clearcoat: 0.15 },
    glass: { color: tint, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.35, clearcoat: 1, side: THREE.FrontSide },
    neon: { color: "#050505", emissive: tint, emissiveIntensity: 2.6, roughness: 0.5 },
    jelly: { color: tint, roughness: 0.12, transparent: true, opacity: 0.72, clearcoat: 1, sheen: 1, sheenColor: tint },
  }[kind];
  const material = new THREE.MeshPhysicalMaterial({ ...options, normalMap: bumps ?? null });
  if (kind === "jelly" && swing) {
    material.onBeforeCompile = (shader) => swinging(shader, swing, "0.35 * smoothstep( 0.2, 1.4, position.y )");
    material.customProgramCacheKey = () => "jelly";
  }
  return material;
};
export const browMaterial = (map) => {
  const tint = number(colour("#000"));
  const material = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide, roughness: 0.8 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tint = tint;
    shader.fragmentShader = `uniform vec3 tint;\n${shader.fragmentShader}`.replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = tint * 0.8;");
  };
  material.customProgramCacheKey = () => "brows";
  material.userData.paint = (value, amount = 1) => {
    tint.value.set(value);
    material.opacity = amount;
  };
  return material;
};
