// The home hero's picture: a phone with the three steps lighting one after another (quote, ship, paid), and the device
// name turning through what the site buys. Pure CSS (no script), decorative (hidden from screen readers: the same steps
// are in the page's How it works), fixed size, transform and opacity only.
const STEPS = ['Get a quote', 'Mail it or drop it off', 'Get paid'];
const DEVICES = ['iPhone', 'Android phone', 'iPad', 'MacBook'];

export function HeroDevices() {
  return (
    <div className="bbh" aria-hidden="true">
      <span className="bbh__ring bbh__ring--1" /><span className="bbh__ring bbh__ring--2" />
      <div className="bbh__phone">
        <span className="bbh__notch" />
        <p className="bbh__label">We buy your</p>
        <p className="bbh__device"><span className="bbh__words">{DEVICES.map((d, i) => <span key={d} style={{ ['--k' as string]: i }}>{d}</span>)}</span></p>
        <ol className="bbh__steps">
          {STEPS.map((t, i) => <li key={t} style={{ ['--k' as string]: i }}><span className="bbh__dot" /><span>{t}</span></li>)}
        </ol>
        <span className="bbh__bar"><i /></span>
      </div>
    </div>
  );
}
