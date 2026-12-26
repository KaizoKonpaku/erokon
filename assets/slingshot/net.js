// Connects browsers to each other. A free public server helps them find each other, and after that everything goes straight from one browser to the next.
const HELPER = "wss://0.peerjs.com/peerjs?key=peerjs", VERSION = "1.5.4", FINDERS = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
// Nothing that looks like something else, so a code can be read out loud.
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const PIECE = 14000, MOST_TEXT = 5_000_000, MOST_FILE = 32_000_000;
export const MOST = 8;

const random = (count) => Array.from(crypto.getRandomValues(new Uint8Array(count)), (n) => LETTERS[n % LETTERS.length]).join("");
export const newCode = () => random(5);
export const cleanCode = (text) => { const code = String(text ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8); return code.length >= 4 ? code : ""; };
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

// ---- finding each other
class Helper {
  constructor(id) { Object.assign(this, { id, token: random(14).toLowerCase() }); }
  open() {
    return new Promise((done, fail) => {
      const socket = new WebSocket(`${HELPER}&id=${this.id}&token=${this.token}&version=${VERSION}`);
      let settled = false;
      const finish = (problem) => { if (settled) return; settled = true; clearTimeout(timer); if (problem) { this.close(); fail(new Error(problem)); } else done(); }, timer = setTimeout(() => finish("slow"), 12000);
      this.socket = socket;
      socket.addEventListener("message", ({ data }) => {
        let message;
        try { message = JSON.parse(data); } catch { return; }
        if (message.type === "OPEN") finish();
        else if (message.type === "ID-TAKEN") finish("taken");
        else if (message.type === "ERROR" || message.type === "INVALID-KEY") finish("busy");
        else this.onMessage?.(message);
      });
      socket.addEventListener("error", () => finish("offline"));
      socket.addEventListener("close", () => { clearInterval(this.beat); if (settled && !this.closed) this.onLost?.(); finish("offline"); });
      this.beat = setInterval(() => this.send({ type: "HEARTBEAT" }), 5000);
    });
  }
  send(message) { if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(message)); }
  close() { this.closed = true; clearInterval(this.beat); this.socket?.close(); }
}
// The same thing for two tabs of one browser, without any server.
class Nearby {
  constructor(id) { this.id = id; }
  async open() {
    const channel = this.channel = new BroadcastChannel("slingshot rooms");
    let taken = false;
    channel.onmessage = ({ data }) => {
      if (data.type === "WHO") { if (data.dst === this.id) channel.postMessage({ type: "HERE", src: this.id, dst: this.id }); }
      else if (data.type === "HERE") { if (data.dst === this.id) taken = true; }
      else if (data.dst === this.id) this.onMessage?.(data);
    };
    channel.postMessage({ type: "WHO", dst: this.id });
    await wait(150);
    if (taken) { this.close(); throw new Error("taken"); }
  }
  send(message) { if (message.dst) this.channel.postMessage({ ...message, src: this.id }); }
  close() { this.channel?.close(); }
}

// ---- one browser to another
class Link {
  constructor({ signal, other, alone, on }) {
    Object.assign(this, { signal, other, on, early: [], chain: Promise.resolve(), out: [], parts: new Map(), files: new Map(), heard: performance.now(), born: performance.now(), rtt: 0.08, open: false, tickets: 0, samples: [], ticket: `dc_${random(10).toLowerCase()}` });
    const pc = this.pc = new RTCPeerConnection({ iceServers: alone ? [] : FINDERS });
    this.sure = pc.createDataChannel("sure", { negotiated: true, id: 1 });
    this.quick = pc.createDataChannel("quick", { negotiated: true, id: 2, ordered: false, maxRetransmits: 0 });
    for (const channel of [this.sure, this.quick]) {
      channel.binaryType = "arraybuffer";
      channel.addEventListener("open", () => { if (!this.open && this.sure.readyState === "open" && this.quick.readyState === "open") { this.open = true; this.heard = performance.now(); this.ping(); on.open(this); } });
      channel.addEventListener("close", () => this.drop());
    }
    this.sure.bufferedAmountLowThreshold = 60000;
    this.sure.addEventListener("bufferedamountlow", () => this.pump());
    this.sure.addEventListener("message", ({ data }) => this.take(data));
    this.quick.addEventListener("message", ({ data }) => { this.heard = performance.now(); if (data instanceof ArrayBuffer && data.byteLength < 2000) on.quick(this, data); });
    pc.addEventListener("icecandidate", ({ candidate }) => { if (candidate) this.send("CANDIDATE", { candidate: candidate.toJSON() }); });
    pc.addEventListener("connectionstatechange", () => { if (["failed", "closed"].includes(pc.connectionState)) this.drop(); });
  }

