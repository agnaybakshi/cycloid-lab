"""Developer-only Fusion QA. Copy beside generated geometry.py and four part DXFs.

Creates two NEW UNSAVED documents; never modifies an existing user's design.
Writes only native-qa.json in this test script's directory. Run in Fusion.
"""
import json
import math
from pathlib import Path
import time
import traceback
import adsk.core
import adsk.fusion


def inspect_and_extrude(design, data, check_native, stage=lambda message: None):
    root = design.rootComponent
    assert root.sketches.count == 4 and root.bRepBodies.count == 0
    rows = []
    for i, group in enumerate(data['groups']):
        stage('Inspecting ' + group['name'])
        disc_started = time.perf_counter()
        sketch = root.sketches.item(i)
        sketch.name = group['name']
        curves = sketch.sketchCurves
        assert curves.sketchLines.count == 0
        assert curves.count == len(group['entities'])
        assert sketch.profiles.count == len(group['entities'])
        if not group['name'].startswith('DISC_'):
            assert curves.sketchCircles.count == len(group['entities'])
            continue
        spline_curves = [curves.item(j) for j in range(curves.count)
                         if curves.item(j).geometry.objectType == adsk.core.NurbsCurve3D.classType()]
        assert len(spline_curves) == 1
        native_error = check_native(spline_curves[0].geometry, group['entities'][0])
        for entity in group['entities']:
            if entity['kind'] == 'circle':
                matches = [curves.sketchCircles.item(j).geometry for j in range(curves.sketchCircles.count)
                           if math.dist((curves.sketchCircles.item(j).geometry.center.x*10,
                                         curves.sketchCircles.item(j).geometry.center.y*10), entity['center']) < 1e-6]
                assert len(matches) == 1 and abs(matches[0].radius*10-entity['radius']) < 1e-6
        profile = max((sketch.profiles.item(j) for j in range(sketch.profiles.count)),
                      key=lambda p: p.areaProperties().area)
        assert profile.profileLoops.count == len(group['entities'])
        assert all(profile.profileLoops.item(j).profileCurves.count == 1 for j in range(profile.profileLoops.count))
        expected_volume = profile.areaProperties(adsk.fusion.CalculationAccuracy.HighCalculationAccuracy).area * data['thickness']/10
        extrudes = root.features.extrudeFeatures
        inp = extrudes.createInput(profile, adsk.fusion.FeatureOperations.NewBodyFeatureOperation)
        z = 0 if i == 0 else data['discBStart']
        inp.startExtent = adsk.fusion.OffsetStartDefinition.create(adsk.core.ValueInput.createByReal(z/10))
        inp.setOneSideExtent(adsk.fusion.DistanceExtentDefinition.create(
            adsk.core.ValueInput.createByReal(data['thickness']/10)), adsk.fusion.ExtentDirections.PositiveExtentDirection)
        stage('Extruding ' + group['name'])
        extrusion_started = time.perf_counter()
        feature = extrudes.add(inp)
        extrusion_seconds = time.perf_counter()-extrusion_started
        assert feature.bodies.count == 1
        body = feature.bodies.item(0)
        body.name = group['name'] + ' smooth export QA'
        assert body.isSolid
        assert feature.sideFaces.count == len(group['entities'])
        assert body.faces.count == len(group['entities']) + 2
        assert abs(body.boundingBox.minPoint.z*10-z) < 1e-5
        assert abs(body.boundingBox.maxPoint.z*10-z-data['thickness']) < 1e-5
        volume = body.getPhysicalProperties(adsk.fusion.CalculationAccuracy.HighCalculationAccuracy).volume
        assert abs(volume-expected_volume) < max(1e-5,expected_volume*1e-4), f'Volume {volume} != area * thickness {expected_volume}'
        sketch.isVisible = False
        rows.append({'disc':group['name'], 'sketch_curves':curves.count, 'lines':curves.sketchLines.count, 'spline_type':spline_curves[0].objectType, 'native_curve_error_mm':native_error,
                     'extrusion_seconds':extrusion_seconds, 'inspection_and_extrusion_seconds':time.perf_counter()-disc_started,
                     'spline_control_points':len(group['entities'][0]['points']),
                     'side_faces':feature.sideFaces.count, 'total_faces':body.faces.count,
                     'volume_mm3':volume*1000, 'z_start_mm':z, 'thickness_mm':data['thickness']})
    assert root.bRepBodies.count == 2
    return rows


def run(context):
    app = adsk.core.Application.get()
    directory = Path(__file__).resolve().parent
    report = {'passed':False, 'fusion_version':app.version}
    started = time.perf_counter()
    def stage(message):
        report['stage'] = message
        report['elapsed_seconds'] = time.perf_counter()-started
        (directory/'native-qa.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    try:
        namespace = {}
        exec(compile((directory/'geometry.py').read_text(encoding='utf-8'), 'geometry.py', 'exec'), namespace)
        stage('Importing fixed NURBS script')
        design, messages = namespace['build_design']()
        report['script_import_seconds'] = time.perf_counter()-started
        report['native_messages'] = messages
        report['script'] = inspect_and_extrude(design, namespace['DATA'], namespace['check_native_curve'],stage)
        app.activeViewport.fit()
        report['script_total_seconds'] = time.perf_counter()-started
        (directory/'native-qa.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
        app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
        design = adsk.fusion.Design.cast(app.activeProduct)
        root = design.rootComponent
        report['dxf_imports'] = []
        for filename in ['cycloid-disc-A.dxf','cycloid-disc-B.dxf','ring-rollers.dxf','output-pins.dxf']:
            stage('Importing DXF ' + filename)
            import_started = time.perf_counter()
            options = app.importManager.createDXF2DImportOptions(str(directory/filename),root.xYConstructionPlane)
            options.isSingleSketchResult = True
            result = app.importManager.importToTarget2(options,root)
            assert result and result.count == 1
            report['dxf_imports'].append({'file':filename,'seconds':time.perf_counter()-import_started})
        report['dxf'] = inspect_and_extrude(design, namespace['DATA'], namespace['check_native_curve'],stage)
        app.activeViewport.fit()
        report['passed'] = True
        report['total_seconds'] = time.perf_counter()-started
        report['stage'] = 'Passed'
        app.userInterface.messageBox('SMOOTH EXPORT QA PASSED\nNative script AND four DXFs imported and extruded.\n'
            + '\n'.join(row['disc']+': '+str(row['total_faces'])+' total faces (one outer side face)'
                        for row in report['dxf'])+'\nBoth test designs are unsaved. Existing designs were preserved.')
    except Exception:
        report['error'] = traceback.format_exc()
        app.userInterface.messageBox('Smooth export QA did not pass:\n'+report['error'])
    finally:
        (directory/'native-qa.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
