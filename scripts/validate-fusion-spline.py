"""Independent SciPy verification of serialized cubic NURBS and Python helpers.
Includes full-profile comparisons and nonuniform native-domain mapping checks.
This does NOT replace the native Fusion QA in fusion-native-spline-qa.py.
"""
import ast
import json
import math
from pathlib import Path
import subprocess
import numpy as np
from scipy.interpolate import BSpline

ROOT = Path(__file__).resolve().parents[1]
script = """
import {createFusionScript} from './src/export.ts';
import {DEFAULT_PARAMS} from './src/model.ts';
const cases = [
  ['compact',DEFAULT_PARAMS],
  ['36-pin-near-cusp',{...DEFAULT_PARAMS,N:36,R:34,e:.79,rollerRadius:2.5,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5}],
  ['46-pin-reference',{...DEFAULT_PARAMS,N:46,R:45,e:.82,rollerRadius:2.5,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:13}],
  ['46-pin-installed-geometry',{...DEFAULT_PARAMS,N:46,R:46,e:.930,rollerRadius:1.75,outputCount:6,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:13,discThickness:5,discGap:3,profileClearance:0,outputClearance:0}],
  ['46-pin-eight-output-geometry',{...DEFAULT_PARAMS,N:46,R:46,e:.928,rollerRadius:1.75,outputCount:8,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:13,discThickness:5,discGap:3,profileClearance:0,outputClearance:0}],
  ['100-pin',{...DEFAULT_PARAMS,N:100,R:65,e:.576563073472017,rollerRadius:1.5,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5}],
  ['120-pin',{...DEFAULT_PARAMS,N:120,R:65,e:.4529717893516999,rollerRadius:1.5,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5}],
];
process.stdout.write(JSON.stringify(cases.map(([name,p])=>({name,p,source:createFusionScript(p,{tolerance:.001,inputAngle:.371})}))));
"""
cases = json.loads(subprocess.check_output(
    ['node', '--import', 'tsx', '--input-type=module', '-e', script], cwd=ROOT, text=True))


def analytic_profile(p, t):
    n, r, e = p['N'], p['R'], p['e']
    nx, ny = r*math.cos(t)-n*e*math.cos(n*t), r*math.sin(t)-n*e*math.sin(n*t)
    length = math.hypot(nx, ny)
    offset = p['rollerRadius']+p['profileClearance']
    return np.array([r*math.cos(t)-e*math.cos(n*t)-offset*nx/length,
                     r*math.sin(t)-e*math.sin(n*t)-offset*ny/length])


class Point:
    """Fake API point used only to test the generated domain-mapping helper."""
    def __init__(self, xy):
        self.x, self.y = float(xy[0])/10, float(xy[1])/10
        self.z = 0.0

    def distanceTo(self, other):
        return math.dist((self.x,self.y,self.z), (other.x,other.y,other.z))


class RescaledEvaluator:
    def __init__(self, curve, start, end):
        self.curve, self.start, self.end = curve, start, end

    def getParameterExtents(self):
        return True, -7.0, 19.0

    def getPointsAtParameters(self, parameters):
        return True, [Point(self.curve(self.start+(t+7)/26*(self.end-self.start))) for t in parameters]


maximum_evaluator_error = maximum_profile_error = 0.0
nonuniform_seen = False
results = []
for row in cases:
    source, p = row['source'], row['p']
    tree = ast.parse(source)
    assign = next(n for n in tree.body if isinstance(n, ast.Assign)
                  and any(isinstance(t, ast.Name) and t.id == 'DATA' for t in n.targets))
    data = json.loads(ast.literal_eval(assign.value.args[0]))
    functions = [n for n in tree.body if isinstance(n, ast.FunctionDef)
                 and n.name in ('expected_point','check_native_curve')]
    namespace = {'math': math, 'DATA': data}
    exec(compile(ast.Module(body=functions, type_ignores=[]), '<generated helper>', 'exec'), namespace)
    profile_error = evaluator_error = native_mapping_error = 0.0
    max_seam_residual = [0.0, 0.0, 0.0]
    for disc, group in enumerate(data['groups'][:2]):
        entity = group['entities'][0]
        cp, knots = np.array(entity['points']), np.array(entity['knots'])
        curve = BSpline(knots, cp, 3)
        count = len(cp)-3
        start, end = knots[3], knots[-4]
        nonuniform_seen |= bool(np.ptp(np.diff(knots[3:-3])) > 1e-10)
        phi = data['inputAngle']+disc*math.pi
        angle = -phi/(p['N']-1)
        rotation = np.array([[math.cos(angle),-math.sin(angle)], [math.sin(angle),math.cos(angle)]])
        center = p['e']*np.array([math.cos(phi),math.sin(phi)])
        for i in range(count):
            for u in (0.0,.071,.293,.617,.923,1.0):
                t = knots[i+3]+u*(knots[i+4]-knots[i+3])
                value = curve(t)
                expected = namespace['expected_point'](entity,i,u)
                evaluator_error = max(evaluator_error,float(np.linalg.norm(value-expected)))
                analytic_t = 2*math.pi*(t-start)/(end-start)
                exact = center+rotation @ analytic_profile(p,analytic_t)
                profile_error = max(profile_error,float(np.linalg.norm(value-exact)))
        for derivative in (0,1,2):
            residual = float(np.linalg.norm(curve(start,nu=derivative)-curve(end,nu=derivative)))
            scale = max(1.0,float(np.linalg.norm(curve(start,nu=derivative))))
            assert residual <= 1e-8*scale, (row['name'],derivative,residual)
            max_seam_residual[derivative] = max(max_seam_residual[derivative],residual)
        fake_curve = type('Curve', (), {'evaluator': RescaledEvaluator(curve,start,end)})()
        native_mapping_error = max(native_mapping_error,namespace['check_native_curve'](fake_curve,entity))
    assert evaluator_error < 1e-10, (row['name'],evaluator_error)
    assert profile_error <= data['profileBound'] <= data['requestedTolerance'], (row['name'],profile_error,data['profileBound'])
    assert native_mapping_error < 1e-9
    assert 'sketchLines.add' not in source and 'sketchFittedSplines.add' not in source
    assert 'sketchFixedSplines.addByNurbsCurve' in source
    maximum_evaluator_error = max(maximum_evaluator_error,evaluator_error)
    maximum_profile_error = max(maximum_profile_error,profile_error)
    results.append({'name':row['name'],'spans_per_disc':count,'maximum_evaluator_difference_mm':evaluator_error,
                    'maximum_sampled_profile_error_mm':profile_error,'continuous_profile_bound_mm':data['profileBound'],
                    'seam_derivative_residuals':max_seam_residual,'simulated_native_domain_mapping_error_mm':native_mapping_error})

assert nonuniform_seen, 'No nonuniform knot fixture was exercised.'
report = {'passed':True,'independent_evaluator':'scipy.interpolate.BSpline',
          'maximum_evaluator_difference_mm':maximum_evaluator_error,'maximum_sampled_profile_error_mm':maximum_profile_error,
          'nonuniform_knots_checked':nonuniform_seen,'closure_derivatives_checked':[0,1,2],
          'python_syntax_valid':True,'native_Fusion_test':False,'cases':results}
(ROOT/'output').mkdir(exist_ok=True)
(ROOT/'output/fusion-spline-helper-validation.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report,indent=2))