  // The server only passes on messages that look exactly like PeerJS wrote them.
  send(type, payload) { const { ticket } = this; this.signal.send({ type, dst: this.other, payload: { ...payload, type: "data", connectionId: ticket, ...(type === "OFFER" ? { label: ticket, reliable: true, serialization: "binary" } : {}) } }); }
  async call() { const { pc } = this; await pc.setLocalDescription(await pc.createOffer()); this.send("OFFER", { sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); }
  hear(message) { this.chain = this.chain.then(() => this.answer(message)).catch((problem) => console.warn("room", problem)); }
  async answer({ type, payload }) {
    const { pc } = this;
    if (type === "CANDIDATE") { if (pc.remoteDescription) await pc.addIceCandidate(payload.candidate).catch(() => {}); else this.early.push(payload.candidate); return; }
    if (type !== "OFFER" && type !== "ANSWER") return;
    await pc.setRemoteDescription(payload.sdp);
    for (const candidate of this.early.splice(0)) await pc.addIceCandidate(candidate).catch(() => {});
    if (type === "OFFER") { this.ticket = String(payload.connectionId ?? this.ticket).slice(0, 40); await pc.setLocalDescription(await pc.createAnswer()); this.send("ANSWER", { sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); }
  }

  // ---- sending
  // Long texts and files go in small pieces, and wait whenever the line is full.
  say(message) {
    if (this.sure.readyState !== "open") return;
    const text = JSON.stringify(message);
    if (text.length <= PIECE) { this.sure.send(text); return; }
    const ticket = (this.tickets += 1), count = Math.ceil(text.length / PIECE);
    for (let i = 0; i < count; i += 1) this.out.push(`~${ticket},${i},${count}:${text.slice(i * PIECE, (i + 1) * PIECE)}`);
    this.pump();
  }
  file(name, bytes) {
    const ticket = (this.tickets += 1), size = bytes.byteLength, label = new TextEncoder().encode(name).slice(0, 60);
    for (let from = 0; from < size; from += PIECE) {
      const part = new Uint8Array(bytes, from, Math.min(PIECE, size - from)), piece = new Uint8Array(13 + label.length + part.length), view = new DataView(piece.buffer);
      view.setUint32(0, ticket);
      view.setUint32(4, from);
      view.setUint32(8, size);
      piece[12] = label.length;
      piece.set(label, 13);
      piece.set(part, 13 + label.length);
      this.out.push(piece);
    }
    this.pump();
  }
  pump() { while (this.out.length && this.sure.readyState === "open" && this.sure.bufferedAmount < 260000) this.sure.send(this.out.shift()); }
  rush(buffer) { if (this.quick.readyState === "open" && this.quick.bufferedAmount < 40000) this.quick.send(buffer); }

  // ---- hearing
  take(data) {
    this.heard = performance.now();
    if (typeof data !== "string") { this.takeFile(new Uint8Array(data)); return; }
    let text = data;
    if (text[0] === "~") {
      const cut = text.indexOf(":"), [ticket, i, count] = text.slice(1, cut).split(",").map(Number);
      if (!(count > 0 && count * PIECE < MOST_TEXT && i < count)) return;
      const pieces = this.parts.get(ticket) ?? [];
      pieces[i] = text.slice(cut + 1);
      this.parts.set(ticket, pieces);
      if (pieces.filter((piece) => piece !== undefined).length < count) return;
      this.parts.delete(ticket);
      text = pieces.join("");
    }
    let message;
    try { message = JSON.parse(text); } catch { return; }
    if (!message || typeof message !== "object") return;
    if (message.t === "ping") this.say({ t: "pong", a: message.a, b: performance.now() });
    else if (message.t === "pong") this.pong(message);
    else this.on.message(this, message);
  }
  takeFile(piece) {
    if (piece.length < 14) return;
    const view = new DataView(piece.buffer, piece.byteOffset), ticket = view.getUint32(0), from = view.getUint32(4), size = view.getUint32(8), name = new TextDecoder().decode(piece.subarray(13, 13 + piece[12])), part = piece.subarray(13 + piece[12]);
    if (size > MOST_FILE || from + part.length > size) return;
    // Nobody sends anything that wasn't asked for.
    if (!this.files.has(ticket) && (this.files.size > 5 || !this.on.wants?.(name))) return;
    const one = this.files.get(ticket) ?? { bytes: new Uint8Array(size), got: 0 };
    this.files.set(ticket, one);
    if (one.bytes.length !== size) return;
    one.bytes.set(part, from);
    one.got += part.length;
    if (one.got >= size) { this.files.delete(ticket); this.on.file(this, name, one.bytes.buffer); }
  }

  // ---- time. The clock of whoever made the room counts for everyone.
  ping() { this.say({ t: "ping", a: performance.now() }); }
  pong({ a, b }) {
    const now = performance.now(), rtt = now - a;
    if (!(rtt >= 0 && rtt < 5000 && Number.isFinite(b))) return;
    this.samples.push({ rtt, ahead: b + rtt / 2 - now });
    if (this.samples.length > 9) this.samples.shift();
    const best = this.samples.reduce((one, two) => (two.rtt < one.rtt ? two : one));
    this.rtt = best.rtt / 1000;
    this.ahead = best.ahead;
  }
  drop() { if (this.gone) return; this.gone = true; this.pc.close(); this.on.close(this); }
}

// ---- a room. Whoever makes it is in the middle, and passes everything on.
export class Net {
  // on: join(id), leave(id), message(from, message), quick(buffer), wants(name), file(from, name, bytes), lost(why)
  // Every game has its own rooms, told apart by how their addresses start.
  constructor(on, { alone = false, rooms = "pouch9-" } = {}) { Object.assign(this, { on, alone, rooms, links: new Map(), me: 1, code: "", isHost: false, next: 2 }); this.timer = setInterval(() => this.look(), 1000); }
  get now() { return performance.now() + (this.isHost ? 0 : this.links.get(1)?.ahead ?? 0); }
  line(id) { return this.links.get(id)?.rtt ?? 0; }
  signalFor(id) { return this.alone ? new Nearby(id) : new Helper(id); }

  async host(code = newCode()) {
    this.isHost = true;
    for (let tries = 0; ; tries += 1) {
      this.code = tries ? newCode() : code;
      this.signal = this.signalFor(this.rooms + this.code);
      try { await this.signal.open(); break; } catch (problem) { if (problem.message !== "taken" || tries > 3) throw problem; }
    }
    this.listen();
    return this.code;
  }
  listen() {
    const { signal } = this, callers = this.callers ??= new Map();
    signal.onMessage = (message) => {
      const { src, type } = message;
      if (type === "OFFER" && !callers.has(src)) {
        const link = new Link({ signal, other: src, alone: this.alone, on: { ...this.wires(), open: (one) => this.welcome(one), close: (one) => { callers.delete(src); this.away(one); } } });
        callers.set(src, link);
      }
      callers.get(src)?.hear(message);
    };
    // Without the server nobody new can come in, so it's tried again every now and then.
    signal.onLost = async () => { while (!this.closed) { await wait(4000); if (this.closed) return; const again = this.signalFor(this.rooms + this.code); again.token = signal.token; try { await again.open(); this.signal = again; this.listen(); return; } catch { /* later */ } } };
  }
  welcome(link) {
    if (this.links.size >= MOST - 1 - (this.taken?.() ?? 0)) { link.say({ t: "full" }); setTimeout(() => link.drop(), 800); return; }
    const id = this.next;
    this.next += 1;
    link.id = id;
    this.links.set(id, link);
    link.say({ t: "you", id });
    this.on.join(id);
  }
  away(link) { if (!link.id || !this.links.delete(link.id)) return; if (this.isHost) this.on.leave(link.id); else this.lost("gone"); }

  async join(code) {
    this.code = code;
    this.signal = this.signalFor(`${this.rooms}${code}-${random(9).toLowerCase()}`);
    await this.signal.open();
    await new Promise((done, fail) => {
      // A room that answers but can't be reached: some networks don't let two browsers talk to each other.
      let found = false;
      const lost = () => (found ? "blocked" : "nobody"), timer = setTimeout(() => { const why = lost(); link.drop(); fail(new Error(why)); }, 20000), end = (problem) => { clearTimeout(timer); if (problem) { this.signal.close(); fail(new Error(problem)); } else done(); };
      const link = new Link({ signal: this.signal, other: this.rooms + code, alone: this.alone, on: { ...this.wires(), open: () => {}, message: (one, message) => {
        if (message.t === "you") { this.me = message.id; link.id = 1; this.links.set(1, link); end(); }
        else if (message.t === "full") end("full");
        else this.arrive(link, message);
      }, close: () => { end(lost()); this.away(link); } } });
      this.signal.onMessage = (message) => { if (message.type === "EXPIRE") end("nobody"); else if (message.src === this.rooms + code) { found = true; link.hear(message); } };
      link.call().catch(() => end("offline"));
    });
    // From here on the server isn't needed any more.
    setTimeout(() => this.signal.close(), 9000);
  }

  wires() { return { message: (link, message) => this.arrive(link, message), quick: (link, buffer) => this.pass(link, buffer), wants: (name) => this.on.wants?.(name), file: (link, name, bytes) => this.on.file?.(link.id, name, bytes) }; }
  arrive(link, message) {
    if (!link.id) return;
    // Nobody can pretend to be someone else.
    if (this.isHost) message.from = link.id;
    const { to } = message;
    if (this.isHost && to !== 1) {
      if (to) { this.links.get(to)?.say(message); return; }
      for (const [id, other] of this.links) if (id !== link.id) other.say(message);
    }
    this.on.message(message.from ?? 1, message);
  }
  pass(link, buffer) {
    if (!link.id || buffer.byteLength < 6) return;
    if (this.isHost) { new Uint8Array(buffer)[0] = link.id; for (const [id, other] of this.links) if (id !== link.id) other.rush(buffer); }
    this.on.quick(buffer);
  }

  // To everyone else, or only to one of them.
  say(message, to) {
    const full = { ...message, from: this.me, ...(to ? { to } : {}) };
    if (!this.isHost) { this.links.get(1)?.say(full); return; }
    if (to) this.links.get(to)?.say(full); else for (const link of this.links.values()) link.say(full);
  }
  rush(buffer) { for (const link of this.links.values()) link.rush(buffer); }
  file(name, bytes, to = 1) { this.links.get(to)?.file(name, bytes); }

  look() {
    const now = performance.now();
    for (const link of [...this.links.values()]) { if (now - link.heard > 14000) link.drop(); else link.ping(); }
    for (const link of this.callers?.values() ?? []) if (!link.open && now - link.born > 30000) link.drop();
  }
  lost(why) { if (this.closed) return; this.close(); this.on.lost?.(why); }
  // Told first, so it doesn't look as if the whole room had closed.
  kick(id) { const link = this.links.get(id); if (!link) return; link.say({ t: "shut", why: "away" }); setTimeout(() => link.drop(), 400); }
  close() { this.closed = true; clearInterval(this.timer); this.signal?.close(); for (const link of [...this.links.values()]) { link.id = 0; link.drop(); } this.links.clear(); }
}
