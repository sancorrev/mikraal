const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es");

/** Whether a text is the one looked for: every word written starts one of its words, with or without accents. */
export function isFound(text: string, written: string): boolean {
  const words = plain(text).split(/[\s-]+/);
  return plain(written)
    .split(/\s+/)
    .filter(Boolean)
    .every((looked) => words.some((one) => one.startsWith(looked)));
}
