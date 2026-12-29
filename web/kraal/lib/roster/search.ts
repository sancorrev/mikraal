const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es");

/** Whether somebody is the one looked for: every word written starts one of their names, with or without accents. */
export function isNamed({ name, surnames }: { name: string; surnames: string }, written: string): boolean {
  const names = plain(`${name} ${surnames}`).split(/[\s-]+/);
  return plain(written)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => names.some((one) => one.startsWith(word)));
}
