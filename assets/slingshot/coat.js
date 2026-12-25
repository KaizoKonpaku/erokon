// Fur, wool, feathers, scales and skin, and every pattern on them. It's all worked out from where a point is on the body, so it fits any shape.
import * as THREE from "../suck/lib/three.js";
import { PATTERNS, PUPILS, WEAR } from "./animals.js";

const colour = (value) => ({ value: new THREE.Color(value) }), number = (value) => ({ value });

const SUMS = `
  float toss3( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) + 0.013 ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
  float cloud3( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( toss3( i ), toss3( i + vec3( 1, 0, 0 ) ), f.x ), mix( toss3( i + vec3( 0, 1, 0 ) ), toss3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( toss3( i + vec3( 0, 0, 1 ) ), toss3( i + vec3( 1, 0, 1 ) ), f.x ), mix( toss3( i + vec3( 0, 1, 1 ) ), toss3( i + 1.0 ), f.x ), f.y ), f.z ); }
  vec3 cells3( vec3 p ) { vec3 i = floor( p - 0.5 ), best = vec3( 9.0, 9.0, 0.0 ); for ( int n = 0; n < 8; n ++ ) { vec3 c = i + vec3( n & 1, ( n >> 1 ) & 1, n >> 2 ); float a = toss3( c ), b = fract( a * 57.31 ), d = fract( a * 91.77 ), far = length( c + 0.5 + ( vec3( a, b, d ) - 0.5 ) * 0.62 - p ); if ( far < best.x ) best = vec3( far, best.x, a ); else if ( far < best.y ) best.y = far; } return best; }`;

const SHARED = `
  varying vec3 rest; varying vec3 restUp; varying vec4 vZone; varying vec4 vStuff; varying float vPart; flat varying float vKind;
  uniform vec3 from; uniform vec3 way; uniform vec4 wear; uniform float boots;
  float along( vec3 p ) { return dot( p - from, way ); }
  // Boots go up the legs from the toes.
  float bootAt( float part, float down ) { return step( 0.01, boots ) * step( abs( part - 1.0 ), 0.5 ) * smoothstep( 1.0 - boots, 1.015 - boots, down ); }
  // How much of a jumper is here.
  float clothAt( vec3 p, float part ) { float t = along( p ); return wear.w * smoothstep( wear.x - 0.006, wear.x + 0.006, t ) * smoothstep( wear.y + 0.006, wear.y - 0.006, t ) * smoothstep( wear.z - 0.004, wear.z + 0.004, p.y ) * step( part, 1.5 ); }`;

