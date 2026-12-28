/**
 * Calls to our servers. Errors come as `application/problem+json` with a stable `code`; the text is the app's.
 * Never logs bodies: they can carry personal data.
 */
export class ApiError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(code);
  }
}

type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

async function send(method: HttpMethod, path: string, body?: unknown, headers?: Record<string, string>): Promise<Response> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new ApiError("offline", 0);
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiError("offline", 0);
  }
  if (!response.ok) {
    let code = "server";
    try {
      const problem = (await response.json()) as { code?: unknown };
      if (typeof problem.code === "string") code = problem.code;
    } catch {
      // Not a problem document: keep the generic code.
    }
    throw new ApiError(code, response.status);
  }
  return response;
}

export async function request<T>(method: HttpMethod, path: string, body?: unknown, headers?: Record<string, string>): Promise<T> {
  const response = await send(method, path, body, headers);
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

/** An answer that is a file, only in memory. */
export async function requestFile(path: string, headers?: Record<string, string>): Promise<Blob> {
  return (await send("GET", path, undefined, headers)).blob();
}
