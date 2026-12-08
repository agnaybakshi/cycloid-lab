import { mkdir, writeFile } from 'node:fs/promises';
import { DEFAULT_PARAMS } from '../src/model';
import { FUSION_SCRIPT_NAME, FUSION_EXPORTER_VERSION } from '../src/fusionScript';
import { createSvg, createOpenScad, createDesignJson, createPartDxfFiles, createDxfBundle, createDxfReadme, createAssemblySvg, createFusionScript } from '../src/export';
await mkdir('examples', { recursive: true });
for (const disc of ['A', 'B'] as const) {
  await writeFile(`examples/compact-disc-${disc}.svg`, createSvg(DEFAULT_PARAMS, {disc, tolerance: .001}));
}
await writeFile('examples/compact-design.json', createDesignJson(DEFAULT_PARAMS));
await writeFile('examples/compact-two-phase.scad', createOpenScad(DEFAULT_PARAMS, {tolerance: .001}));
// Reference fixture only: does not replace the current browser design.
const reference = { ...DEFAULT_PARAMS, N: 36, R: 34, rollerRadius: 2.5, e: .75,
  outputCount: 6, outputPitchRadius: 22, outputPinRadius: 2.5, boreRadius: 10.5,
  discThickness: 5, discGap: 1, profileClearance: 0, outputClearance: 0 };
for (const [name, params] of [['compact', DEFAULT_PARAMS], ['reference-36-pin', reference]] as const) {
  for (const layout of ['assembly', 'parts'] as const) {
    const options = { layout, tolerance: .001, inputAngle: 0 };
    await writeFile(`examples/${name}-${layout}.svg`, createAssemblySvg(params, options));
  }
  const dxfDirectory = `examples/${name}-dxf`;
  await mkdir(dxfDirectory, { recursive: true });
  for (const file of createPartDxfFiles(params, { tolerance: .001 }))
    await writeFile(`${dxfDirectory}/${file.name}`, file.content);
  await writeFile(`${dxfDirectory}/README.txt`, createDxfReadme(params, { tolerance: .001 }));
  await writeFile(`examples/${name}-dxfs.zip`, createDxfBundle(params, { tolerance: .001 }));
  const directory = `examples/${name}-fusion/${FUSION_SCRIPT_NAME}`;
  await mkdir(directory, { recursive: true });
  await writeFile(`${directory}/${FUSION_SCRIPT_NAME}.py`, createFusionScript(params, { tolerance: .001 }));
  await writeFile(`${directory}/${FUSION_SCRIPT_NAME}.manifest`, JSON.stringify({
    autodeskProduct: 'Fusion360', type: 'script', author: 'Cycloid Lab', version: '3.0.0',
    description: { '': `Creates smooth disc and pin sketches. Direct fixed NURBS: ${FUSION_EXPORTER_VERSION}.` },
    supportedOS: 'windows|mac', editEnabled: true,
  }, null, 2));
}
await writeFile('examples/reference-36-pin-design.json', createDesignJson(reference));
console.log('Generated four separate part DXFs per design, ZIP bundles, smooth NURBS Fusion scripts and SVG previews in examples/.');
