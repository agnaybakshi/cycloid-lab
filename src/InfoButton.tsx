import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';
import type { HelpContent } from './parameterMeta';
import { RESULT_HELP } from './helpContent';
import type { Params } from './model';
import { HelpDiagram } from './HelpDiagram';

const HelpParamsContext = createContext<Params | null>(null);
export function HelpParamsProvider({ params, children }: { params: Params; children: ReactNode }) {
  return <HelpParamsContext.Provider value={params}>{children}</HelpParamsContext.Provider>;
}

/** A native modal dialog works with keyboard, touch and pointer input. */
export function InfoButton({ label, help }: { label: string; help?: HelpContent }) {
  const content = help ?? RESULT_HELP[label];
  const params = useContext(HelpParamsContext);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open || !dialog.current) return;
    dialog.current.showModal();
    return () => { trigger.current?.focus(); };
  }, [open]);
  if (!content) return null;
  return <>
    <button ref={trigger} type="button" className="info-button" aria-label={`About ${label}`}
      aria-haspopup="dialog" title={`Explain ${label}`} onClick={event => { event.preventDefault(); event.stopPropagation(); setOpen(true); }}>
      <Info size={15} aria-hidden="true" />
    </button>
    {open && createPortal(<dialog ref={dialog} className="info-dialog" aria-labelledby={id}
      onClose={() => setOpen(false)} onClick={event => {
        if (event.target !== event.currentTarget) return;
        const r = event.currentTarget.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.current?.close();
      }}>
      <div className="info-dialog-heading"><span className="eyebrow">WHAT THIS MEANS</span><button type="button" className="info-close" aria-label="Close explanation" onClick={() => dialog.current?.close()}><X size={20}/></button></div>
      <h2 id={id}>{label}</h2>
      <p className="info-meaning">{content.meaning}</p>
      {content.formula && <p className="help-formula">{content.formula}</p>}
      {content.diagram && <HelpDiagram kind={content.diagram} params={params}/>}
      {(content.increase || content.decrease) && <div className="help-effects">
        {content.increase && <section><h3>Increase ↑</h3><p>{content.increase}</p></section>}
        {content.decrease && <section><h3>Decrease ↓</h3><p>{content.decrease}</p></section>}
      </div>}
      {content.caution && <div className="info-caution"><strong>Keep in mind</strong><p>{content.caution}</p></div>}
    </dialog>, document.body)}
  </>;
}

export function Explained({ label, help }: { label: string; help?: HelpContent }) {
  return <span className="explained-label">{label}<InfoButton label={label} help={help}/></span>;
}

export function Heading({ title, help }: { title: string; help?: HelpContent }) {
  return <h2 className="explained-heading">{title}<InfoButton label={title} help={help}/></h2>;
}
