import type { Params } from './model';
import { createDesignJson, parseDesignJson } from './export';

export const LIBRARY_KEY = 'cycloid-lab-library-v1';
export interface SavedDesign {
  id: string; name: string; notes: string; shortlisted: boolean;
  createdAt: string; updatedAt: string; parameters: Params;
}
export type DesignUpload =
  | { kind: 'design'; name: string; parameters: Params }
  | { kind: 'library'; designs: SavedDesign[] };

/** Accept both JSON downloads offered by the workbench without rounding dimensions. */
export function parseDesignUpload(text: string, filename: string): DesignUpload {
  if (!/\.json$/i.test(filename)) throw new Error('Choose a .json design file or library backup.');
  if (text.length > 5_000_000) throw new Error('JSON file exceeds the 5 MB limit.');
  const cleanText = text.replace(/^\uFEFF/, '');
  let data: unknown;
  try { data = JSON.parse(cleanText); } catch { throw new Error('This is not a valid JSON file.'); }
  const format = data && typeof data === 'object' && !Array.isArray(data)
    ? (data as Record<string, unknown>).format : undefined;
  if (format === 'cycloid-lab-library') return { kind: 'library', designs: parseLibrary(cleanText) };
  if (format === 'cycloidal-lab-design') {
    const name = filename.split(/[\\/]/).pop()!.replace(/\.json$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 80).trim() || 'Imported design';
    return { kind: 'design', name, parameters: parseDesignJson(cleanText) };
  }
  throw new Error('Choose a Cycloid Lab design JSON or library backup exported by this simulator.');
}

export function mergeImportedDesigns(existing: SavedDesign[], imported: SavedDesign[], newId: () => string): SavedDesign[] {
  if (existing.length + imported.length > 1000) throw new Error('The library can hold up to 1,000 designs. Remove or back up some designs first.');
  const used = new Set(existing.map(row => row.id));
  const rows = imported.map(row => {
    let id = row.id;
    while (used.has(id)) id = newId();
    used.add(id);
    return { ...row, id };
  });
  return [...rows, ...existing];
}
export function makeSavedDesign(p: Params, name: string, notes: string, id: string, now: string): SavedDesign {
  const cleanName = name.trim();
  if (!cleanName || cleanName.length > 80) throw new Error('Use a design name of 1–80 characters.');
  if (notes.length > 1000) throw new Error('Keep notes within 1,000 characters.');
  return { id, name: cleanName, notes, shortlisted: false, createdAt: now, updatedAt: now,
    parameters: parseDesignJson(createDesignJson(p)) };
}
export function serializeLibrary(designs: SavedDesign[]): string {
  return JSON.stringify({ format: 'cycloid-lab-library', version: 1, designs }, null, 2);
}
export function parseLibrary(text: string): SavedDesign[] {
  if (text.length > 5_000_000) throw new Error('Library exceeds the 5 MB limit.');
  const data = JSON.parse(text);
  if (!data || data.format !== 'cycloid-lab-library' || data.version !== 1 || !Array.isArray(data.designs) || data.designs.length > 1000) {
    throw new Error('Expected a version 1 Cycloid Lab library (up to 1,000 designs).');
  }
  const ids = new Set<string>();
  return data.designs.map((row: unknown) => {
    if (!row || typeof row !== 'object') throw new Error('Invalid saved design.');
    const r = row as SavedDesign;
    if (typeof r.id !== 'string' || !r.id || r.id.length > 100 || ids.has(r.id) ||
      typeof r.name !== 'string' || typeof r.notes !== 'string' || typeof r.shortlisted !== 'boolean' ||
      typeof r.createdAt !== 'string' || !Number.isFinite(Date.parse(r.createdAt)) ||
      typeof r.updatedAt !== 'string' || !Number.isFinite(Date.parse(r.updatedAt))) throw new Error('Invalid or duplicate saved design metadata.');
    ids.add(r.id);
    // parseDesignJson rejects unknown keys and validates units and numeric types;
    // do not serialize with createDesignJson here, which would remove extra keys.
    const parameters = parseDesignJson(JSON.stringify({ format: 'cycloidal-lab-design', version: 1, units: 'mm-N-s-MPa-kg', parameters: r.parameters }));
    return { ...makeSavedDesign(parameters, r.name, r.notes, r.id, r.createdAt), updatedAt: r.updatedAt, shortlisted: r.shortlisted };
  });
}
export function writeLibrary(storage: Pick<Storage, 'setItem'>, designs: SavedDesign[]) {
  const text = serializeLibrary(designs);
  parseLibrary(text);
  storage.setItem(LIBRARY_KEY, text);
}
