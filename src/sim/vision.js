/**
 * Defect detection on real pixels. Two routes:
 *
 *  inspectAgainstTemplate  images from the simulated camera. The nominal part is known, so
 *                          it is aligned, subtracted and whatever is left is classified.
 *  inspectPhoto            uploaded photos. No drawing to compare with, so it only looks for
 *                          thin line-like marks (scratches, cracks) and says so.
 *
 * Neither route is told which defect was reported.
 */
import { IMAGE, PART, boxDistance, renderNominal } from "./image.js";

const median = (values) => {
  const sorted = Float32Array.from(values).sort();
  return sorted[sorted.length >> 1];
};

function boxBlur(src, width, height, radius) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const n = 2 * radius + 1;
  for (let y = 0; y < height; y += 1) {
    let sum = 0;
    const row = y * width;
    for (let k = -radius; k <= radius; k += 1) sum += src[row + Math.min(width - 1, Math.max(0, k))];
    for (let x = 0; x < width; x += 1) {
      tmp[row + x] = sum / n;
      sum += src[row + Math.min(width - 1, x + radius + 1)] - src[row + Math.max(0, x - radius)];
    }
  }
  for (let x = 0; x < width; x += 1) {
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) sum += tmp[Math.min(height - 1, Math.max(0, k)) * width + x];
    for (let y = 0; y < height; y += 1) {
      out[y * width + x] = sum / n;
      sum += tmp[Math.min(height - 1, y + radius + 1) * width + x] - tmp[Math.max(0, y - radius) * width + x];
    }
  }
  return out;
}

/** Connected regions of a mask, joining pixels up to `reach` apart. */
function components(mask, width, height, reach, minArea) {
  const label = new Int32Array(mask.length);
  const found = [];
  const stack = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || label[start]) continue;
    const pixels = [];
    label[start] = found.length + 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop();
      pixels.push(i);
      const x = i % width;
      const y = (i - x) / width;
      for (let yy = Math.max(0, y - reach); yy <= Math.min(height - 1, y + reach); yy += 1) {
        for (let xx = Math.max(0, x - reach); xx <= Math.min(width - 1, x + reach); xx += 1) {
          const j = yy * width + xx;
          if (mask[j] && !label[j]) {
            label[j] = found.length + 1;
            stack.push(j);
          }
        }
      }
    }
    found.push(pixels);
  }
  return found.filter((pixels) => pixels.length >= minArea).map((pixels) => shape(pixels, width));
}

/** Size, direction and elongation of a region from its second moments. */
function shape(pixels, width) {
  let sx = 0;
  let sy = 0;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -1;
  let y1 = -1;
  for (const i of pixels) {
    const x = i % width;
    const y = (i - x) / width;
    sx += x;
    sy += y;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  const n = pixels.length;
  const cx = sx / n;
  const cy = sy / n;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const i of pixels) {
    const x = (i % width) - cx;
    const y = Math.floor(i / width) - cy;
    xx += x * x;
    yy += y * y;
    xy += x * y;
  }
  const mid = (xx + yy) / (2 * n);
  const diff = Math.sqrt(((xx - yy) / (2 * n)) ** 2 + (xy / n) ** 2);
  return {
    pixels,
    area: n,
    cx,
    cy,
    box: { x0, y0, x1, y1 },
    angle: 0.5 * Math.atan2(2 * xy, xx - yy),
    length: Math.sqrt(12 * (mid + diff)),
    thickness: Math.sqrt(12 * Math.max(0, mid - diff)) + 1,
  };
}

