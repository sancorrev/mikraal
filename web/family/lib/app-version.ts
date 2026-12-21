/**
 * The families app's version, and nothing else: it says neither the operating system nor the technology the app
 * is built with (contract: the AppVersion parameter, `Mikraal-App: 1.4.0`). Every /v1/family call carries it, so
 * the server can ask an old version, still open or kept on the phone, to update.
 */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0";

export const APP_VERSION_HEADER = "Mikraal-App";

/** The form the contract accepts: `1.4.0`, `1.4.0-beta.1`, `1.4.0+build.7`. */
export const APP_VERSION_FORM = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;
