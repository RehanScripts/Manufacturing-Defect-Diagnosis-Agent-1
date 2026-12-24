import { describe, expect, it } from "vitest";
import { createRng } from "../src/sim/rng.js";
import { CAUSES, CAUSE_EFFECT, DEFECT_CATEGORIES, UNMODELLED } from "../src/sim/spec.js";
import { simulateBatch } from "../src/sim/plant.js";
import { SIGNALS, classifySeries, observeBatch } from "../src/sim/signals.js";
import { DIAGNOSTIC_CHECKS, measureCheck } from "../src/sim/checks.js";
import { entropy, expectedGain, posterior, priorFor } from "../src/sim/inference.js";
import { assessEffectiveness, fisherImprovement } from "../src/sim/actions.js";
import { evaluateAgent } from "../src/sim/evaluate.js";
import { renderInspection } from "../src/sim/image.js";
import { inspectAgainstTemplate, inspectPhoto } from "../src/sim/vision.js";

const batch = (cause, n = 0, severity = 0.9) =>
  simulateBatch({ id: "B-1", machineId: "CNC-07", fault: cause && { cause, severity, direction: 1 }, seed: `test-${n}`, at: null });

describe("plant", () => {
  it("is reproducible from its seed", () => {
    expect(batch("Tool Wear")).toEqual(batch("Tool Wear"));
    expect(batch("Tool Wear", 1)).not.toEqual(batch("Tool Wear", 2));
  });

  it("produces few defects when healthy and mostly the right ones when faulty", () => {
    const rate = (cause, category) => {
      let hits = 0;
      let units = 0;
      for (let i = 0; i < 60; i += 1) {
        const b = batch(cause, i);
        hits += b.defects[category];
        units += b.inspected;
      }
      return hits / units;
    };
    for (const category of DEFECT_CATEGORIES) expect(rate(null, category)).toBeLessThan(0.015);
    for (const cause of CAUSES) {
      const main = DEFECT_CATEGORIES.reduce((a, b) => (CAUSE_EFFECT[cause][b] > CAUSE_EFFECT[cause][a] ? b : a));
      expect(rate(cause, main)).toBeGreaterThan(0.08);
    }
  });

  it("reads drift, step and scatter from the numbers", () => {
    const noise = (i) => [0.4, -0.6, 0.2, -0.3, 0.5][i % 5];
    const series = (f) => Array.from({ length: 24 }, (_, i) => f(i) + noise(i));
    expect(classifySeries(series(() => 0)).level).toBe("stable");
    expect(classifySeries(series((i) => i * 0.4)).level).toBe("drift");
    expect(classifySeries(series((i) => (i < 11 ? 0 : 8))).level).toBe("step");
    expect(classifySeries(series((i) => (i % 2 ? 7 : -7))).level).toBe("scatter");
  });
});

describe("reasoning", () => {
  it("returns probabilities that add up to one", () => {
    for (const category of DEFECT_CATEGORIES) {
      const p = posterior(category, []);
      expect(Object.values(p).reduce((s, v) => s + v, 0)).toBeCloseTo(1);
      expect(Object.keys(p).sort()).toEqual([...CAUSES].sort());
    }
  });

  it("moves towards a cause when its check is out of limits, and away when it is not", () => {
    for (const check of DIAGNOSTIC_CHECKS) {
      const category = DEFECT_CATEGORIES.reduce((a, b) => (priorFor(b)[check.target] > priorFor(a)[check.target] ? b : a));
      const before = posterior(category, [])[check.target];
      expect(posterior(category, [{ key: check.id, level: "outside limit" }])[check.target]).toBeGreaterThan(before);
      expect(posterior(category, [{ key: check.id, level: "within limit" }])[check.target]).toBeLessThan(before);
    }
  });

  it("never expects a check to add uncertainty, or to remove more than there is", () => {
    const p = priorFor("Surface Scratches");
    for (const check of DIAGNOSTIC_CHECKS) {
      const gain = expectedGain(p, check.id);
      expect(gain).toBeGreaterThanOrEqual(0);
      expect(gain).toBeLessThanOrEqual(entropy(p));
    }
  });

  it("knows a likelihood for every level a signal can take", () => {
    for (let i = 0; i < 40; i += 1) {
      const levels = observeBatch(batch(CAUSES[i % CAUSES.length], i));
      for (const [key, level] of Object.entries(levels)) if (level) expect(SIGNALS[key].levels).toContain(level);
    }
  });

  it("finds the hidden fault, needs fewer checks than guessing, and states honest confidence", () => {
    const r = evaluateAgent(3000, 500000);
    expect(r.accuracy.guided).toBeGreaterThan(0.92);
    expect(r.accuracy.guided).toBeGreaterThan(r.accuracy.evidenceOnly + 0.05);
    expect(r.checks.guided).toBeLessThan(r.checks.random);
    for (const bin of r.calibration) if (bin.n > 150) expect(Math.abs(bin.confidence - bin.accuracy)).toBeLessThan(0.08);
  });

  it("measures the condition it claims to measure", () => {
    for (const check of DIAGNOSTIC_CHECKS) {
      const share = (cause) => {
        let out = 0;
        for (let i = 0; i < 100; i += 1) out += measureCheck(check.id, batch(cause, i)).level === "outside limit";
        return out / 100;
      };
      expect(share(check.target)).toBeGreaterThan(0.85);
      expect(share(UNMODELLED)).toBeLessThan(0.2);
    }
  });
});

