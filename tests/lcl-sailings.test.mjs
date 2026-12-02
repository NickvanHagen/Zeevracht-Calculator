import assert from 'node:assert/strict';
import { parseLclSailings } from '../.tmp/test-build/src/utils/parseLclSailings.js';
import { restoreLclSailingOptions, selectedLclSailings } from '../.tmp/test-build/src/types/lclSailing.js';

const word = (text, x, y) => ({ text, bbox: { x0: x, x1: x + 20, y0: y, y1: y + 10 } });
const headings = [
  word('Vessel', 100, 10), word('CFS', 300, 10), word('Docs', 425, 10),
  word('ETD', 550, 10), word('ETA', 675, 10), word('Transit', 800, 10),
];

const numeric = parseLclSailings([
  ...headings, word('ONE HARBOUR / 0106E', 100, 50),
  word('08/12/2026', 300, 35), word('15:00', 300, 62),
  word('08/12/2026', 425, 35), word('15:00', 425, 62),
  word('12/12/2026', 550, 50), word('06/02/2027', 675, 50), word('56', 850, 50),
]);
assert.deepEqual(numeric, [{
  vesselVoyage: 'ONE HARBOUR / 0106E', etd: '2026-12-12', eta: '2027-02-06',
  cargoCutoff: '2026-12-08 15:00', documentCutoff: '2026-12-08 15:00', transitDays: '56', routing: '',
}]);

const named = parseLclSailings([
  ...headings, word('Routing', 25, 10), word('Direct', 25, 48),
  word('CMA CGM TAGE / OR11WW1...', 100, 48),
  word('02 Dec 2026', 300, 36), word('12:00', 300, 60),
  word('04 Dec 2026', 550, 48), word('02 Jan 2027', 675, 48), word('29', 800, 48),
  word('CMA CGM TANYA', 100, 92), word('01Jan 2027', 550, 92), word('30 Jan 2027', 675, 92),
  word('31 Feb 2027', 425, 80),
]);
assert.equal(named.length, 2);
assert.equal(named[0].routing, 'Direct');
assert.equal(named[0].vesselVoyage, 'CMA CGM TAGE / OR11WW1...');
assert.equal(named[0].cargoCutoff, '2026-12-02 12:00');
assert.equal(named[1].etd, '2027-01-01');
assert.equal(named[1].documentCutoff, '');
assert.equal(named[1].transitDays, '');
assert.deepEqual(parseLclSailings([word('Unrelated screenshot', 10, 10)]), []);

const joinedDates = (first, second, x, nextX, y) => ({
  ...word(first + second, x, y),
  symbols: [
    ...Array.from(first, (letter, index) => word(letter, x + index * 6, y)),
    ...Array.from(second, (letter, index) => word(letter, nextX + index * 6, y)),
  ],
});
const compact = parseLclSailings([
  word('Vessel', 28, 32), word('CFS', 271, 23), word('Docs', 335, 21),
  word('ETD', 409, 32), word('ETA', 473, 32), word('Transit', 537, 23),
  word('COSCO SHIPPING UNIVERSE /', 28, 151), word('0FAONW1MA', 28, 170),
  joinedDates('10/12/2026', '10/12/2026', 272, 335, 151),
  joinedDates('13/12/2026', '19/01/2027', 410, 466, 160),
  word('12:00', 272, 170), word('12:00', 337, 170), word('37', 565, 160),
]);
assert.deepEqual(compact, [{
  vesselVoyage: 'COSCO SHIPPING UNIVERSE / 0FAONW1MA',
  etd: '2026-12-13', eta: '2027-01-19',
  cargoCutoff: '2026-12-10 12:00', documentCutoff: '2026-12-10 12:00',
  transitDays: '37', routing: '',
}]);

const restored = restoreLclSailingOptions([
  { ...numeric[0], id: 'a', included: true },
  { ...named[0], id: 'b', included: false },
  { id: 'invalid' },
]);
assert.equal(restored.length, 2);
assert.deepEqual(selectedLclSailings(restored), numeric);
assert.deepEqual(restoreLclSailingOptions(undefined), []);
console.log('LCL sailing recognition and selection tests passed');
