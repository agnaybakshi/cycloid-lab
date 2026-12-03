/** Reproducible numerical audit. Run: npx tsx scripts/validate-model.ts */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { DEFAULT_PARAMS, TAU, analyze, cross, dot, evaluate, geometry, norm, profileGeometry, profilePoint, rotate, sub, type Params } from '../src/model';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = resolve(root, 'output/validation.json');
const packageJson = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const started = performance.now();
const checks: { name: string; passed: boolean; actual: number; expected: number; tolerance: number; kind: string }[] = [];
function check(name: string, actual: number, expected: number, tolerance: number, kind = 'identity'): void {
  checks.push({ name, passed: Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance, actual, expected, tolerance, kind });
}
const testFiles = readdirSync(resolve(root, 'src')).filter(f => f.endsWith('.test.ts')).sort().map(f => `src/${f}`);
const unitRun = spawnSync(process.execPath, ['--import', 'tsx', '--test', '--test-reporter=tap', ...testFiles], {
  cwd: root, encoding: 'utf8', windowsHide: true, timeout: 120000,
});
const unitText = `${unitRun.stdout ?? ''}\n${unitRun.stderr ?? ''}`;
const testCount = Number(unitText.match(/^# tests (\d+)/m)?.[1] ?? 0);
const passedCount = Number(unitText.match(/^# pass (\d+)/m)?.[1] ?? 0);
const p = { ...DEFAULT_PARAMS };
const a120 = analyze(p, 120), a360 = analyze(p, 360);
const meanOutputPowerW = a360.cycle[0].outputPower;
const meanInputPowerW = meanOutputPowerW + a360.meanLosses.total;
check('Default output power from T_out*abs(omega_in)/Z', meanOutputPowerW, 30 * (600 * TAU / 60) / 20, 1e-10);
check('Default 360-sample-density mean input power regression', meanInputPowerW, 106.94626891491724, 1e-6, 'implementation regression, not experimental reference');
check('Default loss-free input torque', evaluate({ ...p, frictionRing: 0, frictionOutput: 0, bearingFriction: 0, sealTorque: 0, churningCoeff: 0 }, 0.37).inputTorque!, 1.5, 1e-12);
check('Default 120/360 efficiency convergence', a120.meanEfficiency!, a360.meanEfficiency!, 1e-6, 'sampling convergence');

let maxTangencyErrorMm = 0, maxNormalOrthogonality = 0, maxTorqueResidualNm = 0;
let maxClosureErrorMm = 0, maxPowerBalanceErrorW = 0, maxPhaseCenterResidualMm = 0;
let maxHoleIndexingErrorMm = 0, maxSymmetryErrorMm = 0;
for (const N of [7, 10, 21, 40]) {
  const q = { ...p, N, e: p.R / N * 0.6, rollerRadius: 1 };
  for (let i = 0; i < 137; i++) {
    const theta = TAU * (i + 0.271) / 137, s = evaluate(q, theta);
    maxTorqueResidualNm = Math.max(maxTorqueResidualNm, s.torqueResidual);
    maxPowerBalanceErrorW = Math.max(maxPowerBalanceErrorW, Math.abs(s.inputPower - s.outputPower - s.losses.total));
    maxPhaseCenterResidualMm = Math.max(maxPhaseCenterResidualMm, Math.hypot(s.discs[0].center.x + s.discs[1].center.x, s.discs[0].center.y + s.discs[1].center.y));
    for (const c of s.contacts) {
      const ring = { x: q.R * Math.cos(TAU * c.pin / N), y: q.R * Math.sin(TAU * c.pin / N) };
      maxTangencyErrorMm = Math.max(maxTangencyErrorMm, Math.abs(norm(sub(ring, c.point)) - q.rollerRadius));
    }
    for (const d of s.discs) for (let pin = 0; pin < q.outputCount; pin++) {
      const phi = TAU * pin / q.outputCount;
      const localHole = { x: q.outputPitchRadius * Math.cos(phi + d.localHolePhase), y: q.outputPitchRadius * Math.sin(phi + d.localHolePhase) };
      const expected = { x: q.outputPitchRadius * Math.cos(phi + s.outputAngle), y: q.outputPitchRadius * Math.sin(phi + s.outputAngle) };
      maxHoleIndexingErrorMm = Math.max(maxHoleIndexingErrorMm, norm(sub(rotate(localHole, d.rotation), expected)));
    }
    const g = profileGeometry(q, theta);
    maxNormalOrthogonality = Math.max(maxNormalOrthogonality, Math.abs(dot(g.normal, g.tangent)));
    maxClosureErrorMm = Math.max(maxClosureErrorMm, norm(sub(g.point, profilePoint(q, theta + TAU))));
    maxSymmetryErrorMm = Math.max(maxSymmetryErrorMm, norm(sub(rotate(g.point, TAU / (N - 1)), profilePoint(q, theta + TAU / (N - 1)))));
  }
}
for (const [name, value, tolerance] of [
  ['Nominal ring tangency maximum residual (mm)', maxTangencyErrorMm, 1e-10],
  ['Unit normal/tangent orthogonality maximum residual', maxNormalOrthogonality, 1e-10],
  ['Disc torque balance maximum residual (Nm)', maxTorqueResidualNm, 1e-10],
  ['Profile closure maximum residual (mm)', maxClosureErrorMm, 1e-10],
  ['Z-fold profile symmetry maximum residual (mm)', maxSymmetryErrorMm, 1e-10],
  ['Power balance maximum residual (W)', maxPowerBalanceErrorW, 1e-10],
  ['Opposite eccentric-center maximum residual (mm)', maxPhaseCenterResidualMm, 1e-10],
  ['Common carrier hole indexing maximum residual (mm)', maxHoleIndexingErrorMm, 1e-10],
] as const) check(name, value, 0, tolerance);

const scaled = { ...p };
for (const key of ['R', 'rollerRadius', 'e', 'discThickness', 'discGap', 'outputPitchRadius', 'outputPinRadius', 'boreRadius', 'profileClearance', 'outputClearance', 'bearingRadius'] as const) scaled[key] *= 2;
const gScale = geometry(scaled);
check('2x dimensions: area ratio', gScale.area / a120.geometry.area, 4, 1e-10);
check('2x dimensions: mass ratio', gScale.massPerDisc / a120.geometry.massPerDisc, 8, 1e-10);
check('2x dimensions: polar inertia ratio', gScale.polarInertia / a120.geometry.polarInertia, 32, 1e-10);
check('2x dimensions: fixed-torque force ratio', evaluate(scaled, 0.73).maxForce / evaluate(p, 0.73).maxForce, 0.5, 1e-10);

const liParams = { ...p, N: 40, R: 82, rollerRadius: 3.5, e: 1.5 };
let liMin = 90, liMinimumParameter = 0;
for (let i = 0; i <= 100000; i++) {
  const parameter = i / 100000 * Math.PI / 39, angle = profileGeometry(liParams, parameter).pressureAngle;
  if (angle < liMin) { liMin = angle; liMinimumParameter = parameter; }
}
check('Li geometry derivative-normal pressure minimum', liMin, 41.842473, 0.000002, 'independent equation calculation; published numerical result not reproduced');

// Independent integration uses a prime point count and a shifted phase grid.
// This checks sensitivity to the commensurate input-angle grid used by analyze.
function shiftedIntegration(params: Params, revolutions: number, count = 4093) {
  let loss = 0, peakRingHertz = 0, peakOutputHertz = 0, peakRingForce = 0, peakOutputForce = 0;
  for (let i = 0; i < count; i++) {
    const s = evaluate(params, TAU * revolutions * (i + 0.38196601125) / count);
    loss += s.losses.total / count;
    for (const c of s.contacts) { peakRingHertz = Math.max(peakRingHertz, c.hertzPressure ?? 0); peakRingForce = Math.max(peakRingForce, c.force); }
    for (const c of s.outputContacts) { peakOutputHertz = Math.max(peakOutputHertz, c.hertzPressure ?? 0); peakOutputForce = Math.max(peakOutputForce, c.force); }
  }
  return { samples: count, inputRevolutions: revolutions, phaseOffsetFraction: 0.38196601125, meanLossW: loss, peakRingHertzMPa: peakRingHertz, peakOutputHertzMPa: peakOutputHertz, peakRingForceN: peakRingForce, peakOutputForceN: peakOutputForce };
}
const shifted = shiftedIntegration(p, a360.repeatInputRevolutions);
check('Shifted prime-grid versus 360-density mean loss', shifted.meanLossW, a360.meanLosses.total, 0.0001, 'independent sampling convergence');

// Independent numerical area integration at three resolutions. This uses
// the exact profile derivatives but does not call geometry()'s integrator.
function integrateProfile(params: Params, panels: number) {
  const Z = params.N - 1, dt = TAU / Z / panels;
  let area = 0, perimeter = 0;
  for (let i = 0; i <= panels; i++) {
    const g = profileGeometry(params, dt * i), w = i === 0 || i === panels ? 1 : i % 2 ? 4 : 2;
    area += w * cross(g.point, g.first) / 2; perimeter += w * norm(g.first);
  }
  return { panelsPerLobe: panels, grossAreaMm2: area * dt / 3 * Z, outerPerimeterMm: perimeter * dt / 3 * Z };
}
const integration = [256, 1024, 4096].map(n => integrateProfile(p, n));
check('Simpson gross-area 1024/4096 convergence', integration[1].grossAreaMm2, integration[2].grossAreaMm2, 1e-7, 'integration convergence');
check('Simpson perimeter 1024/4096 convergence', integration[1].outerPerimeterMm, integration[2].outerPerimeterMm, 1e-7, 'integration convergence');

const filesToHash = ['src/model.ts', ...testFiles, 'src/export.ts'].filter(f => { try { readFileSync(resolve(root, f)); return true; } catch { return false; } });
const report = {
  metadata: {
    protocolVersion: '1.0.0', application: packageJson.name, applicationVersion: packageJson.version,
    generatedAtUTC: new Date().toISOString(), documentationDate: '2026-11-09', nodeVersion: process.version,
    command: 'npx tsx scripts/validate-model.ts', sourceSha256: Object.fromEntries(filesToHash.map(f => [f, createHash('sha256').update(readFileSync(resolve(root, f))).digest('hex')])),
    status: checks.every(c => c.passed) && unitRun.status === 0 && testCount > 0 ? 'pass' : 'fail',
    durationMilliseconds: performance.now() - started,
  },
  units: { length: 'mm', area: 'mm^2', mass: 'kg', inertia: 'kg m^2', force: 'N', torque: 'N m', speed: 'rpm', pressure: 'MPa', power: 'W', pressureAngle: 'degree', efficiency: 'fraction' },
  unitTests: { command: 'node --import tsx --test --test-reporter=tap src/*.test.ts', files: testFiles, exitCode: unitRun.status, total: testCount, passed: passedCount, output: unitText.trim() },
  defaultCase: { parameters: p, geometry: a360.geometry, outputRpm: a360.cycle[0].outputRpm, meanOutputPowerW, meanInputPowerW, meanInputTorqueNm: a360.meanInputTorque, meanEfficiency: a360.meanEfficiency, meanLossesW: a360.meanLosses, peakCombinedHertzMPa: a360.peakHertzPressure, peakBearingLoadN: a360.peakBearingLoad, shiftedContactFamilyAudit: shifted },
  convergence: {
    inputRevolutionsForCompleteAssemblyRepeat: a120.repeatInputRevolutions,
    density120: { retainedInputTurnSamples: a120.cycle.length, averagingSamples: a120.averagingSamples, meanEfficiency: a120.meanEfficiency, meanLossW: a120.meanLosses.total },
    density360: { retainedInputTurnSamples: a360.cycle.length, averagingSamples: a360.averagingSamples, meanEfficiency: a360.meanEfficiency, meanLossW: a360.meanLosses.total },
    relativeMeanLossChange: Math.abs(a120.meanLosses.total - a360.meanLosses.total) / a360.meanLosses.total,
    relativeShiftedMeanLossChange: Math.abs(shifted.meanLossW - a360.meanLosses.total) / shifted.meanLossW,
    profileIntegration: integration,
  },
  publishedBenchmark: { source: 'Li et al. (2020), DOI 10.3390/app10041266, Table 1 and Eq.(5)', parameters: { N: 40, Z: 39, Rmm: 82, rollerRadiusMm: 3.5, eccentricityMm: 1.5 }, reportedMinimumDegrees: 42.24, derivativeNormalMinimumDegrees: liMin, minimumParameterRadians: liMinimumParameter, normalizedLobePhaseDegrees: liMinimumParameter * 39 * 180 / Math.PI, discrepancyDegrees: liMin - 42.24, status: 'unresolved published numerical discrepancy; not a reproduced benchmark' },
  checks,
  limitations: [
    'Internal numerical verification and regression do not establish experimental accuracy.',
    'Forces and losses use nominal zero-clearance contact, equal normal stiffness per family, imposed phase load share and no friction feedback.',
    'Pins do not spin independently; rolling-element losses require calibrated effective coefficients or another model.',
    'Hertz results are local elastic line-contact pressure, not material allowables or gearbox torque ratings.',
    'Complete-repeat averages and peaks are sampled; high tooth counts can require resolution/phase-grid refinement.',
    'Clearance equilibrium, backlash, dynamic stiffness, fatigue, thermal balance and bearing life are not solved.',
  ],
};
mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n');
console.log(`Cycloid Lab ${packageJson.version} numerical audit: ${report.metadata.status.toUpperCase()}`);
console.log(`Unit tests: ${passedCount}/${testCount}; numerical checks: ${checks.filter(c => c.passed).length}/${checks.length}`);
console.log(`Default: ${meanOutputPowerW.toFixed(9)} W out; ${meanInputPowerW.toFixed(9)} W in; ${(a360.meanEfficiency! * 100).toFixed(6)}% estimated efficiency`);
console.log(`Averaging: ${a120.averagingSamples} -> ${a360.averagingSamples} phases over ${a120.repeatInputRevolutions} input revolutions; relative loss change ${report.convergence.relativeMeanLossChange.toExponential(4)}`);
console.log(`Li minimum: calculated ${liMin.toFixed(6)} deg; reported 42.24 deg; unresolved discrepancy`);
console.log(`Report: ${outputPath}`);
if (report.metadata.status !== 'pass') {
  for (const failed of checks.filter(c => !c.passed)) console.error(`FAIL: ${failed.name}: ${failed.actual} versus ${failed.expected} +/- ${failed.tolerance}`);
  if (unitRun.status !== 0) console.error(unitText);
  process.exitCode = 1;
}
