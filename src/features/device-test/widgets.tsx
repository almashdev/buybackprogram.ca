'use client';
import { useEffect, useRef, useState } from 'react';
import { frameAlive, lensName, loudness, turn, type Caps } from '@/portable/checklist/sensors';

// The tests the seller's own phone runs. Each one reports through `done`. Where the browser has the API the test
// measures (touch, sound level, a live camera picture, tilt, a location fix, the charger); where it has none (most of
// them on iOS Safari) it asks a plain question instead, so no phone is stuck and no missing API counts as a pass.
export interface TestItem { key: string; section: string; label: string; help: string | null; widget: string; choices: Array<{ id: string; label: string; outcome: string }> }
export type Report = { outcome?: 'pass' | 'fail' | 'skipped' | 'unsupported'; choice?: string; value?: Record<string, string | number | boolean>; skip_reason?: string; saved?: string };
export interface WProps { item: TestItem; caps: Caps; token: string; done: (r: Report) => void }

const btn = 'bg-amber text-navy font-semibold px-5 py-3 rounded-lg disabled:opacity-60';
const ghost = 'border border-navy text-navy font-semibold px-5 py-3 rounded-lg disabled:opacity-60';
const note = 'text-sm text-grey-text';
// the full-screen tests sit above the site header, the chat button and anything else on the page
const OVER = 2147483000;
type W = Window & { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext; NDEFReader?: new () => { scan: () => Promise<void> }; AmbientLightSensor?: new () => { start: () => void; stop: () => void; illuminance: number; onreading: (() => void) | null } };
const win = () => window as W;
const stop = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());

/** A yes or no question: the fallback of every test, and the last step of the ones a person must judge. */
export function Ask({ q, yes = 'Yes', no = 'No', onYes, onNo }: { q: string; yes?: string; no?: string; onYes: () => void; onNo: () => void }) {
  return <div className="space-y-3"><p className="text-navy font-medium">{q}</p><div className="flex flex-wrap gap-3"><button type="button" className={btn} data-testid="yes" onClick={onYes}>{yes}</button><button type="button" className={ghost} data-testid="no" onClick={onNo}>{no}</button></div></div>;
}
const Manual = ({ q, done, how }: { q: string; how?: string; done: WProps['done'] }) => <div className="space-y-3" data-testid="manual">{how ? <p className={note}>{how}</p> : null}<Ask q={q} onYes={() => done({ outcome: 'pass', value: { manual: true } })} onNo={() => done({ outcome: 'fail', value: { manual: true } })} /></div>;

