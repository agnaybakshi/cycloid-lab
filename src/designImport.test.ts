/** DOM regressions for laptop JSON imports; not a substitute for live browser QA. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { DEFAULT_PARAMS, type Params } from './model';
import { createDesignJson } from './export';
import { LIBRARY_KEY, makeSavedDesign, mergeImportedDesigns, parseDesignUpload, parseLibrary, serializeLibrary } from './designLibrary';

const now = '2026-12-03T10:00:00.000Z';
const precise = { ...DEFAULT_PARAMS, e: 1.234567890123, outputClearance: 0.012345678901 };
test('upload recognizes design JSON and library backups with schema and precision intact', () => {
  const design = parseDesignUpload('\uFEFF' + createDesignJson(precise), 'ABS_joint-v2.JSON');
  assert.equal(design.kind, 'design');
  if (design.kind !== 'design') throw new Error('Expected design');
  assert.equal(design.name, 'ABS joint v2');
  assert.deepEqual(design.parameters, precise);
  const row = { ...makeSavedDesign(precise, 'Shortlisted', 'ABS', 'a', now), shortlisted: true };
  assert.deepEqual(parseDesignUpload(serializeLibrary([row]), 'backup.json'), { kind: 'library', designs: [row] });
  assert.throws(() => parseDesignUpload(createDesignJson(precise), 'drawing.dxf'), /\.json/);
  assert.throws(() => parseDesignUpload('{oops', 'broken.json'), /not a valid JSON/);
  assert.throws(() => parseDesignUpload('{}', 'wrong.json'), /exported by this simulator/);
  assert.throws(() => parseDesignUpload(createDesignJson(precise).replace('mm-N-s-MPa-kg', 'inches'), 'wrong.json'), /schema or units/);
  assert.throws(() => parseDesignUpload(' '.repeat(5_000_001), 'huge.json'), /5 MB/);
});

test('backup merge preserves existing designs and avoids collisions across imported IDs', () => {
  const existing = makeSavedDesign(DEFAULT_PARAMS, 'Existing', '', 'a', now);
  const imported = makeSavedDesign(precise, 'Imported', '', 'a', now);
  const next = mergeImportedDesigns([existing], [imported], () => 'new-a');
  assert.equal(next.length, 2);
  assert.equal(next[0].id, 'new-a');
  assert.deepEqual(next[1], existing);
  assert.equal(imported.id, 'a');
  assert.throws(() => mergeImportedDesigns(Array.from({ length: 1000 }, () => existing), [imported], () => 'new'), /1,000/);
});

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage,
  HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
const { createElement, act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { DesignLibraryPanel } = await import('./DesignLibraryPanel');

async function mount(onLoad: (p: Params, name: string) => void) {
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(createElement(DesignLibraryPanel, { p: DEFAULT_PARAMS, onLoad })));
  return async () => { await act(async () => root.unmount()); host.remove(); };
}
function file(name: string, text: string, size = text.length) {
  return { name, size, type: 'application/json', text: async () => text } as File;
}
async function upload(value: File) {
  const input = document.querySelector('input[aria-label="Upload design or library JSON"]') as HTMLInputElement;
  assert.ok(input);
  Object.defineProperty(input, 'files', { configurable: true, value: [value] });
  await act(async () => input.dispatchEvent(new dom.window.Event('change', { bubbles: true })));
  assert.equal(input.value, '', 'File chooser must allow selecting the same file again');
}

test('Saved designs uploads laptop JSON, loads it, and retains existing rows and full precision', async () => {
  localStorage.clear();
  const existing = makeSavedDesign(DEFAULT_PARAMS, 'Existing', '', 'existing', now);
  localStorage.setItem(LIBRARY_KEY, serializeLibrary([existing]));
  const loaded: Array<{ p: Params; name: string }> = [];
  const unmount = await mount((p, name) => loaded.push({ p, name }));
  try {
    assert.ok([...document.querySelectorAll('button')].some(button => button.textContent?.trim() === 'Upload JSON'));
    const uploadedFile = file('Prototype_ABS.json', createDesignJson(precise));
    await upload(uploadedFile);
    assert.deepEqual(loaded, [{ p: precise, name: 'Prototype ABS' }]);
    const saved = parseLibrary(localStorage.getItem(LIBRARY_KEY)!);
    assert.deepEqual(saved[0].parameters, precise);
    assert.equal(saved[1].id, existing.id);
    assert.match(document.querySelector('[role="status"]')!.textContent!, /loaded and saved/);
    await upload(uploadedFile);
    assert.equal(loaded.length, 2);
    assert.equal(parseLibrary(localStorage.getItem(LIBRARY_KEY)!).length, 3);
  } finally { await unmount(); }
});

test('Saved designs imports backups without replacing rows or loading a random candidate', async () => {
  localStorage.clear();
  const existing = makeSavedDesign(DEFAULT_PARAMS, 'Existing', '', 'same-id', now);
  const imported = { ...makeSavedDesign(precise, 'Restored', 'Keep this note', 'same-id', now), shortlisted: true };
  localStorage.setItem(LIBRARY_KEY, serializeLibrary([existing]));
  let loaded = false;
  const unmount = await mount(() => { loaded = true; });
  try {
    await upload(file('library.json', serializeLibrary([imported])));
    const saved = parseLibrary(localStorage.getItem(LIBRARY_KEY)!);
    assert.equal(saved.length, 2);
    assert.notEqual(saved[0].id, existing.id);
    assert.equal(saved[0].shortlisted, true);
    assert.equal(saved[0].notes, 'Keep this note');
    assert.deepEqual(saved[1], existing);
    assert.equal(loaded, false);
  } finally { await unmount(); }
});

test('invalid, oversized and failed-storage imports do not overwrite or load designs', async () => {
  localStorage.clear();
  const existing = makeSavedDesign(DEFAULT_PARAMS, 'Existing', '', 'existing', now);
  const original = serializeLibrary([existing]); localStorage.setItem(LIBRARY_KEY, original);
  let loads = 0;
  const unmount = await mount(() => { loads++; });
  const originalSet = dom.window.Storage.prototype.setItem;
  try {
    await upload(file('broken.json', '{oops'));
    assert.match(document.querySelector('[role="alert"]')!.textContent!, /not a valid JSON/);
    await upload(file('large.json', '', 5_000_001));
    assert.match(document.querySelector('[role="alert"]')!.textContent!, /5 MB/);
    assert.equal(localStorage.getItem(LIBRARY_KEY), original);
    dom.window.Storage.prototype.setItem = () => { throw new Error('Quota exceeded'); };
    await upload(file('valid.json', createDesignJson(precise)));
    assert.match(document.querySelector('[role="alert"]')!.textContent!, /Could not save/);
    assert.equal(document.querySelector('[role="status"]'), null);
    assert.equal(localStorage.getItem(LIBRARY_KEY), original);
    assert.equal(loads, 0);
  } finally { dom.window.Storage.prototype.setItem = originalSet; await unmount(); }
});
