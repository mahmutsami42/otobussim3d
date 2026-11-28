import { ReactNode } from 'react';

export const keyLabel = (code: string) => {
  const m: Record<string, string> = {
    Space: 'Boşluk', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Sol Shift', ShiftRight: 'Sağ Shift', Escape: 'Esc',
    BracketLeft: '[', BracketRight: ']', Enter: 'Enter', ControlLeft: 'Sol Ctrl', Tab: 'Tab', Comma: ',', Period: '.', Slash: '/',
  };
  if (m[code]) return m[code];
  return code.replace('Key', '').replace('Digit', '').replace('Numpad', 'Num ');
};

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-white/10 bg-slate-950/80 text-white shadow-2xl backdrop-blur-md ${className}`}>{children}</div>;
}
export function Btn({ children, onClick, tone = 'default', disabled, className = '' }: { children: ReactNode; onClick?: () => void; tone?: 'default' | 'primary' | 'danger' | 'ghost'; disabled?: boolean; className?: string }) {
  const t = {
    default: 'bg-slate-700/80 hover:bg-slate-600 text-white',
    primary: 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold',
    danger: 'bg-rose-700 hover:bg-rose-600 text-white',
    ghost: 'bg-white/5 hover:bg-white/15 text-white',
  }[tone];
  return (
    <button
      disabled={disabled}
      onClick={(e) => { (e.currentTarget as HTMLButtonElement).blur(); onClick?.(); }}
      className={`rounded-lg px-4 py-2.5 text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${t} ${className}`}
    >
      {children}
    </button>
  );
}
export function Slider({ label, value, min, max, step = 0.05, onChange, fmt }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <label className="flex items-center justify-between gap-4 py-1.5 text-sm">
      <span className="w-52 shrink-0 text-slate-200">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} className="h-1.5 flex-1 cursor-pointer accent-amber-400" />
      <span className="w-14 text-right tabular-nums text-amber-300">{fmt ? fmt(value) : Math.round(value * 100) + '%'}</span>
    </label>
  );
}
export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button onClick={() => onChange(!value)} className="flex w-full items-center justify-between gap-4 py-1.5 text-left text-sm">
      <span className="text-slate-200">
        {label}
        {hint && <span className="block text-xs text-slate-400">{hint}</span>}
      </span>
      <span className={`flex h-6 w-14 shrink-0 items-center rounded-full px-1 text-[10px] font-bold ${value ? 'justify-end bg-emerald-500 text-slate-950' : 'justify-start bg-slate-600 text-white'}`}>
        {value ? 'AÇIK' : 'KAPALI'}
      </span>
    </button>
  );
}
export function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { v: T; t: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm">
      <span className="text-slate-200">{label}</span>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => (
          <button
            key={String(o.v)}
            onClick={() => onChange(o.v)}
            className={`rounded-md px-3 py-1.5 text-xs transition ${o.v === value ? 'bg-amber-500 font-bold text-slate-950' : 'bg-slate-700/80 text-slate-100 hover:bg-slate-600'}`}
          >
            {o.t}
          </button>
        ))}
      </div>
    </div>
  );
}
export const Bar = ({ v, color = 'bg-emerald-500' }: { v: number; color?: string }) => (
  <div className="h-2 w-full overflow-hidden rounded bg-white/10">
    <div className={`h-full ${v < 35 ? 'bg-rose-500' : v < 60 ? 'bg-amber-400' : color}`} style={{ width: `${Math.max(0, Math.min(100, v))}%` }} />
  </div>
);
