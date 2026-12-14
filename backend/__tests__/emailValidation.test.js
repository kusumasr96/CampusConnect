const { isValidEmailAddress } = require('../src/utils/emailValidation');

describe('isValidEmailAddress', () => {
  test.each([
    'student@gmail.com',
    'student.name@jnnce.ac.in',
    'student@cs.jnnce.ac.in'
  ])('accepts valid address %s', (email) => {
    expect(isValidEmailAddress(email)).toBe(true);
  });

  test.each([
    'sdfghj@gmail',
    'student@@jnnce.ac.in',
    '.student@gmail.com',
    'student..name@gmail.com',
    'student@-jnnce.ac.in'
  ])('rejects invalid address %s', (email) => {
    expect(isValidEmailAddress(email)).toBe(false);
  });
});
