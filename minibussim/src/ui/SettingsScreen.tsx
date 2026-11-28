import { useEffect, useState } from 'react';
import { ACTIONS, defaultKeys, setSetting, ui, useUI } from '../game/store';
import { Btn, Choice, Panel, Slider, Toggle, keyLabel } from './common';

export function SettingsScreen() {
  const s = useUI((st) => st.settings);
  const prev = useUI((st) => st.prevScreen);
  const speechOk = useUI((st) => st.speechOk);
  const [tab, setTab] = useState<'goruntu' | 'ses' | 'surus' | 'kontrol'>('goruntu');
  const [rebind, setRebind] = useState<string | null>(null);
  useEffect(() => {
    if (!rebind) return;
    (window as any).__rebind = true;
    const h = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') setSetting('keys', { ...ui.state.settings.keys, [rebind]: [e.code] });
      setRebind(null);
    };
    window.addEventListener('keydown', h, true);
    return () => { window.removeEventListener('keydown', h, true); (window as any).__rebind = false; };
  }, [rebind]);
  const T = ({ id, t }: { id: typeof tab; t: string }) => (
    <button onClick={() => setTab(id)} className={`rounded-t-lg px-4 py-2 text-sm font-semibold ${tab === id ? 'bg-slate-700 text-amber-300' : 'bg-slate-900/60 text-slate-300 hover:bg-slate-800'}`}>{t}</button>
  );
  return (
    <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-6 text-white">
      <Panel className="flex max-h-[92vh] w-full max-w-3xl flex-col p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-amber-300">Ayarlar</h2>
          <Btn tone="primary" onClick={() => ui.set({ screen: prev === 'settings' ? 'menu' : prev })}>← Geri</Btn>
        </div>
        <div className="flex gap-1"><T id="goruntu" t="Görüntü ve altyazı" /><T id="ses" t="Ses" /><T id="surus" t="Sürüş ve oyun" /><T id="kontrol" t="Kontroller" /></div>
        <div className="flex-1 overflow-y-auto rounded-b-lg rounded-tr-lg bg-slate-800/60 p-4">
          {tab === 'goruntu' && (
            <>
              <h3 className="mb-1 font-bold text-amber-200">Altyazılar</h3>
              <Slider label="Altyazı boyutu" min={16} max={40} step={1} value={s.subtitleSize} onChange={(v) => setSetting('subtitleSize', v)} fmt={(v) => `${v}px`} />
              <Slider label="Altyazı arka plan koyuluğu" min={0} max={1} value={s.subtitleBg} onChange={(v) => setSetting('subtitleBg', v)} />
              <Slider label="Altyazı kalma süresi" min={0.6} max={2.2} step={0.1} value={s.subtitleDur} onChange={(v) => setSetting('subtitleDur', v)} fmt={(v) => `×${v.toFixed(1)}`} />
              <div className="mt-2 rounded-lg p-3 text-center" style={{ fontSize: s.subtitleSize, background: `rgba(0,0,0,${s.subtitleBg})` }}>
                <b className="text-amber-300">Yolcu (arka sıra):</b> Kaptan, frene biraz yumuşak bassak!
              </div>
              <h3 className="mb-1 mt-4 font-bold text-amber-200">Ekran bilgisi</h3>
              <Choice label="Ekran bilgisi modu" value={s.hudMode} onChange={(v) => setSetting('hudMode', v)} options={[{ v: 'full', t: 'Tam' }, { v: 'minimal', t: 'Sade' }, { v: 'dashboard', t: 'Yalnızca torpido' }]} />
              <Slider label="Ekran bilgisi boyutu" min={0.7} max={1.4} value={s.hudSize} onChange={(v) => setSetting('hudSize', v)} fmt={(v) => `×${v.toFixed(2)}`} />
              <Toggle label="Küçük navigasyon paneli" value={s.showNavHud} onChange={(v) => setSetting('showNavHud', v)} />
              <Toggle label="Harita yönü: kuzey yukarı" hint="Kapalıysa harita gidiş yönüne döner." value={s.northUp} onChange={(v) => setSetting('northUp', v)} />
              <Slider label="Harita yakınlaştırma" min={0.5} max={2} step={0.1} value={s.mapZoom} onChange={(v) => setSetting('mapZoom', v)} fmt={(v) => `×${v.toFixed(1)}`} />
              <Toggle label="Renk körlüğü dostu rota çizgisi" hint="Rota turuncu ve kesikli çizgiyle gösterilir." value={s.colorBlind} onChange={(v) => setSetting('colorBlind', v)} />
              <h3 className="mb-1 mt-4 font-bold text-amber-200">Kamera</h3>
              <Slider label="Kamera sarsıntısı" min={0} max={1} value={s.camShake} onChange={(v) => setSetting('camShake', v)} />
              <Slider label="Baş hareketi" min={0} max={1} value={s.headMove} onChange={(v) => setSetting('headMove', v)} />
              <h3 className="mb-1 mt-4 font-bold text-amber-200">Grafik</h3>
              <Choice label="Kalite (yenilemede uygulanır)" value={s.graphics} onChange={(v) => { setSetting('graphics', v as 0 | 1 | 2); }} options={[{ v: 0, t: 'Düşük' }, { v: 1, t: 'Orta' }, { v: 2, t: 'Yüksek' }]} />
              <Btn tone="ghost" className="mt-1 text-xs" onClick={() => window.location.reload()}>Sayfayı yenile ve uygula</Btn>
            </>
          )}
          {tab === 'ses' && (
            <>
              <Slider label="Navigasyon sesi" min={0} max={1} value={s.navVol} onChange={(v) => setSetting('navVol', v)} />
              <Slider label="Yolcu konuşmaları" min={0} max={1} value={s.paxVol} onChange={(v) => setSetting('paxVol', v)} />
              <Slider label="Motor ve yol sesleri" min={0} max={1} value={s.engineVol} onChange={(v) => setSetting('engineVol', v)} />
              <Slider label="Çevre sesleri" min={0} max={1} value={s.ambientVol} onChange={(v) => setSetting('ambientVol', v)} />
              <Slider label="Radyo müziği" min={0} max={1} value={s.musicVol} onChange={(v) => setSetting('musicVol', v)} />
              <div className={`mt-3 rounded-lg p-3 text-xs ${speechOk ? 'bg-emerald-900/40 text-emerald-100' : 'bg-amber-900/50 text-amber-100'}`}>
                {speechOk ? 'Türkçe konuşma sesi bulundu: yolcu ve navigasyon konuşmaları sesli okunur.' : 'Türkçe konuşma sesi bulunamadı. Tüm konuşmalar altyazıyla gösterilir. İşletim sisteminizin ayarlarından Türkçe ses paketi yükleyebilirsiniz.'}
              </div>
              <div className="mt-2 text-[11px] text-slate-400">Not: Konuşmalar tarayıcının konuşma sentezi ile okunur; sesin yön ve mesafesi ayarlanamaz. Her konuşmanın metni altyazıda aynen gösterilir. Radyo müziği oyun içinde üretilen özgün bir döngüdür.</div>
            </>
          )}
          {tab === 'surus' && (
            <>
              <Choice label="Şanzıman" value={s.transmission} onChange={(v) => setSetting('transmission', v)} options={[{ v: 'auto', t: 'Otomatik' }, { v: 'manual', t: 'Manuel (debriyaj: Shift)' }]} />
              <Toggle label="Direksiyon yardımı" hint="Savrulmayı önlemek için hızla direksiyon açısını sınırlar." value={s.steerAssist} onChange={(v) => setSetting('steerAssist', v)} />
              <Toggle label="Fren yardımı" hint="Durma anında yumuşatma yapar." value={s.brakeAssist} onChange={(v) => setSetting('brakeAssist', v)} />
              <Slider label="Direksiyon hassasiyeti" min={0.5} max={1.5} value={s.steerSens} onChange={(v) => setSetting('steerSens', v)} fmt={(v) => `×${v.toFixed(2)}`} />
              <Choice label="Nakit zorluğu (sonraki vardiya)" value={s.cashMode} onChange={(v) => setSetting('cashMode', v)} options={[{ v: 'simple', t: 'Basit' }, { v: 'standard', t: 'Standart' }, { v: 'simulation', t: 'Simülasyon' }]} />
              <Toggle label="Arkadan para uzatma" value={s.passMoney} onChange={(v) => setSetting('passMoney', v)} />
              <Slider label="Yolcu sohbeti sıklığı" min={0} max={2} step={0.25} value={s.chatter} onChange={(v) => setSetting('chatter', v)} fmt={(v) => (v === 0 ? 'Kapalı' : `×${v.toFixed(2)}`)} />
            </>
          )}
          {tab === 'kontrol' && (
            <>
              <div className="mb-2 text-xs text-slate-300">Bir eylemin yanındaki "Değiştir" düğmesine basıp yeni tuşa basın. İptal için Esc.</div>
              <div className="grid grid-cols-1 gap-x-6 md:grid-cols-2">
                {ACTIONS.map((a) => (
                  <div key={a.id} className="flex items-center justify-between border-b border-white/5 py-1 text-sm">
                    <span className="text-slate-200">{a.label}</span>
                    <span className="flex items-center gap-2">
                      <kbd className="min-w-14 rounded bg-slate-700 px-2 py-0.5 text-center text-amber-200">{rebind === a.id ? 'Tuşa basın…' : (s.keys[a.id] || []).map(keyLabel).join(' / ')}</kbd>
                      <button onClick={() => setRebind(a.id)} className="rounded bg-slate-600 px-2 py-0.5 text-xs hover:bg-slate-500">Değiştir</button>
                    </span>
                  </div>
                ))}
              </div>
              <Btn tone="ghost" className="mt-3 text-xs" onClick={() => setSetting('keys', defaultKeys())}>Varsayılan tuşlara dön</Btn>
              <div className="mt-3 rounded-lg bg-white/5 p-3 text-xs text-slate-300">
                <b>Oyun kolu:</b> Sol çubuk direksiyon, RT gaz, LT fren, A kapı, B el freni, X motor, Y kamera, LB/RB sinyal, D-pad vites, Start duraklat. Tuş atama yalnızca klavye için yapılır. <b>Direksiyon seti:</b> bu sürümde desteklenmiyor.
              </div>
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}