const unionBox = (parts) =>
  parts.reduce(
    (b, p) => ({
      x0: Math.min(b.x0, p.box.x0),
      y0: Math.min(b.y0, p.box.y0),
      x1: Math.max(b.x1, p.box.x1),
      y1: Math.max(b.y1, p.box.y1),
    }),
    { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  );

const relativeBox = (b, width, height, pad = 7) => {
  const x = Math.max(0, b.x0 - pad) / width;
  const y = Math.max(0, b.y0 - pad) / height;
  return {
    x,
    y,
    w: Math.min(width, b.x1 + pad) / width - x,
    h: Math.min(height, b.y1 + pad) / height - y,
  };
};

/** 0..1 share of the strongest score, softened so that a lone weak hit is not "certain". */
const confidenceOf = (scores) => {
  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const total = sorted.reduce((s, [, v]) => s + v, 0);
  return { category: sorted[0][0], confidence: sorted[0][1] / (total + 0.06) };
};

/* ------------------------------------------------------------------ */
/*  Route 1: simulated camera, compared with the drawing               */
/* ------------------------------------------------------------------ */

let nominalCache = null;
const nominal = () => (nominalCache ??= renderNominal());

/** Position of the part: whole-pixel search first, then a sub-pixel refinement. */
function alignPart(gray, width, height) {
  const reference = nominal();
  const error = (dx, dy) => {
    let sum = 0;
    let n = 0;
    for (let y = 12; y < height - 12; y += 3) {
      for (let x = 12; x < width - 12; x += 3) {
        const d = gray[y * width + x] - reference[(y - dy) * width + (x - dx)];
        sum += Math.min(40, Math.abs(d)); // clipped, so the defect itself cannot pull the fit
        n += 1;
      }
    }
    return sum / n;
  };
  let best = { dx: 0, dy: 0, e: Infinity };
  for (let dy = -5; dy <= 5; dy += 1) {
    for (let dx = -5; dx <= 5; dx += 1) {
      const e = error(dx, dy);
      if (e < best.e) best = { dx, dy, e };
    }
  }
  // Sub-pixel step (Lucas–Kanade): the residual along an edge is the shift times the gradient.
  let { dx, dy } = best;
  for (let pass = 0; pass < 3; pass += 1) {
    const model = pass === 0 && dx === 0 && dy === 0 ? reference : renderNominal({ dx, dy });
    let xx = 0;
    let yy = 0;
    let xy = 0;
    let ex = 0;
    let ey = 0;
    for (let y = 10; y < height - 10; y += 1) {
      for (let x = 10; x < width - 10; x += 1) {
        const i = y * width + x;
        const gx = (model[i + 1] - model[i - 1]) / 2;
        const gy = (model[i + width] - model[i - width]) / 2;
        if (gx * gx + gy * gy < 100) continue;
        const e = model[i] - gray[i];
        const w = Math.abs(e) > 60 ? 0 : 1;
        xx += w * gx * gx;
        yy += w * gy * gy;
        xy += w * gx * gy;
        ex += w * gx * e;
        ey += w * gy * e;
      }
    }
    const det = xx * yy - xy * xy;
    if (det < 1e-6) break;
    dx += Math.max(-1, Math.min(1, (yy * ex - xy * ey) / det));
    dy += Math.max(-1, Math.min(1, (xx * ey - xy * ex) / det));
  }
  return { dx, dy };
}

export function inspectAgainstTemplate({ width, height, gray }) {
  const pose = alignPart(gray, width, height);
  const reference = renderNominal(pose);

  // Remove exposure and lighting differences, then smooth away sensor noise.
  const gain = median(gray.filter((_, i) => reference[i] > 160 && reference[i] < 175)) / 168;
  const residual = gray.map((v, i) => v / gain - reference[i]);
  const light = boxBlur(residual.map((v) => Math.max(-12, Math.min(12, v))), width, height, 24);
  const clean = boxBlur(residual.map((v, i) => v - light[i]), width, height, 1);

  // Edges never subtract perfectly, so demand more there.
  const sigma = Math.max(0.8, 1.4826 * median(clean.map(Math.abs)));
  const edge = new Float32Array(gray.length);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      edge[i] = Math.hypot(reference[i + 1] - reference[i - 1], reference[i + width] - reference[i - width]) / 2;
    }
  }
  // The outline and the threaded holes are not inspected: glare there is normal.
  const inspected = (i) => {
    const x = (i % width) - pose.dx;
    const y = Math.floor(i / width) - pose.dy;
    return boxDistance(x, y, PART.body) < -5 && PART.holes.every((h) => Math.hypot(x - h.x, y - h.y) > h.r + 4);
  };
  const mask = clean.map((v, i) => (Math.abs(v) > 5 * sigma + 0.28 * edge[i] && inspected(i) ? 1 : 0));
  const regions = components(mask, width, height, 2, 9);

  const { bore, pocket } = PART;
  const polar = (i) => {
    const x = (i % width) - pose.dx - bore.x;
    const y = Math.floor(i / width) - pose.dy - bore.y;
    return { r: Math.hypot(x, y), a: Math.atan2(y, x) };
  };

  // How much of the bore's rim is off, all the way round?
  const sectors = new Set();
  for (const region of regions) {
    for (const i of region.pixels) {
      const { r, a } = polar(i);
      if (Math.abs(r - bore.r) < 9) {
        sectors.add(Math.floor(((a + Math.PI) / (2 * Math.PI)) * 24) % 24);
      }
    }
  }
  const rim = sectors.size / 24;

  const features = regions
    .filter((region) => {
      const { r } = polar(Math.round(region.cy) * width + Math.round(region.cx));
      return r > bore.r + bore.chamfer + 4 || region.area < 6;
    })
    .map((region) => {
      const bright = region.pixels.reduce((s, i) => s + (clean[i] > 0 ? 1 : 0), 0) / region.area;
      const onEdge =
        region.pixels.reduce((s, i) => {
          const d = boxDistance((i % width) - pose.dx, Math.floor(i / width) - pose.dy, pocket);
          return s + (Math.abs(d) < 6 ? 1 : 0);
        }, 0) / region.area;
      return { ...region, bright, onEdge };
    });

  const scores = {
    "Dimensional Deviation": Math.max(0, (rim - 0.45) / 0.55) * 1.4,
    "Surface Scratches": 0,
    "Burr Formation": 0,
    "Surface Cracks": 0,
  };
  const members = { "Surface Scratches": [], "Burr Formation": [], "Surface Cracks": [] };
  for (const f of features) {
    const weight = Math.min(1, f.area / 60);
    const slender = Math.min(1, Math.max(0, (f.length / f.thickness - 2) / 4));
    let kind;
    if (f.bright < 0.4) kind = "Surface Cracks";
    else if (f.onEdge > 0.6) kind = "Burr Formation";
    else kind = "Surface Scratches";
    const quality = kind === "Surface Scratches" ? 0.4 + 0.6 * slender : kind === "Burr Formation" ? f.onEdge : 1 - f.bright;
    scores[kind] += weight * quality;
    members[kind].push(f);
  }

  const strongest = Math.max(...Object.values(scores));
  if (strongest < 0.18) {
    return {
      method: "template",
      category: null,
      confidence: null,
      bbox: null,
      severity: null,
      scores,
      findings: [
        "No deviation from the nominal part above the detection threshold.",
        `Residual noise ${sigma.toFixed(1)} grey levels after alignment.`,
        "A shallow defect can fall below this threshold: a clear result does not prove a good part.",
      ],
    };
  }

  const { category, confidence } = confidenceOf(scores);
  const aligned = `Part aligned to the drawing (offset ${pose.dx.toFixed(1)}, ${pose.dy.toFixed(1)} px).`;
  if (category === "Dimensional Deviation") {
    const deviation = measureBore(gray, width, height, pose, gain) - bore.r;
    return {
      method: "template",
      category,
      confidence,
      scores,
      severity: Math.abs(deviation) > 4 ? "High" : Math.abs(deviation) > 2.6 ? "Medium" : "Low",
      bbox: relativeBox(
        { x0: bore.x - bore.r + pose.dx, x1: bore.x + bore.r + pose.dx, y0: bore.y - bore.r + pose.dy, y1: bore.y + bore.r + pose.dy },
        width,
        height,
        12
      ),
      findings: [
        aligned,
        `Bore edge departs from nominal around ${Math.round(rim * 100)}% of its circumference.`,
        `Bore reads ${deviation > 0 ? "oversize" : "undersize"} by ${Math.abs(deviation).toFixed(1)} px in radius (the drawing exaggerates the deviation).`,
        "The size must be confirmed by metrology; an image is not a measurement.",
      ],
    };
  }

  const parts = members[category];
  const box = unionBox(parts);
  const area = parts.reduce((s, p) => s + p.area, 0);
  const extent = Math.hypot(box.x1 - box.x0, box.y1 - box.y0) * IMAGE.mmPerPx;
  const findings = [aligned];
  if (category === "Surface Scratches") {
    findings.push(
      `Bright linear marks on the machined face, about ${extent.toFixed(0)} mm end to end.`,
      `Dominant direction ${Math.round((parts[0].angle * 180) / Math.PI)}° to the horizontal.`,
      "Depth cannot be measured from an image."
    );
  } else if (category === "Surface Cracks") {
    findings.push(
      `Dark irregular discontinuity near the pocket corner, about ${extent.toFixed(0)} mm long.`,
      "Dark contrast suggests an opening in the surface, not a raised or burnished mark.",
      "Penetrant inspection is needed to confirm depth."
    );
  } else {
    findings.push(
      `Raised bright material along the pocket edge over about ${extent.toFixed(0)} mm.`,
      `${Math.round((100 * parts.reduce((s, p) => s + p.onEdge * p.area, 0)) / area)}% of the marked area sits on the edge itself.`,
      "Burr height needs a profilometer reading."
    );
  }
  return {
    method: "template",
    category,
    confidence,
    scores,
    severity: category === "Surface Cracks" ? "Critical" : extent > 27 ? "High" : extent > 18 ? "Medium" : "Low",
    bbox: relativeBox(box, width, height),
    findings,
  };
}

