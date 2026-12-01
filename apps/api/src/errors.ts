const STATUS = {
  invalid: 400, unauthorized: 401, forbidden: 403, not_found: 404,
  conflict: 409, move_rejected: 409, card_archived: 409, rate_limited: 429, internal: 500,
} as const;

export class AppError extends Error {
  code: keyof typeof STATUS;
  /** The server's card, so a client can show it beside the user's draft (D-008). */
  current: unknown;
  constructor(code: keyof typeof STATUS, message: string, current?: unknown) {
    super(message);
    this.code = code;
    this.current = current;
  }
  get status() { return STATUS[this.code]; }
  toJSON() { return { code: this.code, message: this.message, current: this.current }; }
}

/** Turns anything thrown into an error that is safe to send to a client. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  console.error(error);
  return new AppError('internal', 'Something went wrong. Try again.');
}