function TouchGrid({ done }: WProps) {
  const COLS = 6, ROWS = 10, N = COLS * ROWS;
  const [hit, setHit] = useState<boolean[]>(() => new Array<boolean>(N).fill(false));
  const [open, setOpen] = useState(false);
  const [stuck, setStuck] = useState(false);
  const count = hit.filter(Boolean).length;
  useEffect(() => { if (!open) return; const t = setTimeout(() => setStuck(true), 12_000); return () => clearTimeout(t); }, [open]);
  useEffect(() => { if (open && count === N) done({ outcome: 'pass', value: { cells: N } }); }, [open, count, N, done]);
  const mark = (e: React.PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null; const i = Number(el?.dataset.cell ?? -1);
    if (i >= 0) setHit((h) => (h[i] ? h : h.map((v, j) => v || j === i)));
  };
  if (!open) return <button type="button" className={btn} data-testid="start" onClick={() => setOpen(true)}>Start the touch test</button>;
  return (
    <div className="fixed inset-0 bg-white" style={{ zIndex: OVER, touchAction: 'none', display: 'grid', gridTemplateColumns: `repeat(${COLS}, 1fr)`, gridTemplateRows: `repeat(${ROWS}, 1fr)` }} onPointerDown={mark} onPointerMove={mark} data-testid="touch-grid">
      {hit.map((v, i) => <div key={i} data-cell={i} style={{ background: v ? '#f5a524' : '#e8ecf1', outline: '1px solid #fff' }} />)}
      {stuck ? <button type="button" className={`${ghost} bg-white`} style={{ position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)' }} data-testid="stuck" onClick={() => done({ outcome: 'fail', value: { cells: count, missed: N - count } })}>{N - count} squares will not fill</button> : null}
    </div>
  );
}

function MultiTouch({ caps, done }: WProps) {
  const [max, setMax] = useState(0);
  useEffect(() => { if (max >= 5) done({ outcome: 'pass', value: { fingers: max } }); }, [max, done]);
  if (caps.touch === 'ask') return <div className="space-y-3"><p className={note}>This screen has no touch. Open this page on the phone you are selling.</p><button type="button" className={ghost} data-testid="unsupported" onClick={() => done({ outcome: 'unsupported' })}>Go on</button></div>;
  const on = (e: React.TouchEvent) => setMax((m) => Math.max(m, e.touches.length));
  return (
    <div className="space-y-3">
      <div className="rounded-xl border-2 border-dashed border-navy h-56 flex items-center justify-center text-navy text-5xl font-bold select-none" style={{ touchAction: 'none' }} onTouchStart={on} onTouchMove={on} data-testid="multi-touch">{max}</div>
      <button type="button" className={ghost} data-testid="no" onClick={() => done({ outcome: 'fail', value: { fingers: max } })}>It will not count past {max}</button>
    </div>
  );
}

function Screens({ colours, ask, item, done }: WProps & { colours: string[]; ask: string }) {
  const [i, setI] = useState(-1);
  if (i >= 0 && i < colours.length) return <button type="button" aria-label="Next colour" data-testid="colour" className="fixed inset-0 w-full h-full" style={{ zIndex: OVER, background: colours[i] }} onClick={() => setI(i + 1)} />;
  if (i < 0) return <div className="space-y-3"><p className={note}>Turn the brightness up. Tap the screen to move to the next colour.</p><button type="button" className={btn} data-testid="start" onClick={() => { void document.documentElement.requestFullscreen?.().catch(() => undefined); setI(0); }}>Show the colours</button></div>;
  if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
  if (item.choices.length) return <Choice item={item} done={done} />;
  return <Ask q={ask} yes="No, the screen is clean" no="Yes, I saw some" onYes={() => done({ outcome: 'pass' })} onNo={() => done({ outcome: 'fail' })} />;
}

function Choice({ item, done }: Pick<WProps, 'item' | 'done'>) {
  return <div className="flex flex-col gap-3">{item.choices.map((c) => <button key={c.id} type="button" className={ghost} data-testid={`choice-${c.id}`} onClick={() => done({ choice: c.id })}>{c.label}</button>)}</div>;
}

function Brightness({ done }: WProps) {
  const [lux, setLux] = useState<number | null>(null);
  useEffect(() => {
    const S = win().AmbientLightSensor; if (!S) return;
    try { const s = new S(); s.onreading = () => setLux(Math.round(s.illuminance)); s.start(); return () => s.stop(); } catch { return; }
  }, []);
  return <div className="space-y-3">{lux !== null ? <p className={note} data-testid="lux">The light sensor reads {lux} lux. Cover the top of the phone and watch it fall.</p> : null}
    <Ask q="Does the screen go from dim to full brightness, and dim by itself when you cover the top of the phone?" onYes={() => done({ outcome: 'pass', value: lux === null ? {} : { lux } })} onNo={() => done({ outcome: 'fail' })} /></div>;
}

function Speaker({ caps, done }: WProps) {
  const [played, setPlayed] = useState(false);
  if (caps.tone === 'ask') return <Manual q="Is the sound loud and clear from the bottom speaker?" how="Play any song or video with the volume up." done={done} />;
  const play = () => {
    const AC = win().AudioContext ?? win().webkitAudioContext; if (!AC) return;
    const ctx = new AC(), osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.setValueAtTime(300, ctx.currentTime); osc.frequency.linearRampToValueAtTime(3000, ctx.currentTime + 1.8);
    gain.gain.value = 0.6; osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 2);
    osc.onended = () => { void ctx.close(); }; setPlayed(true);
  };
  return <div className="space-y-4"><button type="button" className={btn} data-testid="start" onClick={play}>{played ? 'Play the tone again' : 'Play the tone'}</button>
    {played ? <Ask q="Was the rising tone loud and clear, with no crackle?" onYes={() => done({ outcome: 'pass' })} onNo={() => done({ outcome: 'fail' })} /> : null}</div>;
}

/** Records the microphone (and the back camera for the video test), measures how loud it heard, and plays it back. */
function Record({ caps, done, video }: WProps & { video?: boolean }) {
  const [state, setState] = useState<'idle' | 'rec' | 'play' | 'manual'>(caps.mic === 'ask' || (video && caps.record === 'ask') ? 'manual' : 'idle');
  const [url, setUrl] = useState(''); const [peak, setPeak] = useState(0);
  const stream = useRef<MediaStream | null>(null);
  useEffect(() => () => stop(stream.current), []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const run = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia(video ? { audio: true, video: { facingMode: 'environment' } } : { audio: true });
      stream.current = s; setState('rec');
      const AC = win().AudioContext ?? win().webkitAudioContext; let top = 0; let timer: ReturnType<typeof setInterval> | null = null; let ctx: AudioContext | null = null;
      if (AC) { const c = new AC(); ctx = c; const an = c.createAnalyser(); an.fftSize = 1024; c.createMediaStreamSource(s).connect(an); const buf = new Uint8Array(an.fftSize); timer = setInterval(() => { an.getByteTimeDomainData(buf); top = Math.max(top, loudness(buf)); }, 100); }
      const chunks: Blob[] = []; const rec = typeof MediaRecorder === 'undefined' ? null : new MediaRecorder(s);
      if (rec) { rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); }; rec.start(); }
      await new Promise((r) => setTimeout(r, 3000));
      if (rec && rec.state !== 'inactive') { await new Promise<void>((r) => { rec.onstop = () => r(); rec.stop(); }); }
      if (timer) clearInterval(timer); void ctx?.close(); stop(s); stream.current = null;
      setPeak(Math.round(top * 1000) / 1000); if (chunks.length) setUrl(URL.createObjectURL(new Blob(chunks, { type: rec?.mimeType || (video ? 'video/webm' : 'audio/webm') }))); setState('play');
    } catch { stop(stream.current); setState('manual'); }
  };
  if (state === 'manual') return <Manual q={video ? 'Does a video you record play back with a clear picture and clear sound?' : 'Does a voice memo you record play back clearly?'} how={video ? 'Record a few seconds in the Camera app while you talk, then play it.' : 'Record a few words in a voice memo app, then play it.'} done={done} />;
  if (state === 'idle') return <div className="space-y-3"><p className={note}>Tap, allow the {video ? 'camera and microphone' : 'microphone'}, then say a few words for three seconds.</p><button type="button" className={btn} data-testid="start" onClick={run}>Record three seconds</button></div>;
  if (state === 'rec') return <p className="text-navy font-medium" role="status" data-testid="recording">Recording. Say a few words.</p>;
  return (
    <div className="space-y-4">
      {url ? (video ? <video src={url} controls playsInline className="w-full rounded-lg bg-black" data-testid="playback" /> : <audio src={url} controls className="w-full" data-testid="playback" />) : null}
      <p className={note} data-testid="peak">{peak < 0.01 ? 'The microphone heard almost nothing.' : 'The microphone heard you.'}</p>
      <Ask q={video ? 'Does the video play back with a clear picture and your voice?' : 'Do you hear your voice clearly when you play it?'} onYes={() => done({ outcome: peak < 0.01 ? 'fail' : 'pass', value: { peak } })} onNo={() => done({ outcome: 'fail', value: { peak } })} />
      <button type="button" className="underline text-sm text-navy" onClick={() => { setUrl(''); setState('idle'); }}>Record again</button>
    </div>
  );
}

