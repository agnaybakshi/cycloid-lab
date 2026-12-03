import { useEffect, useRef, useState } from 'react';
import { Star, Save, Upload, Download, FolderOpen, Trash2, Undo2 } from 'lucide-react';
import type { Params } from './model';
import { validate } from './model';
import { createDesignJson, downloadFile } from './export';
import { LIBRARY_KEY, makeSavedDesign, parseLibrary, serializeLibrary, writeLibrary, type SavedDesign } from './designLibrary';
import { formatNumber as fmt } from './precision';
import { outputHoleDiameter } from './outputSizing';

export function DesignLibraryPanel({ p, onLoad }: { p: Params; onLoad: (p: Params, name: string) => void }) {
  const [designs, setDesigns] = useState<SavedDesign[]>([]);
  const [ready, setReady] = useState(false), [loadError, setLoadError] = useState('');
  const [name, setName] = useState(''), [notes, setNotes] = useState('');
  const [selected, setSelected] = useState<string | null>(null), [onlyShortlist, setOnlyShortlist] = useState(false);
  const [message, setMessage] = useState(''), [error, setError] = useState('');
  const [undo, setUndo] = useState<SavedDesign | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    try { const raw = localStorage.getItem(LIBRARY_KEY); setDesigns(raw ? parseLibrary(raw) : []); setReady(true); }
    catch (e) { setLoadError(`Library could not be read. Existing saved data has been kept. ${e instanceof Error ? e.message : ''}`); }
  }, []);
  const persist = (next: SavedDesign[], text: string) => {
    try { writeLibrary(localStorage, next); setDesigns(next); setMessage(text); setError(''); return true; }
    catch { setError('Could not save to this browser. Storage may be full or disabled. Download a JSON backup before leaving.'); return false; }
  };
  const save = (replace: boolean) => {
    try {
      const now = new Date().toISOString(), previous = designs.find(d => d.id === selected);
      const row = makeSavedDesign(p, name, notes, replace && previous ? previous.id : crypto.randomUUID(), now);
      if (replace && previous) { row.createdAt = previous.createdAt; row.shortlisted = previous.shortlisted; }
      const next = replace && previous ? designs.map(d => d.id === previous.id ? row : d) : [row, ...designs];
      if (persist(next, replace && previous ? 'Saved design updated.' : 'New design saved.')) setSelected(row.id);
    } catch (e) { setError(e instanceof Error ? e.message : 'Design could not be saved.'); }
  };
  const restore = async (file: File) => {
    try {
      if (file.size > 5_000_000) throw new Error('Library exceeds the 5 MB limit.');
      const imported = parseLibrary(await file.text());
      // Merge as new entries. Never replace an existing design on an ID collision.
      const existing = new Set(designs.map(d => d.id));
      const rows = imported.map(d => ({ ...d, id: existing.has(d.id) ? crypto.randomUUID() : d.id }));
      persist([...rows, ...designs], `${rows.length} designs imported; existing designs retained.`);
    } catch (e) { setError(`Import failed: ${e instanceof Error ? e.message : 'invalid library'}`); }
  };
  const invalid = validate(p).some(i => i.severity === 'error');
  const visible = designs.filter(d => !onlyShortlist || d.shortlisted);
  return <section className="design-library">
    <div className="section-intro"><span className="eyebrow">DESIGN LIBRARY</span><h2>Save candidates. Keep your shortlist.</h2><p>Saved on this browser and address. Download a library backup to move designs to another device or keep a separate copy.</p></div>
    {loadError && <p className="export-error" role="alert">{loadError}</p>}
    <section className="card library-save">
      <h3>Save the current parameters</h3>
      <div className="library-form"><label>Design name<input aria-label="Design name" maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. 35:1 ABS prototype"/></label><label>Notes<textarea aria-label="Design notes" maxLength={1000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Material, bearings, print settings or test results"/></label></div>
      <div className="library-actions"><button className="button primary" disabled={!ready || invalid} onClick={()=>save(false)}><Save size={16}/>Save as new design</button><button className="button secondary" disabled={!ready || invalid || !selected} onClick={()=>save(true)}>Update selected design</button></div>
      {invalid && <p className="card-note">Correct the geometry errors before saving. Your existing designs are still available below.</p>}
      {selected && <p className="card-note">Selected: {designs.find(d=>d.id===selected)?.name ?? 'removed design'}. Update replaces its parameters with the current workbench values.</p>}
    </section>
    {message && <p className="status-message" role="status">{message}</p>}{error && <p className="export-error" role="alert">{error}</p>}
    <div className="library-toolbar"><label><input type="checkbox" checked={onlyShortlist} onChange={e=>setOnlyShortlist(e.target.checked)}/>Shortlist only ({designs.filter(d=>d.shortlisted).length})</label><div className="library-actions"><button className="button secondary" disabled={!ready} onClick={()=>downloadFile('cycloid-design-library.json',serializeLibrary(designs),'application/json')}><Download size={15}/>Back up library</button><button className="button secondary" disabled={!ready} onClick={()=>fileInput.current?.click()}><Upload size={15}/>Import library</button><input hidden ref={fileInput} type="file" accept=".json,application/json" onChange={e=>{const file=e.target.files?.[0];if(file)void restore(file);e.target.value='';}}/></div></div>
    {undo && <button className="button secondary" onClick={()=>{if(persist(designs.some(d=>d.id===undo.id)?designs:[undo,...designs],'Removal undone.'))setUndo(null);}}><Undo2 size={15}/>Undo last removal</button>}
    <div className="library-grid">{visible.map(d=><article className={`card saved-design ${selected===d.id?'selected':''}`} key={d.id}>
      <div className="saved-title"><h3>{d.name}</h3><button type="button" className={`shortlist-button ${d.shortlisted?'active':''}`} aria-label={`${d.shortlisted?'Remove':'Add'} ${d.name} ${d.shortlisted?'from':'to'} shortlist`} aria-pressed={d.shortlisted} onClick={()=>persist(designs.map(row=>row.id===d.id?{...row,shortlisted:!row.shortlisted}:row),'Shortlist updated.')}><Star size={19} fill={d.shortlisted?'currentColor':'none'}/></button></div>
      {d.notes && <p className="saved-notes">{d.notes}</p>}<dl className="saved-dimensions"><div><dt>Ratio</dt><dd>{d.parameters.N-1}:1</dd></div><div><dt>Ring pitch Ø</dt><dd>{fmt(2*d.parameters.R)} mm</dd></div><div><dt>Eccentricity</dt><dd>{fmt(d.parameters.e)} mm</dd></div><div><dt>Output holes Ø</dt><dd>{fmt(outputHoleDiameter(d.parameters))} mm</dd></div><div><dt>Disc thickness</dt><dd>{fmt(d.parameters.discThickness)} mm</dd></div></dl>
      <small>Saved {new Date(d.updatedAt).toLocaleString()}</small><div className="library-actions"><button className="button primary" onClick={()=>{setSelected(d.id);setName(d.name);setNotes(d.notes);onLoad({...d.parameters},d.name);setMessage(`${d.name} loaded. Edit parameters, then update it or save a new candidate.`);}}><FolderOpen size={15}/>Load</button><button className="button secondary" onClick={()=>downloadFile('cycloid-design.json',createDesignJson(d.parameters),'application/json')}><Download size={15}/>JSON</button><button className="button ghost" aria-label={`Remove saved design ${d.name}`} onClick={()=>{if(persist(designs.filter(row=>row.id!==d.id),'Design removed. Undo is available.')){setUndo(d);if(selected===d.id)setSelected(null);}}}><Trash2 size={15}/></button></div>
    </article>)}</div>
    {ready && !visible.length && <div className="chart-empty">{onlyShortlist?'No shortlisted designs. Star a saved design to add it here.':'No saved designs yet. Name the current design and save it above.'}</div>}
  </section>;
}
