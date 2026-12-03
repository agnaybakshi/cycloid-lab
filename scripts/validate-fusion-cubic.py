"""Independent development audit of the spline point-selection proxy.

Run: python scripts/validate-fusion-cubic.py
Optional development dependencies: NumPy and SciPy >= 1.10 (versions recorded).
Neither is a browser or generated Fusion-script runtime dependency.

Compares the TypeScript cyclic solver/evaluator with SciPy's periodic CubicSpline,
then checks first-level proxy curves against dense cycloid reference polygons.
This does NOT validate Autodesk's fitted spline, native import or extrusion.
"""
from __future__ import annotations

import json
import math
from pathlib import Path
import subprocess

import numpy as np
import scipy
from scipy.interpolate import CubicSpline

ROOT = Path(__file__).resolve().parents[1]
TARGET_MM = 0.001


def node_cases():
    rng = np.random.default_rng(4217)
    cases = []
    for count, scale in [(4, 1), (5, 1), (11, 1), (97, 1), (300, 0.001), (1170, 1), (49, 10000)]:
        angles = np.r_[0, np.cumsum(rng.uniform(0.25, 1.75, count - 1))]
        angles *= 2 * math.pi / (angles[-1] + 1)
        radii = scale * (2 + 0.15 * np.sin(3 * angles) + 0.07 * np.cos(7 * angles))
        points = np.column_stack((radii * np.cos(angles), 0.6 * radii * np.sin(angles)))
        cases.append({"name": f"random-{count}-scale-{scale}", "points": points.tolist()})
    script = """
import {periodicCubic,planFusionFit} from './src/fusionSplineSampling.ts';
import {adaptiveProfile} from './src/export.ts';
import {DEFAULT_PARAMS} from './src/model.ts';
const cases=CASE_DATA;
const target=TARGET_DATA;
const reference={...DEFAULT_PARAMS,N:36,R:34,rollerRadius:2.5,e:.75,outputCount:6,
  outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5,discThickness:5};
const recovered={...DEFAULT_PARAMS,N:46,R:45,rollerRadius:2.5,e:.82,outputCount:6,
  outputPitchRadius:22,outputPinRadius:2.5,boreRadius:13,discThickness:5,discGap:3};
for(const [name,p] of [['default',DEFAULT_PARAMS],['reference-36-pin',reference],
  ['near-cusp-36-pin',{...reference,e:.78}],['recovered-46-pin',recovered]]) {
  const sample=adaptiveProfile(p,target/4), dense=sample.points.map(q=>[q.x,q.y]);
  const plan=planFusionFit(dense,p.N-1,target);
  cases.push({name,points:plan.levels[0].map(i=>dense[i]),plan,reference:dense,
    referenceBound:sample.maxErrorBound,lobes:p.N-1});
}
const simple={...DEFAULT_PARAMS,N:12,R:36,rollerRadius:4,e:1.5,outputCount:5,
  outputPitchRadius:19,outputPinRadius:3,boreRadius:8};
const original=adaptiveProfile(simple,target/4).points.map(q=>[q.x,q.y]);
const rotated=original.map(([x,y])=>[x*Math.cos(.53)-y*Math.sin(.53)+28,x*Math.sin(.53)+y*Math.cos(.53)-9]);
const stretched=original.map(([x,y])=>[x*1.005,y]);
const transformations=[original,rotated,stretched].map(points=>planFusionFit(points,simple.N-1,target));
const result=cases.map(c=>{
  const fit=periodicCubic(c.points), samples=[];
  for(let i=0;i<c.points.length;i++) for(const u of [0,.07,.33,.5,.91,1])
    samples.push({i,u,point:fit.evaluate(i,u)});
  return {...c,spans:fit.spans,second:fit.second,samples};
});
console.log(JSON.stringify({cases:result,transformations}));
""".replace("CASE_DATA", json.dumps(cases)).replace("TARGET_DATA", str(TARGET_MM))
    # Send source through stdin: Windows command-line length limits are too small
    # for the deliberately large randomized input fixture.
    return json.loads(subprocess.check_output(
        ["node", "--import", "tsx", "--input-type=module"], input=script, text=True, cwd=ROOT))


def scipy_curve(points):
    spans = np.linalg.norm(np.roll(points, -1, axis=0) - points, axis=1)
    knots = np.r_[0, np.cumsum(spans)]
    return CubicSpline(knots, np.vstack([points, points[0]]), bc_type="periodic"), knots, spans


def compare_solver(row):
    points = np.asarray(row["points"])
    curve, knots, spans = scipy_curve(points)
    parameters = np.asarray([knots[s["i"]] + s["u"] * spans[s["i"]] for s in row["samples"]])
    expected, actual = curve(parameters), np.asarray([s["point"] for s in row["samples"]])
    point_error = float(np.max(np.linalg.norm(actual - expected, axis=1)))
    expected_second = curve(knots[:-1], 2)
    second_error = float(np.max(np.abs(np.asarray(row["second"]).T - expected_second)))
    assert point_error < 1e-8 * (1 + np.max(np.abs(points))), (row["name"], point_error)
    assert second_error < 2e-8 * (1 + np.max(np.abs(expected_second))), (row["name"], second_error)
    assert np.max(np.abs(np.asarray(row["spans"]) - spans)) < 1e-9
    return {"name": row["name"], "fit_points": len(points), "evaluation_samples": len(parameters),
            "max_point_difference": point_error, "max_second_derivative_difference": second_error}


