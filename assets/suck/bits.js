// Small things that fly about: dust, splashes, the stream into the vacuum, and rain.
import * as THREE from "./lib/three.js";

const MANY = 900;
export class Bits {
  constructor(scene) {
    this.next = 0;
    this.place = new Float32Array(MANY * 3);
    this.tint = new Float32Array(MANY * 4);
    this.size = new Float32Array(MANY);
    this.speed = new Float32Array(MANY * 3);
    this.left = new Float32Array(MANY);
    this.life = new Float32Array(MANY).fill(1);
    this.fall = new Float32Array(MANY);
    this.grow = new Float32Array(MANY);
    this.alpha = new Float32Array(MANY);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(this.place, 3));
    geometry.setAttribute("tint", new THREE.BufferAttribute(this.tint, 4));
    geometry.setAttribute("size", new THREE.BufferAttribute(this.size, 1));
    this.light = { value: 1 };
    this.points = new THREE.Points(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { light: this.light, tall: { value: 800 } },
      vertexShader: "attribute vec4 tint; attribute float size; uniform float tall; varying vec4 vTint; void main() { vTint = tint; vec4 p = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * p; gl_PointSize = min( 220.0, size * projectionMatrix[1][1] * tall / max( 0.1, -p.z ) ); }",
      fragmentShader: "varying vec4 vTint; uniform float light; void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0; float a = vTint.a * smoothstep( 1.0, 0.15, d ); if ( a < 0.004 ) discard; gl_FragColor = vec4( vTint.rgb * light, a ); }",
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);

    const drops = 7000, rain = new THREE.InstancedBufferGeometry();
    rain.setAttribute("position", new THREE.Float32BufferAttribute([-0.004, 0, 0, 0.004, 0, 0, 0, 0.5, 0], 3));
    const seeds = new Float32Array(drops * 4);
    for (let i = 0; i < seeds.length; i += 1) seeds[i] = Math.random();
    rain.setAttribute("seed", new THREE.InstancedBufferAttribute(seeds, 4));
    rain.instanceCount = drops;
    this.rainUniforms = { time: { value: 0 }, eye: { value: new THREE.Vector3() }, light: this.light };
    this.rain = new THREE.Mesh(rain, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.rainUniforms,
      vertexShader: `attribute vec4 seed; uniform float time; uniform vec3 eye; void main() {
        vec3 box = vec3( 26.0, 18.0, 26.0 ); vec3 p = seed.xyz * box - vec3( 0.0, time * ( 13.0 + seed.w * 5.0 ), 0.0 );
        p = mod( p - eye, box ) - box * 0.5 + eye;
        vec3 side = normalize( cross( vec3( 0.0, 1.0, 0.0 ), eye - p ) );
        gl_Position = projectionMatrix * viewMatrix * vec4( p + side * position.x + vec3( 0.04, 1.0, 0.0 ) * position.y, 1.0 ); }`,
      fragmentShader: "uniform float light; void main() { gl_FragColor = vec4( vec3( 0.75, 0.82, 0.9 ) * light, 0.3 ); }",
    }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.rain.renderOrder = 6;
    scene.add(this.rain);
  }

  add(x, y, z, vx, vy, vz, { colour = [1, 1, 1], alpha = 0.5, size = 0.1, life = 0.8, fall = 0, grow = 0 } = {}) {
    const i = this.next;
    this.next = (i + 1) % MANY;
    this.place.set([x, y, z], i * 3);
    this.speed.set([vx, vy, vz], i * 3);
    this.tint.set([...colour, alpha], i * 4);
    Object.assign(this, {});
    this.alpha[i] = alpha; this.size[i] = size; this.left[i] = this.life[i] = life; this.fall[i] = fall; this.grow[i] = grow;
  }

  burst(at, count, { speed = 2, up = 1, spread = 0.2, ...options } = {}) {
    for (let n = 0; n < count; n += 1) {
      const a = Math.random() * Math.PI * 2, s = Math.random() * speed;
      this.add(at.x + (Math.random() - 0.5) * spread, at.y + Math.random() * spread * 0.5, at.z + (Math.random() - 0.5) * spread, Math.cos(a) * s, Math.random() * up, Math.sin(a) * s, options);
    }
  }

  update(delta, camera, tall) {
    this.points.material.uniforms.tall.value = tall * 0.5;
    for (let i = 0; i < MANY; i += 1) {
      if (this.left[i] <= 0) continue;
      this.left[i] -= delta;
      const t = Math.max(0, this.left[i] / this.life[i]);
      this.speed[i * 3 + 1] -= this.fall[i] * delta;
      for (let k = 0; k < 3; k += 1) this.place[i * 3 + k] += this.speed[i * 3 + k] * delta;
      this.size[i] += this.grow[i] * delta;
      this.tint[i * 4 + 3] = this.alpha[i] * Math.min(1, t * 2);
      if (this.left[i] <= 0) this.size[i] = 0;
    }
    for (const name of ["position", "tint", "size"]) this.points.geometry.attributes[name].needsUpdate = true;
    this.rainUniforms.time.value = (this.rainUniforms.time.value + delta) % 1000;
    this.rainUniforms.eye.value.copy(camera.position);
  }
}