/** Opens each camera lens in turn, checks the picture is live, and asks whether it is sharp near and far. */
function Camera({ caps, done, front }: WProps & { front?: boolean }) {
  const [lenses, setLenses] = useState<Array<{ id: string; name: string }> | null>(null);
  const [i, setI] = useState(0); const [alive, setAlive] = useState<boolean | null>(null); const [manual, setManual] = useState(caps.camera === 'ask');
  const bad = useRef<string[]>([]); const names = useRef<string[]>([]);
  const video = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null);
  useEffect(() => () => stop(stream.current), []);
  const openLens = async (list: Array<{ id: string; name: string }>, n: number) => {
    stop(stream.current); setAlive(null);
    const l = list[n]!;
    const s = await navigator.mediaDevices.getUserMedia({ video: l.id ? { deviceId: { exact: l.id } } : { facingMode: front ? 'user' : 'environment' } });
    stream.current = s; if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => undefined); }
    setTimeout(() => {
      const v = video.current; if (!v || !v.videoWidth) { setAlive(false); return; }
      const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'); if (!g) { setAlive(true); return; }
      g.drawImage(v, 0, 0, 64, 64); setAlive(frameAlive(g.getImageData(0, 0, 64, 64).data));
    }, 1200);
  };
  const start = async () => {
    try {
      const first = await navigator.mediaDevices.getUserMedia({ video: { facingMode: front ? 'user' : 'environment' } }); stop(first);
      const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
      const back = all.filter((d) => /back|rear|environment/i.test(d.label)), mine = front ? all.filter((d) => /front|user|selfie|facetime/i.test(d.label)).slice(0, 1) : back;
      const list = mine.length ? mine.map((d, n) => ({ id: d.deviceId, name: front ? 'Front camera' : lensName(d.label, n) })) : [{ id: '', name: front ? 'Front camera' : 'Back camera' }];
      setLenses(list); setI(0); await openLens(list, 0);
    } catch { stop(stream.current); setManual(true); }
  };
  const answer = async (good: boolean) => {
    if (!lenses) return;
    names.current.push(lenses[i]!.name); if (!good) bad.current.push(lenses[i]!.name);
    if (i + 1 < lenses.length) { setI(i + 1); try { await openLens(lenses, i + 1); } catch { bad.current.push(lenses[i + 1]!.name); names.current.push(lenses[i + 1]!.name); finish(); } return; }
    finish();
  };
  const finish = () => { stop(stream.current); done({ outcome: bad.current.length ? 'fail' : 'pass', value: { lenses: names.current.length, names: names.current.join(', '), bad: bad.current.join(', ') } }); };
  if (manual) return <Manual q={front ? 'Is the front camera picture sharp?' : 'Is the picture sharp on every back lens, near and far?'} how={front ? 'Open the Camera app and switch to the front camera.' : 'Open the Camera app. Try each zoom button (0.5x, 1x, 2x and up), near and far.'} done={done} />;
  if (!lenses) return <div className="space-y-3"><p className={note}>Tap, then allow the camera.</p><button type="button" className={btn} data-testid="start" onClick={start}>Open the {front ? 'front camera' : 'back cameras'}</button></div>;
  return (
    <div className="space-y-3">
      <p className="text-navy font-medium" data-testid="lens">{lenses[i]!.name} ({i + 1} of {lenses.length})</p>
      <video ref={video} playsInline muted className="w-full rounded-lg bg-black aspect-[4/3] object-cover" />
      {alive === false ? <p className="text-sm text-destructive" data-testid="dead">This lens shows no picture.</p> : null}
      <div className="flex flex-wrap gap-3"><button type="button" className={btn} data-testid="yes" disabled={alive === null} title={alive === null ? 'Wait for the camera picture first.' : undefined} onClick={() => void answer(alive !== false)}>Sharp, near and far</button>
        <button type="button" className={ghost} data-testid="no" onClick={() => void answer(false)}>Blurry, dark or spotted</button></div>
    </div>
  );
}

