"""Pure helper checks and mocked execution-order contracts; no native Fusion geometry."""
from pathlib import Path
import ast
import json
import math
import random
import subprocess


ROOT = Path(__file__).resolve().parents[1]
source = subprocess.check_output([
    'node', '--import', 'tsx', '--input-type=module', '-e',
    "import {createFusionScript} from './src/export.ts';"
    "import {DEFAULT_PARAMS} from './src/model.ts';"
    "process.stdout.write(createFusionScript(DEFAULT_PARAMS));",
], cwd=ROOT, text=True)
tree = ast.parse(source)
payload_node = next(node for node in tree.body if isinstance(node, ast.Assign)
                    and any(isinstance(target, ast.Name) and target.id == 'DATA' for target in node.targets))
payload = json.loads(ast.literal_eval(payload_node.value.args[0]))
selected = [node for node in tree.body if isinstance(node, (ast.FunctionDef, ast.ClassDef))
            and node.name in ['segment_distance_squared', 'SegmentIndex']]
namespace = {'math': math, 'DATA': payload}
for node in tree.body:
    if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
        if node.targets[0].id in ['MAX_FIT_POINTS', 'INITIAL_FIT_POINTS']:
            namespace[node.targets[0].id] = ast.literal_eval(node.value)
exec(compile(ast.Module(body=selected, type_ignores=[]), '<generated spline helpers>', 'exec'), namespace)
reference = payload['groups'][0]['entities'][0]['points']
distance_squared = namespace['segment_distance_squared']
cell = math.hypot(max(p[0] for p in reference)-min(p[0] for p in reference),
                  max(p[1] for p in reference)-min(p[1] for p in reference))/256
index = namespace['SegmentIndex'](reference, cell)
rng = random.Random(20261130)
largest_difference = 0.0
# Points both near the intended surface and far away exercise the empty-bin fallback.
for case in range(220):
    a = reference[rng.randrange(len(reference))]
    offset = .02 if case < 180 else 20.0
    point = (a[0]+rng.uniform(-offset,offset), a[1]+rng.uniform(-offset,offset))
    exact = math.sqrt(min(distance_squared(point, reference[i], reference[(i+1)%len(reference)])
                          for i in range(len(reference))))
    difference = abs(index.distance(point)-exact)
    largest_difference = max(largest_difference,difference)
    assert difference < 1e-10, (point, difference)

cases = []
for group in payload['groups']:
    entity = next((entity for entity in group['entities'] if entity['kind']=='polyline'), None)
    if entity is None:
        continue
    lobes, count, plan = payload['lobes'], len(entity['points']), entity['fitPlan']
    counts = []
    assert 1 <= len(plan['levels']) <= 3
    assert plan['proxySampledErrorMm'] <= plan['proxyTargetMm'] <= payload['requestedTolerance']/4
    for indices in plan['levels']:
        assert len(indices) == len(set(indices)) and indices == sorted(indices)
        assert indices[0] == 0 and indices[-1] < count
        assert len(indices) <= 4096 and len(indices) >= 3
        if plan['usedToothSymmetry']:
            assert count % lobes == 0
            size, per_tooth = len(indices)//lobes, count//lobes
            template = indices[:size]
            for tooth in range(lobes):
                assert [i-tooth*per_tooth for i in indices[tooth*size:(tooth+1)*size]] == template
        counts.append(len(indices))
    assert counts == sorted(counts)
    cases.append({'group':group['name'],'lobes':lobes,'reference_points':count,'fit_counts':counts,
                  'proxy_sampled_error_mm':plan['proxySampledErrorMm']})

# These mocks check API-call ordering only. They deliberately cannot fit, evaluate,
# close, solve or extrude geometry, and are not evidence of a successful Fusion run.
from types import SimpleNamespace