const COLOURS = `
  uniform vec3 main1, under, second, points, tip, face, patch1, hair, inks[ 7 ]; uniform vec4 places; uniform float underMuch, patternMuch, mask, size, many, eyePatch, headSize; uniform int pattern; uniform vec3 eyeSpot, eyeSpot2;
  ${SUMS}
  vec3 coatAt() {
    float leg = 1.0 - min( 1.0, abs( vPart - 1.0 ) ), ear = 1.0 - min( 1.0, abs( vPart - 2.0 ) ), tail = clamp( vPart - 2.0, 0.0, 1.0 ), out1 = vZone.z, rough = cloud3( rest / size * 9.0 ) - 0.5;
    vec3 q = vec3( abs( rest.x ) + rest.x * 0.13, rest.yz ) / size * many, c = main1; float a = 0.0, low = vZone.y;
    if ( pattern == 1 || pattern == 2 ) {
      float limb = max( leg * smoothstep( 0.1, 0.5, out1 ), 0.0 ), s = mix( along( rest ) * 1.55 + rest.y / size * 0.22, rest.y / size * 1.6, limb ) * many * 0.5, warp = ( cloud3( rest / size * 3.1 ) - 0.5 ) * 1.5 + ( cloud3( rest / size * 9.0 ) - 0.5 ) * 0.4, wave = abs( fract( s + warp ) - 0.5 ) * 2.0;
      float width = ( pattern == 1 ? 0.46 : 0.3 ) * ( 1.0 - low * 0.75 ) * ( 0.62 + 0.75 * cloud3( rest / size * 5.0 + 9.0 ) );
      a = smoothstep( width + 0.1, width - 0.1, wave );
    } else if ( pattern == 3 ) { vec3 f = cells3( q ); a = smoothstep( 0.36, 0.3, f.x + rough * 0.12 + f.z * 0.12 ); }
    else if ( pattern == 4 ) { vec3 f = cells3( q * 1.15 ); float ring = f.x + rough * 0.14, gap = cloud3( q * 3.1 ); a = smoothstep( 0.44, 0.39, ring ) * max( smoothstep( 0.23, 0.29, ring ) * smoothstep( 0.24, 0.36, gap ), 0.3 * step( ring, 0.3 ) ); }
    else if ( pattern == 5 ) { float n = cloud3( q * 0.42 ) * 0.72 + cloud3( q * 0.95 + 4.0 ) * 0.28; a = smoothstep( 0.5, 0.535, n + rough * 0.04 ); }
    else if ( pattern == 6 ) { vec3 f = cells3( q * 0.85 ); a = smoothstep( 0.07, 0.12, f.y - f.x + rough * 0.05 ) * ( 0.84 + 0.3 * f.z ); }
    else if ( pattern == 7 ) { float s = ( along( rest ) * 9.0 + rest.y / size * 2.0 ) * many * 0.25; a = smoothstep( 0.42, 0.62, cloud3( vec3( s * 1.7, rest.y / size * 4.0, rest.x / size * 6.0 ) ) ) * 0.85; }
    else if ( pattern == 8 ) a = smoothstep( 0.05, 0.75, restUp.y + rough * 0.7 - low ) * ( 1.0 - leg * out1 );
    else if ( pattern == 9 ) { vec3 f = cells3( q * 2.6 ); a = smoothstep( 0.24, 0.16, f.x ) * step( 0.35, f.z ); }
    a *= patternMuch;
    c = mix( c, under, smoothstep( 0.18, 0.72, low + rough * 0.25 ) * underMuch );
    c = mix( c, second, a * ( 1.0 - smoothstep( 0.4, 0.9, low ) * underMuch * 0.55 ) );
    float mine = leg * places.x + ear * places.y + tail * places.z;
    c = mix( c, mix( points, tip, step( 0.5, tail ) ), smoothstep( 1.0 - mine * 0.97, 1.1 - mine * 1.02, out1 + rough * 0.14 * step( 0.09, out1 ) ) * step( 0.01, mine ) );
    c = mix( c, face, smoothstep( 1.0 - mask * 0.96, 1.14 - mask * 1.04, vZone.w + rough * 0.12 * step( 0.09, vZone.w ) ) * step( 0.01, mask ) );
    vec3 m = vec3( abs( rest.x ), rest.yz ), e = ( m - eyeSpot ) / max( 0.0001, eyePatch * headSize );
    c = mix( c, patch1, smoothstep( 1.05, 0.85, length( e ) + rough * 0.2 ) * step( 0.01, eyePatch ) );
    c = mix( c, hair, smoothstep( 0.3, 0.7, vStuff.z ) );
    return mix( vec3( dot( c, vec3( 0.3, 0.59, 0.11 ) ) ), c, 0.86 );
  }`;

const NORMALS = `
  // Bumps without a picture, from how fast the height changes on screen.
  vec3 bumped( vec3 n, vec3 spot, float high, float strong ) { vec3 a = dFdx( spot ), b = dFdy( spot ); vec3 r1 = cross( b, n ), r2 = cross( n, a ); float det = dot( a, r1 ) * ( gl_FrontFacing ? 1.0 : -1.0 ); vec3 g = sign( det ) * ( dFdx( high ) * r1 + dFdy( high ) * r2 ); return normalize( abs( det ) * n - g * strong ); }`;