def distances_to_polyline(points, polyline):
    """Exact nearest distance to every segment of the supplied local polyline."""
    starts, directions = polyline[:-1], np.diff(polyline, axis=0)
    length2 = np.sum(directions * directions, axis=1)
    assert np.all(length2 > 0)
    delta = points[:, None, :] - starts[None, :, :]
    fraction = np.clip(np.sum(delta * directions, axis=2) / length2, 0, 1)
    errors = np.linalg.norm(delta - fraction[:, :, None] * directions, axis=2)
    return np.min(errors, axis=1)


def with_midpoints(points):
    return np.vstack([points, (points[:-1] + points[1:]) / 2])


def inspect_profile(row):
    reference = np.asarray(row["reference"])
    plan = row["plan"]
    indices = plan["levels"][0]
    for level in plan["levels"]:
        assert 4 <= len(level) <= 4096
        assert level == sorted(set(level)) and level[0] == 0 and level[-1] < len(reference)
    assert plan["proxySampledErrorMm"] <= plan["proxyTargetMm"]
    points = reference[indices]
    curve, knots, spans = scipy_curve(points)
    stroke_budget = TARGET_MM / 80
    maximum = 0.0
    sample_count = 0
    # Check every interval, including the closing seam; no assumption that the
    # closest curve lies in this interval is needed. Restricting the comparison
    # to corresponding intervals is conservative for the sampled distances.
    for interval, a in enumerate(indices):
        b = indices[interval + 1] if interval + 1 < len(indices) else len(reference)
        second = curve([knots[interval], knots[interval + 1]], 2)
        maximum_second = float(np.max(np.linalg.norm(second, axis=1)))
        segments = max(8, math.ceil(math.sqrt(maximum_second * spans[interval] ** 2 / (8 * stroke_budget))))
        sampled_curve = curve(np.linspace(knots[interval], knots[interval + 1], segments + 1))
        local_reference = reference[np.arange(a, b + 1) % len(reference)]
        forward = distances_to_polyline(with_midpoints(local_reference), sampled_curve)
        reverse = distances_to_polyline(with_midpoints(sampled_curve), local_reference)
        maximum = max(maximum, float(forward.max()), float(reverse.max()))
        sample_count += len(forward) + len(reverse)
    value_with_budgets = maximum + stroke_budget + row["referenceBound"]
    assert value_with_budgets <= TARGET_MM, (row["name"], value_with_budgets)
    return {"name": row["name"], "fit_points_by_attempt": [len(level) for level in plan["levels"]],
            "used_tooth_symmetry": plan["usedToothSymmetry"], "reference_vertices": len(reference),
            "sample_count": sample_count, "proxy_reported_sampled_error_mm": plan["proxySampledErrorMm"],
            "independent_sampled_interval_deviation_mm": maximum,
            "cubic_stroke_error_budget_mm": stroke_budget, "reference_chord_error_bound_mm": row["referenceBound"],
            "sampled_value_plus_budgets_mm": value_with_budgets, "target_mm": TARGET_MM}


def main():
    data = node_cases()
    solver_results = [compare_solver(row) for row in data["cases"]]
    profile_results = [inspect_profile(row) for row in data["cases"] if "plan" in row]
    original, rotated, stretched = data["transformations"]
    assert original["usedToothSymmetry"] and rotated["usedToothSymmetry"]
    assert original["levels"] == rotated["levels"]
    assert abs(original["proxySampledErrorMm"] - rotated["proxySampledErrorMm"]) < 1e-10
    assert not stretched["usedToothSymmetry"]
    report = {"passed": True, "numpy_version": np.__version__, "scipy_version": scipy.__version__,
              "dependencies": "Optional development audit only; not required by the browser or generated Fusion script.",
              "solver_cases": solver_results, "profile_cases": profile_results,
              "rigid_transform_invariance": True, "asymmetric_reference_uses_full_outline": True,
              "scope": "Independent SciPy comparison of the TypeScript periodic cubic proxy and sampled first-attempt geometry. Sampled distances plus reference/stroke budgets are not a certified continuous spline error bound. Autodesk may fit or parameterize differently. No native Fusion import, performance or extrusion result is asserted."}
    destination = ROOT / "output" / "fusion-cubic-validation.json"
    destination.parent.mkdir(exist_ok=True)
    destination.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"Periodic cubic audit passed: {len(solver_results)} solver cases, {len(profile_results)} sampled cycloid checks; SciPy {scipy.__version__}.")
    print(f"Largest solver point difference: {max(row['max_point_difference'] for row in solver_results):.9g}.")
    for row in profile_results:
        print(f"{row['name']}: {row['fit_points_by_attempt']}; sampled value plus budgets {row['sampled_value_plus_budgets_mm']:.9f} mm <= {TARGET_MM} mm.")
    print(f"Report: {destination}")


if __name__ == "__main__":
    main()
