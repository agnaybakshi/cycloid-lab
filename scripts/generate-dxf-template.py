"""Regenerate the self-contained browser DXF template (development only).

Requires ezdxf 1.4.5. The generated file contains an empty drawing, not copied
ezdxf library source. Runtime exports need no Python or third-party service.
"""
from __future__ import annotations

import io
import json
from pathlib import Path

import ezdxf

ROOT = Path(__file__).resolve().parents[1]
doc = ezdxf.new("R2000")
doc.units = 4
doc.header["$MEASUREMENT"] = 1
doc.header["$LUNITS"] = 2
doc.header["$LUPREC"] = 8
for name, color in [("DISC_A", 4), ("DISC_B", 30), ("RING_ROLLERS", 8), ("OUTPUT_PINS", 5)]:
    doc.layers.add(name, color=color)
stream = io.StringIO()
doc.write(stream)
lines = stream.getvalue().splitlines()
pairs = [(int(lines[i]), lines[i + 1]) for i in range(0, len(lines), 2)]

# Keep the generated object graph complete, but make builds deterministic and
# reserve dynamic headers for the browser writer's exact entity extents/handles.
variable = ""
in_header = False
normalized = []
for i, (code, value) in enumerate(pairs):
    if code == 0 and value == "SECTION":
        in_header = pairs[i + 1] == (2, "HEADER")
    if in_header and code == 9:
        variable = value
    elif in_header:
        if variable == "$HANDSEED" and code == 5:
            value = "{{HANDSEED}}"
        elif variable == "$EXTMIN" and code in (10, 20):
            value = "{{MIN_X}}" if code == 10 else "{{MIN_Y}}"
        elif variable == "$EXTMAX" and code in (10, 20):
            value = "{{MAX_X}}" if code == 10 else "{{MAX_Y}}"
        elif variable in ("$EXTMIN", "$EXTMAX") and code == 30:
            value = "0"
        elif variable in ("$TDCREATE", "$TDUPDATE") and code == 40:
            value = "0.0"
        elif variable in ("$FINGERPRINTGUID", "$VERSIONGUID") and code == 2:
            value = "{65F89147-E583-45E4-A18E-D4220C82D436}"
    if code == 1 and value.startswith("1.4.5 @ "):
        value = "Cycloid Lab; empty R2000 template generated with ezdxf 1.4.5"
    normalized.append((code, value))

start = next(i for i, pair in enumerate(normalized) if pair == (2, "ENTITIES")) + 1
end = next(i for i in range(start, len(normalized)) if normalized[i] == (0, "ENDSEC"))
assert end == start, "Template must not contain drawing geometry"
handles = [int(value, 16) for code, value in normalized if code in (5, 105) and "{{" not in value]
assert max(handles) < 0x1000
def serialize(tags):
    return "\r\n".join(item for code, value in tags for item in (str(code).rjust(3), value)) + "\r\n"
payload = {
    "modelSpaceHandle": doc.modelspace().block_record_handle,
    "firstEntityHandle": 0x1000,
    "prefix": serialize(normalized[:start]),
    "suffix": serialize(normalized[end:]),
}
source = """/**
 * Generated empty AutoCAD 2000 drawing, including standard symbol tables,
 * model/paper-space layout links and the complete default object dictionaries.
 * Regenerate with scripts/generate-dxf-template.py (ezdxf 1.4.5).
 * This is generated drawing data, not third-party executable source code.
 */
export const DXF_TEMPLATE = """ + json.dumps(payload, indent=2, ensure_ascii=True) + " as const;\n"
(ROOT / "src" / "dxfTemplate.ts").write_text(source, encoding="utf-8")
print("Generated src/dxfTemplate.ts")
