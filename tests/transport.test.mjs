import { describe, it, expect } from 'vitest';
import { parseStops, transportAnswer, inOutline } from '../scripts/lib/transport.mjs';

describe('transport', () => {
  it('keeps stations only, one per name', () => {
    const t = 'stop_id,stop_name,stop_lat,stop_lon\n1,"Preston Station",-37.7389,145.0006\n2,"Preston Station",-37.7390,145.0007\n3,"Preston Rail Replacement Bus Stop",-37.73,145.0\n4,"Bell St",-37.74,145.0';
    expect(parseStops(t, 'train')).toEqual([['Preston Station', -37.7389, 145.0006]]);
  });
  it('lists stations within 1.5 km and counts tram and bus stops within 1 km', () => {
    const r = transportAnswer([-37.7425, 145.0041], { train: [['Preston Station', -37.73886, 145.00058], ['Far Station', -37.9, 145]], tram: [['Stop #1', -37.7425, 145.01]], bus: [] });
    expect(r.train.map((x) => x.name)).toEqual(['Preston Station']);
    expect(r.tram.stops).toBe(1);
    expect(r.bus).toEqual({ stops: 0, nearest: null, all: [] });
    expect(r.tram.all).toEqual([['Stop #1', -37.7425, 145.01, 0.5, []]]);
  });
});

describe('transport lines and commute', () => {
  const stops = {
    train: [['Preston Station', -37.73886, 145.00058, ['Mernda']]],
    tram: [['Dead #1', -37.7425, 145.0042, []], ['Live #2', -37.7425, 145.006, ['11', '86']]],
    bus: [],
    commute: { day: '20261215', to: 'Flinders Street Station', stations: { 'Preston Station': [25, 29100, 0] } },
  };
  it('lists lines and the nearest served stop', () => {
    const r = transportAnswer([-37.7425, 145.0041], stops);
    expect(r.train[0].lines).toEqual(['Mernda']);
    expect(r.tram.nearest).toMatchObject({ name: 'Live #2', routes: ['11', '86'] });
  });
  it('carries the details of the routes at nearby stops only', () => {
    const info = { 'tram:11': [{ name: 'West Preston - Victoria Harbour', first: '05:00', last: '23:59', every: 8 }], 'tram:99': [{ name: 'x' }] };
    expect(transportAnswer([-37.7425, 145.0041], { ...stops, routes: info }).routes).toEqual({ 'tram:11': info['tram:11'] });
  });
  it('gives the morning ride from the nearest station', () => {
    expect(transportAnswer([-37.7425, 145.0041], stops).commute).toEqual({ from: 'Preston Station', km: 0.5, minutes: 25, departs: '08:05', changes: 0, to: 'Flinders Street Station', day: '20261215' });
  });
});

import { routeService, busiest, routeName } from '../scripts/lib/transport.mjs';
describe('level tram stops', () => {
  it('marks a tram stop with a level platform and counts them', () => {
    const r = transportAnswer([-37.7425, 145.0041], { train: [], bus: [], tram: [['A', -37.7425, 145.005, ['86']], ['B', -37.743, 145.006, ['86']]], level: ['-37.7425|145.0050'] });
    expect(r.tram.level).toBe(1);
    expect(r.tram.all.find((x) => x[0] === 'A')[5]).toBe(1);
    expect(r.tram.all.find((x) => x[0] === 'B')[5]).toBeUndefined();
  });
});
describe('routeService', () => {
  const h = (x) => x * 3600;
  it('gives first, last and the midday gap in the busier direction', () => {
    const trips = [h(5.5), h(10), h(10.5), h(11), h(12), h(13), h(14), h(14.5), h(23.25)].map((dep) => ({ dir: '0', dep })).concat([{ dir: '1', dep: h(12) }]);
    expect(routeService(trips)).toEqual({ first: '05:30', last: '23:15', every: 43, pk: null, ev: null });
  });
  it('gives the morning peak and evening gaps too', () => {
    const peak = [7, 7.25, 7.5, 7.75, 8, 8.25, 8.5, 8.75].map((x) => ({ dir: '0', dep: h(x) }));
    const eve = [19, 20, 21].map((x) => ({ dir: '0', dep: h(x) }));
    expect(routeService([...peak, ...eve])).toMatchObject({ pk: 15, ev: 60 });
  });
  it('counts a trip filed twice (two services on one day) once', () => {
    const one = [h(10), h(11), h(12), h(13), h(14)].map((dep) => ({ dir: '0', dep }));
    expect(routeService([...one, ...one]).every).toBe(routeService(one).every);
  });
  it('has no gap when under two midday trips, and nothing with no trips', () => {
    expect(routeService([{ dir: '0', dep: h(7) }, { dir: '0', dep: h(17) }]).every).toBe(null);
    expect(routeService([])).toBe(null);
  });
});

describe('busiest day', () => {
  it('keeps the day of a kind with the most trips, so a night of works does not stand for the line', () => {
    const a = [1, 2], b = [1, 2, 3];
    expect(busiest({ tue0: a, tue1: b, sat0: [1, 2, 3, 4], rid: 'x' }, 'tue')).toBe(b);
    expect(busiest({ tue0: a }, 'sun')).toEqual([]);
  });
});