/** Bore radius from the strongest dark-to-bright edge along 48 rays. */
function measureBore(gray, width, height, pose, gain) {
  const cx = PART.bore.x + pose.dx;
  const cy = PART.bore.y + pose.dy;
  const radii = [];
  for (let k = 0; k < 48; k += 1) {
    const a = (k / 48) * 2 * Math.PI;
    let previous = null;
    for (let r = PART.bore.r - 12; r < PART.bore.r + 12; r += 0.5) {
      const x = Math.round(cx + r * Math.cos(a));
      const y = Math.round(cy + r * Math.sin(a));
      const v = gray[y * width + x] / gain;
      if (previous !== null && previous < 119 && v >= 119) {
        radii.push(r);
        break;
      }
      previous = v;
    }
  }
  return radii.length ? median(radii) : PART.bore.r;
}

/* ------------------------------------------------------------------ */
/*  Route 2: uploaded photo, no reference                              */
/* ------------------------------------------------------------------ */

/**
 * Response of a matched filter for thin lines. A mark must stand out from BOTH sides, and
 * both sides must look alike: that rejects the rim of a hole, the outline of the part and
 * the highlight that runs along a machined corner.
 */
function ridges(gray, width, height, sign) {
  const response = new Float32Array(gray.length);
  const half = 12;
  const side = 2.5;
  const directions = Array.from({ length: 16 }, (_, k) => (k * Math.PI) / 16).map((a) => ({
    c: Math.cos(a),
    s: Math.sin(a),
  }));
  const margin = Math.ceil(half + side) + 1;
  for (let y = margin; y < height - margin; y += 1) {
    for (let x = margin; x < width - margin; x += 1) {
      let best = 0;
      for (const { c, s } of directions) {
        let line = 0;
        let left = 0;
        let right = 0;
        for (let t = -half; t <= half; t += 2) {
          const u = x + t * c;
          const v = y + t * s;
          line += gray[Math.round(v) * width + Math.round(u)];
          left += gray[Math.round(v + side * c) * width + Math.round(u - side * s)];
          right += gray[Math.round(v - side * c) * width + Math.round(u + side * s)];
        }
        const r = (Math.min(sign * (line - left), sign * (line - right)) - Math.abs(left - right)) / (half + 1);
        if (r > best) best = r;
      }
      response[y * width + x] = best;
    }
  }
  return response;
}

