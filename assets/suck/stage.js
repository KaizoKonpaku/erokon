// The camera, the light, the sky and the final look of the picture.
import * as THREE from "./lib/three.js";
import { here, loadPack, loadPicture } from "./files.js";

const SKIES = {
  day: { gain: 1.15, sun: 1, colour: null, around: 1.0, exposure: 1.06, fog: [0.5, 0.66, 0.86], thick: 0.0009, lamps: 0 },
  sunset: { gain: 0.62, sun: 3.6, colour: [1, 0.47, 0.2], around: 0.6, exposure: 1.08, white: 0.62, wash: [1.1, 0.88, 0.72], fog: [0.5, 0.33, 0.27], thick: 0.0011, lamps: 0.6, lift: 0.13 },
  cloudy: { gain: 0.95, sun: 0.7, colour: [1, 0.98, 0.94], around: 0.62, exposure: 1.0, fog: [0.62, 0.65, 0.68], thick: 0.0028, lamps: 0 },
  night: { gain: 0.16, sun: 0.8, colour: [0.55, 0.7, 1], around: 0.13, exposure: 1.45, fog: [0.018, 0.026, 0.045], thick: 0.0016, lamps: 1, from: [0.45, 0.6, 0.5] },
};

export const QUALITY = {
  low: { pixels: 0.75, shadow: 1024, reach: 40, ao: 0, bloom: false, grass: 9000, trees: "far", people: 4, smooth: false },
  medium: { pixels: 1, shadow: 2048, reach: 50, ao: 1, bloom: true, grass: 26000, trees: "near", people: 7, smooth: true },
  high: { pixels: 1.5, shadow: 4096, reach: 62, ao: 2, bloom: true, grass: 80000, trees: "near", people: 10, smooth: true },
  ultra: { pixels: 2, shadow: 8192, reach: 80, ao: 3, bloom: true, grass: 130000, trees: "near", people: 16, smooth: true },
};