const CLOTH = `
  uniform vec3 knit, knitSecond; uniform float knitMany; uniform int knitPattern; uniform float girth;
  vec3 knitted( vec2 p ) {
    vec2 q = p * knitMany, w = fwidth( q ) + 0.0001; float a = 0.0;
    if ( knitPattern == 1 ) a = smoothstep( -w.y, w.y, abs( fract( q.y ) - 0.5 ) - 0.25 );
    else if ( knitPattern == 2 ) a = smoothstep( -w.x, w.x, abs( fract( q.x ) - 0.5 ) - 0.3 );
    else if ( knitPattern == 3 ) a = 0.5 * step( 0.5, fract( q.x ) ) + 0.5 * step( 0.5, fract( q.y ) );
    else if ( knitPattern == 4 ) a = 1.0 - smoothstep( 0.26, 0.26 + w.x * 1.5, length( fract( q ) - 0.5 ) );
    else if ( knitPattern == 5 ) a = smoothstep( -w.y * 2.0, w.y * 2.0, abs( fract( q.y + abs( fract( q.x ) - 0.5 ) ) - 0.5 ) - 0.25 );
    else if ( knitPattern == 6 ) { vec2 c = fract( q ) - 0.5; a = 1.0 - smoothstep( -w.x, w.x, length( c ) - 0.18 - 0.12 * cos( 5.0 * atan( c.x, c.y ) ) ); }
    else if ( knitPattern == 7 ) { float line = floor( q.y * 2.0 ), k = mod( line, 4.0 ); vec2 c = vec2( abs( fract( q.x ) - 0.5 ), fract( q.y * 2.0 ) ); a = k < 0.5 ? step( 0.5, c.y ) : k < 1.5 ? step( abs( c.x * 2.0 - c.y ), 0.22 ) : k < 2.5 ? step( c.x + abs( c.y - 0.5 ) * 0.5, 0.2 ) : step( 0.25, c.x ) * step( c.y, 0.5 ); }
    return mix( knit, knitSecond, a );
  }`;