describe("effectiveness", () => {
  it("matches a Fisher exact test worked out by hand", () => {
    // Table [[3,1],[0,4]]: only one table is as extreme, C(4,0)*C(4,3)/C(8,3) = 4/56.
    expect(fisherImprovement({ beforeN: 4, beforeDefects: 3, afterN: 4, afterDefects: 0 })).toBeCloseTo(4 / 56);
  });

  it("separates the four outcomes", () => {
    const run = (beforeDefects, afterDefects) => assessEffectiveness({ beforeN: 100, beforeDefects, afterN: 300, afterDefects }).result;
    expect(run(15, 3)).toBe("Effective");
    expect(run(15, 15)).toBe("Partially Effective");
    expect(run(3, 9)).toBe("Insufficient Data");
    expect(run(15, 45)).toBe("Ineffective");
    // A clear drop that would still raise an alarm is not a success.
    expect(run(20, 36)).toBe("Ineffective");
  });
});

describe("vision", () => {
  it("finds and names each defect, and passes good parts", () => {
    for (const category of [...DEFECT_CATEGORIES, null]) {
      for (let i = 0; i < 6; i += 1) {
        const severity = createRng("vision-test", i).uniform(0.35, 1);
        expect(inspectAgainstTemplate(renderInspection({ seed: `test-${category}-${i}`, category, severity })).category).toBe(category);
      }
    }
  });

  it("puts the box around the defect", () => {
    const image = { seed: "box", category: "Dimensional Deviation", severity: 0.9 };
    const { bbox } = inspectAgainstTemplate(renderInspection(image));
    // The bore sits at 160/480 and 150/320 of the picture.
    expect(Math.abs(bbox.x + bbox.w / 2 - 160 / 480)).toBeLessThan(0.02);
    expect(Math.abs(bbox.y + bbox.h / 2 - 150 / 320)).toBeLessThan(0.02);
  });

  it("does not invent marks in a blank photo and never claims certainty for photos", () => {
    const rng = createRng("photo");
    const width = 200;
    const height = 150;
    const blank = Float32Array.from({ length: width * height }, () => 150 + rng.normal(0, 3));
    expect(inspectPhoto({ width, height, gray: blank }).category).toBeNull();

    // A bright line between two different surfaces is the highlight on a machined corner.
    const corner = blank.map((v, i) => (Math.floor(i / width) > 75 ? v - 60 : v));
    for (let x = 30; x < 170; x += 1) corner[75 * width + x] = 230;
    expect(inspectPhoto({ width, height, gray: corner }).category).toBeNull();

    const scratched = blank.slice();
    for (let x = 50; x < 150; x += 1) for (const y of [60, 70, 80]) scratched[y * width + x] += 60;
    const found = inspectPhoto({ width, height, gray: scratched });
    expect(found.category).toBe("Surface Scratches");
    expect(found.confidence).toBeLessThanOrEqual(0.75);
  });
});
