"""Independent DXF audit. Requires optional development package ezdxf.

Run after `npm run export:example`. This checks serialized files and independently
recomputes geometry; it does not claim that Fusion has imported or extruded them.
"""
from __future__ import annotations

import base64
import io
import json
import math
from pathlib import Path
import subprocess
import zipfile

import ezdxf

ROOT = Path(__file__).resolve().parents[1]
TAU = 2 * math.pi
LAYERS = ["DISC_A", "DISC_B", "RING_ROLLERS", "OUTPUT_PINS"]
FILENAMES = ["cycloid-disc-A.dxf", "cycloid-disc-B.dxf", "ring-rollers.dxf", "output-pins.dxf"]


def serialized_structure(text):
    """Check the actual file before ezdxf can create missing defaults on load.

    Fusion rejected our former minimalist writer despite an ezdxf audit pass.
    These checks enforce the complete layout/object graph used by the tested
    R2000 writer; they are not a universal specification for every DXF version.
    """
    lines = text.splitlines()
    assert len(lines) % 2 == 0, "Unpaired DXF group code/value"
    pairs = [(int(lines[i]), lines[i+1].strip()) for i in range(0, len(lines), 2)]
    records = []
    for pair in pairs:
        if pair[0] == 0:
            records.append([])
        if records:
            records[-1].append(pair)
    assert records[-1] == [(0, "EOF")]
    by_handle = {}
    for record in records:
        if record[0][1] == "SECTION":
            continue  # Header variables can also use group code 5.
        handles = [v.upper() for c, v in record if c == 5]
        if handles:
            assert len(handles) == 1 and handles[0] not in by_handle, "Duplicate object handle"
            by_handle[handles[0]] = record
    seed_index = pairs.index((9, "$HANDSEED"))
    assert pairs[seed_index+1][0] == 5
    assert int(pairs[seed_index+1][1], 16) > max(int(h, 16) for h in by_handle)
    layouts = [r for r in records if r[0] == (0, "LAYOUT")]
    blocks = [r for r in records if r[0] == (0, "BLOCK_RECORD")]
    assert len(layouts) == 2, "Serialized Model/Paper LAYOUT objects are missing"
    assert len(blocks) == 2, "Serialized model/paper block records are missing"
    root = [r for r in records if r[0] == (0, "DICTIONARY") and (3, "ACAD_LAYOUT") in r]
    assert len(root) == 1, "Serialized root ACAD_LAYOUT dictionary link is missing"
    location = root[0].index((3, "ACAD_LAYOUT"))
    assert root[0][location+1][0] == 350
    layout_dictionary = by_handle[root[0][location+1][1].upper()]
    assert layout_dictionary[0] == (0, "DICTIONARY")
    for block in blocks:
        block_handle = next(v.upper() for c, v in block if c == 5)
        layout_handle = next(v.upper() for c, v in block if c == 340)
        layout = by_handle[layout_handle]
        assert layout[0] == (0, "LAYOUT")
        assert [v.upper() for c, v in layout if c == 330][-1] == block_handle
        assert (350, layout_handle) in [(c, v.upper()) for c, v in layout_dictionary]
    return {"serialized_layouts": len(layouts), "serialized_unique_handles": len(by_handle)}


def close(a, b, tolerance=1e-10):
    assert abs(a - b) <= tolerance, (a, b, tolerance)


def profile(p, t):
    """Independent Python implementation of the analytic normal offset."""
    n, r, e = p["N"], p["R"], p["e"]
    nx, ny = r * math.cos(t) - n * e * math.cos(n*t), r * math.sin(t) - n * e * math.sin(n*t)
    length = math.hypot(nx, ny)
    offset = p["rollerRadius"] + p["profileClearance"]
    return (r * math.cos(t) - e * math.cos(n*t) - offset * nx / length,
            r * math.sin(t) - e * math.sin(n*t) - offset * ny / length)


def transform(v, center, angle):
    x, y = v
    return (center[0] + x * math.cos(angle) - y * math.sin(angle),
            center[1] + x * math.sin(angle) + y * math.cos(angle))


