/** `code` is a translation key, so screens decide the wording and the language. */
export class AppError extends Error {
  constructor(code, cause) {
    super(code, { cause });
    this.name = 'AppError';
    this.code = code;
  }
}

/** Firebase errors also carry a `code`, so only an AppError's code is a translation key. */
export const errorKey = (error, fallbackKey) =>
  error instanceof AppError ? error.code : fallbackKey;
