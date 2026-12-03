import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Expand, Layers, Box } from 'lucide-react';
import { sampleProfile, type Params, type Snapshot } from './model';

const TAU = 2 * Math.PI;
type Projection = 'perspective' | 'orthographic';
type Camera = THREE.PerspectiveCamera | THREE.OrthographicCamera;
interface Assembly {
  root: THREE.Group;
  discs: [THREE.Group, THREE.Group];
  journals: [THREE.Mesh, THREE.Mesh];
  inputShaft: THREE.Mesh;
  ringPins: THREE.Group;
  outputPins: THREE.Group;
  supports: [THREE.Mesh, THREE.Mesh];
  grid: THREE.GridHelper;
}
interface Runtime {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  perspective: THREE.PerspectiveCamera;
  orthographic: THREE.OrthographicCamera;
  camera: Camera;
  controls: OrbitControls;
  assembly: Assembly | null;
  radius: number;
  aspect: number;
  halfHeight: number;
  fit: () => void;
}

/** Dispose shared objects once, including line/grid resources. */
function disposeTree(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse(object => {
    const renderable = object as THREE.Mesh;
    if (renderable.geometry) geometries.add(renderable.geometry);
    if (renderable.material) {
      const list = Array.isArray(renderable.material) ? renderable.material : [renderable.material];
      list.forEach(material => materials.add(material));
    }
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

function annulus(outer: number, inner: number, depth: number) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outer, 0, TAU, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, inner, 0, TAU, true);
  shape.holes.push(hole);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: false, steps: 1, curveSegments: 48,
  });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

function createAssembly(p: Params, snapshot: Snapshot): Assembly {
  const root = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#8b9b9e', metalness: .58, roughness: .34 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: '#465e64', metalness: .45, roughness: .48 });
  const bearingSteel = new THREE.MeshStandardMaterial({ color: '#bdc9ca', metalness: .62, roughness: .28 });
  const frameMaterial = new THREE.MeshStandardMaterial({ color: '#dce4e4', metalness: .15, roughness: .62 });
  const palette = ['#149b90', '#e69b59'];
  // Sampling is for the display mesh only. CAD uses its separate tolerance-controlled exporter.
  const points = sampleProfile(p, Math.max(1440, (p.N - 1) * 56));
  const holeRadius = p.outputPinRadius + p.e + p.outputClearance;
  const bearingGeometry = annulus(p.boreRadius * .98, p.boreRadius * .57, p.discThickness * .94);
  const discs = ([0, 1] as const).map(index => {
    const group = new THREE.Group();
    const shape = new THREE.Shape(points.map(point => new THREE.Vector2(point.x, point.y)));
    const bore = new THREE.Path();
    bore.absarc(0, 0, p.boreRadius, 0, TAU, true);
    shape.holes.push(bore);
    for (let pin = 0; pin < p.outputCount; pin++) {
      const angle = TAU * pin / p.outputCount + snapshot.discs[index].localHolePhase;
      const hole = new THREE.Path();
      hole.absarc(p.outputPitchRadius * Math.cos(angle), p.outputPitchRadius * Math.sin(angle), holeRadius, 0, TAU, true);
      shape.holes.push(hole);
    }
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: p.discThickness, steps: 1, bevelEnabled: false, curveSegments: 36,
    });
    geometry.translate(0, 0, -p.discThickness / 2);
    const material = new THREE.MeshStandardMaterial({ color: palette[index], metalness: .24, roughness: .4 });
    group.add(new THREE.Mesh(geometry, material));
    group.add(new THREE.Mesh(bearingGeometry, bearingSteel));
    // A small physical-width marker makes the disc's angular orientation legible.
    const markerPoints = [
      new THREE.Vector3(p.boreRadius * 1.08, 0, p.discThickness / 2 + p.R * .0005),
      new THREE.Vector3(Math.min(p.outputPitchRadius * .65, p.R * .55), 0, p.discThickness / 2 + p.R * .0005),
    ];
    const markerGeometry = new THREE.BufferGeometry().setFromPoints(markerPoints);
    group.add(new THREE.Line(markerGeometry, new THREE.LineBasicMaterial({ color: '#edf8f5', transparent: true, opacity: .65 })));
    root.add(group);
    return group;
  }) as [THREE.Group, THREE.Group];

  const ringPins = new THREE.Group();
  const ringPinGeometry = new THREE.CylinderGeometry(p.rollerRadius, p.rollerRadius, 1, 32);
  ringPinGeometry.rotateX(Math.PI / 2);
  for (let pin = 0; pin < p.N; pin++) {
    const angle = TAU * pin / p.N;
    const mesh = new THREE.Mesh(ringPinGeometry, darkSteel);
    mesh.position.set(p.R * Math.cos(angle), p.R * Math.sin(angle), 0);
    ringPins.add(mesh);
  }
  root.add(ringPins);

  const outputPins = new THREE.Group();
  const outputPinGeometry = new THREE.CylinderGeometry(p.outputPinRadius, p.outputPinRadius, 1, 36);
  outputPinGeometry.rotateX(Math.PI / 2);
  for (let pin = 0; pin < p.outputCount; pin++) {
    const angle = TAU * pin / p.outputCount;
    const mesh = new THREE.Mesh(outputPinGeometry, steel);
    mesh.position.set(p.outputPitchRadius * Math.cos(angle), p.outputPitchRadius * Math.sin(angle), 0);
    outputPins.add(mesh);
  }
  root.add(outputPins);

  // Bearing interiors and support rings are explanatory schematic solids; they
  // are not a specified bearing, housing, shaft or manufacturable assembly.
  const journalGeometry = new THREE.CylinderGeometry(p.boreRadius * .55, p.boreRadius * .55, p.discThickness * .96, 48);
  journalGeometry.rotateX(Math.PI / 2);
  const journals: [THREE.Mesh, THREE.Mesh] = [
    new THREE.Mesh(journalGeometry, darkSteel), new THREE.Mesh(journalGeometry, darkSteel),
  ];
  journals.forEach(mesh => root.add(mesh));
  const shaftRadius = Math.max(.15, Math.min(p.boreRadius * .24, (p.boreRadius - p.e) * .55));
  const shaftGeometry = new THREE.CylinderGeometry(shaftRadius, shaftRadius, 1, 32);
  shaftGeometry.rotateX(Math.PI / 2);
  const inputShaft = new THREE.Mesh(shaftGeometry, steel);
  root.add(inputShaft);

  const supportGeometry = annulus(p.R + p.rollerRadius * 1.65, p.R + p.rollerRadius * .55, Math.max(.5, p.R * .02));
  const supports: [THREE.Mesh, THREE.Mesh] = [
    new THREE.Mesh(supportGeometry, frameMaterial), new THREE.Mesh(supportGeometry, frameMaterial),
  ];
  supports.forEach(mesh => root.add(mesh));
  const grid = new THREE.GridHelper(p.R * 3.6, 18, '#b5c6c8', '#cbd7d8');
  grid.rotation.x = Math.PI / 2;
  const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
  gridMaterials.forEach(material => { material.transparent = true; material.opacity = .25; material.depthWrite = false; });
  root.add(grid);
  return { root, discs, journals, inputShaft, ringPins, outputPins, supports, grid };
}

