import { describe, expect, it } from "vitest";
import { loadRuntime, minimalModel } from "./helpers/runtime.mjs";

// Structural guards for package-cloud morphology. The existing
// package_morphology / position_distribution suites pin decoding, fallback,
// determinism and degenerate-density bounds; this file measures the actual
// arm structure the knob rows must produce: stars cluster on the renderer's
// own arm centerlines, barred clouds grow an elongated bar core, the arm
// count / winding / arm-fraction knobs change the distribution, and every
// malformed row falls back per-package without shifting alignment.
//
// Thresholds were calibrated against the healthy recipe (5000-6000 seeded
// offsets per case) and the guards were mutation-checked against a build that
// bypasses the arm/bar placement, so a regression to a uniform ball fails.
const RADIUS = 6;
const SAMPLE_COUNT = 5_000;

const wrapAngle = angle => {
  let value = angle % (Math.PI * 2);
  if (value > Math.PI) value -= Math.PI * 2;
  if (value < -Math.PI) value += Math.PI * 2;
  return value;
};

// Unoriented axis error in [0, pi/2]; a bar axis is a line, not a vector.
const axisError = (angle, phase) =>
  Math.abs(Math.atan2(Math.sin(2 * (angle - phase)), Math.cos(2 * (angle - phase)))) / 2;

const median = values => {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor(sorted.length / 2)];
};

const cloudOf = (runtime, row) => ({ ...runtime.decodeMorphology(row), compact: false });

const sampleOffsets = (runtime, cloud, count = SAMPLE_COUNT, radius = RADIUS) =>
  Array.from({ length: count }, (_, index) => runtime.dependencyCloudOffset(index + 1, cloud, radius));

// Nearest distance of each sampled disc-band point to one of the cloud's
// arm centerlines, evaluated with the same predicate the renderer samples
// (dependencySpiralArmTheta is the exact function used in
// dependencyCloudOffset). Returns the assigned arm index too.
function spiralArmResiduals(runtime, cloud, points, radius = RADIUS, bandLow = 1.6, bandHigh = 5.2) {
  const armCount = Math.max(2, cloud.armCount);
  const rows = [];
  for (const [x, , z] of points) {
    const radial = Math.hypot(x, z);
    if (radial < bandLow || radial > bandHigh) continue;
    const theta = Math.atan2(z, x);
    let best = Infinity;
    let arm = 0;
    for (let candidate = 0; candidate < armCount; candidate += 1) {
      const center = runtime.dependencySpiralArmTheta(cloud, candidate, radial, radius);
      const distance = Math.abs(wrapAngle(theta - center));
      if (distance < best) {
        best = distance;
        arm = candidate;
      }
    }
    rows.push({ residual: best, arm });
  }
  return { rows, armCount };
}

function standardDeviation(values) {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
}

// The bar core is the inner population elongated along cloud.phase. Project
// inner points onto the bar axis and its perpendicular, then fit the principal
// axis from the covariance matrix.
function barCoreStats(cloud, points, radius = RADIUS) {
  const tipRadial = radius * cloud.barLength;
  const cosine = Math.cos(cloud.phase);
  const sine = Math.sin(cloud.phase);
  const inner = points.filter(([x, , z]) => Math.hypot(x, z) < tipRadial * 0.95);
  const along = inner.map(([x, , z]) => x * cosine + z * sine);
  const across = inner.map(([x, , z]) => -x * sine + z * cosine);
  const centerX = inner.reduce((sum, [x]) => sum + x, 0) / Math.max(1, inner.length);
  const centerZ = inner.reduce((sum, [, , z]) => sum + z, 0) / Math.max(1, inner.length);
  let xx = 0;
  let zz = 0;
  let xz = 0;
  for (const [x, , z] of inner) {
    xx += (x - centerX) ** 2;
    zz += (z - centerZ) ** 2;
    xz += (x - centerX) * (z - centerZ);
  }
  const principalAngle = Math.atan2(2 * xz, xx - zz) / 2;
  return {
    innerCount: inner.length,
    ratio: standardDeviation(along) / Math.max(1e-9, standardDeviation(across)),
    axisError: axisError(principalAngle, cloud.phase),
  };
}

