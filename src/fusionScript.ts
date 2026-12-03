import { planFusionFit, type XY } from './fusionSplineSampling';

/** Fusion consumes points in millimetres; only the Python API boundary uses cm. */
export interface FusionSplinePayload {
  units: 'mm'; layout: 'assembly' | 'parts'; inputAngle: number;
  thickness: number; discBStart: number; lobes: number;
  requestedTolerance: number;
  /** Bound of the denser reference polygon, NOT a fitted-spline error bound. */
  profileBound: number;
  groups: { name: string; entities: (
    | { kind: 'circle'; center: number[]; radius: number }
    | { kind: 'polyline'; points: number[][] }
  )[] }[];
}

/**
 * One periodic SketchFittedSpline per disc. Reference polylines are data only;
 * they never become sketch lines. Fusion validates its actual fitted geometry.
 */
export function renderFusionScript(payload: FusionSplinePayload): string {
  if (!(payload.requestedTolerance > 0) || !(payload.profileBound >= 0)
      || payload.profileBound >= payload.requestedTolerance * .5) {
    throw new Error('The fitted-spline reference must be sampled more tightly than half the requested tolerance.');
  }
  const prepared = { ...payload, groups: payload.groups.map(group => ({ ...group,
    entities: group.entities.map(entity => entity.kind === 'polyline'
      ? { ...entity, fitPlan: planFusionFit(entity.points.map(p => [p[0], p[1]] as XY), payload.lobes, payload.requestedTolerance) }
      : entity),
  })) };
  return `# Cycloid Lab - smooth native Fusion sketch import.
# Creates ONE CLOSED FITTED SPLINE through calculated points for each cycloid.
# Exact circles form the bores, output holes, ring rollers and output pins.
# Dense reference polygons below are validation data, NEVER sketch line segments.
# Millimetres in DATA; Fusion API geometry uses centimetres.
# Fitted-spline deviation is CHECKED AT SAMPLES inside Fusion, not globally certified.
# Creates a new unsaved design. No network calls or filesystem writes.
# Run from Utilities > Scripts and Add-Ins > CycloidLabImport.
import json
import math
import traceback
import adsk.core
import adsk.fusion

DATA = json.loads(r'''${JSON.stringify(prepared)}''')
MAX_FIT_POINTS = 4096
MAX_FIT_ATTEMPTS = 3


def point_mm(xy):
    return adsk.core.Point3D.create(xy[0] / 10.0, xy[1] / 10.0, 0)


def segment_distance_squared(point, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    length2 = dx * dx + dy * dy
    parameter = max(0.0, min(1.0, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length2)) if length2 else 0.0
    return (point[0] - a[0] - parameter * dx) ** 2 + (point[1] - a[1] - parameter * dy) ** 2


class SegmentIndex:
    # Spatial bins keep validation local instead of comparing every pair of edges.
    def __init__(self, points, cell):
        self.points, self.cell, self.bins = points, cell, {}
        self.segments = [(points[i], points[(i + 1) % len(points)]) for i in range(len(points))]
        for i, (a, b) in enumerate(self.segments):
            x0, x1 = math.floor(min(a[0], b[0]) / cell), math.floor(max(a[0], b[0]) / cell)
            y0, y1 = math.floor(min(a[1], b[1]) / cell), math.floor(max(a[1], b[1]) / cell)
            if (x1 - x0 + 1) * (y1 - y0 + 1) > 10000:
                raise RuntimeError('Spline geometry escaped the expected profile envelope.')
            for x in range(x0, x1 + 1):
                for y in range(y0, y1 + 1):
                    self.bins.setdefault((x, y), []).append(i)

    def distance(self, point):
        ix, iy = math.floor(point[0] / self.cell), math.floor(point[1] / self.cell)
        best, visited = float('inf'), set()
        for radius in range(5):
            for x in range(ix - radius, ix + radius + 1):
                for y in range(iy - radius, iy + radius + 1):
                    if radius and abs(x - ix) != radius and abs(y - iy) != radius:
                        continue
                    for i in self.bins.get((x, y), []):
                        if i not in visited:
                            visited.add(i)
                            best = min(best, segment_distance_squared(point, *self.segments[i]))
            outside = min(point[0] - (ix - radius) * self.cell,
                          (ix + radius + 1) * self.cell - point[0],
                          point[1] - (iy - radius) * self.cell,
                          (iy + radius + 1) * self.cell - point[1])
            if best <= outside * outside:
                return math.sqrt(best)
        # A poor fit can be far from the intended profile. Do not mistake an empty bin for zero error.
        return math.sqrt(min(segment_distance_squared(point, a, b) for a, b in self.segments))


def inspect_deviation(spline, reference):
    evaluator = spline.geometry.evaluator
    ok, begin, end = evaluator.getParameterExtents()
    if not ok:
        raise RuntimeError('Fusion could not evaluate the fitted spline.')
    ok_start, start_point = evaluator.getPointAtParameter(begin)
    ok_end, end_point = evaluator.getPointAtParameter(end)
    if not ok_start or not ok_end or start_point.distanceTo(end_point) * 10.0 > max(1e-7, DATA['requestedTolerance'] / 100):
        raise RuntimeError('Fusion spline endpoints did not close.')
    ok_a, ta = evaluator.getTangent(begin)
    ok_b, tb = evaluator.getTangent(end)
    if not ok_a or not ok_b or not ta.normalize() or not tb.normalize() or ta.dotProduct(tb) < 1 - 1e-6:
        raise RuntimeError('Fusion spline has a tangent discontinuity at the closing seam.')
    stroke_tolerance = DATA['requestedTolerance'] / 10.0
    ok, stroke_points = evaluator.getStrokes(begin, end, stroke_tolerance / 10.0)
    if not ok or len(stroke_points) < 4:
        raise RuntimeError('Fusion could not produce validation samples for the fitted spline.')
    strokes = [(q.x * 10.0, q.y * 10.0) for q in stroke_points]
    if math.dist(strokes[0], strokes[-1]) < 1e-7:
        strokes.pop()
    if len(strokes) > 250000:
        raise RuntimeError('Spline validation exceeded its sample limit. Use a less extreme profile or a larger tolerance.')
    xs, ys = [q[0] for q in reference], [q[1] for q in reference]
    cell = max(DATA['requestedTolerance'] * 8, math.hypot(max(xs) - min(xs), max(ys) - min(ys)) / 256)
    reference_index, spline_index = SegmentIndex(reference, cell), SegmentIndex(strokes, cell)
    maximum = 0.0
    # Check vertices and chord midpoints in BOTH directions, including the periodic seam.
    # The stroke and reference bounds are reserved in the error budget; interior gaps
    # between validation samples are still not a certified Hausdorff error bound.
    for points, index in [(reference, spline_index), (strokes, reference_index)]:
        for i, point in enumerate(points):
            nxt = points[(i + 1) % len(points)]
            middle = ((point[0] + nxt[0]) / 2, (point[1] + nxt[1]) / 2)
            maximum = max(maximum, index.distance(point), index.distance(middle))
    return maximum + DATA['profileBound'] + stroke_tolerance


def progress_step(progress, message):
    progress.message = message
    adsk.doEvents()
    if progress.wasCancelled:
        raise RuntimeError('Import cancelled. The new design may contain partial sketches.')


def add_closed_spline(sketch, reference, progress, fit_levels):
    checked = None
    previous_deferred = sketch.isComputeDeferred
    sketch.isComputeDeferred = True
    try:
        for attempt, indices in enumerate(fit_levels[:MAX_FIT_ATTEMPTS]):
            if len(indices) < 4 or len(indices) > MAX_FIT_POINTS or len(set(indices)) != len(indices):
                raise RuntimeError('Invalid prepared spline fit-point indices.')
            if min(indices) < 0 or max(indices) >= len(reference):
                raise RuntimeError('Spline fit-point indices fall outside the reference profile.')
            label = sketch.name + ': ' + str(len(indices)) + ' fit points; attempt ' + str(attempt + 1)
            progress_step(progress, label + ' - preparing calculated points')
            fit_points = adsk.core.ObjectCollection.create()
            for i in indices:
                fit_points.add(point_mm(reference[i]))
            spline = None
            try:
                progress_step(progress, label + ' - creating one fitted spline')
                spline = sketch.sketchCurves.sketchFittedSplines.add(fit_points)
                if not spline:
                    raise RuntimeError('Fusion did not create the fitted spline.')
                # Do not pump UI events while the fit is still unfixed.
                # Unique calculated points + isClosed create a periodic spline.
                progress.message = label + ' - making the spline periodic'
                spline.isClosed = True
                progress.message = label + ' - fixing the spline before solving'
                spline.isFixed = True
                if not spline.isClosed:
                    raise RuntimeError('Fusion did not make the fitted spline closed.')
                progress_step(progress, label + ' - checking the actual fitted geometry')
                checked = inspect_deviation(spline, reference)
                if checked <= DATA['requestedTolerance']:
                    return len(indices), checked
            except Exception:
                if spline and spline.isValid:
                    spline.deleteMe()
                raise
            # Delete rejected curves while profiles are still deferred.
            # Never fall back to sketch lines or compute regions for rejected fits.
            spline.deleteMe()
        raise RuntimeError(sketch.name + ': fitted spline did not meet the sampled deviation target '
                           + str(DATA['requestedTolerance']) + ' mm within ' + str(MAX_FIT_POINTS)
                           + ' fit points. Last checked value: ' + str(checked)
                           + ' mm. Increase export tolerance slightly or move the design away from a cusp, then export again.')
    finally:
        sketch.isComputeDeferred = previous_deferred


def run(context):
    app = adsk.core.Application.get()
    ui = app.userInterface
    progress = None
    try:
        app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
        design = adsk.fusion.Design.cast(app.activeProduct)
        if not design:
            raise RuntimeError('Fusion did not create a mechanical design.')
        root = design.rootComponent
        # Fusion forbids assigning the root component name; leave it unchanged.
        progress = ui.createProgressDialog()
        progress.isCancelButtonShown = True
        progress.show('Cycloid Lab', 'Creating smooth cycloid sketches', 0, len(DATA['groups']))
        reports = []
        for number, group in enumerate(DATA['groups']):
            if progress.wasCancelled:
                raise RuntimeError('Import cancelled. The new design may contain partial sketches.')
            sketch = root.sketches.add(root.xYConstructionPlane)
            sketch.name = group['name']
            profile_count = 0
            previous_profiles_shown = sketch.areProfilesShown
            sketch.areProfilesShown = False
            sketch.isComputeDeferred = True
            try:
                for entity in group['entities']:
                    if entity['kind'] == 'polyline':
                        profile_count += 1
                        points = entity['points']
                        fit_count, checked = add_closed_spline(sketch, points, progress, entity['fitPlan']['levels'])
                        reports.append(group['name'] + ': one closed fitted spline, ' + str(fit_count)
                                       + ' fit points; checked deviation ' + format(checked, '.6f') + ' mm')
                if sketch.sketchCurves.sketchFittedSplines.count != profile_count or sketch.sketchCurves.sketchLines.count != 0:
                    raise RuntimeError('Unexpected segmented geometry in ' + group['name'])
                for entity in group['entities']:
                    if entity['kind'] == 'circle':
                        sketch.sketchCurves.sketchCircles.addByCenterRadius(point_mm(entity['center']), entity['radius'] / 10.0)
                progress_step(progress, sketch.name + ' - computing closed regions once')
            finally:
                try:
                    sketch.isComputeDeferred = False
                finally:
                    sketch.areProfilesShown = previous_profiles_shown
            regions = sketch.profiles.count
            expected = len(group['entities'])
            if regions != expected:
                raise RuntimeError(group['name'] + ': expected ' + str(expected)
                                   + ' closed regions; Fusion found ' + str(regions) + '. Do not use this partial import.')
            reports.append(group['name'] + ': ' + str(regions) + ' closed regions')
            progress.progressValue = number + 1
            adsk.doEvents()
        progress.hide()
        app.activeViewport.fit()
        ui.messageBox('Created both cycloids as single closed fitted splines, plus exact circles.\\n'
                      + '\\n'.join(reports)
                      + '\\nSpline checks are sample-based, not a global accuracy guarantee.'
                      + '\\nHide other sketches before extruding. A starts at 0 mm; B at '
                      + str(DATA['discBStart']) + ' mm. Disc thickness: ' + str(DATA['thickness']) + ' mm.'
                      + '\\nThis design is unsaved.')
    except Exception:
        if progress:
            progress.hide()
        ui.messageBox('Cycloid Lab import did not finish. Do not use partial geometry.\\n' + traceback.format_exc())
`;
}
