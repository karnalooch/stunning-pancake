/** The code of a crash that the rider can read out (#560). */
import { crashCode } from '../../src/services/appError';

test('the same fault has the same code, whatever numbers it carries', () => {
  expect(crashCode(new TypeError('no item 5 at 52.1'))).toBe(crashCode(new TypeError('no item 17 at 49.8')));
  expect(crashCode(new TypeError('no item'))).not.toBe(crashCode(new RangeError('no item')));
  expect(crashCode(new Error('a'))).not.toBe(crashCode(new Error('b')));
});

test.each([[null], [undefined], ['text'], [{}], [Object.create(null)], [new Error('')], [new Error('ąę 🚲')]])(
  'anything thrown gives a short code: %#',
  (thrown) => {
    expect(crashCode(thrown)).toMatch(/^E-[0-9A-F]{4}$/);
  },
);
