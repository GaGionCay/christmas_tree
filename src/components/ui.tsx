import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useStore } from '../store';

/** Styles derived from a card type's colour, which may be user-picked. */
export const tint = (color: string): CSSProperties => ({ borderColor: `${color}80`, background: `${color}26` });
export const tintText = (color: string): CSSProperties => ({ color: `color-mix(in srgb, ${color} 60%, white)` });

export function Modal({ label, onClose, children, wide, className = '' }: { label: string; onClose: () => void; children: ReactNode; wide?: boolean; className?: string }) {
  const { t } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); before?.focus(); };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-sm" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label}
        className={`glass pop relative flex max-h-full w-full flex-col overflow-hidden rounded-3xl outline-none sm:max-h-[92dvh] ${wide ? 'max-w-2xl' : 'max-w-md'} ${className}`}>
        {/* outside the scrolling part, so it stays reachable on a phone */}
        <button className="btn absolute right-3 top-3 z-10 h-9 w-9 !bg-slate-900/90 !p-0" onClick={onClose} aria-label={t('Close', 'Đóng')}>✕</button>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

export function Choices<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button type="button" key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)} className={`btn ${o.value === value ? 'btn-on' : ''}`}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
      {label}
      <input type="checkbox" className="h-4 w-4 accent-amber-400" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
