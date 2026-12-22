import { describe, expect, it } from 'vitest';
import { formatFormError } from '../api/apiErrors';

const refused = (data: unknown, message = 'Request failed with status code 400') => ({ message, response: { data } });

describe('formatFormError', () => {
  it.each([
    [
      'reasons of the server under the fields',
      { ok: false, error: 'Validation failed', details: { email: ['Zajęty.'], password: ['Za krótkie.', 'Zbyt popularne.'] } },
      'email: Zajęty.\npassword: Za krótkie.\npassword: Zbyt popularne.',
    ],
    ['reasons as one text', { error: 'Validation failed', details: 'Brak uprawnień.' }, 'Brak uprawnień.'],
    ['fields at the top level', { email: ['Niepoprawny.'] }, 'email: Niepoprawny.'],
    ['reasons without a field', { non_field_errors: ['Sprzeczne dane.'] }, 'Sprzeczne dane.'],
    ['nested reasons', { details: { profile: { city: ['Nieznane.'] } } }, 'profile: city: Nieznane.'],
    ['empty details', { error: 'You cannot assign this role.', details: {} }, 'You cannot assign this role.'],
    ['no details', { error: 'User not found.' }, 'User not found.'],
    ['the answer of the framework', { detail: 'Not allowed.', code: 'x' }, 'Not allowed.'],
    ['a page instead of data', '<html></html>', 'Request failed with status code 400'],
    ['a bulk job that failed without a reason', { details: undefined }, 'Request failed with status code 400'],
    ['no data', undefined, 'Request failed with status code 400'],
  ])('%s', (_name, data, text) => {
    expect(formatFormError(refused(data), 'fallback')).toBe(text);
  });

  it('always gives text', () => {
    for (const err of [null, undefined, 'x', {}, { response: {} }, { response: { data: null } }]) {
      expect(formatFormError(err, 'fallback')).toBe('fallback');
    }
  });
});
