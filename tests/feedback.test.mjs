import { describe, it, expect } from 'vitest';
import { clean, summarise } from '../scripts/lib/feedback.mjs';

const subs = new Set(['vic/tullamarine']);
const ok = { suburb: 'vic/tullamarine', topic: 'noise', answers: { level: 'more', often: 'daily', night: 'yes' }, years: '1to5', ms: 9000 };
describe('feedback', () => {
  it('accepts a full report and tidies the note', () => {
    expect(clean({ ...ok, note: '  planes   at 5am ' }, subs)).toEqual({ suburb: ok.suburb, topic: 'noise', answers: ok.answers, years: '1to5', note: 'planes at 5am' });
  });
  it('takes the six life questions', () => {
    const life = { nightWalk: 'yes', quiet: 'no', noHooning: 'unsure', noFlooding: 'yes', transit: 'yes', parking: 'no' };
    expect(clean({ ...ok, topic: 'life', answers: life }, subs).answers).toEqual(life);
    expect(clean({ ...ok, topic: 'transport' }, subs).error).toBe('topic');
  });
  it('refuses spam, unknown places, missing answers and contact details', () => {
    expect(clean({ ...ok, hp: 'x' }, subs).error).toBe('spam');
    expect(clean({ ...ok, ms: 500 }, subs).error).toBe('too fast');
    expect(clean({ ...ok, suburb: 'vic/nowhere' }, subs).error).toBe('suburb');
    expect(clean({ ...ok, answers: { level: 'more' } }, subs).error).toBe('answer often');
    expect(clean({ ...ok, note: 'call me 0412 345 678' }, subs).error).toBe('note');
    expect(clean({ ...ok, note: 'see www.x.com' }, subs).error).toBe('note');
  });
  it('hides the summary below 10 reports', () => {
    const r = Array.from({ length: 9 }, () => ({ answers: { level: 'more' } }));
    expect(summarise(r)).toEqual({ n: 9, hidden: true });
    expect(summarise([...r, { answers: { level: 'same' } }]).q.level).toEqual({ more: 9, same: 1 });
    expect(summarise([])).toBeNull();
  });
});