def segment_distance(point, start, end):
    x, y = end[0] - start[0], end[1] - start[1]
    u = max(0, min(1, ((point[0]-start[0])*x + (point[1]-start[1])*y) / (x*x+y*y)))
    return math.hypot(point[0]-start[0]-u*x, point[1]-start[1]-u*y)


def inspect_zip(row):
    """Independent central-directory, CRC and content checks using Python zipfile."""
    raw = base64.b64decode(row["zip"], validate=True)
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        names = archive.namelist()
        assert len(names) == len(set(names)) == 5, "Exactly four part files and README are required"
        assert set(names) == set(FILENAMES + ["README.txt"]), names
        assert archive.testzip() is None, "ZIP CRC check failed"
        for info in archive.infolist():
            assert not info.is_dir() and not (info.flag_bits & 1), "Unexpected directory/encrypted entry"
            assert info.file_size == len(archive.read(info.filename)), "Entry size mismatch"
        for file in row["files"]:
            assert archive.read(file["name"]).decode("utf-8") == file["content"], "Archive/file mismatch"
        readme = archive.read("README.txt").decode("utf-8")
        assert "mm" in readme and all(name in readme for name in FILENAMES)
    return {"entries": names, "crc_errors": 0, "archive_bytes": len(raw)}


def inspect(row):
    p, theta = row["p"], row["theta"]
    n, z, count = p["N"], p["N"] - 1, p["outputCount"]
    assert [file["name"] for file in row["files"]] == FILENAMES
    assert [file["part"] for file in row["files"]] == LAYERS
    zip_report = inspect_zip(row)
    groups, file_reports = {}, []
    for file in row["files"]:
        structure = serialized_structure(file["content"])
        # Each document must stand alone; no loader-generated repair is accepted.
        doc = ezdxf.read(io.StringIO(file["content"], newline=None))
        audit = doc.audit()
        assert not audit.errors and not audit.fixes, [(e.code, e.message) for e in audit.errors + audit.fixes]
        entities = list(doc.modelspace())
        assert doc.units == 4
        assert all(e.dxftype() in {"SPLINE", "CIRCLE"} for e in entities)
        assert len({e.dxf.handle for e in entities}) == len(entities)
        assert all(e.dxf.owner == doc.modelspace().block_record_handle for e in entities)
        assert set(e.dxf.layer for e in entities) == {file["part"]}, "A DXF must contain only its named part"
        assert file["part"] in {layer.dxf.name for layer in doc.layers}
        expected_count = count + (2 if p["boreRadius"] > 0 else 1) if file["part"].startswith("DISC_") else n if file["part"] == "RING_ROLLERS" else count
        assert len(entities) == expected_count
        groups[file["part"]] = entities
        file_reports.append({"name": file["name"], "part": file["part"], "entities": len(entities),
                             **structure, "ezdxf_errors": len(audit.errors), "ezdxf_repairs": len(audit.fixes)})
    entity_count = sum(len(group) for group in groups.values())
    assert entity_count == n + 3*count + (4 if p["boreRadius"] > 0 else 2)
    max_vertex_error = max_hole_error = max_pitch_error = max_ring_gap_error = 0.0
    for index, layer in enumerate(LAYERS[:2]):
        splines = [e for e in groups[layer] if e.dxftype() == "SPLINE"]
        circles = [e for e in groups[layer] if e.dxftype() == "CIRCLE"]
        assert len(splines) == 1 and len(circles) == count + (1 if p["boreRadius"] > 0 else 0)
        spline = splines[0]
        assert spline.closed and spline.dxf.flags == 11 and spline.dxf.degree == 3
        assert len(spline.knots) == len(spline.control_points)+4
        assert len(spline.fit_points) == 0
        curve = spline.construction_tool()
        span_count = len(spline.control_points)-3
        # ezdxf's evaluator normalizes a negative-leading extended knot vector.
        # Use that evaluator's domain, not the serialized raw 0..2*pi domain.
        evaluator_knots = list(curve.knots())
        start = evaluator_knots[3]
        end = evaluator_knots[-4]
        assert end > start
        assert all(a < b for a,b in zip(spline.knots,spline.knots[1:])), 'Simple increasing nonuniform knots'
        assert math.dist(curve.point(start),curve.point(end)) < 1e-9
        # Test inside every actual knot span so dense regions are not missed.
        raw_start,raw_end = spline.knots[3],spline.knots[-4]
        params = [TAU*((spline.knots[3+i]+u*(spline.knots[4+i]-spline.knots[3+i]))-raw_start)/(raw_end-raw_start)
                  for i in range(span_count) for u in (0,.137,.619,.923)]
        vertices = [tuple(v)[:2] for v in curve.points([start+t/TAU*(end-start) for t in params])]
        phi = theta + index * math.pi
        rotation = -phi/z
        center = (p["e"]*math.cos(phi), p["e"]*math.sin(phi))
        if p["boreRadius"] > 0:
            close(circles[0].dxf.radius, p["boreRadius"])
            close(math.dist(tuple(circles[0].dxf.center)[:2], center), 0)
            circles = circles[1:]
        for vertex, t in zip(vertices, params):
            max_vertex_error = max(max_vertex_error, math.dist(vertex, transform(profile(p, t), center, rotation)))
        for k, circle in enumerate(circles):
            angle = TAU*k/count + index*math.pi/z + rotation
            expected = (center[0]+p["outputPitchRadius"]*math.cos(angle), center[1]+p["outputPitchRadius"]*math.sin(angle))
            max_hole_error = max(max_hole_error, math.dist(tuple(circle.dxf.center)[:2], expected))
            close(circle.dxf.radius, p["outputPinRadius"]+p["e"]+p["outputClearance"])
            pin = groups["OUTPUT_PINS"][k].dxf.center
            close(math.dist(tuple(circle.dxf.center)[:2], tuple(pin)[:2]), p["e"])
        for k, roller in enumerate(groups["RING_ROLLERS"]):
            center_pin = tuple(roller.dxf.center)[:2]
            analytic_contact = transform(profile(p, TAU*k/n - rotation), center, rotation)
            close(math.dist(analytic_contact, center_pin), p["rollerRadius"]+p["profileClearance"])
            t = (TAU*k/n - rotation) % TAU
            contact = tuple(curve.point(start+t/TAU*(end-start)))[:2]
            minimum_distance = math.dist(center_pin,contact)
            max_ring_gap_error = max(max_ring_gap_error, abs(minimum_distance-p["rollerRadius"]-p["profileClearance"]))
    for layer, number, radius, pitch, center, rotation in [
        ("RING_ROLLERS", n, p["rollerRadius"], p["R"], (0, 0), 0),
        ("OUTPUT_PINS", count, p["outputPinRadius"], p["outputPitchRadius"], (0, 0), -theta/z),
    ]:
        assert len(groups[layer]) == number
        for k, entity in enumerate(groups[layer]):
            angle = TAU*k/number + rotation
            expected = (center[0]+pitch*math.cos(angle), center[1]+pitch*math.sin(angle))
            max_pitch_error = max(max_pitch_error, math.dist(tuple(entity.dxf.center)[:2], expected))
            close(entity.dxf.radius, radius)
    assert max(max_hole_error, max_pitch_error) < 1e-10
    assert max_vertex_error <= row["tolerance"]
    assert max_ring_gap_error <= row["tolerance"]
    return {"name": row["name"], "layout": "separate-files-common-assembly-origin", "input_angle_rad": theta,
            "entities": entity_count, "files": file_reports, "zip": zip_report,
            "control_points_per_disc": len(spline.control_points), "circles": n+3*count+(2 if p["boreRadius"] > 0 else 0),
            "max_vertex_error_mm": max_vertex_error, "max_hole_error_mm": max_hole_error,
            "max_pin_center_error_mm": max_pitch_error, "max_spline_ring_contact_error_mm": max_ring_gap_error,
            "profile_tolerance_mm": row["tolerance"], "ezdxf_errors": 0, "ezdxf_repairs": 0}


