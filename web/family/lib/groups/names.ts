/** Generic starts of group names, left out on the result cards of 06 («Brezo 214», not «Grupo Scout Brezo 214»). */
const PREFIXES = [/^grupo scouts? /i, /^agrupament escolta /i, /^agrupament /i, /^eskaut taldea /i, /^taldea /i];

export function shortName(name: string) {
  for (const prefix of PREFIXES) if (prefix.test(name)) return name.replace(prefix, "");
  return name;
}

/** What goes in the square of a result: the group's number, or two initials if it has none. */
export function badge(name: string) {
  const number = name.match(/(\d+)\s*$/)?.[1];
  if (number) return number;
  return shortName(name).split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}
