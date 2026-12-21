// Pictures drawn on people: tattoos on skin and prints on shirts.
import * as THREE from "./lib/three.js";

const PEN = {
  star(c) { c.beginPath(); for (let i = 0; i < 10; i += 1) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.2 : 0.48; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill(); },
  heart(c) { c.beginPath(); c.moveTo(0, 0.45); c.bezierCurveTo(-0.95, -0.15, -0.4, -0.72, 0, -0.25); c.bezierCurveTo(0.4, -0.72, 0.95, -0.15, 0, 0.45); c.fill(); },
  bolt(c) { c.beginPath(); for (const [x, y] of [[0.12, -0.5], [-0.28, 0.06], [-0.02, 0.06], [-0.14, 0.5], [0.3, -0.12], [0.03, -0.12]]) c.lineTo(x, y); c.closePath(); c.fill(); },
  wave(c) { c.lineWidth = 0.07; for (const y of [-0.22, 0, 0.22]) { c.beginPath(); for (let x = -0.5; x <= 0.5; x += 0.02) c.lineTo(x, y + Math.sin(x * 14) * 0.08); c.stroke(); } },
  sun(c) { c.lineWidth = 0.06; c.beginPath(); c.arc(0, 0, 0.2, 0, 7); c.fill(); for (let i = 0; i < 12; i += 1) { const a = (i / 12) * Math.PI * 2; c.beginPath(); c.moveTo(Math.cos(a) * 0.28, Math.sin(a) * 0.28); c.lineTo(Math.cos(a) * 0.46, Math.sin(a) * 0.46); c.stroke(); } },
  moon(c) { c.beginPath(); c.arc(0, 0, 0.42, 0.6, 5.2); c.arc(0.2, -0.12, 0.34, 4.6, 1.1, true); c.fill(); },
  band(c) { c.fillRect(-0.9, -0.16, 1.8, 0.1); c.fillRect(-0.9, 0.06, 1.8, 0.1); for (let x = -0.9; x < 0.9; x += 0.12) { c.beginPath(); c.moveTo(x, 0.06); c.lineTo(x + 0.06, -0.06); c.lineTo(x + 0.12, 0.06); c.fill(); } },
  flower(c) { for (let i = 0; i < 6; i += 1) { c.save(); c.rotate((i / 6) * Math.PI * 2); c.beginPath(); c.ellipse(0, -0.27, 0.12, 0.2, 0, 0, 7); c.fill(); c.restore(); } c.globalCompositeOperation = "destination-out"; c.beginPath(); c.arc(0, 0, 0.09, 0, 7); c.fill(); c.globalCompositeOperation = "source-over"; },
  arrow(c) { c.lineWidth = 0.07; c.beginPath(); c.moveTo(-0.48, 0); c.lineTo(0.4, 0); c.stroke(); c.beginPath(); c.moveTo(0.5, 0); c.lineTo(0.26, -0.16); c.lineTo(0.26, 0.16); c.fill(); for (const x of [-0.46, -0.36]) { c.beginPath(); c.moveTo(x - 0.1, -0.14); c.lineTo(x, 0); c.lineTo(x - 0.1, 0.14); c.stroke(); } },
  mark(c) { [0.5, 0.72, 0.9, 0.9, 0.72, 0.5].forEach((h, i) => c.fillRect(-0.45 + i * 0.16, -h / 2, 0.1, h)); },
};

const opened = new Map();
export const openPicture = (url) => {
  if (!opened.has(url)) opened.set(url, new Promise((done) => { const image = new Image(); image.onload = () => done(image); image.onerror = () => done(null); image.src = url; }));
  return opened.get(url);
};

export const drawInk = async (tattoos, spots, before) => {
  before?.dispose();
  if (!tattoos.length) return null;
  const size = 2048;
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
  const c = canvas.getContext("2d");
  for (const { spot, kind, text, colour, size: big, turn } of tattoos) {
    const place = spots[spot];
    if (!place) continue;
    const [u, v, rightU, rightV, upU, upV] = place;
    const wide = 0.025 + big * 0.1;
    const angle = (turn * Math.PI) / 180, cos = Math.cos(angle), sin = Math.sin(angle);
    const k = wide * size;
    c.save();
    c.setTransform((rightU * cos - upU * sin) * k, (rightV * cos - upV * sin) * k, (-upU * cos - rightU * sin) * k, (-upV * cos - rightV * sin) * k, u * size, v * size);
    c.fillStyle = c.strokeStyle = colour;
    c.lineCap = c.lineJoin = "round";
    if (kind === "words") {
      c.font = "700 0.4px Georgia, serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      const long = c.measureText(text || "kon").width;
      c.scale(Math.min(1, 1.5 / long), Math.min(1, 1.5 / long));
      c.fillText(text || "kon", 0, 0);
    } else if (kind?.startsWith("data:")) {
      const image = await openPicture(kind);
      if (image) { const tall = image.height / image.width; c.drawImage(image, -0.5, -tall / 2, 1, tall); }
    } else PEN[kind]?.(c);
    c.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

const prints = new Map();
export const printOf = async (picture, colour) => {
  if (!picture) return null;
  const key = `${picture} ${picture.startsWith("data:") ? "" : colour}`;
  if (prints.has(key)) return prints.get(key);
  const canvas = Object.assign(document.createElement("canvas"), { width: 512, height: 512 });
  const c = canvas.getContext("2d");
  if (picture.startsWith("data:")) {
    const image = await openPicture(picture);
    if (!image) return null;
    const fit = 512 / Math.max(image.width, image.height);
    c.drawImage(image, 256 - (image.width * fit) / 2, 256 - (image.height * fit) / 2, image.width * fit, image.height * fit);
  } else {
    c.translate(256, 256);
    c.scale(470, 470);
    c.fillStyle = c.strokeStyle = colour;
    c.lineCap = "round";
    PEN[picture]?.(c);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  if (prints.size > 24) prints.delete(prints.keys().next().value);
  prints.set(key, texture);
  return texture;
};