function Flash({ caps, done }: WProps) {
  const [state, setState] = useState<'idle' | 'on' | 'manual'>(caps.camera === 'ask' ? 'manual' : 'idle');
  const stream = useRef<MediaStream | null>(null);
  useEffect(() => () => stop(stream.current), []);
  const run = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); stream.current = s;
      const t = s.getVideoTracks()[0]; const can = (t?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch;
      if (!t || !can) { stop(s); setState('manual'); return; }
      await t.applyConstraints({ advanced: [{ torch: true } as MediaTrackConstraintSet] }); setState('on');
      setTimeout(() => stop(s), 2500);
    } catch { stop(stream.current); setState('manual'); }
  };
  if (state === 'manual') return <Manual q="Does the flashlight light?" how="Turn the flashlight on from the quick settings or Control Centre." done={done} />;
  if (state === 'idle') return <button type="button" className={btn} data-testid="start" onClick={run}>Turn the flash on</button>;
  return <Ask q="Did the flash light?" onYes={() => done({ outcome: 'pass', value: { torch: true } })} onNo={() => done({ outcome: 'fail', value: { torch: true } })} />;
}

function Motion({ caps, done }: WProps) {
  const [state, setState] = useState<'idle' | 'run' | 'manual'>(caps.motion === 'ask' ? 'manual' : 'idle');
  const [pos, setPos] = useState({ x: 0, y: 0 }); const [got, setGot] = useState<Record<string, boolean>>({});
  const gyro = useRef(false); const seen = useRef(false);
  useEffect(() => {
    if (state !== 'run') return;
    const on = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity; if (!a || a.x === null || a.y === null) return;
      seen.current = true; if (e.rotationRate && e.rotationRate.alpha !== null) gyro.current = true;
      const x = Math.max(-9, Math.min(9, a.x)), y = Math.max(-9, Math.min(9, a.y)); setPos({ x, y });
      setGot((g) => ({ ...g, ...(x > 4 ? { left: true } : {}), ...(x < -4 ? { right: true } : {}), ...(y > 4 ? { down: true } : {}), ...(y < -4 ? { up: true } : {}) }));
    };
    window.addEventListener('devicemotion', on);
    const t = setTimeout(() => { if (!seen.current) setState('manual'); }, 4000);
    return () => { window.removeEventListener('devicemotion', on); clearTimeout(t); };
  }, [state]);
  const n = Object.keys(got).length;
  useEffect(() => { if (n >= 4) done({ outcome: 'pass', value: { gyro: gyro.current } }); }, [n, done]);
  const begin = async () => {
    const D = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
    if (caps.motionNeedsTap && D?.requestPermission) { try { if ((await D.requestPermission()) !== 'granted') { setState('manual'); return; } } catch { setState('manual'); return; } }
    setState('run');
  };
  if (state === 'manual') return <Manual q="Does the screen turn when you turn the phone on its side?" how="Switch off the rotation lock, open any photo and turn the phone." done={done} />;
  if (state === 'idle') return <button type="button" className={btn} data-testid="start" onClick={begin}>Start the tilt test</button>;
  return (
    <div className="space-y-3">
      <p className={note}>Tilt the phone left, right, forward and back. {n} of 4 done.</p>
      <div className="relative mx-auto h-48 w-48 rounded-full border-2 border-navy" data-testid="tilt"><span className="absolute h-6 w-6 rounded-full bg-amber" style={{ left: `calc(50% - 12px - ${pos.x * 8}px)`, top: `calc(50% - 12px + ${pos.y * 8}px)` }} /></div>
      <button type="button" className={ghost} data-testid="no" onClick={() => done({ outcome: 'fail' })}>The dot does not follow the phone</button>
    </div>
  );
}

