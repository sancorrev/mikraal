import { FAKE_DATA } from "../config";
import { FAKE_SERVER, fakeSend } from "../fake/send";
import { createKraalApi, type KraalApi } from "./client";
import { createTransport, type Send } from "./transport";

const send: Send = (request) => fetch(request);

/** The API of this build: the real one, or the fake server in local builds. */
export const api: KraalApi = createKraalApi(
  createTransport({ send: FAKE_DATA ? fakeSend(send) : send }),
  FAKE_DATA ? FAKE_SERVER : "",
);
