import { describe, it, expect } from 'vitest';
import { stations, record, keepLast } from '../scripts/lib/fuel.mjs';
import { rank, summary, thirds, brands, nearby, median, typesIn, tagBrand, podium, change, nameOf, unpriced, where } from '../public/lib/fuel.js';

const st = (id, lat, lng, fuelPrices, brandId = 'b1') => ({ fuelStation: { id, name: ` S ${id} `, brandId, address: '1  Main St', location: { latitude: lat, longitude: lng } }, fuelPrices, updatedAt: '2027-01-01T00:00:00Z' });
const f = (fuelType, price, isAvailable = true) => ({ fuelType, price, isAvailable, updatedAt: '2027-01-01T01:00:00Z' });

describe('reading the feed', () => {
  const api = { fuelPriceDetails: [
    st('a', -37.81, 144.96, [f('U91', 185.9), f('P98', 210.5), f('LNG', 100)]),
    st('b', null, null, [f('U91', 179.9)], 'zz'),
    st('c', -37.8, 144.9, [f('U91', null, false)]),
    st('d', -33, 151, [f('DSL', 199.9), f('U91', 9999), f('E10', 0)]),
    st('a', -37.81, 144.96, [f('U91', 1)]),
  ] };
  const list = stations(api, { brands: [{ id: 'b1', name: 'Ampol' }] });
  it('keeps prices as published, drops missing, unavailable and placeholder ones but not the station', () => {
    expect(list.map((s) => s.n)).toEqual(['S a', 'S b', 'S c', 'S d']);
    expect(new Set(list.map((s) => s.id)).size).toBe(4); expect(list[2].p).toEqual({});
    expect(list[0]).toMatchObject({ n: 'S a', b: 'Ampol', a: '1 Main St', at: [-37.81, 144.96], p: { U91: 185.9, P98: 210.5 } });
    expect(list[3].p).toEqual({ DSL: 199.9 });
  });
  it('leaves the map point out when it is missing or outside Victoria', () => { expect(list[1].at).toBe(null); expect(list[3].at).toBe(null); expect(list[1].b).toBe(''); });
  it('gives nothing for an empty or odd reply', () => { expect(stations({}, {})).toEqual([]); expect(stations(null, null)).toEqual([]); });
  it('keeps the last price of a station that reports none, for a week, and never as a current one', () => {
    const now = Date.parse('2027-01-02T00:00:00Z'), u = { U91: '2026-12-31T00:00:00Z' }, none = [{ id: 'x', p: {}, u: {} }], l = { p: { U91: 170.9 }, u };
    const a = keepLast(none, [{ id: 'x', p: { U91: 170.9 }, u }], now); expect(a).toEqual([{ id: 'x', p: {}, u: {}, l }]);
    expect(keepLast(none, a, now)[0].l).toEqual(l); expect(keepLast(none, a, now + 7 * 864e5)[0].l).toBe(undefined);
    expect(keepLast([{ id: 'x', p: { U91: 1 }, u }], a, now)[0].l).toBe(undefined); expect(keepLast(none, null, now)).toEqual(none);
  });
  it('records one row a day, replacing a same-day run and keeping the limit', () => {
    let h = record(null, list, '2027-01-02'); h = record(h, list.slice(0, 1), '2027-01-02');
    expect(h).toEqual({ since: '2027-01-02', days: { '2027-01-02': { U91: [185.9, 185.9, 1], P98: [210.5, 210.5, 1] } } });
    h = record(record(h, list, '2027-01-03', 2), list, '2027-01-04', 2);
    expect(Object.keys(h.days)).toEqual(['2027-01-03', '2027-01-04']); expect(h.since).toBe('2027-01-02');
  });
});

