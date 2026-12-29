// Thin client for services/api. Network failures and HTTP errors are kept
// apart, so the sync engine can tell "no signal" from "the server said no".

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export class OfflineError extends Error {
  constructor() {
    super("No connection");
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface Api {
  get<T>(path: string, token?: string): Promise<T>;
  post<T>(path: string, body: unknown, token?: string): Promise<T>;
}

export function createApi(baseUrl = "", fetchImpl: FetchLike = (i, init) => fetch(i, init)): Api {
  const request = async <T,>(method: string, path: string, body?: unknown, token?: string): Promise<T> => {
    let res: Response;
    try {
      res = await fetchImpl(`${baseUrl}/api${path}`, {
        method,
        headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new OfflineError();
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`);
    return data as T;
  };
  return {
    get: (path, token) => request("GET", path, undefined, token),
    post: (path, body, token) => request("POST", path, body, token),
  };
}

export const api = createApi();