export const coatMaterials = () => {
  const uniforms = {
    from: number(new THREE.Vector3()), way: number(new THREE.Vector3(0, 0, 1)), wear: number(new THREE.Vector4()), main1: colour("#fff"), under: colour("#fff"), second: colour("#000"), points: colour("#000"), tip: colour("#fff"), face: colour("#000"), patch1: colour("#000"), hair: colour("#000"),
    inks: number(["#fff", "#111", "#ccb", "#222", "#f2ead6", "#d99", "#080606"].map((c) => new THREE.Color(c))), places: number(new THREE.Vector4()), underMuch: number(0), patternMuch: number(1), mask: number(0), size: number(1), many: number(6), eyePatch: number(0), headSize: number(0.1), pattern: number(0), eyeSpot: number(new THREE.Vector3()), eyeSpot2: number(new THREE.Vector3()),
    knit: colour("#c23b22"), knitSecond: colour("#fff"), knitMany: number(20), knitPattern: number(0), girth: number(0.2), thick: number(0.01), leather: number(0), boots: number(0), bootsColour: colour("#e8a90c"),
    swing: number(new THREE.Vector3()), coat: number(0), depth: number(0.5), layers: number(16), reach: number(0.02), mane: number(0), comb: number(0.7), hairs: number(300), curly: number(0), shine: number(0.3),
  };
  const VERTEX = `attribute vec4 zone; attribute vec4 stuff; attribute vec4 flow; uniform vec3 swing; uniform float thick, leather; ${SHARED}\n`;
  const PLACE = "#include <begin_vertex>\nrest = position; restUp = normal; vZone = zone; vStuff = stuff; vKind = stuff.x; vPart = flow.w * 3.175; float cloth = clothAt( position, vPart );";
  const skin = new THREE.MeshPhysicalMaterial({ roughness: 0.75, specularIntensity: 0.7 });
  skin.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX + shader.vertexShader.replace("#include <begin_vertex>", `${PLACE} transformed += normal * ( thick * smoothstep( 0.0, 0.6, cloth ) + leather * bootAt( vPart, zone.z ) ) + swing * stuff.w;`);
    shader.fragmentShader = `${SHARED} ${COLOURS} ${NORMALS} ${CLOTH} uniform int coat; uniform float depth, shine; uniform vec3 bootsColour; float wet; float woven; float boot; \n${shader.fragmentShader}`
      .replace("#include <map_fragment>", `
        int kind = int( vKind * 10.2 + 0.5 ); woven = clothAt( rest, vPart );
        vec3 own = coatAt(); float roots = vZone.x * 2.0;
        own *= mix( 1.0, mix( 1.0, 0.55, depth ), clamp( roots, 0.0, 1.0 ) );
        own = mix( own, inks[ kind ], vStuff.y );
        wet = kind == 1 ? vStuff.y : kind == 5 ? vStuff.y * 0.6 : 0.0;
        // A cuff round the top, and a dark sole.
        boot = bootAt( vPart, vZone.z );
        if ( boot > 0.5 ) { own = bootsColour * ( vZone.z < 1.045 - boots ? 0.72 : 1.0 ); if ( rest.y < 0.018 * size ) own = mix( vec3( 0.02 ), own, 0.12 ); wet = 0.0; }
        if ( woven > 0.5 ) { float t = along( rest ); own = knitted( vec2( atan( rest.x, rest.y - from.y ) * girth, t * size * 1.4 ) ); float edge = min( min( t - wear.x, wear.y - t ) * 1.0, ( rest.y - wear.z ) / size ); if ( edge < 0.035 ) own = knit * 0.82; }
        diffuseColor.rgb = own;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.28, wet ); if ( kind == 2 || kind == 3 ) roughnessFactor = mix( roughnessFactor, 0.42, vStuff.y ); if ( kind == 4 ) roughnessFactor = 0.25; if ( boot > 0.5 ) roughnessFactor = 0.34; if ( woven > 0.5 ) roughnessFactor = 0.95;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { float high = 0.0, strong = 1.0; vec3 q = rest / size;
          if ( woven > 0.5 ) { vec2 k = vec2( atan( rest.x, rest.y - from.y ) * girth, along( rest ) * size ) * 210.0 / size * 0.62; float t = along( rest ), edge = min( min( t - wear.x, wear.y - t ), ( rest.y - wear.z ) / size ); high = edge < 0.035 ? abs( sin( k.x * 0.8 ) ) * 0.004 * size : ( abs( sin( k.x + abs( fract( k.y * 0.32 ) - 0.5 ) * 2.2 ) ) * 0.6 + abs( sin( k.y ) ) * 0.4 ) * 0.003 * size; }
          else if ( boot > 0.5 ) high = 0.004 * size * step( 1.045 - boots, vZone.z );
          else if ( kind == 1 && vStuff.y > 0.5 ) high = cells3( q * 190.0 ).x * 0.0016 * size;
          else if ( coat == 4 || ( coat != 3 && vZone.x < 0.02 && vStuff.y < 0.5 ) ) high = ( cloud3( q * vec3( 26.0, 70.0, 26.0 ) ) * 0.6 + cloud3( q * 120.0 ) * 0.4 ) * 0.006 * size;
          else if ( coat == 3 && vStuff.y < 0.5 ) { vec3 f = cells3( q * vec3( 46.0, 46.0, 34.0 ) ); high = smoothstep( 0.0, 0.3, f.y - f.x ) * 0.0055 * size; }
          normal = bumped( normal, - vViewPosition, high, strong ); }`);
  };
  skin.customProgramCacheKey = () => "animal skin";

  // Many thin layers with holes cut out of them look like separate hairs from the side.
  const fur = new THREE.MeshStandardMaterial({ roughness: 0.78, envMapIntensity: 0.6, side: THREE.DoubleSide });
  fur.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `varying float vLayer; uniform float layers, reach, comb, mane; ${VERTEX}${shader.vertexShader}`.replace("#include <begin_vertex>", `${PLACE}
      vLayer = ( float( gl_InstanceID ) + 1.0 ) / layers; float grown = ( reach * zone.x * 2.0 + mane * stuff.z ) * ( 1.0 - smoothstep( 0.0, 0.5, cloth ) ) * ( 1.0 - bootAt( vPart, zone.z ) ), lie = pow( vLayer, 1.5 );
      transformed += normal * grown * ( vLayer * ( 1.0 - comb * 0.55 ) + 0.0 ) + flow.xyz * grown * lie * comb + swing * ( stuff.w + zone.x * vLayer * vLayer * 0.25 * min( 1.0, grown * 30.0 ) );`);
    shader.fragmentShader = `varying float vLayer; uniform float hairs, curly, reach, mane; uniform int coat; ${SHARED} ${COLOURS} \n${shader.fragmentShader}`.replace("#include <map_fragment>", `
      float grain = length( fwidth( rest ) ), dot1 = grain * hairs * 1.35, blur = smoothstep( 3.6, 1.1, ( reach * vZone.x * 2.0 + mane * vStuff.z ) / max( grain, 0.00001 ) );
      if ( vZone.x < 0.018 || clothAt( rest, vPart ) > 0.4 || bootAt( vPart, vZone.z ) > 0.5 ) discard;
      vec3 q = rest * hairs; q /= exp2( floor( max( 0.0, log2( max( dot1, 0.001 ) ) ) + toss3( floor( q * 0.09 ) ) ) ); if ( curly > 0.0 ) q += curly * ( vec3( cloud3( q * 0.22 + vLayer * 0.5 ), cloud3( q * 0.22 + 9.0 - vLayer * 0.5 ), cloud3( q * 0.22 + 17.0 ) ) - 0.5 ) * ( 2.0 + vLayer * 3.0 );
      vec3 cell = floor( q ); float own = toss3( cell ), own2 = fract( own * 57.31 ), own3 = fract( own * 91.77 );
      vec3 off = fract( q ) - 0.5 - ( vec3( own, own2, own3 ) - 0.5 ) * 0.5; off -= restUp * dot( off, restUp );
      float thin = coat == 2 ? 0.72 - 0.42 * vLayer : 0.56 - 0.44 * vLayer;
      // A coat that's only a few pixels thick on screen would sparkle, so its hairs run together.
      if ( vLayer > mix( 0.35 + 0.65 * own2, 0.6, blur ) || length( off ) * ( 1.0 - blur ) > thin ) discard;
      vec3 tint = coatAt(); if ( vStuff.y > 0.4 ) tint = mix( tint, inks[ int( vKind * 10.2 + 0.5 ) ], vStuff.y );
      diffuseColor.rgb = tint * mix( 0.5 + 0.58 * vLayer + 0.26 * ( own - 0.4 ), 0.86 + 0.14 * ( cloud3( rest / size * 34.0 ) - 0.5 ), blur );`);
  };
  fur.customProgramCacheKey = () => "animal fur";

  // Puts the colours of a look on both.
  const paint = (look, { size, L, W, D, R, face, joints }) => {
    const set = (name, value) => uniforms[name].value.set(value), { shape } = look;
    for (const [name, value] of Object.entries({ main1: look.main, under: look.under, second: look.second, points: look.points, tip: look.tip, face: look.face, patch1: look.patch, hair: look.hair, knit: look.jumperColour, knitSecond: look.jumperSecond, bootsColour: look.bootsColour })) set(name, value);
    [null, look.noseColour, look.horn, look.hoof, "#f2ead6", look.pink, null].forEach((value, i) => { if (value) uniforms.inks.value[i].set(value); });
    uniforms.places.value.set(look.socks, look.earTips, look.tailTip, 0);
    Object.assign(uniforms.size, { value: size });
    for (const name of ["underMuch", "patternMuch", "mask", "eyePatch", "boots", "shine"]) uniforms[name].value = look[name];
    uniforms.pattern.value = Math.max(0, PATTERNS.indexOf(look.pattern));
    uniforms.many.value = 15 - look.patternSize * 11.5;
    uniforms.headSize.value = R;
    uniforms.eyeSpot.value.copy(face.eyeWorld);
    uniforms.knitPattern.value = Math.max(0, WEAR.indexOf(look.jumperPattern));
    uniforms.knitMany.value = (26 - look.jumperSize * 20) / size;
    uniforms.girth.value = (W + D) * 0.25;
    uniforms.thick.value = 0.016 * size;
    uniforms.leather.value = shape.legThick * 0.32;
    uniforms.from.value.copy(joints.start);
    uniforms.way.value.copy(joints.way).divideScalar(L);
    uniforms.wear.value.set(0.27, look.stand === 2 ? 0.93 : 0.95, look.stand === 2 ? -1 : shape.legs * 0.52, look.jumper ? 1 : 0);
    const kind = { fur: 0, wool: 1, feathers: 2, scales: 3, skin: 4 }[look.coat] ?? 0, long1 = { fur: 0.012 + look.furLong ** 1.7 * 0.17, wool: 0.03 + look.furLong * 0.09, feathers: 0.014 + look.furLong * 0.03 }[look.coat] ?? 0;
    uniforms.coat.value = kind;
    uniforms.reach.value = long1 * size;
    uniforms.mane.value = ["horse", "mohawk", "lion"].includes(look.mane) || look.tailKind === "hair" || look.tailKind === "tuft" ? (0.012 + look.hairLong * 0.13) * size : 0;
    uniforms.comb.value = look.coat === "wool" ? 0.12 : look.furComb;
    uniforms.curly.value = look.coat === "wool" ? 1 : 0;
    uniforms.hairs.value = ({ fur: 265 - look.furLong * 120, wool: 120, feathers: 120 }[look.coat] ?? 200) / size;
    uniforms.depth.value = look.coat === "fur" || look.coat === "wool" ? 0.4 + look.furLong * 0.6 : 0.2;
    skin.roughness = { fur: 0.85, wool: 0.95, feathers: 0.8, scales: 0.55, skin: 0.62 }[look.coat] - look.shine * 0.25;
    fur.roughness = 0.92 - look.shine * 0.45;
    return long1 > 0 || uniforms.mane.value > 0;
  };
  return { skin, fur, uniforms, paint };
};