/**
 * Grey level on either side of a mark, a few pixels away. A scratch or crack has the same
 * surface left and right; the bright line along a machined corner separates two surfaces.
 */
function sidesDiffer(mark, gray, width, height) {
  const c = Math.cos(mark.angle);
  const s = Math.sin(mark.angle);
  let difference = 0;
  let n = 0;
  for (const distance of [6, 9, 12]) {
    let left = 0;
    let right = 0;
    let count = 0;
    for (let t = -mark.length / 2; t <= mark.length / 2; t += 2) {
      const at = (sign) => {
        const x = Math.round(mark.cx + t * c - sign * distance * s);
        const y = Math.round(mark.cy + t * s + sign * distance * c);
        return x >= 0 && y >= 0 && x < width && y < height ? gray[y * width + x] : null;
      };
      const a = at(1);
      const b = at(-1);
      if (a === null || b === null) continue;
      left += a;
      right += b;
      count += 1;
    }
    if (count) {
      difference += Math.abs(left - right) / count;
      n += 1;
    }
  }
  return n > 0 && difference / n > 14;
}

export function inspectPhoto({ width, height, gray }) {
  const find = (sign) => {
    const response = ridges(gray, width, height, sign);
    const positive = response.filter((v) => v > 0);
    const spread = positive.length ? median(positive) : 1;
    const threshold = Math.max(4, 4 * spread);
    return components(response.map((v) => (v > threshold ? 1 : 0)), width, height, 1, 25)
      .map((c) => ({ ...c, strength: c.pixels.reduce((s, i) => s + response[i], 0) / c.area }))
      .filter((c) => c.length > Math.max(22, width * 0.05) && c.length / c.thickness > 2.2 && !sidesDiffer(c, gray, width, height));
  };
  const bright = find(1);
  const dark = find(-1);
  const total = (list) => list.reduce((s, c) => s + c.length * c.strength, 0);

  const none = {
    method: "photo",
    category: null,
    confidence: null,
    bbox: null,
    severity: null,
    findings: [
      "No thin line-like mark stood out from its surroundings.",
      "Uploaded photos have no reference drawing, so burrs and size errors cannot be detected here.",
      "The reported category is kept. Confirm it by eye.",
    ],
  };
  const lead = total(bright) >= total(dark) ? bright : dark;
  if (!lead.length) return none;

  // Scratches come in parallel groups: take the group with the most line in it, not the
  // single strongest mark. Anything far away from it is usually background.
  const around = (main) =>
    lead.filter(
      (c) =>
        Math.hypot(c.cx - main.cx, c.cy - main.cy) < main.length * 0.9 + 20 &&
        (lead === dark || Math.abs(Math.cos(c.angle - main.angle)) > 0.92)
    );
  const main = lead.reduce((a, b) => (total(around(b)) > total(around(a)) ? b : a));
  const group = around(main);
  const parallel =
    group.reduce((s, c) => s + Math.abs(Math.cos(c.angle - main.angle)) * c.length, 0) /
    group.reduce((s, c) => s + c.length, 0);
  const isBright = lead === bright;
  const share = total(group) / (total(bright) + total(dark));
  // Without a reference the result is never better than a strong hint.
  const confidence = Math.min(0.75, 0.35 + 0.4 * share * (isBright ? parallel : 1));
  const category = isBright ? "Surface Scratches" : "Surface Cracks";
  return {
    method: "photo",
    category,
    confidence,
    severity: null,
    bbox: relativeBox(unionBox(group), width, height),
    findings: [
      `${group.length} thin ${isBright ? "bright" : "dark"} mark${group.length === 1 ? "" : "s"} found, longest about ${Math.round((100 * main.length) / width)}% of the image width.`,
      isBright
        ? "Bright, straight and roughly parallel marks are typical of scratches."
        : "A dark thin mark can be a crack, a stain or a shadow.",
      "No reference drawing for this photo: confidence is capped at 75% and size is not measured.",
    ],
  };
}
