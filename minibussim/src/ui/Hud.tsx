import { useUI, bridge } from '../game/store';
import { fmtTL } from '../game/constants';
import { Maneuver } from '../game/nav';
import { NavCanvas } from './NavCanvas';
import { Bar, Btn, Panel, keyLabel } from './common';
import { Windshield } from './Windshield';
import { CashPanel } from './CashPanel';

function Arrow({ m, size = 44 }: { m: Maneuver; size?: number }) {
  const p: Record<string, string> = {
    straight: 'M12 20 V6 M6 11 L12 5 L18 11',
    left: 'M16 20 V12 H8 M12 7 L7 12 L12 17',
    right: 'M8 20 V12 H16 M12 7 L17 12 L12 17',
    uturn: 'M17 20 V9 a4 4 0 0 0 -8 0 V14 M6 11 L9 15 L12 11',
    arrive: 'M12 4 a4 4 0 1 1 0.01 0 M12 12 V20',
    none: 'M6 12 H18',
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d={p[m] || p.none} />
    </svg>
  );
}

const Chip = ({ on, children, title }: { on: boolean; children: React.ReactNode; title?: string }) => (
  <span title={title} className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${on ? 'border-emerald-300 bg-emerald-400/90 text-slate-950' : 'border-white/10 bg-black/40 text-slate-400'}`}>
    {on ? '● ' : '○ '}
    {children}
  </span>
);

export function Hud() {
  const hud = useUI((s) => s.hud);
  const st = useUI((s) => s.settings);
  const prompt = useUI((s) => s.prompt);
  const hint = useUI((s) => s.hint);
  const toasts = useUI((s) => s.toasts);
  const save = useUI((s) => s.save);
  const inspect = useUI((s) => s.inspect);
  const gps = useUI((s) => s.gpsOpen);
  const mode = st.hudMode;
  const scale = st.hudSize;
  const showNav = st.showNavHud && mode !== 'dashboard';
  const nav = hud.nav;
  const k = (a: string) => keyLabel(st.keys[a]?.[0] || '');
  return (
    <div className="pointer-events-none absolute inset-0 z-10 font-sans text-white">
      {hud.cam === 'Sürücü' && !hud.onFoot && <Windshield />}
      <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }} className="absolute left-3 top-3 w-[290px]">
        {showNav && (
          <Panel className="overflow-hidden">
            <div className={`flex items-center gap-3 p-2.5 ${nav.off ? 'bg-rose-800/80' : 'bg-blue-800/70'}`}>
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-black/30"><Arrow m={nav.maneuver} size={44} /></div>
              <div className="min-w-0">
                <div className="text-2xl font-bold leading-none tabular-nums">{nav.maneuver === 'none' ? '—' : nav.dist >= 1000 ? `${(nav.dist / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(nav.dist / 5) * 5} m`}</div>
                <div className="truncate text-xs text-blue-100">{nav.rerouting ? 'Alternatif güzergâh hesaplanıyor…' : nav.off ? 'GÜZERGÂH DIŞI – rota yeniden hesaplanıyor' : nav.text}</div>
              </div>
            </div>
            <div className="space-y-0.5 px-3 py-2 text-xs">
              <div className="truncate text-sm font-semibold">{nav.street}</div>
              <div className="flex justify-between text-slate-300"><span>{nav.district}</span><span>Trafik: <b className="text-white">{nav.traffic}</b></span></div>
              <div className="truncate text-slate-200">Sıradaki durak: <b>{nav.nextStop}</b></div>
              <div className="flex justify-between text-slate-300"><span>Kalan: {(nav.remaining / 1000).toFixed(2).replace('.', ',')} km</span><span>Tahmini: ~{Math.max(1, Math.round(nav.etaMin))} dk</span></div>
              {nav.notice && <div className="mt-1 rounded bg-amber-500/90 px-2 py-1 font-semibold text-slate-950">🔔 {nav.notice}</div>}
            </div>
            {mode === 'full' && <NavCanvas w={290} h={130} scale={0.85} centerY={0.7} className="block w-full" />}
          </Panel>
        )}
      </div>

      {/* üst orta: durak talepleri, ipucu, uyarılar */}
      <div className="absolute left-1/2 top-3 flex w-[560px] max-w-[46vw] -translate-x-1/2 flex-col items-center gap-1.5">
        {hud.requests.map((r) => (
          <div key={r.id} className="rounded-full border border-red-300 bg-red-600/90 px-4 py-1.5 text-sm font-semibold shadow-lg">🔔 DURAK İSTENDİ · {r.label} → {r.stop}</div>
        ))}
        {hud.warnings.slice(0, 3).map((w) => (
          <div key={w} className="rounded-md border border-amber-300/50 bg-black/70 px-3 py-1 text-xs font-semibold text-amber-200">{w}</div>
        ))}
        {hint && mode !== 'dashboard' && <div className="rounded-lg border border-sky-300/40 bg-sky-900/80 px-4 py-2 text-center text-sm shadow-lg">💡 {hint}</div>}
      </div>

      {/* sağ üst */}
      {mode !== 'dashboard' && (
        <div style={{ transform: `scale(${scale})`, transformOrigin: 'top right' }} className="absolute right-3 top-3 w-[250px]">
          <Panel className="p-2.5 text-xs">
            <div className="flex items-end justify-between">
              <div>
                <div className="text-2xl font-bold tabular-nums leading-none">{hud.clock}</div>
                <div className="text-slate-300">{hud.weather} · {hud.outTemp}°C</div>
              </div>
              <div className="text-right">
                <div className="font-bold text-amber-300">HAT 12</div>
                <div className="text-slate-300">Merkez–Üniversite–Otogar</div>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-slate-200">
              <span>Yolcu: <b className="text-white">{hud.pax}/{hud.cap}</b></span>
              <span>Memnuniyet: <b className="text-white">%{hud.mood}</b></span>
              <span>Bakiye: <b className="text-white">{fmtTL(save.money)}</b></span>
              <span>Kasa: <b className="text-white">{fmtTL(hud.cashTotal)}</b></span>
              <span>Kabin: <b className="text-white">{hud.cabinTemp}°C</b></span>
              <span>Kamera: <b className="text-white">{hud.cam}</b></span>
            </div>
            {mode === 'full' && (
              <div className="mt-2 space-y-0.5 border-t border-white/10 pt-2">
                {hud.stops.map((s) => (
                  <div key={s.id} className={`flex items-center justify-between ${s.state === 'bitti' ? 'text-slate-500 line-through' : s.state === 'sirada' ? 'font-bold text-amber-300' : 'text-slate-200'}`}>
                    <span className="truncate">{s.state === 'bitti' ? '✓' : s.state === 'sirada' ? '➤' : '•'} {s.name}</span>
                    <span className="ml-1 shrink-0 tabular-nums">{s.waiting > 0 ? `👥${s.waiting} ` : ''}{s.sched}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* alt sol: hız */}
      {mode !== 'dashboard' && (
        <div style={{ transform: `scale(${scale})`, transformOrigin: 'bottom left' }} className="absolute bottom-3 left-3">
          <Panel className="flex items-center gap-4 px-4 py-2.5">
            <div className="text-center">
              <div className={`text-5xl font-bold tabular-nums leading-none ${hud.speed > hud.limit + 4 ? 'text-rose-400' : ''}`}>{Math.round(hud.speed)}</div>
              <div className="text-[11px] text-slate-300">km/s</div>
            </div>
            <div className="text-center">
              <div className="rounded bg-slate-800 px-3 py-1 text-2xl font-bold text-sky-300">{hud.gear}</div>
              <div className="text-[11px] text-slate-300">{hud.manual ? 'manuel' : 'otomatik'}</div>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-full border-4 border-red-600 bg-white text-lg font-bold text-black">{hud.limit}</div>
            {mode === 'full' && (
              <div className="w-28 space-y-1 text-[11px] text-slate-300">
                <div>Yakıt %{Math.round(hud.fuel)}<Bar v={hud.fuel} /></div>
                <div>Motor {Math.round(hud.temp)}°C<Bar v={100 - Math.max(0, hud.temp - 80) * 3} /></div>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* alt sağ: kontroller durumu + bildirimler */}
      <div className="absolute bottom-3 right-3 flex w-[340px] flex-col items-end gap-2">
        <div className="flex flex-col items-end gap-1">
          {toasts.map((t) => (
            <div key={t.id} className={`max-w-[340px] rounded-lg border px-3 py-1.5 text-xs font-semibold shadow-lg ${t.kind === 'warn' ? 'border-amber-300/60 bg-amber-950/90 text-amber-100' : t.kind === 'good' ? 'border-emerald-300/60 bg-emerald-950/90 text-emerald-100' : 'border-white/20 bg-slate-900/90'}`}>
              {t.kind === 'warn' ? '⚠ ' : t.kind === 'good' ? '✓ ' : 'ℹ '}{t.text}
            </div>
          ))}
        </div>
        {mode !== 'dashboard' && (
          <div className="flex flex-wrap justify-end gap-1">
            <Chip on={hud.engineOn}>Motor</Chip>
            <Chip on={!hud.handbrake}>El freni {hud.handbrake ? 'çekili' : 'inik'}</Chip>
            <Chip on={hud.door > 0.02}>Kapı {hud.door > 0.98 ? 'açık' : hud.door > 0.02 ? '…' : 'kapalı'}</Chip>
            <Chip on={hud.indL || hud.hazard}>◀ Sinyal</Chip>
            <Chip on={hud.indR || hud.hazard}>Sinyal ▶</Chip>
            <Chip on={hud.hazard}>Flaşör</Chip>
            <Chip on={hud.lights}>Far</Chip>
            <Chip on={hud.wipers > 0}>Silecek {['', 'aralıklı', 'hızlı'][hud.wipers]}</Chip>
            <Chip on={hud.ac > 0}>{['Klima/ısıtıcı kapalı', 'Klima', 'Isıtıcı'][hud.ac]}</Chip>
            <Chip on={hud.radioOn}>Radyo</Chip>
          </div>
        )}
        <div className="pointer-events-auto flex gap-2">
          <Btn tone="ghost" onClick={() => bridge.game.doAction('pause')}>Duraklat ({k('pause')})</Btn>
          <Btn tone="ghost" onClick={() => bridge.game.doAction('help')}>Yardım ({k('help')})</Btn>
        </div>
      </div>

      {/* eylem istemi */}
      {prompt && (
        <div className="absolute bottom-[19%] left-1/2 -translate-x-1/2 rounded-lg border border-white/20 bg-black/75 px-5 py-2 text-center text-sm font-semibold shadow-xl">{prompt}</div>
      )}

      {inspect.open && (
        <div className="absolute right-4 top-1/2 w-[330px] -translate-y-1/2">
          <Panel className="p-4">
            <div className="mb-2 text-lg font-bold text-amber-300">Araç kontrolü</div>
            <div className="space-y-2.5">
              {inspect.rows.map((r) => (
                <div key={r.label} className="text-sm">
                  <div className="flex justify-between"><span>{r.label}</span><b>%{r.value}</b></div>
                  <Bar v={r.value} />
                  <div className="text-xs text-slate-400">{r.note}</div>
                </div>
              ))}
            </div>
            <div className="mt-2 text-xs text-slate-400">Kapatmak için tekrar {k('interact')} tuşuna basın.</div>
          </Panel>
        </div>
      )}
      {gps && <GpsOverview />}
      <Subtitles />
      <div className="pointer-events-auto"><CashPanel /></div>
    </div>
  );
}

export function Subtitles() {
  const sub = useUI((s) => s.subtitle);
  const st = useUI((s) => s.settings);
  if (!sub) return null;
  return (
    <div className="absolute inset-x-0 bottom-[4.5%] z-20 flex justify-center px-6">
      <div
        key={sub.id}
        className="max-w-[min(900px,78vw)] rounded-lg px-5 py-2.5 text-center font-medium leading-snug text-white shadow-2xl"
        style={{ fontSize: st.subtitleSize, background: `rgba(0,0,0,${st.subtitleBg})`, textShadow: '0 1px 3px #000' }}
      >
        <span className="font-bold text-amber-300">{sub.speaker}:</span> {sub.text}
      </div>
    </div>
  );
}

function GpsOverview() {
  const hud = useUI((s) => s.hud);
  const st = useUI((s) => s.settings);
  const g = bridge.game;
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-6">
      <Panel className="w-[min(1100px,96vw)] p-4">
        <div className="mb-2 flex items-center justify-between">
          <div>
            <div className="text-xl font-bold text-amber-300">Navigasyon · Rota özeti</div>
            <div className="text-xs text-slate-300">Hat 12: Merkez – Üniversite – Otogar · Yenikent</div>
          </div>
          <div className="flex gap-2">
            <Btn tone="ghost" onClick={() => g.settingsPatch({ northUp: !st.northUp })}>{st.northUp ? 'Harita: Kuzey yukarı' : 'Harita: Gidiş yönü'}</Btn>
            <Btn tone="ghost" onClick={() => g.settingsPatch({ mapZoom: Math.min(2, st.mapZoom + 0.25) })}>＋</Btn>
            <Btn tone="ghost" onClick={() => g.settingsPatch({ mapZoom: Math.max(0.5, st.mapZoom - 0.25) })}>－</Btn>
            <Btn tone="primary" onClick={() => g.doAction('gps')}>Kapat</Btn>
          </div>
        </div>
        <div className="grid grid-cols-[1fr_300px] gap-4">
          <NavCanvas w={760} h={470} scale={0.62} labels centerY={0.5} className="w-full rounded-lg border border-white/10" />
          <div className="space-y-1 text-sm">
            <div className="rounded bg-white/5 p-2 text-xs">
              <div>Şu an: <b>{hud.nav.street}</b></div>
              <div>Kalan: <b>{(hud.nav.remaining / 1000).toFixed(2).replace('.', ',')} km</b> · Tahmini <b>~{Math.max(1, Math.round(hud.nav.etaMin))} dk</b></div>
              <div>Trafik: <b>{hud.nav.traffic}</b> · Vardiya süresi: <b>{hud.shiftTime}</b></div>
              {hud.delay !== 0 && <div>Son duraktaki fark: <b>{hud.delay > 0 ? `${hud.delay} dk gecikme` : 'zamanında'}</b></div>}
            </div>
            <div className="text-xs font-bold text-slate-300">Duraklar ve tahmini saatler</div>
            {hud.stops.map((s) => (
              <div key={s.id} className={`flex justify-between rounded px-2 py-1 text-xs ${s.state === 'sirada' ? 'bg-amber-400 font-bold text-slate-950' : 'bg-white/5'} ${s.state === 'bitti' ? 'text-slate-500 line-through' : ''}`}>
                <span>{s.id}. {s.name}</span><span>{s.waiting > 0 ? `👥${s.waiting} ` : ''}{s.sched}</span>
              </div>
            ))}
            <div className="pt-1 text-[11px] leading-snug text-slate-400">Sarı ok: tek yön · Kırmızı kesikli çizgi: kapalı yol · Mavi nokta: bekleyen yolcu · Turuncu nokta: el sallayan yolcu · Kırmızı halka: durak talebi</div>
          </div>
        </div>
      </Panel>
    </div>
  );
}
