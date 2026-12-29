/**
 * For every field of the health record: the browser neither keeps what is written to offer it later, nor sends it away to
 * check its spelling.
 */
export const PLAIN_TEXT = { autoComplete: "off", autoCorrect: "off", spellCheck: false } as const;
