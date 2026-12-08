/** Fixed NURBS preserve the exported control geometry without an editable fit-point solve. */
export const FUSION_SCRIPT_NAME = 'CycloidLabSmoothImport';
export const FUSION_EXPORTER_VERSION = 'fixed-nurbs-adaptive-2026.12.08-r3';

export interface FusionSplinePayload {
  units: 'mm'; layout: 'assembly' | 'parts'; inputAngle: number;
  thickness: number; discBStart: number; lobes: number;
  requestedTolerance: number; profileBound: number;
  groups: { name: string; entities: (
    | { kind: 'circle'; center: number[]; radius: number }
    | { kind: 'spline'; points: number[][]; knots: number[] }
  )[] }[];
}

export function renderFusionScript(payload: FusionSplinePayload): string {
  return `# ${FUSION_SCRIPT_NAME} - ${FUSION_EXPORTER_VERSION}
# Cycloid Lab - one smooth, closed periodic NURBS per cycloid.
# Uses the SAME cubic spline control geometry as the SPLINE DXF export.
# No polyline segments, no thousands-of-fit-points sketch solver.
# Millimetres in DATA; centimetres only at the Fusion API boundary.
# Creates four sketches in a NEW UNSAVED design. No network or file writes.
# Regenerate in Cycloid Lab to change geometry; the imported outline is fixed.
import json
import math
import traceback
import adsk.core
import adsk.fusion

EXPORTER_VERSION = '${FUSION_EXPORTER_VERSION}'
DATA = json.loads(r'''${JSON.stringify(payload)}''')


def point_mm(xy):
    return adsk.core.Point3D.create(xy[0] / 10.0, xy[1] / 10.0, 0)


def expected_point(entity, span, u):
    # Cubic de Boor evaluation on the actual nonuniform knot interval.
    knots = entity['knots']
    parameter = knots[span+3] + u * (knots[span+4] - knots[span+3])
    work = [list(point) for point in entity['points'][span:span+4]]
    for level in range(1, 4):
        for j in range(3, level-1, -1):
            index = span+j
            denominator = knots[index+4-level] - knots[index]
            if denominator <= 0:
                raise RuntimeError('Invalid cubic knot interval in the exported curve.')
            alpha = (parameter-knots[index]) / denominator
            work[j] = [(1-alpha)*work[j-1][axis] + alpha*work[j][axis] for axis in (0, 1)]
    return work[3]


def check_native_curve(curve, entity):
    evaluator = curve.evaluator
    ok, start, end = evaluator.getParameterExtents()
    if not ok or not math.isfinite(start) or not math.isfinite(end) or end <= start:
        raise RuntimeError('Could not evaluate the imported spline.')
    count = len(entity['points']) - 3
    knots = entity['knots']
    source_start, source_end = knots[3], knots[-4]
    if len(knots) != len(entity['points'])+4 or source_end <= source_start:
        raise RuntimeError('Invalid exported spline knot vector.')
    samples = [(i, u) for i in range(count) for u in (0.0, 0.5)] + [(count-1, 1.0)]
    source_parameters = [knots[i+3] + u*(knots[i+4]-knots[i+3]) for i, u in samples]
    # Fusion can rescale the knot domain. Preserve nonuniform interval spacing.
    parameters = [start + (end-start)*(t-source_start)/(source_end-source_start) for t in source_parameters]
    ok, native = evaluator.getPointsAtParameters(parameters)
    if not ok or len(native) != len(samples):
        raise RuntimeError('Native spline evaluation failed.')
    if any(not all(math.isfinite(value) for value in (p.x,p.y,p.z)) for p in native):
        raise RuntimeError('Native spline evaluation returned a non-finite point.')
    error_mm = max(math.dist((p.x*10, p.y*10, p.z*10), expected_point(entity, i, u)+[0.0])
                   for p, (i, u) in zip(native, samples))
    # The export leaves 5% reserve for serialization and native representation.
    if error_mm > DATA['requestedTolerance'] * 0.04 or native[0].distanceTo(native[-1])*10 > 1e-6:
        raise RuntimeError('Fusion changed or opened the spline; maximum sampled discrepancy: '
                           + str(error_mm) + ' mm. Do not use this partial import.')
    return error_mm


def build_design(progress=None):
    app = adsk.core.Application.get()
    app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
    design = adsk.fusion.Design.cast(app.activeProduct)
    if not design:
        raise RuntimeError('Fusion did not create a mechanical design.')
    root = design.rootComponent
    reports = []
    for number, group in enumerate(DATA['groups']):
        if progress:
            progress.message = group['name'] + ': direct fixed-NURBS / circle import'
            adsk.doEvents()
        if progress and progress.wasCancelled:
            raise RuntimeError('Import cancelled. The new document contains partial sketches.')
        sketch = root.sketches.add(root.xYConstructionPlane)
        sketch.name = group['name']
        shown = sketch.areProfilesShown
        sketch.areProfilesShown = False
        sketch.isComputeDeferred = True
        try:
            for entity in group['entities']:
                if entity['kind'] == 'spline':
                    # This is the standard extended-knot representation of a
                    # geometrically periodic curve. Fusion's periodic=True API
                    # expects a different compact knot convention. False preserves
                    # our full knot vector; closure/C2 continuity are in the poles.
                    curve = adsk.core.NurbsCurve3D.createNonRational(
                        [point_mm(p) for p in entity['points']], 3, entity['knots'], False)
                    if not curve:
                        raise RuntimeError('Fusion rejected the periodic NURBS definition.')
                    spline = sketch.sketchCurves.sketchFixedSplines.addByNurbsCurve(curve)
                    if not spline:
                        raise RuntimeError('Fusion could not create the fixed spline.')
                    checked = check_native_curve(spline.geometry, entity)
                    reports.append(group['name'] + ': 1 closed spline; native discrepancy '
                                   + format(checked, '.9f') + ' mm')
                else:
                    sketch.sketchCurves.sketchCircles.addByCenterRadius(point_mm(entity['center']), entity['radius'] / 10.0)
        finally:
            try:
                sketch.isComputeDeferred = False
            finally:
                sketch.areProfilesShown = shown
        expected = len(group['entities'])
        regions = sketch.profiles.count
        if regions != expected or sketch.sketchCurves.count != expected or sketch.sketchCurves.sketchLines.count:
            raise RuntimeError(group['name'] + ': expected ' + str(expected)
                               + ' curves and closed regions, found ' + str(sketch.sketchCurves.count)
                               + ' / ' + str(regions) + '. Do not use this partial import.')
        reports.append(group['name'] + ': ' + str(regions) + ' closed regions, 0 lines')
        if progress:
            progress.progressValue = number + 1
        adsk.doEvents()
    return design, reports


def run(context):
    app = adsk.core.Application.get()
    ui = app.userInterface
    progress = None
    try:
        progress = ui.createProgressDialog()
        progress.isCancelButtonShown = True
        progress.show('Cycloid Lab - ' + EXPORTER_VERSION, 'Direct fixed-NURBS import', 0, len(DATA['groups']))
        design, reports = build_design(progress)
        progress.hide()
        app.activeViewport.fit()
        ui.messageBox(EXPORTER_VERSION + '\\nCreated two smooth cycloid outlines and separate roller/pin sketches.\\n'
                      + '\\n'.join(reports)
                      + '\\nAnalytic profile deviation bound: ' + format(DATA['profileBound'], '.9f') + ' mm.'
                      + '\\nHide other sketches before extruding. A starts at 0 mm; B at '
                      + str(DATA['discBStart']) + ' mm. Disc thickness: ' + str(DATA['thickness']) + ' mm.'
                      + '\\nThis design is unsaved. Regenerate the script to change the fixed outline.')
    except Exception:
        if progress:
            progress.hide()
        ui.messageBox(EXPORTER_VERSION + '\\nCycloid Lab import did not finish. Do not use partial geometry.\\n' + traceback.format_exc())
`;
}
