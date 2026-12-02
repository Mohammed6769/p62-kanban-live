import type { Card } from './types.ts';

export class ApiError extends Error {
  status: number;
  code: string;
  current: Card | undefined;
  constructor(status: number, code: string, message: string, current?: Card) {
    super(message);
    this.status = status;
    this.code = code;
    this.current = current;
  }
}

export class NetworkError extends Error {
  constructor() { super('The server cannot be reached. Check your connection.'); }
}

export type Api = <T>(method: string, path: string, body?: unknown) => Promise<T>;

export function createApi(token: () => string | null, onSessionEnded: () => void, workspace: () => string | null = () => null): Api {
  return async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const sent = token();
    const board = workspace();
    let res: Response;
    let text: string;
    try {
      res = await fetch(path, {
        method,
        headers: {
          ...(sent && { authorization: `Bearer ${sent}` }),
          ...(sent && board && { 'x-workspace': board }),
          ...(body !== undefined && { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      text = await res.text();
    } catch {
      throw new NetworkError();
    }
    let parsed: any;
    try {
      parsed = text ? JSON.parse(text) : undefined;
    } catch {
      throw new NetworkError();
    }
    if (res.ok) return parsed as T;
    if (!parsed?.error) throw new NetworkError();
    if (res.status === 401 && sent) onSessionEnded();
    throw new ApiError(res.status, parsed.error.code, parsed.error.message, parsed.error.current);
  };
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong. Try again.');