class MockSpline:
    def __init__(self, owner, identifier, points):
        self.owner, self.identifier, self.points = owner, identifier, points
        self.isValid, self._closed, self._fixed = True, False, False

    @property
    def isClosed(self):
        return self._closed

    @isClosed.setter
    def isClosed(self, value):
        assert self.owner.sketch.isComputeDeferred
        if self.owner.fail_at == 'close':
            raise RuntimeError('Injected mock close failure.')
        self._closed = value
        self.owner.events.append(('closed', self.identifier, value))

    @property
    def isFixed(self):
        return self._fixed

    @isFixed.setter
    def isFixed(self, value):
        assert self.owner.sketch.isComputeDeferred and self.isClosed
        if self.owner.fail_at == 'fix':
            raise RuntimeError('Injected mock fix failure.')
        self._fixed = value
        self.owner.events.append(('fixed', self.identifier, value))

    def deleteMe(self):
        assert self.isValid
        self.owner.events.append(('delete', self.identifier, self.owner.sketch.isComputeDeferred))
        self.isValid = False
        return True


class MockSplineCollection:
    def __init__(self, owner):
        self.owner, self.created = owner, []

    @property
    def live(self):
        return [spline for spline in self.created if spline.isValid]

    @property
    def count(self):
        return len(self.live)

    def add(self, points):
        assert self.owner.sketch.isComputeDeferred
        assert not self.live, 'A rejected trial remained live when the next fit was added.'
        spline = MockSpline(self.owner, len(self.created), list(points))
        self.created.append(spline)
        self.owner.events.append(('add', spline.identifier))
        return spline


class MockSketch:
    def __init__(self, owner):
        self.owner, self.name, self._deferred = owner, 'DISC_TEST', False
        self.sketchCurves = SimpleNamespace(
            sketchFittedSplines=MockSplineCollection(owner),
            sketchLines=SimpleNamespace(count=0),
        )

    @property
    def isComputeDeferred(self):
        return self._deferred

    @isComputeDeferred.setter
    def isComputeDeferred(self, value):
        if not value:
            live = self.sketchCurves.sketchFittedSplines.live
            assert all(spline.isFixed for spline in live), 'Attempted to solve an unfixed live spline.'
            self.owner.events.append(('solve', tuple(spline.identifier for spline in live)))
        else:
            self.owner.events.append(('defer',))
        self._deferred = value


class MockObjectCollection(list):
    @classmethod
    def create(cls):
        return cls()

    def add(self, point):
        self.append(point)


runtime_nodes = [node for node in tree.body if isinstance(node, ast.FunctionDef)
                 and node.name in ['point_mm', 'progress_step', 'add_closed_spline']]
runtime_constants = {}
for node in tree.body:
    if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
        if node.targets[0].id in ['MAX_FIT_POINTS', 'MAX_FIT_ATTEMPTS']:
            runtime_constants[node.targets[0].id] = ast.literal_eval(node.value)


class MockRuntime:
    def __init__(self, deviations, cancel_at=None, nodes=None, fail_at=None):
        self.events, self.deviations = [], iter(deviations)
        self.cancel_at, self.fail_at = cancel_at, fail_at
        self.progress = SimpleNamespace(message='', wasCancelled=False)
        self.sketch = MockSketch(self)
        self.levels = [[0, 3, 6, 9], [0, 1, 3, 4, 6, 7, 9, 10], list(range(12))]
        self.reference = [(math.cos(i*math.tau/12), math.sin(i*math.tau/12)) for i in range(12)]
        self.namespace = {
            **runtime_constants, 'DATA': {**payload, 'requestedTolerance': .001},
            'fit_indices': lambda reference, attempt: self.levels[attempt],
            'inspect_deviation': self.inspect,
            'adsk': SimpleNamespace(
                doEvents=self.do_events,
                core=SimpleNamespace(ObjectCollection=MockObjectCollection,
                                     Point3D=SimpleNamespace(create=lambda x, y, z: (x, y, z))),
            ),
        }
        exec(compile(ast.Module(body=runtime_nodes if nodes is None else nodes, type_ignores=[]),
                     '<generated spline runtime contract>', 'exec'), self.namespace)

    def do_events(self):
        assert all(spline.isFixed for spline in self.sketch.sketchCurves.sketchFittedSplines.live), \
            'Attempted to pump events with an unfixed live spline.'
        self.events.append(('progress', self.progress.message))
        if self.cancel_at and self.cancel_at in self.progress.message:
            self.progress.wasCancelled = True

    def inspect(self, spline, reference):
        assert reference is self.reference
        assert spline.isClosed and spline.isFixed and spline.isValid
        assert self.sketch.isComputeDeferred
        self.events.append(('inspect', spline.identifier))
        return next(self.deviations)

    def run(self):
        function = self.namespace['add_closed_spline']
        args = [self.sketch, self.reference, self.progress]
        # The adaptive selection revision supplies precomputed levels explicitly.
        if function.__code__.co_argcount == 4:
            args.append(self.levels)
        return function(*args)


