import { AppError, errorKey } from '../src/services/errors';

it('uses the code of an AppError and the fallback for anything else', () => {
  const firebaseError = Object.assign(new Error('denied'), { code: 'permission-denied' });

  expect(errorKey(new AppError('join_error'), 'fallback')).toBe('join_error');
  expect(errorKey(firebaseError, 'fallback')).toBe('fallback');
  expect(errorKey(undefined, 'fallback')).toBe('fallback');
});