function Compass({ caps, done }: WProps) {
  const [state, setState] = useState<'idle' | 'run' | 'manual'>(caps.compass === 'ask' ? 'manual' : 'idle');
  const [turned, setTurned] = useState(0); const first = useRef<number | null>(null); const seen = useRef(false);
  useEffect(() => {
    if (state !== 'run') return;
    const on = (ev: Event) => {
      const e = ev as DeviceOrientationEvent & { webkitCompassHeading?: number };
      const h = typeof e.webkitCompassHeading === 'number' ? e.webkitCompassHeading : e.absolute && e.alpha !== null ? 360 - e.alpha : null;
      if (h === null) return; seen.current = true;
      if (first.current === null) first.current = h; setTurned((t) => Math.max(t, turn(first.current!, h)));
    };
    window.addEventListener('deviceorientationabsolute', on); window.addEventListener('deviceorientation', on);
    const t = setTimeout(() => { if (!seen.current) setState('manual'); }, 4000);
    return () => { window.removeEventListener('deviceorientationabsolute', on); window.removeEventListener('deviceorientation', on); clearTimeout(t); };
  }, [state]);
  useEffect(() => { if (turned >= 90) done({ outcome: 'pass', value: { turned: Math.round(turned) } }); }, [turned, done]);
  const begin = async () => {
    const D = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    if (D?.requestPermission) { try { if ((await D.requestPermission()) !== 'granted') { setState('manual'); return; } } catch { setState('manual'); return; } }
    setState('run');
  };
  if (state === 'manual') return <Manual q="Does the compass needle turn when you turn the phone?" how="Open the Compass app, or Maps, lay the phone flat and turn it." done={done} />;
  if (state === 'idle') return <button type="button" className={btn} data-testid="start" onClick={begin}>Start the compass test</button>;
  return <div className="space-y-3"><p className="text-navy font-medium" data-testid="turned">Turned {Math.round(turned)} of 90 degrees</p><button type="button" className={ghost} data-testid="no" onClick={() => done({ outcome: 'fail' })}>The number does not move</button></div>;
}