function barredOuterArmResiduals(runtime, cloud, points, radius = RADIUS) {
  const tipRadial = radius * cloud.barLength;
  const armCount = Math.max(2, cloud.armCount);
  const outer = points
    .map(point => ({ point, radial: Math.hypot(point[0], point[2]) }))
    .filter(({ radial }) => radial >= tipRadial * 0.98 && radial <= radius * 0.95);
  const residuals = [];
  const tally = new Array(armCount).fill(0);
  for (const { point, radial } of outer) {
    const theta = Math.atan2(point[2], point[0]);
    let best = Infinity;
    let arm = 0;
    for (let candidate = 0; candidate < armCount; candidate += 1) {
      const center = runtime.barredArmTheta(
        cloud.phaseSeed, cloud.phase, cloud.winding, candidate, radial, tipRadial,
      );
      const distance = Math.abs(wrapAngle(theta - center));
      if (distance < best) {
        best = distance;
        arm = candidate;
      }
    }
    residuals.push(best);
    tally[arm] += 1;
  }
  return {
    outerCount: outer.length,
    medianResidual: median(residuals),
    withinThird: residuals.filter(value => value < 0.35).length / Math.max(1, residuals.length),
    tallyShare: tally.map(count => count / Math.max(1, outer.length)),
  };
}

const rotateAroundY = ([x, y, z], phi) => [
  x * Math.cos(phi) - z * Math.sin(phi),
  y,
  x * Math.sin(phi) + z * Math.cos(phi),
];

const packageRow = (seed, declarationCount = 100) =>
  [seed, 1, 1, declarationCount, 0, 0, 80, 20, -1];

