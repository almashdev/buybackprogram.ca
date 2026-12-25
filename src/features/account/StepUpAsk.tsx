import { STEP_UP_WORDS, stepUpHref, type StepUp } from './step-up';

/** In place of a form that needs a fresh second step: why, and the button to pass it at the hub. */
export function StepUpAsk({ state, next, why }: { state: StepUp; next: string; why: string }) {
  if (state === 'ok') return null;
  return <><p className="pm" style={{ margin: '.5rem 0' }}>{state === 'hub_unavailable' ? STEP_UP_WORDS.hub_unavailable : `${why} You type your sign-in code again and come back here. It holds for 15 minutes.`}</p>
    <a className="pb pb--primary" href={stepUpHref(next)}>Confirm it is you</a></>;
}