function poseAssembly(assembly: Assembly, p: Params, snapshot: Snapshot, exploded: boolean) {
  const separation = p.discThickness + p.discGap + (exploded ? p.R * .64 : 0);
  const span = separation + p.discThickness;
  snapshot.discs.forEach((disc, index) => {
    const z = (index === 0 ? 1 : -1) * separation / 2;
    assembly.discs[index].position.set(disc.center.x, disc.center.y, z);
    assembly.discs[index].rotation.z = disc.rotation;
    assembly.journals[index].position.set(disc.center.x, disc.center.y, z);
  });
  assembly.outputPins.rotation.z = snapshot.outputAngle;
  // Stretch the explanatory pin shafts when exploded; radial geometry stays true.
  assembly.ringPins.scale.z = span + p.R * .07;
  assembly.outputPins.scale.z = span + p.R * .13;
  assembly.inputShaft.scale.z = span + p.R * .38;
  assembly.supports[0].position.z = (span + p.R * .045) / 2;
  assembly.supports[1].position.z = -(span + p.R * .045) / 2;
  assembly.grid.position.z = -span / 2 - p.R * .2;
}

function configureControls(runtime: Runtime, canvas: HTMLCanvasElement) {
  const controls = new OrbitControls(runtime.camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = .09;
  controls.minDistance = runtime.radius * .7;
  controls.maxDistance = runtime.radius * 18;
  controls.minZoom = .25;
  controls.maxZoom = 12;
  controls.screenSpacePanning = true;
  controls.listenToKeyEvents(canvas);
  return controls;
}

export default function View3D({ p, snapshot }: { p: Params; snapshot: Snapshot }) {
  const host = useRef<HTMLDivElement>(null);
  const runtime = useRef<Runtime | null>(null);
  const latest = useRef({ p, snapshot, exploded: false });
  const [exploded, setExploded] = useState(false);
  const [projection, setProjection] = useState<Projection>('perspective');
  const [error, setError] = useState<string | null>(null);
  latest.current = { p, snapshot, exploded };
  // Analysis inputs such as friction, rpm and load must not rebuild the mesh.
  const geometryKey = [p.N, p.R, p.rollerRadius, p.e, p.discThickness, p.discGap, p.outputCount,
    p.outputPitchRadius, p.outputPinRadius, p.boreRadius, p.profileClearance, p.outputClearance].join('|');

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    } catch {
      setError('3D requires WebGL. The plan view remains available in this browser.');
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Interactive three-dimensional two-disc cycloidal reducer. Teal disc A and amber disc B have opposing eccentric phases. Drag to orbit, scroll to zoom, or use arrow keys to pan.');
    element.appendChild(canvas);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f5f8f8');
    scene.add(new THREE.HemisphereLight('#ffffff', '#c2ced1', 2.7));
    const keyLight = new THREE.DirectionalLight('#ffffff', 3.8);
    keyLight.position.set(1, -1, 2);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight('#d1e9ed', 2.1);
    fillLight.position.set(-1, .5, .5);
    scene.add(fillLight);
    const perspective = new THREE.PerspectiveCamera(38, 1, .01, 100000);
    const orthographic = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 100000);
    perspective.up.set(0, 0, 1);
    orthographic.up.set(0, 0, 1);
    const instance: Runtime = {
      renderer, scene, perspective, orthographic, camera: perspective,
      controls: null as unknown as OrbitControls, assembly: null,
      radius: latest.current.p.R + latest.current.p.rollerRadius * 2,
      aspect: 1, halfHeight: 1, fit: () => {},
    };
    instance.controls = configureControls(instance, canvas);
    const resize = () => {
      const width = Math.max(1, element.clientWidth), height = Math.max(1, element.clientHeight);
      instance.aspect = width / height;
      renderer.setSize(width, height, false);
      perspective.aspect = instance.aspect;
      perspective.updateProjectionMatrix();
      orthographic.left = -instance.halfHeight * instance.aspect;
      orthographic.right = instance.halfHeight * instance.aspect;
      orthographic.top = instance.halfHeight;
      orthographic.bottom = -instance.halfHeight;
      orthographic.updateProjectionMatrix();
    };
    instance.fit = () => {
      const current = latest.current;
      const span = 2 * current.p.discThickness + current.p.discGap + (current.exploded ? current.p.R * .64 : 0);
      const radial = current.p.R + current.p.rollerRadius * 1.8;
      const radius = Math.hypot(radial, span / 2 + current.p.R * .12);
      instance.radius = radius;
      const correction = Math.max(1, 1 / instance.aspect);
      const distance = radius / Math.sin(THREE.MathUtils.degToRad(perspective.fov / 2)) * 1.12 * correction;
      const direction = new THREE.Vector3(1, -1.35, 1.6).normalize();
      perspective.position.copy(direction).multiplyScalar(distance);
      orthographic.position.copy(perspective.position);
      perspective.zoom = 1;
      orthographic.zoom = 1;
      instance.halfHeight = radius * 1.15 * correction;
      instance.controls.target.set(0, 0, 0);
      instance.controls.minDistance = radius * .7;
      instance.controls.maxDistance = radius * 18;
      perspective.lookAt(0, 0, 0);
      orthographic.lookAt(0, 0, 0);
      resize();
      instance.controls.update();
    };
    runtime.current = instance;
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    instance.fit();
    let frame = 0;
    const draw = () => {
      instance.controls.update();
      renderer.render(scene, instance.camera);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    const contextLost = (event: Event) => {
      event.preventDefault();
      setError('The 3D graphics context was interrupted. Switch to plan view, then reopen 3D to reload it.');
    };
    canvas.addEventListener('webglcontextlost', contextLost);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', contextLost);
      instance.controls.dispose();
      disposeTree(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      runtime.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = runtime.current;
    if (!instance) return;
    if (instance.assembly) {
      instance.scene.remove(instance.assembly.root);
      disposeTree(instance.assembly.root);
    }
    const current = latest.current;
    instance.assembly = createAssembly(current.p, current.snapshot);
    instance.scene.add(instance.assembly.root);
    poseAssembly(instance.assembly, current.p, current.snapshot, current.exploded);
    instance.fit();
  }, [geometryKey]);

  useEffect(() => {
    const instance = runtime.current;
    if (instance?.assembly) poseAssembly(instance.assembly, p, snapshot, exploded);
  }, [p, snapshot, exploded]);

  useEffect(() => {
    const instance = runtime.current;
    if (!instance) return;
    const next = projection === 'perspective' ? instance.perspective : instance.orthographic;
    if (instance.camera === next) return;
    const target = instance.controls.target.clone();
    const offset = instance.camera.position.clone().sub(target);
    if (projection === 'orthographic') {
      instance.halfHeight = offset.length() * Math.tan(THREE.MathUtils.degToRad(instance.perspective.fov / 2)) / instance.perspective.zoom;
      next.position.copy(instance.camera.position);
      instance.orthographic.zoom = 1;
      instance.orthographic.left = -instance.halfHeight * instance.aspect;
      instance.orthographic.right = instance.halfHeight * instance.aspect;
      instance.orthographic.top = instance.halfHeight;
      instance.orthographic.bottom = -instance.halfHeight;
    } else {
      const distance = instance.halfHeight / instance.orthographic.zoom / Math.tan(THREE.MathUtils.degToRad(instance.perspective.fov / 2));
      next.position.copy(target).add(offset.normalize().multiplyScalar(distance));
      instance.perspective.zoom = 1;
    }
    next.updateProjectionMatrix();
    instance.controls.dispose();
    instance.camera = next;
    instance.controls = configureControls(instance, instance.renderer.domElement);
    instance.controls.target.copy(target);
    instance.controls.update();
  }, [projection]);

  const toggleExploded = () => {
    // Fit after React has committed the changed separation, preserving the full assembly.
    setExploded(value => !value);
  };
  useEffect(() => { runtime.current?.fit(); }, [exploded]);

  return <div className="viewport-shell" style={{ position: 'relative', background: '#f5f8f8', overflow: 'hidden' }}>
    <div className="view-label" style={{ zIndex: 2, pointerEvents: 'none' }}>
      <span className="live-dot"/> FIXED RING · 3D {exploded ? 'EXPLODED' : 'ASSEMBLY'} <span className="view-unit">mm</span>
    </div>
    <div ref={host} style={{ height: 'clamp(360px, 43vw, 510px)', width: '100%' }} />
    {error && <div role="alert" style={{ position: 'absolute', inset: '25% 10%', padding: 24, background: '#ffffffed', border: '1px solid #d8e1e1', borderRadius: 12, display: 'grid', placeItems: 'center', textAlign: 'center', color: '#405b62', zIndex: 4 }}>{error}</div>}
    <div style={{ position: 'absolute', left: 16, right: 16, top: 44, display: 'flex', flexDirection: 'row', flexWrap: 'wrap', width: 'fit-content', maxWidth: 'calc(100% - 32px)', minWidth: 0, gap: 2, zIndex: 2 }} className="tool-cluster">
      <button type="button" onClick={toggleExploded} aria-pressed={exploded} aria-label={exploded ? 'Show assembled discs' : 'Explode the two-disc assembly'} title="Separate the discs axially; pin lengths are extended for illustration" style={{ display: 'flex', alignItems: 'center', gap: 6, width: 'auto', padding: '7px 10px' }}><Layers size={15}/>{exploded ? 'Assemble' : 'Explode'}</button>
      <button type="button" onClick={() => setProjection(value => value === 'perspective' ? 'orthographic' : 'perspective')} aria-label={`Switch to ${projection === 'perspective' ? 'orthographic' : 'perspective'} projection`} title="Switch camera projection" style={{ display: 'flex', alignItems: 'center', gap: 6, width: 'auto', padding: '7px 10px' }}><Box size={15}/>{projection === 'perspective' ? 'Perspective' : 'Orthographic'}</button>
      <button type="button" onClick={() => runtime.current?.fit()} aria-label="Fit the 3D assembly in view" title="Fit view" style={{ display: 'flex', alignItems: 'center', gap: 6, width: 'auto', padding: '7px 10px' }}><Expand size={15}/>Fit</button>
    </div>
    <div className="phase-legend" style={{ position: 'relative', padding: '0 16px 10px', flexWrap: 'wrap' }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ background: '#149b90' }}/>Disc A · 0°</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><i style={{ background: '#e69b59' }}/>Disc B · 180°</span>
      <span>Drag to orbit · Scroll to zoom</span>
    </div>
    <p style={{ margin: '0 16px 13px', color: '#76868a', fontSize: 11, lineHeight: 1.5 }}>Disc profiles and holes use the design dimensions. Shaft, journals, bearing interiors and support rings are illustrative, without fit checks. Pin lengths are schematic; no output carrier plate is modeled. {exploded && 'Axial spacing and pin lengths are expanded for inspection.'}</p>
  </div>;
}
