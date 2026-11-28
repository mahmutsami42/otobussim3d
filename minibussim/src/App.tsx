import { useEffect, useRef } from 'react';
import { Game } from './game/engine';
import { ui, useUI } from './game/store';
import { Hud } from './ui/Hud';
import { Garage, Help, MainMenu, PauseMenu, ReportScreen, Setup } from './ui/Screens';
import { SettingsScreen } from './ui/SettingsScreen';

export default function App() {
  const ref = useRef<HTMLDivElement>(null);
  const screen = useUI((s) => s.screen);
  const prev = useUI((s) => s.prevScreen);
  const loaded = useUI((s) => s.loaded);
  const fade = useUI((s) => s.fade);
  useEffect(() => {
    const g = new Game(ref.current!);
    return () => g.dispose();
  }, []);
  const inGame = screen === 'playing' || screen === 'paused' || (['garage', 'settings', 'help'].includes(screen) && prev === 'playing') || (screen === 'settings' && prev === 'paused') || (screen === 'help' && prev === 'paused');
  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-black font-sans">
      <div ref={ref} className="absolute inset-0" />
      {!loaded && <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950 text-xl text-white">Yenikent yükleniyor…</div>}
      {inGame && <Hud />}
      {screen === 'menu' && <MainMenu />}
      {screen === 'setup' && <Setup />}
      {screen === 'paused' && <PauseMenu />}
      {screen === 'settings' && <SettingsScreen />}
      {screen === 'help' && <Help />}
      {screen === 'garage' && <Garage />}
      {screen === 'report' && <ReportScreen />}
      <div className="pointer-events-none absolute inset-0 z-50 bg-black transition-opacity duration-1000" style={{ opacity: fade }} />
      {screen === 'menu' && (
        <button className="absolute bottom-3 right-4 z-40 hidden" onClick={() => ui.set({ screen: 'menu' })} />
      )}
    </div>
  );
}
