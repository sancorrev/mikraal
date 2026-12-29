import { ApiError, request, requestFile } from "../http";
import { parseScenario, SCENARIO_COOKIE } from "./scenario";

function scenario() {
  const match = document.cookie.match(new RegExp(`(?:^|; )${SCENARIO_COOKIE}=([^;]*)`));
  return parseScenario(match?.[1]);
}

/** A call to the fake server, which lives in this same Next app and only in builds with fake data. */
export function fakeRequest<T>(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
): Promise<T> {
  if (scenario() === "sin-conexion") return Promise.reject(new ApiError("offline", 0));
  return request<T>(method, `/fake${path}`, body, headers);
}

/** The same, when the answer is a file. */
export function fakeRequestFile(path: string, headers?: Record<string, string>): Promise<Blob> {
  if (scenario() === "sin-conexion") return Promise.reject(new ApiError("offline", 0));
  return requestFile(`/fake${path}`, headers);
}
