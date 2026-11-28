import { useState } from 'react';
import { ACTIONS, bridge, ui, useUI } from '../game/store';
import { fmtTL } from '../game/constants';
import { Bar, Btn, Choice, Panel, Toggle, keyLabel } from './common';

const Shell = ({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) => (
  <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center overflow-y-auto bg-gradient-to-r from-black/80 via-black/45 to-black/10 p-6 text-white">
    <div className={`w-full ${wide ? 'max-w-5xl' : 'max-w-xl'}`}>{children}</div>
  </div>
);

export function MainMenu() {
  const save = useUI((s) => s.save);
  const speechOk = useUI((s) => s.speechOk);
  const go = (screen: any) => ui.set({ screen, prevScreen: 'menu' });
  return (
    <div className="pointer-events-auto absolute inset-0 z-40 flex bg-gradient-to-r from-black/85 via-black/50 to-transparent p-8 text-white md:p-16">
      <div className="flex w-full max-w-md flex-col justify-center">
        <div className="mb-1 text-sm font-semibold uppercase tracking-[0.25em] text-amber-300">Yenikent · Hat 12</div>
        <h1 className="text-5xl font-extrabold leading-tight drop-shadow-lg md:text-6xl">Müsait Bir Yerde!</h1>
        <p className="mt-2 text-slate-300">Gerçekçi bir dolmuş şoförü simülasyonu: yolcu al, ücreti tahsil et, para üstünü ver, güvenle sür.</p>
        <div className="mt-8 flex flex-col gap-2.5">
          <Btn tone="primary" className="py-3.5 text-base" onClick={() => go('setup')}>▶ Vardiyaya başla — Gün {save.day}</Btn>
          <Btn onClick={() => go('garage')}>🔧 Garaj ve servis</Btn>
          <Btn onClick={() => go('settings')}>⚙ Ayarlar ve kontroller</Btn>
          <Btn onClick={() => go('help')}>❓ Nasıl oynanır?</Btn>
        </div>
        <Panel className="mt-6 grid grid-cols-3 gap-2 p-3 text-center text-xs">
          <div><div className="text-lg font-bold text-amber-300">{fmtTL(save.money)}</div>Bakiye</div>
          <div><div className="text-lg font-bold text-amber-300">{Math.round(save.rep)}</div>İtibar</div>
          <div><div className="text-lg font-bold text-amber-300">{save.totalPax}</div>Taşınan yolcu</div>
        </Panel>
        <div className="mt-3 space-y-1 text-xs text-slate-300">
          <div>🟢 Hat 12: Merkez – Üniversite – Otogar (açık)</div>
          <div className="text-slate-500">🔒 Hat 14: Sahil – Sanayi (bu sürümde yok)</div>
          {!speechOk && <div className="rounded bg-amber-900/60 p-2 text-amber-200">Tarayıcınızda Türkçe konuşma sesi bulunamadı. Yolcu ve navigasyon konuşmaları altyazı olarak gösterilecek.</div>}
        </div>
      </div>
    </div>
  );
}

export function Setup() {
  const s = useUI((st) => st.settings);
  const [o, setO] = useState({ hour: 7.5, weather: 'acik', driveMode: s.driveMode, cashMode: s.cashMode, passMoney: s.passMoney, graphics: s.graphics });
  const set = (p: Partial<typeof o>) => setO({ ...o, ...p });
  return (
    <Shell>
      <Panel className="p-6">
        <h2 className="text-2xl font-bold text-amber-300">Vardiya hazırlığı</h2>
        <p className="mb-3 text-sm text-slate-300">Hat 12 · Eski Merkez – Pazar – Hastane – Üniversite – Otogar</p>
        <Choice label="Sürüş modu" value={o.driveMode} onChange={(v) => set({ driveMode: v })} options={[{ v: 'accessible', t: 'Erişilebilir (otomatik vites)' }, { v: 'simulation', t: 'Simülasyon (manuel vites, debriyaj)' }]} />
        <Choice label="Nakit zorluğu" value={o.cashMode} onChange={(v) => set({ cashMode: v })} options={[{ v: 'simple', t: 'Basit' }, { v: 'standard', t: 'Standart' }, { v: 'simulation', t: 'Simülasyon' }]} />
        <Choice label="Başlangıç saati" value={o.hour} onChange={(v) => set({ hour: v })} options={[{ v: 7.5, t: 'Sabah 07:30' }, { v: 12.5, t: 'Öğle 12:30' }, { v: 17.8, t: 'Akşam 17:50' }, { v: 20.8, t: 'Gece 20:50' }]} />
        <Choice label="Hava durumu" value={o.weather} onChange={(v) => set({ weather: v })} options={[{ v: 'acik', t: 'Açık' }, { v: 'bulutlu', t: 'Bulutlu' }, { v: 'hafif', t: 'Hafif yağmur' }, { v: 'siddetli', t: 'Şiddetli yağmur' }, { v: 'sisli', t: 'Sisli' }, { v: 'degisken', t: 'Değişken' }]} />
        <Toggle label="Arkadan para uzatma" hint="Arka sıradaki yolcular parayı elden ele uzatır." value={o.passMoney} onChange={(v) => set({ passMoney: v })} />
        <Choice label="Grafik kalitesi" value={o.graphics} onChange={(v) => set({ graphics: v as 0 | 1 | 2 })} options={[{ v: 0, t: 'Düşük' }, { v: 1, t: 'Orta' }, { v: 2, t: 'Yüksek' }]} />
        {o.graphics !== s.graphics && (
          <div className="mt-2 rounded bg-amber-900/50 p-2 text-xs text-amber-100">Grafik kalitesi değişikliği sayfa yenilendiğinde tam uygulanır. Önce seçimi kaydedip sayfayı yenileyin.
            <Btn tone="ghost" className="ml-2 !py-1 text-xs" onClick={() => { bridge.game.settingsPatch({ graphics: o.graphics }); window.location.reload(); }}>Kaydet ve yenile</Btn></div>
        )}
        <div className="mt-5 flex gap-2">
          <Btn tone="ghost" onClick={() => ui.set({ screen: 'menu' })}>← Geri</Btn>
          <Btn tone="primary" className="flex-1" onClick={() => bridge.game.startShift(o)}>Vardiyayı başlat</Btn>
        </div>
      </Panel>
    </Shell>
  );
}

export function PauseMenu() {
  return (
    <Shell>
      <Panel className="p-6">
        <h2 className="mb-4 text-2xl font-bold text-amber-300">Duraklatıldı</h2>
        <div className="flex flex-col gap-2">
          <Btn tone="primary" onClick={() => ui.set({ screen: 'playing' })}>Devam et</Btn>
          <Btn onClick={() => ui.set({ screen: 'settings', prevScreen: 'paused' })}>Ayarlar ve kontroller</Btn>
          <Btn onClick={() => ui.set({ screen: 'help', prevScreen: 'paused' })}>Nasıl oynanır?</Btn>
          <Btn tone="danger" onClick={() => bridge.game.endShift()}>Vardiyayı bitir ve raporu gör</Btn>
        </div>
      </Panel>
    </Shell>
  );
}

export function Help() {
  const keys = useUI((s) => s.settings.keys);
  const prev = useUI((s) => s.prevScreen);
  return (
    <Shell wide>
      <Panel className="max-h-[88vh] overflow-y-auto p-6 text-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-amber-300">Nasıl oynanır?</h2>
          <Btn tone="primary" onClick={() => ui.set({ screen: prev === 'help' ? 'menu' : prev })}>Kapat</Btn>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-3 text-slate-200">
            <p><b className="text-amber-300">Amaç:</b> Hat 12 güzergâhını izleyerek duraklardan yolcu alın, ücretleri tahsil edin, para üstünü doğru verin ve yolcuları güvenli yerlerde indirin. Sert frenleme, kırmızı ışık ve kaza yolcu memnuniyetini ve itibarınızı düşürür.</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Motoru çalıştırın ({keyLabel(keys.engine[0])}), el frenini indirin ({keyLabel(keys.handbrake[0])}) ve vitesi D'ye alın ({keyLabel(keys.gearUp[0])}).</li>
              <li>GPS'in gösterdiği rotayı ve sesli yönlendirmeyi izleyin.</li>
              <li>Durakta sağa yanaşıp tamamen durun; <b>yalnızca duruyorken</b> kapıyı açabilirsiniz ({keyLabel(keys.door[0])}).</li>
              <li>Yolcu binince kasa paneli açılır: Standart modda doğru para üstünü seçin, Simülasyon modunda kasadan parayı kendiniz sayın.</li>
              <li>Yolcu "DURAK İSTENDİ" derse kavşak/yaya geçidi dışında, sağda uygun bir yerde durun ve kapıyı açın.</li>
              <li>Kapıyı kapatıp (yolcu geçerken kapanmaz) yola güvenle çıkın.</li>
              <li>Son durak olan Otogar'da herkes inince vardiya biter.</li>
            </ol>
            <p className="rounded bg-white/5 p-2 text-xs text-slate-300"><b>Fare:</b> Sürücü kamerasında sürükleyerek etrafa bakın; torpido üzerindeki düğmelere (KAPI, FLAŞÖR, FAR, SİLECEK, MOTOR, KLİMA), kasaya, GPS ekranına ve radyoya tıklayabilirsiniz. Diğer kameralarda sürükleyerek yörüngede dönün, tekerlekle yakınlaştırın.</p>
            <p className="rounded bg-white/5 p-2 text-xs text-slate-300"><b>Araçtan inme:</b> Tamamen durup el frenini çektiğinizde {keyLabel(keys.exit[0])} ile inebilir, aracın çevresinde yürüyüp lastik ve gövdeyi inceleyebilir ({keyLabel(keys.interact[0])}), akaryakıt istasyonunda servis alabilirsiniz.</p>
            <p className="rounded bg-white/5 p-2 text-xs text-slate-300"><b>Oyun kolu:</b> Sol çubuk direksiyon · RT gaz · LT fren · A kapı · B el freni · X motor · Y kamera · LB/RB sinyal · D-pad yukarı/aşağı vites · Start duraklat.</p>
          </div>
          <div>
            <div className="mb-1 font-bold text-slate-200">Tuşlar</div>
            <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
              {ACTIONS.map((a) => (
                <div key={a.id} className="flex justify-between border-b border-white/5 py-0.5 text-xs">
                  <span className="text-slate-300">{a.label}</span>
                  <kbd className="rounded bg-slate-700 px-1.5 text-amber-200">{(keys[a.id] || []).map(keyLabel).join(' / ')}</kbd>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-lg border border-amber-400/30 bg-amber-950/30 p-3 text-xs leading-relaxed text-amber-100">
              <b>Bu sürüm hakkında (dürüst özet):</b> Bu, tek bir şehir bölgesinde oynanabilir bir dikey dilimdir. Çalışanlar: sürüş fiziği, GPS ve yeniden rota hesabı, yol çalışması, trafik ışıkları, trafik ve yayalar, yolcu biniş/iniş animasyonları, nakit/para üstü sistemi, sert fren tepkileri ve alt ortada altyazılar, gece/gündüz ve hava durumu, servis ve yükseltmeler.
              Henüz olmayanlar: eğimli sokaklar ve yokuşta kalkış, kar/buzlanma, trafik polisi denetimi, direksiyon seti desteği, konuşmaların ses yönü (tarayıcı sesi stereo konumlandırmayı desteklemez), diğer hatlar ve çalışan yönetimi.
            </div>
          </div>
        </div>
      </Panel>
    </Shell>
  );
}

const GARAGE_UP: { id: string; key: 'tires' | 'brakes' | 'wipers' | 'seats' | 'lights' | 'engine'; name: string; cost: number; desc: string }[] = [
  { id: 'up_tires', key: 'tires', name: 'Yüksek tutuşlu lastik', cost: 120000, desc: 'Islak zeminde daha iyi yol tutuş.' },
  { id: 'up_brakes', key: 'brakes', name: 'Seramik fren balatası', cost: 90000, desc: 'Daha güçlü ve dengeli frenleme.' },
  { id: 'up_wipers', key: 'wipers', name: 'Yeni silecek lastikleri', cost: 25000, desc: 'Yağmurda temiz görüş.' },
  { id: 'up_seats', key: 'seats', name: 'Koltuk kılıfı', cost: 60000, desc: 'Yolcu konforu ve memnuniyeti artar.' },
  { id: 'up_lights', key: 'lights', name: 'Yüksek verimli far ampulleri', cost: 45000, desc: 'Gece daha uzağı gösterir.' },
  { id: 'up_engine', key: 'engine', name: 'Motor performans ayarı', cost: 150000, desc: 'Daha canlı hızlanma.' },
];
export function Garage() {
  const save = useUI((s) => s.save);
  const prev = useUI((s) => s.prevScreen);
  const g = bridge.game;
  const fuel = g.playing ? g.veh.fuel : save.fuel;
  const cost = (v: number, k: number) => fmtTL(Math.round((100 - v) * k));
  const Row = ({ label, v, price, onBuy, extra }: { label: string; v: number; price: string; onBuy: () => void; extra?: string }) => (
    <div className="grid grid-cols-[150px_1fr_130px] items-center gap-3 py-1.5 text-sm">
      <span>{label}{extra && <span className="block text-[11px] text-slate-400">{extra}</span>}</span>
      <div><Bar v={v} /><div className="text-[11px] text-slate-400">%{Math.round(v)}</div></div>
      <Btn tone="default" disabled={v >= 99.5} onClick={onBuy} className="!py-1.5 text-xs">{v >= 99.5 ? 'Tamam' : price}</Btn>
    </div>
  );
  return (
    <Shell wide>
      <Panel className="max-h-[90vh] overflow-y-auto p-6">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-amber-300">Usta Oto Servis · Garaj</h2>
            <div className="text-sm text-slate-300">Bakiye: <b className="text-white">{fmtTL(save.money)}</b> · Gün {save.day} · Yakıt fiyatı {fmtTL(4290)}/L (kurgusal)</div>
          </div>
          <Btn tone="primary" onClick={() => ui.set({ screen: prev === 'garage' ? 'menu' : prev })}>← Geri dön</Btn>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <div className="mb-1 font-bold">Bakım ve onarım</div>
            <Row label="Yakıt" v={(fuel / 60) * 100} price="+10 L" extra={`${fuel.toFixed(1).replace('.', ',')} / 60 L`} onBuy={() => g.service('fuel', 10)} />
            <Row label="Temizlik" v={(1 - save.dirt) * 100} price={fmtTL(5000)} extra="Dış yıkama" onBuy={() => g.service('wash')} />
            <Row label="Kaporta" v={save.body} price={cost(save.body, 4500)} onBuy={() => g.service('body')} />
            <Row label="Motor" v={save.engine} price={cost(save.engine, 5000)} onBuy={() => g.service('engine')} />
            <Row label="Lastikler" v={save.tires} price={cost(save.tires, 5500)} extra={save.flat ? 'Patlak lastik var!' : undefined} onBuy={() => g.service('tires')} />
            <Row label="Frenler" v={save.brakes} price={cost(save.brakes, 4000)} onBuy={() => g.service('brakes')} />
            <Btn tone="ghost" className="mt-2 w-full text-xs" onClick={() => g.service('fuel', 60)}>Depoyu doldur</Btn>
          </div>
          <div>
            <div className="mb-1 font-bold">Yükseltmeler</div>
            <div className="space-y-2">
              {GARAGE_UP.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/5 p-2.5">
                  <div className="text-sm"><b>{u.name}</b><div className="text-xs text-slate-400">{u.desc}</div></div>
                  <Btn tone={save.upgrades[u.key] ? 'ghost' : 'default'} disabled={!!save.upgrades[u.key]} onClick={() => g.service(u.id)} className="shrink-0 !py-1.5 text-xs">{save.upgrades[u.key] ? 'Takılı ✓' : fmtTL(u.cost)}</Btn>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Panel>
    </Shell>
  );
}

export function ReportScreen() {
  const r = useUI((s) => s.report);
  if (!r) return null;
  return (
    <Shell wide>
      <Panel className="max-h-[92vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold text-amber-300">Vardiya sonu raporu · Gün {r.day}</h2>
            <div className="text-3xl tracking-widest text-amber-300">{'★'.repeat(r.stars)}<span className="text-slate-600">{'★'.repeat(5 - r.stars)}</span></div>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-300">Net kazanç</div>
            <div className={`text-3xl font-bold ${r.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{fmtTL(r.net)}</div>
            <div className="text-xs text-slate-300">İtibar {r.repChange >= 0 ? '+' : ''}{r.repChange}</div>
          </div>
        </div>
        <div className="mt-4 grid gap-6 md:grid-cols-2">
          <div className="space-y-1.5 text-sm">
            <div className="font-bold">Gelir ve nakit mutabakatı</div>
            <Line a="Taşınan yolcu" b={`${r.pax} (${r.cashPax} nakit · ${r.cardPax} kart)`} />
            <Line a="Ücret tahsilatı" b={fmtTL(r.fares)} />
            <Line a="Bahşiş" b={fmtTL(r.tips)} />
            <Line a="Kasa başlangıcı" b={fmtTL(r.start)} />
            <Line a="Olması gereken kasa" b={fmtTL(r.expected)} />
            <Line a="Sayılan kasa" b={fmtTL(r.actual)} />
            <Line a={r.cashDiff < 0 ? 'Kasa açığı' : r.cashDiff > 0 ? 'Kasa fazlası' : 'Kasa farkı'} b={fmtTL(r.cashDiff)} bad={r.cashDiff < 0} />
            <div className="pt-2 font-bold">Cezalar</div>
            {r.fines.length === 0 && <div className="text-xs text-slate-400">Ceza yok. Tebrikler!</div>}
            {r.fines.map((f, i) => <Line key={i} a={f.text} b={`-${fmtTL(f.amount)}`} bad />)}
            <div className="pt-2 font-bold">Olaylar</div>
            <Line a="Sert frenleme / ani fren" b={`${r.hardBrakes} / ${r.emergency}`} />
            <Line a="Sert viraj" b={`${r.corners}`} />
            <Line a="Çarpma" b={`${r.collisions}`} />
            <Line a="Güvenli ve uygun duruş" b={`${r.goodStops}`} />
            <Line a="Kaçırılan durak" b={`${r.missedStops}`} />
            <Line a="Güzergâh dışına çıkma" b={`${r.offRoute}`} />
          </div>
          <div className="space-y-2 text-sm">
            <div className="font-bold">Değerlendirme</div>
            {r.scores.map((s) => (
              <div key={s.label}>
                <div className="flex justify-between text-xs"><span>{s.label}</span><b>%{s.value}</b></div>
                <Bar v={s.value} />
              </div>
            ))}
            <div className="mt-3 rounded-lg bg-white/5 p-3 text-xs text-slate-200">{r.notes.map((n, i) => <div key={i}>• {n}</div>)}</div>
          </div>
        </div>
        <div className="mt-5 flex gap-2">
          <Btn onClick={() => ui.set({ screen: 'garage', prevScreen: 'report' })}>🔧 Garaj ve servis</Btn>
          <Btn tone="primary" className="flex-1" onClick={() => bridge.game.nextDay()}>Günü kapat ve ana menüye dön</Btn>
        </div>
      </Panel>
    </Shell>
  );
}
const Line = ({ a, b, bad }: { a: string; b: string; bad?: boolean }) => (
  <div className="flex justify-between border-b border-white/5 py-0.5 text-xs"><span className="text-slate-300">{a}</span><b className={bad ? 'text-rose-300' : ''}>{b}</b></div>
);
