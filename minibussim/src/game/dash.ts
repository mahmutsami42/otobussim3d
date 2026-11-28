// Gösterge paneli ve radyo ekranı çizimleri
export interface ClusterData {
  speed: number; fuel: number; temp: number; gear: string; odo: number; door: boolean; hb: boolean; engine: boolean; lights: boolean;
  indL: boolean; indR: boolean; limit: number; fuelLow: boolean; hot: boolean; clock: string; flat: boolean; rpm: number;
}
function dial(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, frac: number, max: number, step: number, label: string, scaleDiv = 1) {
  const a0 = (135 * Math.PI) / 180, sweep = (270 * Math.PI) / 180;
  const g = c.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
  g.addColorStop(0, '#12161c');
  g.addColorStop(1, '#0a0c10');
  c.fillStyle = g;
  c.beginPath();
  c.arc(cx, cy, r, 0, 7);
  c.fill();
  c.strokeStyle = '#3a424c';
  c.lineWidth = 4;
  c.stroke();
  c.fillStyle = '#e8edf2';
  c.strokeStyle = '#cfd6dd';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold 17px "Segoe UI", Arial';
  for (let v = 0; v <= max; v += step / 2) {
    const a = a0 + (v / max) * sweep;
    const major = v % step === 0;
    c.lineWidth = major ? 3 : 1.5;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
    c.lineTo(cx + Math.cos(a) * (r - (major ? 18 : 12)), cy + Math.sin(a) * (r - (major ? 18 : 12)));
    c.stroke();
    if (major) c.fillText(String(Math.round(v / scaleDiv)), cx + Math.cos(a) * (r - 32), cy + Math.sin(a) * (r - 32));
  }
  c.font = '14px "Segoe UI", Arial';
  c.fillStyle = '#8fb0c8';
  c.fillText(label, cx, cy + r * 0.52);
  const a = a0 + Math.min(1, Math.max(0, frac)) * sweep;
  c.strokeStyle = '#ff5a2a';
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(cx - Math.cos(a) * 12, cy - Math.sin(a) * 12);
  c.lineTo(cx + Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14));
  c.stroke();
  c.fillStyle = '#222';
  c.beginPath();
  c.arc(cx, cy, 9, 0, 7);
  c.fill();
}
function chip(c: CanvasRenderingContext2D, x: number, y: number, text: string, on: boolean, col: string) {
  c.font = 'bold 14px "Segoe UI", Arial';
  const w = c.measureText(text).width + 14;
  c.fillStyle = on ? col : '#161a1f';
  c.fillRect(x - w / 2, y - 12, w, 24);
  c.fillStyle = on ? '#000' : '#3b434b';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x, y + 1);
}
export function drawCluster(c: CanvasRenderingContext2D, W: number, H: number, d: ClusterData) {
  c.fillStyle = '#07090c';
  c.fillRect(0, 0, W, H);
  dial(c, 120, 138, 108, d.speed / 120, 120, 20, 'km/s');
  dial(c, W - 120, 138, 108, d.rpm / 5000, 5, 1, '×1000 dev/dk', 1000);
  // limit
  c.fillStyle = '#d3222a';
  c.beginPath(); c.arc(120, 80, 20, 0, 7); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(120, 80, 15, 0, 7); c.fill();
  c.fillStyle = '#111'; c.font = 'bold 17px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(d.limit), 120, 81);
  // orta
  c.fillStyle = '#7ad7ff';
  c.font = 'bold 74px "Segoe UI", Arial';
  c.fillText(d.gear, W / 2, 92);
  c.fillStyle = '#e8edf2';
  c.font = 'bold 40px "Segoe UI", Arial';
  c.fillText(`${Math.round(d.speed)}`, W / 2, 152);
  c.font = '16px "Segoe UI", Arial';
  c.fillStyle = '#8fb0c8';
  c.fillText('km/s', W / 2, 176);
  c.fillStyle = '#e8edf2';
  c.font = 'bold 20px "Segoe UI", Arial';
  c.fillText(d.clock, W / 2, 202);
  c.font = '15px "Segoe UI", Arial';
  c.fillStyle = '#9fb4c4';
  c.fillText(`${Math.round(d.odo / 1000).toLocaleString('tr-TR')} km`, W / 2, 224);
  // uyarılar
  chip(c, W / 2 - 80, 22, 'MOTOR', !d.engine, '#ffb020');
  chip(c, W / 2 - 10, 22, 'KAPI', d.door, '#ff5a40');
  chip(c, W / 2 + 62, 22, 'EL FRENİ', d.hb, '#ff4040');
  chip(c, W / 2 + 140, 22, 'FAR', d.lights, '#5ad1ff');
  if (d.fuelLow) chip(c, W / 2, 245, 'YAKIT AZ', true, '#ffb020');
  else if (d.hot) chip(c, W / 2, 245, 'MOTOR ISINDI', true, '#ff4040');
  else if (d.flat) chip(c, W / 2, 245, 'LASTİK', true, '#ff4040');
  // sinyaller
  c.fillStyle = d.indL ? '#3dff6b' : '#17301c';
  c.beginPath(); c.moveTo(188, 50); c.lineTo(212, 36); c.lineTo(212, 64); c.fill();
  c.fillStyle = d.indR ? '#3dff6b' : '#17301c';
  c.beginPath(); c.moveTo(W - 188, 50); c.lineTo(W - 212, 36); c.lineTo(W - 212, 64); c.fill();
  // yakıt / ısı
  c.textAlign = 'left';
  c.font = 'bold 13px "Segoe UI", Arial';
  c.fillStyle = '#8fb0c8';
  c.fillText('YAKIT', 188, 240);
  c.fillText('ISI', 326, 240);
  c.fillStyle = '#1a1f25';
  c.fillRect(236, 233, 70, 10);
  c.fillRect(350, 233, 70, 10);
  c.fillStyle = d.fuel < 0.15 ? '#ff5a2a' : '#4cd964';
  c.fillRect(236, 233, 70 * Math.max(0, Math.min(1, d.fuel)), 10);
  const tf = Math.max(0, Math.min(1, (d.temp - 40) / 80));
  c.fillStyle = d.temp > 108 ? '#ff4040' : '#5ad1ff';
  c.fillRect(350, 233, 70 * tf, 10);
}
export function drawRadio(c: CanvasRenderingContext2D, on: boolean, vol: number) {
  c.fillStyle = '#071410';
  c.fillRect(0, 0, 256, 64);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (!on) {
    c.fillStyle = '#3f6b57';
    c.font = 'bold 20px "Segoe UI", Arial';
    c.fillText('RADYO KAPALI', 128, 32);
    return;
  }
  c.fillStyle = '#5dffa8';
  c.font = 'bold 22px "Segoe UI", Arial';
  c.fillText('YENİKENT FM 98,7', 128, 22);
  c.font = '14px "Segoe UI", Arial';
  c.fillStyle = '#8fe0b8';
  c.fillText('SES', 40, 48);
  for (let i = 0; i < 10; i++) {
    c.fillStyle = i < Math.round(vol * 10) ? '#5dffa8' : '#17402e';
    c.fillRect(70 + i * 16, 42, 11, 12);
  }
}
