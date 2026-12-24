/**
 * Synthetic inspection camera: draws a top view of the housing as raw pixels.
 *
 * Defects are drawn with random position, size, angle and contrast. The bore deviation is
 * exaggerated on purpose: the real one is a few micrometres and no camera would see it.
 */
import { createRng } from "./rng.js";

export const IMAGE = { width: 480, height: 320, mmPerPx: 0.25 };

/** Nominal geometry in pixels, shared with the detector the way a CAD drawing would be. */
export const PART = {
  body: { x0: 30, y0: 26, x1: 450, y1: 294, r: 18 },
  bore: { x: 160, y: 150, r: 46, chamfer: 9 },
  pocket: { x0: 270, y0: 92, x1: 410, y1: 228, r: 16 },
  holes: [
    { x: 58, y: 54, r: 9 },
    { x: 422, y: 54, r: 9 },
    { x: 58, y: 266, r: 9 },
    { x: 422, y: 266, r: 9 },
  ],
};

export const boxDistance = (x, y, b) => {
  const cx = (b.x0 + b.x1) / 2;
  const cy = (b.y0 + b.y1) / 2;
  const qx = Math.abs(x - cx) - (b.x1 - b.x0) / 2 + b.r;
  const qy = Math.abs(y - cy) - (b.y1 - b.y0) / 2 + b.r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - b.r;
};

/** 1 inside, 0 outside, smooth over about one pixel. */
const cover = (distance) => Math.min(1, Math.max(0, 0.5 - distance));

/** Noise-free grey image of a part with the given pose and bore size. */
export function renderNominal({ dx = 0, dy = 0, boreRadius = PART.bore.r } = {}) {
  const { width, height } = IMAGE;
  const out = new Float32Array(width * height);
  const { body, bore, pocket, holes } = PART;
  const rim = boreRadius + bore.chamfer + 1;
  for (let py = 0; py < height; py += 1) {
    for (let px = 0; px < width; px += 1) {
      const x = px - dx;
      const y = py - dy;
      const inBody = x < body.x0 - 1 || x > body.x1 + 1 ? 0 : cover(boxDistance(x, y, body));
      let v = 26;
      if (inBody > 0) {
        let metal = 168;
        // Each feature only needs evaluating inside its own bounding box.
        if (Math.abs(x - bore.x) < rim && Math.abs(y - bore.y) < rim) {
          const d = Math.hypot(x - bore.x, y - bore.y);
          metal += (204 - metal) * cover(d - boreRadius - bore.chamfer);
          metal += (34 - metal) * cover(d - boreRadius);
        } else if (x > pocket.x0 - 1 && x < pocket.x1 + 1 && y > pocket.y0 - 1 && y < pocket.y1 + 1) {
          const p = boxDistance(x, y, pocket);
          metal += (118 - metal) * cover(p);
          metal += (92 - metal) * cover(p) * cover(-p - 6);
        } else {
          for (const hole of holes) {
            if (Math.abs(x - hole.x) < 11 && Math.abs(y - hole.y) < 11) {
              metal += (48 - metal) * cover(Math.hypot(x - hole.x, y - hole.y) - hole.r);
            }
          }
        }
        v += (metal - v) * inBody;
      }
      out[py * width + px] = v;
    }
  }
  return out;
}

/** Add a soft line segment to a defect layer. Overlaps keep the strongest change, not the sum. */
function stroke(layer, x0, y0, x1, y1, radius, amount, allowed) {
  const { width, height } = IMAGE;
  const length2 = (x1 - x0) ** 2 + (y1 - y0) ** 2 || 1;
  const pad = radius + 2;
  for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - pad)); y <= Math.min(height - 1, Math.max(y0, y1) + pad); y += 1) {
    for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - pad)); x <= Math.min(width - 1, Math.max(x0, x1) + pad); x += 1) {
      const t = Math.min(1, Math.max(0, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / length2));
      const c = cover(Math.hypot(x - x0 - t * (x1 - x0), y - y0 - t * (y1 - y0)) - radius);
      if (c > 0 && (!allowed || allowed(x, y))) {
        const i = y * width + x;
        if (Math.abs(amount * c) > Math.abs(layer[i])) layer[i] = amount * c;
      }
    }
  }
}

function drawScratches(layer, rng, severity, pose) {
  const zone = rng.pick([
    { x0: 110, x1: 370, y0: 222, y1: 268 },
    { x0: 110, x1: 370, y0: 44, y1: 80 },
  ]);
  const lines = rng.int(3, 5);
  const length = 50 + 90 * severity;
  const angle = rng.uniform(-0.28, 0.28);
  const cx = rng.uniform(zone.x0 + length / 3, zone.x1 - length / 3) + pose.dx;
  const cy = rng.uniform(zone.y0 + 8, zone.y1 - 8) + pose.dy;
  const gap = rng.uniform(4.5, 7);
  const onFace = (x, y) => {
    const u = x - pose.dx;
    const v = y - pose.dy;
    return (
      boxDistance(u, v, PART.body) < -2 &&
      boxDistance(u, v, PART.pocket) > 2 &&
      Math.hypot(u - PART.bore.x, v - PART.bore.y) > PART.bore.r + PART.bore.chamfer + 2
    );
  };
  for (let i = 0; i < lines; i += 1) {
    const off = (i - (lines - 1) / 2) * gap;
    const half = (length / 2) * rng.uniform(0.7, 1);
    const shift = rng.normal(0, 6);
    const mx = cx - Math.sin(angle) * off + Math.cos(angle) * shift;
    const my = cy + Math.cos(angle) * off + Math.sin(angle) * shift;
    const ex = Math.cos(angle) * half;
    const ey = Math.sin(angle) * half;
    const bright = 26 + 34 * severity;
    stroke(layer, mx - ex, my - ey + 1.6, mx + ex, my + ey + 1.6, 0.5, -bright * 0.35, onFace);
    stroke(layer, mx - ex, my - ey, mx + ex, my + ey, 0.7, bright, onFace);
  }
}