function Gps({ caps, done }: WProps) {
  const [state, setState] = useState<'idle' | 'wait' | 'failed' | 'manual'>(caps.gps === 'ask' ? 'manual' : 'idle');
  const run = () => {
    setState('wait');
    // only how exact the fix is leaves the phone; the place itself is never read into an answer
    navigator.geolocation.getCurrentPosition((p) => done({ outcome: 'pass', value: { accuracy: Math.round(p.coords.accuracy) } }), (e) => setState(e.code === 1 ? 'manual' : 'failed'), { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 });
  };
  if (state === 'manual') return <Manual q="Does a maps app show the blue dot where you are?" how="Location was not allowed for this page. Open any maps app instead." done={done} />;
  if (state === 'wait') return <p className="text-navy font-medium" role="status">Finding the phone. This can take twenty seconds near a window.</p>;
  if (state === 'failed') return <div className="space-y-3"><p className="text-sm text-destructive">No location fix in twenty seconds.</p><div className="flex flex-wrap gap-3"><button type="button" className={btn} onClick={run}>Try again</button><button type="button" className={ghost} data-testid="no" onClick={() => done({ outcome: 'fail' })}>Location does not work</button></div></div>;
  return <button type="button" className={btn} data-testid="start" onClick={run}>Find this phone</button>;
}

function Vibration({ caps, done }: WProps) {
  const [buzzed, setBuzzed] = useState(false);
  if (caps.vibration === 'ask') return <Manual q="Did you feel the phone vibrate?" how="Flip the silent switch, or switch the ringer to vibrate in Settings, Sounds." done={done} />;
  return <div className="space-y-4"><button type="button" className={btn} data-testid="start" onClick={() => { navigator.vibrate([400, 150, 400]); setBuzzed(true); }}>{buzzed ? 'Vibrate again' : 'Vibrate now'}</button>
    {buzzed ? <Ask q="Did you feel it vibrate?" onYes={() => done({ outcome: 'pass' })} onNo={() => done({ outcome: 'fail' })} /> : null}</div>;
}

