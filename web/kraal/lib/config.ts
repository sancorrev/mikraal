/** True when this build uses the invented data. Never in production: next.config.ts refuses to build it. */
export const FAKE_DATA = process.env.NEXT_PUBLIC_MIKRAAL_DATA === "fake";
