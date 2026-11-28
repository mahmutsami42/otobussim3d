import { bridge, useUI } from '../game/store';
import { fmtTL } from '../game/constants';
import { DENOMS, DENOM_LABEL, isNote } from '../game/cash';
import { Btn, Panel } from './common';

export function CashPanel() {
  const cash = useUI((s) => s.cash);
  const speed = useUI((s) => s.hud.speed);
  if (!cash.open) return null;
  const g = bridge.game;
  const item = cash.items[0];
  const handTotal = DENOMS.reduce((s, d) => s + d * (cash.hand[d] || 0), 0);
  const slow = speed < 20;
  return (
    <div className="pointer-events-auto absolute right-4 top-1/2 z-30 w-[372px] -translate-y-1/2">
      <Panel className="p-4">
        <div className="mb-2 flex items-center justify-between">
          <div>
            <div className="text-lg font-bold text-amber-300">Kasa</div>
            <div className="text-xs text-slate-300">Kasadaki toplam: <b className="text-white">{fmtTL(cash.total)}</b></div>
          </div>
          <Btn tone="ghost" onClick={() => g.closeCash()}>Kapat ✕</Btn>
        </div>
        {!slow && <div className="mb-2 rounded bg-rose-900/60 p-2 text-xs">Hızlıyken para sayılmaz. Yavaşlayın ya da durun.</div>}
        {!item && (
          <div className="rounded-lg bg-white/5 p-3 text-sm text-slate-200">
            {cash.msg || 'Bekleyen ödeme yok. Yolcular bindiğinde ücretler burada görünür.'}
            {cash.mode === 'simulation' && <BoxGrid box={cash.box} />}
          </div>
        )}
        {item && (
          <div className="space-y-3">
            <div className="rounded-lg bg-white/5 p-3 text-sm">
              <div className="flex justify-between"><b>{item.label}</b><span className="text-slate-300">{item.fareType}</span></div>
              {item.forward && <div className="mt-1 rounded bg-amber-900/50 px-2 py-1 text-xs text-amber-200">🤝 Para arkadan elden ele uzatıldı</div>}
              <div className="mt-2 grid grid-cols-2 gap-1 text-slate-200">
                <span>Ücret:</span><b className="text-right text-white">{fmtTL(item.fare)}</b>
                <span>Yolcunun verdiği:</span><b className="text-right text-white">{fmtTL(item.givenTotal)}</b>
              </div>
              <div className="mt-1 text-xs text-slate-400">Verilen: {item.given.map((x) => `${x.c}× ${DENOM_LABEL[x.d]}${isNote(x.d) ? ' banknot' : ' bozuk'}`).join(', ')}</div>
              {cash.mode === 'standard' && <div className="mt-2 text-xs text-slate-300">Para üstü = verilen − ücret. Doğru tutarı seçin:</div>}
            </div>
            {cash.mode === 'standard' && (
              <div className="grid gap-2">
                {item.options.map((o) => (
                  <Btn key={o} tone="primary" disabled={!slow} onClick={() => g.cashPick(item.id, o)}>
                    Para üstü ver: {o === 0 ? 'Para üstü yok (0,00 ₺)' : fmtTL(o)}
                  </Btn>
                ))}
              </div>
            )}
            {cash.mode === 'simulation' && (
              <div>
                <div className="mb-1 text-xs text-slate-300">Kasadan para üstünü elle seçin:</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {DENOMS.map((d) => (
                    <div key={d} className="rounded-md bg-slate-800 p-1.5 text-center">
                      <div className="text-sm font-bold">{DENOM_LABEL[d]}</div>
                      <div className="text-[10px] text-slate-400">kasada {cash.box[d] || 0}</div>
                      <div className="mt-1 flex items-center justify-center gap-1">
                        <button className="h-6 w-6 rounded bg-slate-600 hover:bg-slate-500" onClick={() => g.cashHand(d, -1)}>−</button>
                        <span className="w-5 text-sm tabular-nums">{cash.hand[d] || 0}</span>
                        <button className="h-6 w-6 rounded bg-amber-500 text-slate-950 hover:bg-amber-400" onClick={() => g.cashHand(d, 1)}>+</button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between rounded bg-white/5 p-2 text-sm">
                  <span>Seçilen para üstü:</span><b className="text-amber-300">{fmtTL(handTotal)}</b>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Btn tone="ghost" onClick={() => g.cashClear()}>Sıfırla</Btn>
                  <Btn tone="primary" disabled={!slow} onClick={() => g.cashGive(item.id)}>Teslim et</Btn>
                </div>
              </div>
            )}
            {cash.items.length > 1 && <div className="text-xs text-slate-400">Sırada {cash.items.length - 1} ödeme daha var.</div>}
          </div>
        )}
      </Panel>
    </div>
  );
}
function BoxGrid({ box }: { box: Record<number, number> }) {
  return (
    <div className="mt-3 grid grid-cols-3 gap-1 text-center text-xs">
      {DENOMS.map((d) => (
        <div key={d} className="rounded bg-slate-800 p-1"><b>{DENOM_LABEL[d]}</b><div className="text-slate-400">{box[d] || 0} adet</div></div>
      ))}
    </div>
  );
}