runtime_cases = []
accepted = MockRuntime([.0005])
assert accepted.run() == (4, .0005)
curves = accepted.sketch.sketchCurves
assert curves.sketchFittedSplines.count == 1 and curves.sketchLines.count == 0
assert len(curves.sketchFittedSplines.created) == 1
assert curves.sketchFittedSplines.live[0].isClosed and curves.sketchFittedSplines.live[0].isFixed
assert not accepted.sketch.isComputeDeferred
assert accepted.events.index(('closed', 0, True)) < accepted.events.index(('fixed', 0, True))
assert accepted.events.index(('fixed', 0, True)) < accepted.events.index(('solve', (0,)))
runtime_cases.append('accepted trial is one closed fixed spline before recompute')

retried = MockRuntime([.002, .0004])
assert retried.run() == (8, .0004)
assert len(retried.sketch.sketchCurves.sketchFittedSplines.created) == 2
assert retried.sketch.sketchCurves.sketchFittedSplines.count == 1
assert retried.events.index(('delete', 0, True)) < retried.events.index(('add', 1))
assert [event for event in retried.events if event[0] == 'solve'] == [('solve', (1,))]
runtime_cases.append('rejected trial is deleted before adding its replacement')

batched = MockRuntime([.0005])
batched.sketch.isComputeDeferred = True
assert batched.run() == (4, .0005)
assert batched.sketch.isComputeDeferred
assert not any(event[0] == 'solve' for event in batched.events)
batched.sketch.isComputeDeferred = False
assert batched.events[-1] == ('solve', (0,))
runtime_cases.append('helper preserves caller deferral until a fixed curve can be solved once')

rejected = MockRuntime([.002, .002, .002])
try:
    rejected.run()
except RuntimeError as error:
    assert 'did not meet' in str(error)
else:
    raise AssertionError('All rejected fits must report failure.')
assert rejected.sketch.sketchCurves.sketchFittedSplines.count == 0
assert not rejected.sketch.isComputeDeferred
runtime_cases.append('bounded rejected trials leave no spline curves')

for stage in ['creating one fitted spline', 'checking the actual fitted geometry']:
    cancelled = MockRuntime([], cancel_at=stage)
    try:
        cancelled.run()
    except RuntimeError as error:
        assert 'cancelled' in str(error)
    else:
        raise AssertionError('Cancellation must interrupt import.')
    assert cancelled.sketch.sketchCurves.sketchFittedSplines.count == 0
    assert not cancelled.sketch.isComputeDeferred
    assert not any(event[0] == 'inspect' for event in cancelled.events)
    assert cancelled.events[-1] == ('solve', ())
    if stage != 'creating one fitted spline':
        assert ('delete', 0, True) in cancelled.events
        assert cancelled.events.index(('delete', 0, True)) < len(cancelled.events)-1
    runtime_cases.append('cancel at '+stage+' cleans up while solve is deferred')