const GRADE = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, under: { value: 0 }, sharp: { value: 0.22 }, pixel: { value: new THREE.Vector2() }, streak: { value: 0 } },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }",
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float time; uniform float under; uniform float sharp; uniform vec2 pixel; uniform float streak;
    void main() {
      vec2 at = vUv; vec2 out2 = vUv - 0.5;
      if ( under > 0.0 ) at += under * 0.004 * vec2( sin( at.y * 22.0 + time * 1.7 ), cos( at.x * 19.0 + time * 1.4 ) );
      vec3 c = texture2D( tDiffuse, at ).rgb;
      if ( streak > 0.01 ) { vec3 s = vec3( 0.0 ); for ( int i = 0; i < 7; i ++ ) s += texture2D( tDiffuse, at - out2 * streak * 0.012 * float( i ) ).rgb; c = mix( c, s / 7.0, smoothstep( 0.1, 0.6, length( out2 ) ) ); }
      vec3 near = ( texture2D( tDiffuse, at + vec2( pixel.x, 0 ) ).rgb + texture2D( tDiffuse, at - vec2( pixel.x, 0 ) ).rgb + texture2D( tDiffuse, at + vec2( 0, pixel.y ) ).rgb + texture2D( tDiffuse, at - vec2( 0, pixel.y ) ).rgb ) * 0.25;
      c += ( c - near ) * sharp;
      c = mix( c, c * vec3( 0.25, 0.62, 0.78 ) + vec3( 0.0, 0.05, 0.08 ), under );
      float grey = dot( c, vec3( 0.25, 0.65, 0.1 ) );
      c = mix( vec3( grey ), c, 1.3 );
      c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.45 );
      c *= 1.0 - dot( out2, out2 ) * 0.36;
      c += ( fract( sin( dot( vUv + fract( time ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5 ) * 0.012;
      gl_FragColor = vec4( c, 1.0 );
    }`,
};

export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
    const { renderer } = this;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.AgXToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.08, 1600);
    this.scene.add(this.camera);
    this.sun = new THREE.DirectionalLight("#fff", 1);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);
    this.scene.fog = new THREE.FogExp2("#9fb6c8", 0.001);
    this.lamps = [];
    this.skies = new Map();

    this.skyUniforms = { picture: { value: null }, gain: { value: 1 }, haze: { value: new THREE.Color() }, white: { value: 0.9 }, wash: { value: new THREE.Vector3(1, 1, 1) } };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1300, 64, 40),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: this.skyUniforms,
        vertexShader: "varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }",
        fragmentShader: `varying vec3 way; uniform sampler2D picture; uniform float gain; uniform vec3 haze; uniform float white; uniform vec3 wash;
          void main() {
            vec3 d = normalize( way );
            vec2 at = vec2( atan( d.z, d.x ) / 6.2831853 + 0.5, 1.0 - ( 0.5 - asin( d.y ) / 3.14159265 ) / 0.54 );
            vec3 c = textureGrad( picture, vec2( at.x, max( at.y, 0.004 ) ), dFdx( way.xy ) * 0.00012, dFdy( way.xy ) * 0.00012 ).rgb;
            float top = max( c.r, max( c.g, c.b ) );
            c *= wash * gain / ( 1.06 - white * top * top );
            gl_FragColor = vec4( mix( haze, c, smoothstep( -0.03, 0.035, d.y ) ), 1.0 );
          }`,
      }),
    );
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.scene.add(this.dome);

    this.composer = new THREE.EffectComposer(renderer);
    this.composer.renderTarget1.samples = this.composer.renderTarget2.samples = 0;
    this.plain = new THREE.RenderPass(this.scene, this.camera);
    this.ao = new THREE.N8AOPass(this.scene, this.camera, 100, 100);
    Object.assign(this.ao.configuration, { aoRadius: 1.4, distanceFalloff: 0.6, intensity: 2.6, gammaCorrection: false, halfRes: true, depthAwareUpsampling: true });
    this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(100, 100), 0.1, 0.5, 3.4);
    this.output = new THREE.OutputPass();
    this.smooth = new THREE.SMAAPass();
    this.grade = new THREE.ShaderPass(GRADE);
    for (const pass of [this.plain, this.ao, this.bloom, this.output, this.smooth, this.grade]) this.composer.addPass(pass);
    this.setQuality("high");
  }

  setQuality(name) {
    this.quality = name;
    const level = (this.level = QUALITY[name]);
    const shadow = this.sun.shadow;
    shadow.mapSize.setScalar(Math.min(level.shadow, this.renderer.capabilities.maxTextureSize));
    shadow.map?.dispose();
    shadow.map = null;
    Object.assign(shadow.camera, { left: -level.reach, right: level.reach, top: level.reach, bottom: -level.reach, near: 1, far: 420 });
    shadow.camera.updateProjectionMatrix();
    this.ao.enabled = level.ao > 0;
    this.plain.enabled = !this.ao.enabled;
    if (level.ao) this.ao.setQualityMode(["", "Performance", "Medium", "High"][level.ao]);
    this.bloom.enabled = level.bloom;
    this.smooth.enabled = level.smooth;
    this.scale = 1;
    this.resize();
  }

  // Gets something new ready before it's in the picture, so nothing stutters when it turns up.
  async warm(object) {
    const { renderer, composer, camera, scene } = this, before = renderer.getRenderTarget();
    renderer.setRenderTarget(composer.renderTarget1);
    const ready = renderer.compileAsync(object, camera, scene).catch(() => {});
    renderer.setRenderTarget(before);
    await Promise.race([ready, new Promise((go) => { setTimeout(go, 3000); })]);
  }

  resize() {
    const { clientWidth, clientHeight } = this.renderer.domElement.parentElement;
    const w = Math.max(1, clientWidth), h = Math.max(1, clientHeight);
    const pixels = Math.min(devicePixelRatio, this.level.pixels) * this.scale;
    this.renderer.setPixelRatio(pixels);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pixels);
    this.composer.setSize(w, h);
    this.grade.uniforms.pixel.value.set(1 / (w * pixels), 1 / (h * pixels));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  async loadSky(name) {
    if (!this.skies.has(name)) {
      this.skies.set(name, (async () => {
        const [pack, picture, suns] = await Promise.all([loadPack(`sky/${name}.gz`), loadPicture(`sky/${name}.webp`), (this.suns ??= fetch(here("sky/suns.json")).then((r) => r.json()))]);
        picture.wrapS = THREE.RepeatWrapping;
        picture.anisotropy = 4;
        const { width, height, px } = pack;
        const data = new Uint16Array(width * height * 4);
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            const from = (y * width + x) * 4, to = ((height - 1 - y) * width + x) * 4, scale = 2 ** (px[from + 3] - 136);
            for (let k = 0; k < 3; k += 1) data[to + k] = THREE.DataUtils.toHalfFloat(Math.min(60000, px[from + k] * scale));
            data[to + 3] = 15360;
          }
        }
        const around = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType, THREE.EquirectangularReflectionMapping);
        around.magFilter = around.minFilter = THREE.LinearFilter;
        around.needsUpdate = true;
        const maker = new THREE.PMREMGenerator(this.renderer);
        const environment = maker.fromEquirectangular(around).texture;
        maker.dispose();
        around.dispose();
        return { picture, environment, sun: suns[name] };
      })());
    }
    return this.skies.get(name);
  }

  async setSky(name) {
    const { picture, environment, sun } = await this.loadSky(name);
    const look = SKIES[name];
    this.sky = name;
    this.skyUniforms.picture.value = picture;
    this.skyUniforms.gain.value = look.gain;
    this.skyUniforms.white.value = look.white ?? 0.9;
    this.skyUniforms.wash.value.set(...(look.wash ?? [1, 1, 1]));
    this.skyUniforms.haze.value.setRGB(...look.fog);
    this.scene.environment = environment;
    this.scene.environmentIntensity = look.around;
    this.scene.fog.color.setRGB(...look.fog);
    this.scene.fog.density = look.thick;
    const strong = look.colour ? look.sun : Math.max(...sun.light);
    this.sun.color.setRGB(...(look.colour ?? sun.light.map((part) => part / strong)));
    this.sun.intensity = strong;
    this.sunWay = new THREE.Vector3(...(look.from ?? sun.dir));
    if (look.lift) this.sunWay.y = look.lift;
    this.sunWay.normalize();
    this.renderer.toneMappingExposure = look.exposure;
    this.lampLight = look.lamps;
    for (const lamp of this.lamps) lamp.intensity = look.lamps * lamp.userData.power;
    this.onSky?.(name, look);
  }

  // Keeps the sharp part of the shadows around the player.
  aimSun(centre) {
    const { reach, shadow } = this.level;
    const texel = (reach * 2) / shadow;
    const side = new THREE.Vector3(0, 1, 0).cross(this.sunWay).normalize(), up = this.sunWay.clone().cross(side);
    const a = Math.round(centre.dot(side) / texel) * texel, b = Math.round(centre.dot(up) / texel) * texel, c = centre.dot(this.sunWay);
    this.sun.target.position.copy(side).multiplyScalar(a).addScaledVector(up, b).addScaledVector(this.sunWay, c);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunWay, 200);
  }

  render(delta) {
    this.grade.uniforms.time.value = (this.grade.uniforms.time.value + delta) % 100;
    this.grade.uniforms.under.value += ((this.camera.position.y < -0.05 ? 1 : 0) - this.grade.uniforms.under.value) * Math.min(1, delta * 8);
    this.dome.position.copy(this.camera.position);
    this.composer.render(delta);
  }
}