function drawCrack(layer, rng, severity, pose) {
  const { pocket } = PART;
  const right = rng.chance(0.5);
  const bottom = rng.chance(0.5);
  let x = (right ? pocket.x1 - 5 : pocket.x0 + 5) + pose.dx;
  let y = (bottom ? pocket.y1 - 5 : pocket.y0 + 5) + pose.dy;
  let heading = Math.atan2(bottom ? 1 : -1, right ? 1 : -1) + rng.normal(0, 0.2);
  const walk = (sx, sy, start, steps, dark) => {
    let hx = sx;
    let hy = sy;
    let h = start;
    const path = [];
    for (let i = 0; i < steps; i += 1) {
      const nx = hx + Math.cos(h) * 5;
      const ny = hy + Math.sin(h) * 5;
      if (boxDistance(nx - pose.dx, ny - pose.dy, PART.body) > -5) break;
      stroke(layer, hx, hy, nx, ny, 0.6 + 0.7 * severity * (1 - i / steps), -dark);
      hx = nx;
      hy = ny;
      path.push([hx, hy, h]);
      h = start + rng.normal(0, 0.55);
    }
    return path;
  };
  const steps = Math.round(6 + 8 * severity);
  const dark = 34 + 40 * severity;
  const main = walk(x, y, heading, steps, dark);
  const branches = severity > 0.6 ? 2 : 1;
  for (let b = 0; b < branches && main.length > 4; b += 1) {
    [x, y, heading] = main[rng.int(1, main.length - 2)];
    walk(x, y, heading + rng.pick([-1, 1]) * rng.uniform(0.6, 1), Math.round(steps * 0.45), dark * 0.85);
  }
}

function drawBurr(layer, rng, severity, pose) {
  const { pocket } = PART;
  const edge = rng.pick(["top", "bottom", "left", "right"]);
  const horizontal = edge === "top" || edge === "bottom";
  const span = horizontal ? [pocket.x0 + 20, pocket.x1 - 20] : [pocket.y0 + 20, pocket.y1 - 20];
  const length = Math.min(span[1] - span[0], 34 + 60 * severity);
  const start = rng.uniform(span[0], span[1] - length);
  const fixed = { top: pocket.y0, bottom: pocket.y1, left: pocket.x0, right: pocket.x1 }[edge];
  const blobs = Math.round(length / 5);
  for (let i = 0; i < blobs; i += 1) {
    const along = start + (length * (i + rng.uniform(-0.3, 0.3))) / blobs;
    const across = fixed + rng.normal(0, 1.6);
    const r = rng.uniform(1.2, 2.2 + 1.8 * severity);
    const bx = (horizontal ? along : across) + pose.dx;
    const by = (horizontal ? across : along) + pose.dy;
    stroke(layer, bx, by, bx + rng.normal(0, 2), by + rng.normal(0, 2), r, 38 + 40 * severity);
  }
}

/**
 * @param {string|null} category defect to draw, or null for a good part
 * @param {number} severity      0..1
 * @returns {{width:number,height:number,gray:Float32Array}}
 */
export function renderInspection({ seed, category = null, severity = 0.6 }) {
  const { width, height } = IMAGE;
  const rng = createRng("image", seed);
  const pose = { dx: rng.uniform(-3, 3), dy: rng.uniform(-3, 3) };
  const boreRadius =
    PART.bore.r + (category === "Dimensional Deviation" ? rng.pick([-1, 1]) * (1.6 + 3.4 * severity) : 0);
  const image = renderNominal({ ...pose, boreRadius });

  // Machining marks: faint arcs left by the face mill.
  const mx = rng.uniform(-120, 0);
  const my = rng.uniform(100, 420);
  const period = rng.uniform(4.5, 6.5);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      if (image[i] > 140) image[i] += 2.6 * Math.sin((2 * Math.PI * Math.hypot(x - mx, y - my)) / period);
    }
  }

  const layer = new Float32Array(width * height);
  if (category === "Surface Scratches") drawScratches(layer, rng, severity, pose);
  if (category === "Surface Cracks") drawCrack(layer, rng, severity, pose);
  if (category === "Burr Formation") drawBurr(layer, rng, severity, pose);

  // Uneven lighting, exposure and sensor noise.
  const gain = rng.uniform(0.92, 1.08);
  const angle = rng.uniform(0, 2 * Math.PI);
  const slope = rng.uniform(4, 14);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      const light = slope * ((Math.cos(angle) * (x - width / 2)) / width + (Math.sin(angle) * (y - height / 2)) / height);
      image[i] = Math.min(255, Math.max(0, (image[i] + layer[i]) * gain + light + rng.normal(0, 3.2)));
    }
  }
  return { width, height, gray: image };
}

/** Grey pixels to RGBA with a slight steel tint, ready for a canvas. */
export function toRGBA({ width, height, gray }) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < gray.length; i += 1) {
    data[i * 4] = gray[i] * 0.97;
    data[i * 4 + 1] = gray[i];
    data[i * 4 + 2] = gray[i] * 1.04 + 2;
    data[i * 4 + 3] = 255;
  }
  return data;
}