def main():
    script = """
import {readFileSync} from 'node:fs';
import {createPartDxfFiles,createDxfBundle,adaptiveProfile} from './src/export.ts';
import {DEFAULT_PARAMS} from './src/model.ts';
const rows=[];
for(const name of ['compact','reference-36-pin']) {
  const p=JSON.parse(readFileSync('examples/'+name+'-design.json','utf8')).parameters;
  const options={tolerance:.001,inputAngle:0};
  const files=createPartDxfFiles(p,options).map(file=>({...file,content:readFileSync('examples/'+name+'-dxf/'+file.name,'utf8')}));
  rows.push({name:name+' files',p,theta:0,tolerance:.001,parameters:adaptiveProfile(p,.001).parameters,files,zip:readFileSync('examples/'+name+'-dxfs.zip').toString('base64')});
  const phaseOptions={tolerance:.001,inputAngle:.731};
  rows.push({name:name+' nonzero phase',p,theta:.731,tolerance:.001,parameters:adaptiveProfile(p,.001).parameters,files:createPartDxfFiles(p,phaseOptions),zip:Buffer.from(createDxfBundle(p,phaseOptions)).toString('base64')});
}
const p={...DEFAULT_PARAMS,N:12,R:36,rollerRadius:4,e:1.5,outputCount:5,outputPitchRadius:19,outputPinRadius:3,boreRadius:8,profileClearance:.03,outputClearance:.06};
const options={tolerance:.001,inputAngle:1.37};
rows.push({name:'odd output count with clearance',p,theta:1.37,tolerance:.001,parameters:adaptiveProfile(p,.001).parameters,files:createPartDxfFiles(p,options),zip:Buffer.from(createDxfBundle(p,options)).toString('base64')});
for (const [N,e] of [[120,.4529717893516999],[100,.576563073472017]]) {
  const p={...DEFAULT_PARAMS,N,R:65,rollerRadius:1.5,e,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:10.5};
  const options={tolerance:.001,inputAngle:.213};
  rows.push({name:N+'-pin complexity regression',p,theta:options.inputAngle,tolerance:.001,files:createPartDxfFiles(p,options),zip:Buffer.from(createDxfBundle(p,options)).toString('base64')});
}
for (const [e,outputCount] of [[.93,6],[.928,8]]) {
  const p={...DEFAULT_PARAMS,N:46,R:46,rollerRadius:1.75,e,outputCount,outputPitchRadius:22,outputPinRadius:2.5,boreRadius:13,discThickness:5,discGap:3};
  const options={tolerance:.001,inputAngle:0};
  rows.push({name:'adaptive 46-pin e='+e,p,theta:0,tolerance:.001,files:createPartDxfFiles(p,options),zip:Buffer.from(createDxfBundle(p,options)).toString('base64')});
}
process.stdout.write(JSON.stringify(rows));
"""
    rows = json.loads(subprocess.check_output(["node", "--import", "tsx", "--input-type=module", "-e", script], cwd=ROOT, text=True))
    results = [inspect(row) for row in rows]
    report = {"passed": True, "parser": "ezdxf " + ezdxf.__version__, "cases": results,
              "scope": "Four independent part documents per case; raw structure, independent ezdxf parsing, one-part isolation, units, closure, common-origin transforms, hole indexing, roller/pin counts and contact geometry. ZIP CRC, central directory, entry names and exact contents verified with Python zipfile. Not a Fusion import or extrusion test."}
    destination = ROOT / "output" / "fusion-export-validation.json"
    destination.parent.mkdir(exist_ok=True)
    destination.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"Separate-part DXF/ZIP audit passed: {len(results)} cases, {4*len(results)} DXFs; zero parser errors or repairs. Report: {destination}")
    print(f"Largest spline ring-contact error: {max(r['max_spline_ring_contact_error_mm'] for r in results):.9f} mm, versus 0.001 mm tolerance.")


if __name__ == "__main__":
    main()