/** Wi-Fi and mobile data: the page reaches the site and times it, the person says which connection carried it. */
function Network({ done, mobile }: WProps & { mobile?: boolean }) {
  const [ms, setMs] = useState<number | null>(null); const [err, setErr] = useState(false);
  const check = async () => {
    setErr(false); const t = performance.now();
    try { const r = await fetch('/api/health', { cache: 'no-store' }); if (!r.ok) throw new Error('down'); setMs(Math.round(performance.now() - t)); } catch { setErr(true); setMs(null); }
  };
  const type = (navigator as Navigator & { connection?: { type?: string; effectiveType?: string } }).connection;
  const value = { ms: ms ?? 0, ...(type?.type ? { type: type.type } : {}), ...(type?.effectiveType ? { speed: type.effectiveType } : {}) };
  return (
    <div className="space-y-4">
      <p className={note}>{mobile ? 'Check the SIM tray is in the phone. With a SIM in, switch Wi-Fi off, then tap.' : 'Switch Wi-Fi on and join a network, then tap.'}</p>
      <button type="button" className={btn} data-testid="start" onClick={check}>Check the connection</button>
      {err ? <p className="text-sm text-destructive" data-testid="offline">The phone did not reach us. Check the connection and tap again.</p> : null}
      {ms !== null ? <><p className={note} data-testid="online">Connected. The answer came back in {ms} ms.</p>
        <Ask q={mobile ? 'Was that over mobile data, with Wi-Fi off?' : 'Was that over Wi-Fi (the Wi-Fi symbol shows)?'} onYes={() => done({ outcome: 'pass', value })} onNo={() => done({ outcome: 'fail', value })} no={mobile ? 'No, mobile data will not connect' : 'No, Wi-Fi will not connect'} /></> : null}
      {mobile ? <button type="button" className="underline text-sm text-navy" data-testid="no-sim" onClick={() => done({ outcome: 'skipped', skip_reason: 'No SIM card to test with' })}>I have no SIM card to test with</button> : null}
      {err ? <button type="button" className={ghost} data-testid="no" onClick={() => done({ outcome: 'fail', value: { ms: 0 } })}>{mobile ? 'Mobile data will not connect' : 'Wi-Fi will not connect'}</button> : null}
    </div>
  );
}

function Nfc({ caps, done }: WProps) {
  const [manual, setManual] = useState(caps.nfc === 'ask');
  const run = async () => { try { const R = win().NDEFReader; if (!R) throw new Error('none'); await new R().scan(); done({ outcome: 'pass', value: { scan: true } }); } catch { setManual(true); } };
  if (manual) return <Manual q="Is NFC listed in Settings, and does it switch on?" how="Settings, Connections (or Connected devices), NFC." done={done} />;
  return <button type="button" className={btn} data-testid="start" onClick={run}>Check NFC</button>;
}

function Charging({ caps, done }: WProps) {
  const [st, setSt] = useState<{ charging: boolean; level: number } | null>(null); const [changed, setChanged] = useState(false);
  useEffect(() => {
    if (caps.charging === 'ask') return;
    let off = () => undefined as void; let dead = false;
    void (navigator as Navigator & { getBattery: () => Promise<{ charging: boolean; level: number; addEventListener: (n: string, f: () => void) => void; removeEventListener: (n: string, f: () => void) => void }> }).getBattery().then((b) => {
      if (dead) return; const read = () => setSt({ charging: b.charging, level: Math.round(b.level * 100) }); read();
      const on = () => { read(); if (b.charging) setChanged(true); }; b.addEventListener('chargingchange', on); off = () => b.removeEventListener('chargingchange', on);
    }).catch(() => undefined);
    return () => { dead = true; off(); };
  }, [caps.charging]);
  useEffect(() => { if (changed && st?.charging) done({ outcome: 'pass', value: { level: st.level, detected: true } }); }, [changed, st, done]);
  if (caps.charging === 'ask') return <Manual q="Does the charging symbol appear when you plug the charger in?" how="Plug the charger in and watch the battery symbol." done={done} />;
  return <div className="space-y-3"><p className="text-navy font-medium" data-testid="battery">{st ? `Battery ${st.level}%, ${st.charging ? 'charging' : 'not charging'}.` : 'Reading the battery.'}</p>
    <p className={note}>{st?.charging ? 'Unplug the charger, then plug it back in.' : 'Plug the charger in now.'}</p>
    <button type="button" className={ghost} data-testid="no" onClick={() => done({ outcome: 'fail', value: { level: st?.level ?? 0 } })}>It does not start charging</button></div>;
}

