// Draws a picture as if it were jelly. Each hit shoves the picture sideways where it
// lands and sends a ripple outwards, and both die away until the picture is itself again.
// Positions run from 0 to 1 along the picture's longest side.
const MOST_HITS = 6;
const HIT_SECONDS = 1.8;

const VERTEX = `
  attribute vec2 corner;
  uniform vec2 extent;
  varying vec2 place;
  void main() {
    place = corner * extent;
    gl_Position = vec4(corner.x * 2.0 - 1.0, 1.0 - corner.y * 2.0, 0.0, 1.0);
  }
`;

const FRAGMENT = `
  precision highp float;
  uniform sampler2D picture;
  uniform vec2 extent;
  uniform vec4 hits[${MOST_HITS}];   // x, y, radius, seconds since it landed
  uniform vec2 forces[${MOST_HITS}]; // which way it pushes, how hard
  varying vec2 place;

  void main() {
    vec2 moved = vec2(0.0);
    for (int i = 0; i < ${MOST_HITS}; i++) {
      float force = forces[i].y;
      if (force == 0.0) continue;
      float radius = hits[i].z;
      float age = hits[i].w;
      vec2 away = place - hits[i].xy;
      float far = length(away);

      float shove = cos(21.0 * age) * exp(-4.2 * age) * (1.0 - exp(-70.0 * age));
      moved += vec2(forces[i].x, -0.18) * shove * force * radius * 0.42
        * exp(-1.2 * far * far / (radius * radius));

      float front = (far - 1.1 * age) / radius;
      float ripple = sin(8.0 * front) * exp(-2.0 * front * front) * exp(-2.6 * age);
      moved += away / max(far, 0.0001) * ripple * force * radius * 0.05;
    }

    // Past an edge, mirror the picture instead of smearing its last row of pixels.
    vec2 spot = abs((place - moved) / extent);
    spot = 1.0 - abs(1.0 - spot);
    gl_FragColor = texture2D(picture, spot);
  }
`;

export class Jelly {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext("webgl");
    if (!this.gl) throw new Error("no webgl");
    this.longestSide = Math.min(2400, this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE));
    this.hits = [];

    // Phones can drop the graphics context while the page is in the background.
    canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => {
      if (!this.picture) return;
      this.made = null;
      this.prepare();
      this.draw(performance.now());
    });
  }

  load(picture) {
    const longest = Math.max(picture.width, picture.height);
    this.picture = picture;
    this.width = picture.width / longest;
    this.height = picture.height / longest;
    this.hits = [];
    this.canvas.width = picture.width;
    this.canvas.height = picture.height;
    this.prepare();
    this.draw(performance.now());
  }

  prepare() {
    const { gl } = this;
    // What the picture before this one needed.
    if (this.made) {
      gl.deleteBuffer(this.made.buffer);
      gl.deleteTexture(this.made.texture);
      gl.deleteProgram(this.made.program);
    }
    const program = gl.createProgram();
    const buffer = gl.createBuffer();
    const texture = gl.createTexture();
    this.made = { program, buffer, texture };
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);

    const corner = gl.getAttribLocation(program, "corner");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.picture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

    this.hitsAt = gl.getUniformLocation(program, "hits");
    this.forcesAt = gl.getUniformLocation(program, "forces");
    gl.uniform2f(gl.getUniformLocation(program, "extent"), this.width, this.height);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  // `push` is -1 for a hit that moves left and 1 for one that moves right.
  hit({ x, y, radius, push, strength }) {
    this.hits.push({ x, y, radius, push, strength, landedAt: performance.now() });
    if (this.hits.length > MOST_HITS) this.hits.shift();
  }

  // Returns whether anything is still moving.
  draw(now) {
    const { gl } = this;
    // A frame's time can be a touch earlier than the hit that asked for it.
    const age = (hit) => Math.max(0, now - hit.landedAt) / 1000;
    this.hits = this.hits.filter((hit) => age(hit) < HIT_SECONDS);

    const hits = new Float32Array(MOST_HITS * 4);
    const forces = new Float32Array(MOST_HITS * 2);
    this.hits.forEach((hit, i) => {
      // Fade the last bit out, so the picture never jumps back into place.
      const ending = Math.min(1, (HIT_SECONDS - age(hit)) / 0.4);
      hits.set([hit.x, hit.y, hit.radius, age(hit)], i * 4);
      forces.set([hit.push, hit.strength * ending], i * 2);
    });
    gl.uniform4fv(this.hitsAt, hits);
    gl.uniform2fv(this.forcesAt, forces);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.hits.length > 0;
  }
}