describe("package cloud arm structure", () => {
  const runtime = loadRuntime();

  describe("spiral packages cluster stars onto their knob-defined arms", () => {
    const cases = [
      { name: "two arms", row: [2, 0, 80, 2, 105, 800, 0, 0, 0, 202], minArmShare: 0.35 },
      { name: "four arms", row: [2, 0, 80, 4, 105, 800, 0, 0, 0, 203], minArmShare: 0.18 },
      { name: "six arms", row: [2, 0, 80, 6, 70, 800, 0, 0, 0, 204], minArmShare: 0.12 },
    ];

    for (const scenario of cases) {
      it(`${scenario.name} concentrates the disc band on ${scenario.row[3]} centerlines`, () => {
        const cloud = cloudOf(runtime, scenario.row);
        const points = sampleOffsets(runtime, cloud);
        expect(points.every(point => point.every(Number.isFinite))).toBe(true);

        const { rows, armCount } = spiralArmResiduals(runtime, cloud, points);
        expect(rows.length).toBeGreaterThan(2_000);
        // Healthy median nearest-center distance is 0.13-0.15 rad; a uniform
        // ball sits near pi/(2K) (0.52-0.79 rad for these arm counts).
        expect(median(rows.map(row => row.residual))).toBeLessThan(0.22);
        expect(rows.filter(row => row.residual < 0.22).length / rows.length).toBeGreaterThan(0.55);

        const tally = new Array(armCount).fill(0);
        for (const row of rows) tally[row.arm] += 1;
        const shares = tally.map(count => count / rows.length);
        expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 9);
        // Every requested arm is a real populated mode, not one dominant spoke.
        expect(Math.min(...shares)).toBeGreaterThan(scenario.minArmShare);
      });
    }

    it("uses the arm-fraction knob to scale the arm population", () => {
      const strong = cloudOf(runtime, [2, 0, 80, 3, 105, 800, 0, 0, 0, 210]);
      const sparse = cloudOf(runtime, [2, 0, 80, 3, 105, 100, 0, 0, 0, 210]);
      const strongRows = spiralArmResiduals(runtime, strong, sampleOffsets(runtime, strong)).rows;
      const sparseRows = spiralArmResiduals(runtime, sparse, sampleOffsets(runtime, sparse)).rows;
      const clusteredShare = rows => rows.filter(row => row.residual < 0.22).length / rows.length;

      expect(median(strongRows.map(row => row.residual))).toBeLessThan(0.22);
      expect(clusteredShare(strongRows)).toBeGreaterThan(0.55);
      // armFraction 0.10 leaves most stars on the smooth disc: the residual
      // distribution approaches the uniform nearest-arm baseline (~0.52).
      expect(median(sparseRows.map(row => row.residual))).toBeGreaterThan(0.38);
      expect(clusteredShare(sparseRows)).toBeLessThan(0.40);
    });

    it("maps the winding knob onto the logarithmic pitch law", () => {
      const tight = cloudOf(runtime, [2, 0, 80, 4, 180, 800, 0, 0, 0, 212]);
      const loose = cloudOf(runtime, [2, 0, 80, 4, 60, 800, 0, 0, 0, 212]);
      const centerAt = (cloud, radial) => runtime.dependencySpiralArmTheta(cloud, 0, radial, RADIUS);
      // Same phase seed keeps the orientation term fixed; the winding knob
      // alone must bend the centerline by well over a radian at r=4.
      expect(Math.abs(centerAt(tight, 4) - centerAt(loose, 4))).toBeGreaterThan(1.0);
      for (const cloud of [tight, loose]) {
        const rows = spiralArmResiduals(runtime, cloud, sampleOffsets(runtime, cloud)).rows;
        expect(median(rows.map(row => row.residual))).toBeLessThan(0.25);
      }
    });

    it("keeps the phase seed as a pure Y rotation for an unbarred spiral", () => {
      const first = cloudOf(runtime, [2, 0, 80, 4, 105, 800, 0, 0, 0, 11_111]);
      const second = cloudOf(runtime, [2, 0, 80, 4, 105, 800, 0, 0, 0, 22_222]);
      expect(second.family).toBe(first.family);
      expect(second.armCount).toBe(first.armCount);
      expect(second.winding).toBe(first.winding);
      expect(second.armFraction).toBe(first.armFraction);

      const phi = wrapAngle(second.phase - first.phase);
      let maxError = 0;
      for (let seed = 1; seed <= 2_000; seed += 1) {
        const a = runtime.dependencyCloudOffset(seed, first, RADIUS);
        const b = runtime.dependencyCloudOffset(seed, second, RADIUS);
        const expected = rotateAroundY(a, phi);
        maxError = Math.max(maxError, Math.hypot(b[0] - expected[0], b[1] - expected[1], b[2] - expected[2]));
      }
      expect(maxError).toBeLessThan(1e-9);
    });
  });

  describe("barred spiral packages grow a bar core and bar-tip arms", () => {
    const row = [3, 0, 80, 2, 100, 800, 750, 0, 0, 303];

    it("elongates the inner core along the phase axis and arms follow the barred law", () => {
      const cloud = cloudOf(runtime, row);
      const points = sampleOffsets(runtime, cloud, 6_000);

      const bar = barCoreStats(cloud, points);
      expect(bar.innerCount).toBeGreaterThan(1_500);
      // Healthy long-bar ratio is ~2.2 with PCA aligned to phase within 0.01 rad;
      // a uniform sphere gives a ratio near 1 and an unconstrained axis angle.
      expect(bar.ratio).toBeGreaterThan(1.6);
      expect(bar.axisError).toBeLessThan(0.2);

      const arms = barredOuterArmResiduals(runtime, cloud, points);
      expect(arms.outerCount).toBeGreaterThan(1_500);
      expect(arms.medianResidual).toBeLessThan(0.25);
      expect(arms.withinThird).toBeGreaterThan(0.70);
      // The two bar-end arms both carry stars.
      expect(arms.tallyShare[0]).toBeGreaterThan(0.3);
      expect(arms.tallyShare[1]).toBeGreaterThan(0.3);
    });

    it("rotates the bar core with the seed phase while family and arm count stay fixed", () => {
      const first = cloudOf(runtime, [3, 0, 80, 2, 100, 800, 750, 0, 0, 303]);
      const second = cloudOf(runtime, [3, 0, 80, 2, 100, 800, 750, 0, 0, 777]);
      expect(second.family).toBe(3);
      expect(second.armCount).toBe(first.armCount);
      expect(second.barLength).toBe(first.barLength);
      expect(second.winding).toBe(first.winding);

      const phi = wrapAngle(second.phase - first.phase);
      const tipRadial = RADIUS * first.barLength;
      let compared = 0;
      let maxError = 0;
      for (let seed = 1; seed <= 3_000; seed += 1) {
        const a = runtime.dependencyCloudOffset(seed, first, RADIUS);
        const b = runtime.dependencyCloudOffset(seed, second, RADIUS);
        // The inner population (bar + bulge + smooth disc) draws only on the
        // per-star seed and the cloud phase, so it must be an exact rotation.
        if (Math.hypot(a[0], a[2]) < tipRadial * 0.95) {
          const expected = rotateAroundY(a, phi);
          maxError = Math.max(maxError, Math.hypot(b[0] - expected[0], b[1] - expected[1], b[2] - expected[2]));
          compared += 1;
        }
      }
      expect(compared).toBeGreaterThan(1_000);
      expect(maxError).toBeLessThan(1e-8);

      const barA = barCoreStats(first, sampleOffsets(runtime, first, 4_000));
      const barB = barCoreStats(second, sampleOffsets(runtime, second, 4_000));
      expect(barA.ratio).toBeGreaterThan(1.6);
      expect(barB.ratio).toBeGreaterThan(1.6);
      expect(barA.axisError).toBeLessThan(0.2);
      expect(barB.axisError).toBeLessThan(0.2);
    });
  });

  describe("elliptical, lenticular and irregular packages keep their recipes", () => {
    it("keeps elliptical clouds spherical-ish and free of arm concentration", () => {
      const cloud = cloudOf(runtime, [0, 0, 0, 0, 0, 0, 0, 0, 0, 101]);
      const points = sampleOffsets(runtime, cloud);
      expect(points.every(point => point.every(Number.isFinite))).toBe(true);
      expect(Math.max(...points.map(point => Math.hypot(...point)))).toBeLessThanOrEqual(RADIUS + 1e-9);

      const { rows } = spiralArmResiduals(runtime, cloud, points);
      expect(median(rows.map(row => row.residual))).toBeGreaterThan(0.55);
      expect(rows.filter(row => row.residual < 0.22).length / rows.length).toBeLessThan(0.30);
    });

    it("applies the ellipticity knob to the vertical axis only", () => {
      const round = cloudOf(runtime, [0, 0, 0, 0, 0, 0, 0, 0, 0, 4242]);
      const flat = cloudOf(runtime, [0, 700, 0, 0, 0, 0, 0, 0, 0, 4242]);
      let maxHorizontalError = 0;
      let verticalRound = 0;
      let verticalFlat = 0;
      for (let seed = 1; seed <= 3_000; seed += 1) {
        const a = runtime.dependencyCloudOffset(seed, round, RADIUS);
        const b = runtime.dependencyCloudOffset(seed, flat, RADIUS);
        maxHorizontalError = Math.max(maxHorizontalError, Math.hypot(a[0] - b[0], a[2] - b[2]));
        verticalRound += Math.abs(a[1]);
        verticalFlat += Math.abs(b[1]);
      }
      expect(maxHorizontalError).toBeLessThan(1e-9);
      // ellipticity 0.7 scales the vertical draw by 1 - 0.7 = 0.3 exactly.
      expect(verticalFlat / verticalRound).toBeGreaterThan(0.25);
      expect(verticalFlat / verticalRound).toBeLessThan(0.35);
    });

    it("keeps lenticular discs smooth and irregular clouds clumped but bounded", () => {
      const lenticular = cloudOf(runtime, [1, 0, 350, 0, 0, 0, 0, 0, 0, 102]);
      const lenticularPoints = sampleOffsets(runtime, lenticular);
      const lenticularRows = spiralArmResiduals(runtime, lenticular, lenticularPoints).rows;
      expect(median(lenticularRows.map(row => row.residual))).toBeGreaterThan(0.55);
      expect(lenticularRows.filter(row => row.residual < 0.22).length / lenticularRows.length).toBeLessThan(0.30);

      const irregular = cloudOf(runtime, [4, 0, 0, 0, 0, 0, 0, 4, 600, 404]);
      const irregularPoints = sampleOffsets(runtime, irregular);
      expect(irregularPoints.every(point => point.every(Number.isFinite))).toBe(true);
      expect(Math.max(...irregularPoints.map(point => Math.hypot(...point)))).toBeLessThanOrEqual(RADIUS + 1e-9);
      const irregularRows = spiralArmResiduals(runtime, irregular, irregularPoints).rows;
      expect(median(irregularRows.map(row => row.residual))).toBeGreaterThan(0.55);
      expect(irregularRows.filter(row => row.residual < 0.22).length / irregularRows.length).toBeLessThan(0.30);
      expect(runtime.dependencyCloudOffset(123, irregular, RADIUS))
        .toEqual(runtime.dependencyCloudOffset(123, irregular, RADIUS));
    });
  });

  describe("model wiring aligns row i with package i and falls back per row", () => {
    const matrixRows = [
      [2, 0, 80, 4, 105, 800, 0, 0, 0, 9_001], // 0: valid spiral, row seed wins
      null, // 1: missing row
      [2, 0, 240, 3], // 2: short row
      [2, 0, 240, 4, 120, 520, 0, 0, 0, 1.5], // 3: non-integer trailing seed
      [2, 0.5, 240, 4, 120, 520, 0, 0, 0, 505], // 4: non-integer knob
      null, // 5: missing row
      [3, 0, 80, 2, 100, 800, 750, 0, 0, 9_007], // 6: valid barred after bad rows
    ];
    const packages = [7_001, 7_002, 7_003, 7_004, 7_005, 7_006, 7_007].map(seed => packageRow(seed));
    const wired = loadRuntime(minimalModel({
      totals: { namespaces: 0, packages: packages.length, dependencyStars: 0 },
      packageNames: packages.map((_, index) => `pkg-${index}`),
      packages,
      packageMorphologies: matrixRows,
    }));

    it("decodes valid rows at their index and defaults every bad row to the default spiral", () => {
      const clouds = wired.packageMorphologies;
      expect(clouds).toHaveLength(7);

      expect(clouds[0].family).toBe(2);
      expect(clouds[0].armCount).toBe(4);
      expect(clouds[0].phaseSeed).toBe(9_001);

      for (const index of [1, 2, 3, 4, 5]) {
        expect(clouds[index].family, `cloud ${index} family`).toBe(2);
        expect(clouds[index].armCount, `cloud ${index} arm count`).toBe(3);
        // Fallback keeps the package row's own orientation seed, which is
        // packages[index][0] — the alignment anchor the builder writes.
        expect(clouds[index].phaseSeed, `cloud ${index} seed`).toBe(packages[index][0]);
      }

      expect(clouds[6].family).toBe(3);
      expect(clouds[6].armCount).toBe(2);
      expect(clouds[6].barLength).toBeCloseTo(0.75, 9);
      expect(clouds[6].phaseSeed).toBe(9_007);
    });

    it("builds finite, repeatable offsets for every aligned cloud", () => {
      wired.packageMorphologies.forEach((cloud, index) => {
        const build = () => Array.from(
          { length: 256 },
          (_, seedIndex) => wired.dependencyCloudOffset(seedIndex + 1, cloud, 5),
        );
        const first = build();
        expect(first.every(point => point.every(Number.isFinite)), `cloud ${index} finite`).toBe(true);
        expect(build()).toEqual(first);
      });
    });

    it("gives a fallback cloud the default spiral arm structure", () => {
      const cloud = wired.packageMorphologies[1];
      expect(cloud.compact).toBe(false);
      const points = sampleOffsets(wired, cloud, 5_000);
      const { rows } = spiralArmResiduals(wired, cloud, points);
      // Default Sb knobs carry a modest arm fraction (0.38); the tight-window
      // share is the mixture-sensitive guard, with median well below the
      // uniform K=3 baseline (~0.52).
      expect(median(rows.map(row => row.residual))).toBeLessThan(0.45);
      expect(rows.filter(row => row.residual < 0.22).length / rows.length).toBeGreaterThan(0.30);
    });

    it("falls back for the tail when fewer rows than packages are supplied", () => {
      const tailPackages = [8_001, 8_002, 8_003, 8_004].map(seed => packageRow(seed));
      const runtime = loadRuntime(minimalModel({
        totals: { namespaces: 0, packages: tailPackages.length, dependencyStars: 0 },
        packageNames: tailPackages.map((_, index) => `tail-${index}`),
        packages: tailPackages,
        packageMorphologies: [
          [2, 0, 80, 4, 105, 800, 0, 0, 0, 8_101],
          [3, 0, 80, 2, 100, 800, 750, 0, 0, 8_102],
        ],
      }));
      expect(runtime.packageMorphologies.map(cloud => cloud.family)).toEqual([2, 3, 2, 2]);
      expect(runtime.packageMorphologies[0].phaseSeed).toBe(8_101);
      expect(runtime.packageMorphologies[1].phaseSeed).toBe(8_102);
      expect(runtime.packageMorphologies[2].phaseSeed).toBe(8_003);
      expect(runtime.packageMorphologies[3].phaseSeed).toBe(8_004);
    });

    it("treats absent or null packageMorphologies as all-default spirals", () => {
      for (const packageMorphologies of [undefined, null]) {
        const onePackage = [9_001].map(seed => packageRow(seed));
        const runtime = loadRuntime(minimalModel({
          totals: { namespaces: 0, packages: 1, dependencyStars: 0 },
          packageNames: ["solo-gem"],
          packages: onePackage,
          packageMorphologies,
        }));
        expect(runtime.packageMorphologies).toHaveLength(1);
        expect(runtime.packageMorphologies[0].family).toBe(2);
        expect(runtime.packageMorphologies[0].armCount).toBe(3);
        expect(runtime.packageMorphologies[0].phaseSeed).toBe(9_001);
      }
    });

    it("rebuilds identical geometry from identical input in a fresh runtime", () => {
      const row = [2, 0, 80, 4, 105, 800, 0, 0, 0, 424_242];
      const model = () => minimalModel({
        totals: { namespaces: 0, packages: 1, dependencyStars: 0 },
        packageNames: ["repeat-gem"],
        packages: [packageRow(424_242)],
        packageMorphologies: [row],
      });
      const first = loadRuntime(model());
      const second = loadRuntime(model());
      expect(second.packageMorphologies[0]).toEqual(first.packageMorphologies[0]);
      const offsets = runtimeInstance => Array.from(
        { length: 512 },
        (_, index) => runtimeInstance.dependencyCloudOffset(index + 1, runtimeInstance.packageMorphologies[0], RADIUS),
      );
      expect(offsets(second)).toEqual(offsets(first));
    });
  });
});