/** A screenshot the vision adapter reads (the IMEI screen, the battery health screen). */
function Shot({ item, token, done }: WProps) {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [review, setReview] = useState(false); const [typed, setTyped] = useState('');
  const battery = item.key === 'battery_shot';
  const send = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    setBusy(true); setMsg('');
    const f = new FormData(); f.set('file', file); f.set('token', token); f.set('item', item.key);
    try {
      const r = await fetch('/api/device-test/shot', { method: 'POST', body: f }); const j = (await r.json()) as { ok: boolean; outcome?: string; message: string };
      setMsg(j.message);
      if (j.ok && (j.outcome === 'pass' || !battery)) done({ saved: j.outcome });
      else if (j.ok) setReview(true);
    } catch { setMsg('The upload did not finish. Check the connection and try again.'); }
    setBusy(false); e.target.value = '';
  };
  return (
    <div className="space-y-4">
      <label className={`${btn} inline-block cursor-pointer`} style={{ opacity: busy ? 0.6 : 1 }}>{busy ? 'Reading the screenshot' : 'Add the screenshot'}<input type="file" accept="image/jpeg,image/png" className="sr-only" data-testid="shot" onChange={send} disabled={busy} /></label>
      {msg ? <p className={note} role="status" data-testid="shot-msg">{msg}</p> : null}
      {battery && review ? <div className="flex flex-wrap items-end gap-3"><div><label className="block text-sm font-medium text-navy mb-1.5" htmlFor="bh">Battery health, percent</label><input id="bh" inputMode="numeric" maxLength={3} className="w-28 px-4 py-3 rounded-lg border border-border" value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))} /></div>
        <button type="button" className={btn} disabled={!typed || Number(typed) > 100 || Number(typed) < 1} title={!typed ? 'Enter a number from 1 to 100 first.' : Number(typed) > 100 ? 'Enter a number from 1 to 100.' : Number(typed) < 1 ? 'Enter a number from 1 to 100.' : undefined} onClick={() => done({ outcome: 'pass', value: { number: typed, typed: true } })}>Save</button></div> : null}
    </div>
  );
}

const PIXELS = ['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000'], GREYS = ['#808080', '#ffffff'];
export function Widget(p: WProps) {
  switch (p.item.widget) {
    case 'touch_grid': return <TouchGrid {...p} />;
    case 'multi_touch': return <MultiTouch {...p} />;
    case 'pixels': return <Screens {...p} colours={PIXELS} ask="Did you see any dead dots, lines or dark patches?" />;
    case 'burn_in': return <Screens {...p} colours={GREYS} ask="Did you see a ghost image?" />;
    case 'brightness': return <Brightness {...p} />;
    case 'speaker': return <Speaker {...p} />;
    case 'earpiece': return <Manual q="Is the voice clear in the earpiece, at your ear?" done={p.done} />;
    case 'mic': return <Record {...p} />;
    case 'video': return <Record {...p} video />;
    case 'camera_back': return <Camera {...p} />;
    case 'camera_front': return <Camera {...p} front />;
    case 'flash': return <Flash {...p} />;
    case 'motion': return <Motion {...p} />;
    case 'compass': return <Compass {...p} />;
    case 'proximity': return <Manual q="Does the screen turn off when the top of the phone is covered during a call, and come back after?" done={p.done} />;
    case 'gps': return <Gps {...p} />;
    case 'vibration': return <Vibration {...p} />;
    case 'wifi': return <Network {...p} />;
    case 'mobile_data': return <Network {...p} mobile />;
    case 'bluetooth': return <Manual q="Does Bluetooth switch on and list a device nearby?" done={p.done} />;
    case 'nfc': return <Nfc {...p} />;
    case 'charging': return <Charging {...p} />;
    case 'battery_shot': case 'imei_shot': return <Shot {...p} />;
    case 'choice': return <Choice {...p} />;
    default: return <Manual q={`${p.item.label}?`} done={p.done} />;
  }
}