describe('ranking stations', () => {
  const S = [['a', 190, 0, 'X'], ['b', 180, 0.05, 'X'], ['c', 180, 0.01, 'Y'], ['d', 200, 0.5, 'X']].map(([id, p, dx, b]) => ({ id, n: id, b, a: '', at: [-37.8, 145 + dx], p: { U91: p }, u: {} }));
  const at = [-37.8, 145], ids = (r) => r.map((x) => x.id).join('');
  it('cheapest first, nearer first at the same price', () => { expect(ids(rank(S, { at }))).toBe('cbad'); expect(ids(rank(S))).toBe('bcad'); });
  it('by distance, within a distance, by brand, by fuel', () => {
    expect(ids(rank(S, { at, sort: 'km' }))).toBe('acbd'); expect(ids(rank(S, { at, within: 2 }))).toBe('ca');
    expect(ids(rank(S, { box: [145.005, -38, 145.2, -37] }))).toBe('bc');
    expect(ids(rank(S, { brand: 'Y' }))).toBe('c'); expect(rank(S, { type: 'P98' })).toEqual([]);
  });
  it('a station without a point is listed for the whole state but not near a place', () => {
    const z = [{ ...S[0], at: null }]; expect(rank(z).length).toBe(1); expect(rank(z, { at, within: 5 })).toEqual([]); expect(rank(z, { at }).length).toBe(1);
  });
  it('sums up and says what the cheapest saves on 50 L', () => { expect(summary(rank(S))).toEqual({ n: 4, low: 180, mid: 185, high: 200, save: 2.5 }); expect(summary([])).toBe(null); });
  it('splits into thirds, one colour when all cost the same', () => {
    const t = thirds([1, 2, 3, 4, 5, 6].map((price) => ({ price }))); expect([1, 2, 3, 4, 5, 6].map(t)).toEqual([1, 1, 2, 2, 3, 3]);
    expect(thirds([{ price: 5 }, { price: 5 }])(5)).toBe(2);
  });
  it('ranks brands with enough stations', () => expect(brands(rank(S), 3)).toEqual([{ name: 'X', n: 3, mid: 190, low: 180 }]));
  it('nearby widens until it has some', () => {
    expect(nearby(S, at, 'U91', 4)).toMatchObject({ within: 40 }); expect(nearby(S, at, 'U91').within).toBe(5);
  });
  it('lists stations without any price on their own, never in the ranking', () => {
    const all = [...S, { id: 'e', n: 'e', b: 'Costco', a: '', at: [-37.8, 145.02], p: {}, u: {} }];
    expect(ids(rank(all))).toBe('bcad'); expect(ids(unpriced(all))).toBe('e'); expect(ids(unpriced(all, { brand: 'X' }))).toBe(''); expect(unpriced(all, { at, within: 1 })).toEqual([]); expect(ids(unpriced(all, { at, within: 5, brand: 'Costco' }))).toBe('e');
  });
  it('gives medals to the three cheapest, none when all cost the same', () => {
    expect([...podium(rank(S, { at, sort: 'km' }))].map(([k, v]) => k + v).sort()).toEqual(['a3', 'b2', 'c1']);
    expect(podium(rank(S.slice(1, 3))).size).toBe(0); expect(podium(rank(S.slice(0, 1))).size).toBe(1); expect(podium([]).size).toBe(0);
  });
  it('compares the middle price with a week and a month before, only where our record has that day', () => {
    const days = { '2027-01-02': { U91: [1, 200, 9] }, '2027-01-25': { U91: [1, 190.4, 9] }, '2027-02-01': { U91: [1, 195.5, 9], E10: [1, 180, 9] } };
    expect(change(days, 'U91')).toEqual({ week: 5.1, month: -4.5 }); expect(change(days, 'E10')).toEqual({ week: null, month: null });
    expect(change(null, 'U91')).toEqual({ week: null, month: null });
  });
  it('translates members only', () => { expect(nameOf({ n: 'Costco Epping (Members only)' }, true)).toBe('Costco Epping（仅限会员）'); expect(nameOf({ n: 'LMCT+ Preston - (Members Only)' }, true)).toBe('LMCT+ Preston（仅限会员）'); expect(nameOf({ n: 'A (Members only)' }, false)).toBe('A (Members only)'); });
  it('shortens brands for the map tags', () => expect(['BP', 'Reddy Express', 'Apco Service Stations', 'Endeavour Energy Fuels', 'Shell Bowser Bean', 'Independent', ''].map(tagBrand)).toEqual(['BP', 'Reddy Express', 'Apco', 'Endeavour', 'Shell', '', '']));
  it('names the brand beside the address only when the station name does not', () => {
    expect(where({ n: 'Timboon Motors', b: 'BP', a: '1 Main St' })).toBe('BP · 1 Main St'); expect(where({ n: '7 Eleven Kew', b: '7-Eleven', a: 'x' })).toBe('x'); expect(where({ n: 'Thornton Servo', b: 'Independent', a: 'x' })).toBe('x');
  });
  it('middle value and fuels on sale', () => { expect(median([1, 2])).toBe(1.5); expect(median([])).toBe(null); expect(typesIn(S)).toEqual(['U91']); });
});
