const LONG_MS = 25;
const WINDOW = 120;

const q = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

function summary(rec) {
  const d = rec.map((r) => r.dt), drew = rec.filter((r) => r.drew).length;
  const med = q(d, 0.5);
  return { frames: rec.length, fps: med ? +(1000 / med).toFixed(1) : 0, p95_ms: +q(d, 0.95).toFixed(1),
    long: d.filter((x) => x > LONG_MS).length, drew_pct: rec.length ? Math.round(100 * drew / rec.length) : 0,
    min_ms: +Math.min(...d, Infinity).toFixed(2) };
}

export default function mount({ state }) {
  const box = document.createElement('div');
  box.className = 'perf-panel';
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:fixed;z-index:30;right:max(12px, env(safe-area-inset-right, 0px));top:calc(env(safe-area-inset-top, 0px) + 60px);'
    + 'display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:10px;background:rgba(12,10,8,.82);max-width:min(320px, 70vw);'
    + 'border:1px solid rgba(239,230,218,.18);font:12px/1.35 ui-monospace,Menlo,monospace;color:#efe6da;font-variant-numeric:tabular-nums';
  const out = Object.assign(document.createElement('output'), {});
  out.style.cssText = 'white-space:pre';
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:6px';
  const btn = (label, run) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
    b.style.cssText = 'font:inherit;color:inherit;background:rgba(239,230,218,.08);border:1px solid rgba(239,230,218,.25);border-radius:6px;padding:6px 9px';
    b.addEventListener('click', run);
    row.appendChild(b);
    return b;
  };
  const line = document.createElement('textarea');
  line.readOnly = true; line.rows = 4; line.hidden = true;
  line.style.cssText = 'font:inherit;color:inherit;background:rgba(0,0,0,.35);border:1px solid rgba(239,230,218,.25);border-radius:6px;width:100%';
  box.append(out, row, line);
  document.body.appendChild(box);

  const live = [];
  let rec = null, prev = 0, lastFrame = -1;
  const tick = (t) => {
    const s = state.stats?.();
    if (prev && s) {
      const r = { dt: t - prev, drew: s.frame !== lastFrame };
      live.push(r); if (live.length > WINDOW) live.shift();
      if (rec) rec.push(r);
    }
    if (s) lastFrame = s.frame;
    prev = t;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  document.addEventListener('visibilitychange', () => { prev = 0; });

  let result = null;
  const show = () => {
    const s = state.stats?.() ?? {}, m = summary(live);
    out.textContent = `fps ${String(m.fps).padStart(5)}  p95 ${String(m.p95_ms).padStart(5)} ms\n`
      + `long ${String(m.long).padStart(4)}  drew ${String(m.drew_pct).padStart(3)} %\n`
      + `calls ${String(s.calls ?? '-').padStart(3)}  tris ${((s.triangles ?? 0) / 1000).toFixed(1)}k  dpr ${s.dpr ?? '-'}\n`
      + (rec ? `recording… ${(rec.length / 60).toFixed(0)} s` : result ? 'recorded: tap Copy' : 'tap Record, then orbit for 10 s');
  };
  setInterval(show, 500);
  show();

  const record = btn('Record 10 s', async () => {
    record.disabled = true; line.hidden = true; result = null; rec = [];
    await new Promise((r) => setTimeout(r, 10000));
    const orbit = summary(rec); rec = null;
    const bench = state.bench ? await state.bench(3000) : null;
    const s = state.stats?.() ?? {};
    result = { date: new Date().toISOString().slice(0, 10), ua: navigator.userAgent, dpr: s.dpr, device_dpr: devicePixelRatio,
      viewport: [innerWidth, innerHeight], view: state.camera?.().view, ...orbit, calls: s.calls, tris: s.triangles, programs: s.programs,
      bench_fps: bench ? +bench.fps.toFixed(1) : null };
    line.value = JSON.stringify(result);
    line.hidden = false;
    record.disabled = false;
  });
  btn('Copy', async () => {
    if (!result) return;
    try { await navigator.clipboard.writeText(line.value); out.textContent += '\ncopied'; }
    catch { line.focus(); line.select(); }
  });
}
