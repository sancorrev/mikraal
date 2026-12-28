/**
 * The device's time zone. It should be the group's (there are groups in the Canaries), but the contract does not
 * give it yet: see S200 in docs/decisiones-abiertas.md.
 */
export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