for stage in ['close', 'fix']:
    failed = MockRuntime([], fail_at=stage)
    try:
        failed.run()
    except RuntimeError as error:
        assert 'Injected mock '+stage+' failure.' in str(error)
    else:
        raise AssertionError('An API failure must interrupt import.')
    assert failed.sketch.sketchCurves.sketchFittedSplines.count == 0
    assert not failed.sketch.isComputeDeferred
    assert failed.events[-1] == ('solve', ())
    assert ('delete', 0, True) in failed.events
    assert failed.events.index(('delete', 0, True)) < len(failed.events)-1
    runtime_cases.append('failure while setting '+stage+' deletes unfixed curve before solve')

# Prove this harness rejects the specific old ordering that stalled native Fusion:
# ending deferral with hundreds of unconstrained fit points still live.
class RemoveFixAssignment(ast.NodeTransformer):
    def visit_Assign(self, node):
        if any(isinstance(target, ast.Attribute) and target.attr == 'isFixed' for target in node.targets):
            return ast.copy_location(ast.Pass(), node)
        return node


mutated_tree = RemoveFixAssignment().visit(ast.parse(source))
mutated_nodes = [node for node in mutated_tree.body if isinstance(node, ast.FunctionDef)
                 and node.name in ['point_mm', 'progress_step', 'add_closed_spline']]
unfixed_regression = MockRuntime([.0005], nodes=mutated_nodes)
# Isolate the recompute guard from the earlier atomic-event/inspection guards.
# A removed fix assignment must still fail at the mock solver boundary itself.
unfixed_regression.namespace['adsk'].doEvents = lambda: None
unfixed_regression.namespace['inspect_deviation'] = lambda spline, reference: .0005
try:
    unfixed_regression.run()
except AssertionError as error:
    assert 'unfixed live spline' in str(error)
else:
    raise AssertionError('The regression guard failed to detect an unfixed solve.')
runtime_cases.append('mutation regression detects a solve with an unfixed live spline')

class PumpEventsBeforeFix(ast.NodeTransformer):
    def visit_Assign(self, node):
        if any(isinstance(target, ast.Attribute) and target.attr == 'isFixed' for target in node.targets):
            unsafe_event = ast.Expr(value=ast.Call(func=ast.Name(id='progress_step', ctx=ast.Load()),
                                                  args=[ast.Name(id='progress', ctx=ast.Load()),
                                                        ast.Constant(value='unsafe injected event pump')],
                                                  keywords=[]))
            return [ast.copy_location(unsafe_event, node), node]
        return node


event_tree = ast.fix_missing_locations(PumpEventsBeforeFix().visit(ast.parse(source)))
event_nodes = [node for node in event_tree.body if isinstance(node, ast.FunctionDef)
               and node.name in ['point_mm', 'progress_step', 'add_closed_spline']]
event_regression = MockRuntime([.0005], nodes=event_nodes)
try:
    event_regression.run()
except AssertionError as error:
    assert 'pump events with an unfixed live spline' in str(error)
else:
    raise AssertionError('The atomic-creation guard failed to detect an unfixed event pump.')
assert event_regression.sketch.sketchCurves.sketchFittedSplines.count == 0
assert not event_regression.sketch.isComputeDeferred
runtime_cases.append('mutation regression detects event pumping before the new spline is fixed')

report = {'passed':True, 'nearest_segment_cases':220,
          'max_index_vs_brute_force_distance_difference_mm':largest_difference,
          'sampling_cases':cases,
          'mocked_runtime_contracts':runtime_cases,
          'scope':'Python syntax, spatial nearest-segment search, bounded periodic point selection and mocked API ordering only. The mocks do not fit or solve geometry. Native fitted shape and extrusion require Fusion.'}
destination = ROOT/'output'/'fusion-spline-helper-validation.json'
destination.write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
print('Generated spline Python syntax and independent helper checks passed.')
print(f'220 indexed nearest-distance checks; max difference {largest_difference:.3e} mm.')
print('Fit-point sampling: unique, periodic where available, bounded to 4096 points.')
print(f'{len(runtime_cases)} mocked runtime ordering contracts passed; no native geometry claim.')