describe('train frequency at the nearest station', () => {
  it('uses the station timetable over the whole-line figure', () => {
    const stops = {
      train: [['Eltham Station', -37.7137, 145.1478, ['Hurstbridge']]], tram: [], bus: [],
      routes: { 'train:Hurstbridge': [{ name: 'Hurstbridge Line', every: 20, pk: 7, c: '#bf2e29' }] },
      stationSvc: { 'Eltham Station': { Hurstbridge: { every: 20, pk: 10, first: '04:40', last: '00:30' } } },
    };
    const r = transportAnswer([-37.7137, 145.1478], stops);
    expect(r.routes['train:Hurstbridge'][0]).toMatchObject({ name: 'Hurstbridge Line', c: '#bf2e29', pk: 10, at: 'Eltham Station' });
  });
  it('picks the station where the line runs most often, not one it barely stops at', () => {
    const stops = {
      train: [['East Richmond Station', -37.8265, 144.997, ['Belgrave']], ['Richmond Station', -37.824, 144.990, ['Belgrave']]], tram: [], bus: [],
      routes: { 'train:Belgrave': [{ name: 'Belgrave Line', every: 15 }] },
      stationSvc: { 'East Richmond Station': { Belgrave: { every: null, pk: null, first: '06:11', last: '06:11' } }, 'Richmond Station': { Belgrave: { every: 15, pk: 8, first: '05:00', last: '00:20' } } },
    };
    expect(transportAnswer([-37.8265, 144.997], stops).routes['train:Belgrave'][0]).toMatchObject({ at: 'Richmond Station', last: '00:20' });
  });
  it('leaves out a line no weekday train of which stops here', () => {
    const stops = {
      train: [['Richmond Station', -37.824, 144.990, ['Pakenham']]], tram: [], bus: [],
      routes: { 'train:Pakenham': [{ name: 'Pakenham Line', every: 10 }] }, stationSvc: { 'Richmond Station': {} },
    };
    expect(transportAnswer([-37.824, 144.990], stops).routes['train:Pakenham']).toBeUndefined();
  });
});

describe('ride to the city', () => {
  const sq = { type: 'Polygon', coordinates: [[[144.977, -37.718], [145.023, -37.718], [145.023, -37.682], [144.977, -37.682], [144.977, -37.718]]] };
  const commute = { to: 'Flinders Street Station', day: '20261215', stations: { 'Near Station': [20, 28800, 0], 'In Slow Station': [30, 28800, 1], 'In Fast Station': [22, 28800, 0] } };
  const train = [['Near Station', -37.7, 145.03, []], ['In Slow Station', -37.7, 145.001, []], ['In Fast Station', -37.71, 145.01, []]];
  it('starts at the quickest station inside the suburb, not the nearest one outside it', () => {
    expect(transportAnswer([-37.7, 145.025], { train, tram: [], bus: [], commute }, sq).commute.from).toBe('In Fast Station');
  });
  it('has none when Flinders Street is in the suburb', () => {
    const t = [...train, ['Flinders Street Station', -37.70, 145.0, []]];
    expect(transportAnswer([-37.7, 145.0], { train: t, tram: [], bus: [], commute }, sq).commute).toBe(null);
  });
});

describe('stops for the map', () => {
  // A 4 km-wide square suburb around the centre; one stop 1.5 km east is inside it, one 3 km east is not.
  const at = [-37.7, 145], sq = { type: 'Polygon', coordinates: [[[144.977, -37.718], [145.023, -37.718], [145.023, -37.682], [144.977, -37.682], [144.977, -37.718]]] };
  const bus = [['Centre', -37.7, 145.001, ['1|A']], ['Edge', -37.7, 145.017, ['2|B']], ['Outside', -37.7, 145.034, ['3|C']]];
  it('tests a point against the outline', () => { expect(inOutline(sq, [-37.7, 145.017])).toBe(true); expect(inOutline(sq, [-37.7, 145.034])).toBe(false); expect(inOutline(null, at)).toBe(false); });
  it('maps every stop inside the suburb, but counts only those within 1 km', () => {
    const r = transportAnswer(at, { train: [], tram: [], bus }, sq);
    expect(r.bus.stops).toBe(1);
    expect(r.bus.all.map((x) => x[0])).toEqual(['Centre', 'Edge']);
  });
  it('keeps the 1 km list without an outline', () => expect(transportAnswer(at, { train: [], tram: [], bus }).bus.all.map((x) => x[0])).toEqual(['Centre']));
});

describe('routeName', () => {
  it('drops PTV\'s dated notes', () => {
    expect(routeName('Fountain Gate Shopping Centre - Berwick Station via Narre Warren (until 14 Novmeber 2026)')).toBe('Fountain Gate Shopping Centre - Berwick Station via Narre Warren');
    expect(routeName('Pakenham Station - Berwick Station via Cardinia Road Station (From 25 October 2026)')).toBe('Pakenham Station - Berwick Station via Cardinia Road Station');
    expect(routeName('Box Hill - Mitcham (Route 3)')).toBe('Box Hill - Mitcham (Route 3)');
  });
});