// An eye: white, coloured ring, pupil and a wet shine on top.
export const eyeMaterial = () => {
  const uniforms = { iris: colour("#6a3d18"), pupil: number(0), white: number(0), glow: number(0), wide: number(1) };
  const material = new THREE.MeshPhysicalMaterial({ roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.2 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `varying vec3 seen;\n${shader.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nseen = normalize( position );");
    shader.fragmentShader = `varying vec3 seen; uniform vec3 iris; uniform int pupil; uniform float white, glow, wide; float ring; \n${shader.fragmentShader}`.replace("#include <map_fragment>", `
      vec3 s = normalize( seen ); float far = acos( clamp( s.z, -1.0, 1.0 ) ), edge = mix( 1.12, 0.66, white ), turn = atan( s.y, s.x );
      float lines = 0.78 + 0.22 * sin( turn * 37.0 + sin( turn * 11.0 ) * 2.0 ) * smoothstep( 0.2, 0.5, far );
      vec2 hole = pupil == 1 ? vec2( 0.13 * wide, 0.62 ) : pupil == 2 ? vec2( 0.62, 0.2 * wide ) : vec2( 0.38 * wide );
      float dark = smoothstep( 1.0, 0.88, length( s.xy / max( hole, 0.01 ) ) ) * step( 0.0, s.z );
      ring = smoothstep( edge + 0.05, edge - 0.05, far );
      vec3 c = mix( vec3( 0.86, 0.83, 0.78 ), iris * lines * ( 0.55 + 0.75 * smoothstep( 0.25, 0.75, far / edge ) ), ring );
      c *= 1.0 - 0.75 * smoothstep( edge - 0.16, edge, far ) * ring;
      diffuseColor.rgb = mix( c, vec3( 0.006 ), dark ); ring *= 1.0 - dark;`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += iris * ring * glow * 5.0;");
  };
  material.customProgramCacheKey = () => "animal eye";
  material.userData.paint = (look) => { uniforms.iris.value.set(look.eyeColour); uniforms.pupil.value = Math.max(0, PUPILS.indexOf(look.pupil)); uniforms.white.value = look.eyeWhite; uniforms.glow.value = look.eyeGlow; };
  material.userData.uniforms = uniforms;
  return material;
};
