// Paper with hills in it. The part of the picture on a hill looks closer, and light from above shows
// which way it slopes. Everything is measured in pixels of the page.
import { holdStill } from "../site.js";
const MOST_HILLS = 12;
const MOST_WAVES = 4;

const VERTEX = `
  attribute vec2 corner;
  uniform vec2 size;
  varying vec2 place;
  void main() {
    place = corner * size;
    gl_Position = vec4(corner.x * 2.0 - 1.0, 1.0 - corner.y * 2.0, 0.0, 1.0);
  }
`;

const FRAGMENT = `
  precision highp float;
  uniform sampler2D picture;
  uniform vec2 size;
  uniform vec2 shine;                // how much light and shade there is
  uniform vec4 hills[${MOST_HILLS}]; // x, y, radius, how high from -1 to 1
  uniform vec4 waves[${MOST_WAVES}]; // x, y, how far it got, how high
  varying vec2 place;

  void main() {
    vec2 from = place;
    vec2 slope = vec2(0.0);
    for (int i = 0; i < ${MOST_HILLS}; i++) {
      vec4 hill = hills[i];
      if (hill.w == 0.0) continue;
      vec2 away = (place - hill.xy) / hill.z;
      float inside = max(0.0, 1.0 - dot(away, away));
      from -= away * hill.z * 0.78 * hill.w * inside * inside;
      slope += away * inside * hill.w * 1.9;
    }
    for (int i = 0; i < ${MOST_WAVES}; i++) {
      vec4 wave = waves[i];
      if (wave.w == 0.0) continue;
      vec2 away = place - wave.xy;
      float far = length(away);
      float front = (far - wave.z) / 70.0;
      float high = wave.w * exp(-front * front);
      vec2 way = away / max(far, 1.0);
      from -= way * high * 22.0;
      slope += way * front * high * 1.6;
    }
    vec4 colour = texture2D(picture, from / size);
    float light = dot(slope, vec2(-0.5, -0.86));
    colour.rgb = mix(colour.rgb, vec3(1.0), clamp(light, 0.0, 1.0) * shine.x);
    colour.rgb = mix(colour.rgb, vec3(0.0), clamp(-light, 0.0, 1.0) * shine.y);
    gl_FragColor = colour;
  }
`;

export class Hills {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext("webgl", { alpha: false });
    if (!this.gl) throw new Error("no webgl");
    this.longestSide = Math.min(4096, this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE));
    this.hills = new Float32Array(MOST_HILLS * 4);
    this.waves = new Float32Array(MOST_WAVES * 4);
    // Phones can drop the graphics context while the page is in the background.
    holdStill(canvas, () => this.last && this.draw(...this.last));
    canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => {
      this.prepare();
      if (this.picture) this.show(this.picture, this.width, this.height);
    });
    this.prepare();
  }

  prepare() {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [name, value] of [
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    ]) {
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    }
    this.at = Object.fromEntries(
      ["size", "shine", "hills", "waves"].map((name) => [name, gl.getUniformLocation(program, name)]),
    );
  }

  // `picture` is what's printed on the paper, and the rest is how large that is on the page.
  show(picture, width, height) {
    const { gl, canvas, at } = this;
    Object.assign(this, { picture, width, height });
    if (canvas.width !== picture.width || canvas.height !== picture.height) {
      canvas.width = picture.width;
      canvas.height = picture.height;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.uniform2f(at.size, width, height);
    // White on black needs less light than black on white needs shade.
    const isDark = matchMedia("(prefers-color-scheme: dark)").matches;
    gl.uniform2f(at.shine, isDark ? 0.2 : 0.75, isDark ? 0.7 : 0.3);
  }

  // Lists of [x, y, radius, how high] and [x, y, how far it got, how high].
  draw(hills, waves = []) {
    this.last = [hills, waves];
    const { gl, at } = this;
    this.hills.fill(0);
    this.waves.fill(0);
    hills.slice(0, MOST_HILLS).forEach((hill, i) => this.hills.set(hill, i * 4));
    waves.slice(-MOST_WAVES).forEach((wave, i) => this.waves.set(wave, i * 4));
    gl.uniform4fv(at.hills, this.hills);
    gl.uniform4fv(at.waves, this.waves);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
