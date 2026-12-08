"""Independent SciPy verification of serialized NURBS and generated Python helpers.
This does NOT replace the native Fusion QA in fusion-native-spline-qa.py.
"""
import ast
import json
from pathlib import Path
import subprocess
import numpy as np
from scipy.interpolate import BSpline

ROOT=Path(__file__).resolve().parents[1]
source=subprocess.check_output(['node','--import','tsx','--input-type=module','-e',
    "import {createFusionScript} from './src/export.ts'; import {DEFAULT_PARAMS} from './src/model.ts'; process.stdout.write(createFusionScript(DEFAULT_PARAMS));"],cwd=ROOT,text=True)
tree=ast.parse(source)
assign=next(n for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='DATA' for t in n.targets))
data=json.loads(ast.literal_eval(assign.value.args[0]))
function=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='expected_point')
namespace={}
exec(compile(ast.Module(body=[function],type_ignores=[]),'<generated helper>','exec'),namespace)
max_error=0
for group in data['groups'][:2]:
    entity=group['entities'][0]
    cp=np.array(entity['points'])
    knots=np.array(entity['knots'])
    curve=BSpline(knots,cp,3)
    count=len(cp)-3
    for i in range(count):
        for u in [.0,.137,.679,.999]:
            expected=namespace['expected_point'](entity,i,u)
            max_error=max(max_error,float(np.linalg.norm(curve(3+i+u)-expected)))
    for derivative in [0,1,2]:
        assert np.linalg.norm(curve(3,nu=derivative)-curve(3+count,nu=derivative))<1e-9
assert max_error<1e-10
assert 'sketchLines.add' not in source and 'sketchFittedSplines.add' not in source
assert 'sketchFixedSplines.addByNurbsCurve' in source
report={'passed':True,'independent_evaluator':'scipy.interpolate.BSpline','maximum_evaluator_difference_mm':max_error,
        'closure_derivatives_checked':[0,1,2],'python_syntax_valid':True,'native_Fusion_test':False}
(ROOT/'output/fusion-spline-helper-validation.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report,indent=2))
