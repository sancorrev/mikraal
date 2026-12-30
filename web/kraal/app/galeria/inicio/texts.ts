/** Texts of the proposal. They go to the catalogues with their package. */
export const TEXTS = {
  title: "Lo que falta en el inicio",
  invented: "Propuesta para los paquetes 12 y 13. Los eventos y las cuotas son inventados: el servidor todavía no los da.",

  events: "Próximos eventos",
  wholeGroup: "Todo el grupo",
  internal: "Solo lo ve el kraal",
  placesTaken: (taken: number, places: number) => `${taken} de ${places} plazas`,
  unsigned: (count: number) => `${count} sin firmar`,
  unpaid: (count: number) => `${count} sin pagar`,
  inQueue: (count: number) => `${count} en lista de espera`,
  allSet: "Todo firmado",
  remind: (count: number) => (count === 1 ? "Recordar a 1 familia" : `Recordar a ${count} familias`),
  offer: "Ofrecer plaza",
  notify: "Avisar a las familias",
  open: "Abrir",
  openOne: (name: string) => `Abrir ${name}`,

  fees: "Cuotas de la ronda",
  collected: (amount: string, total: string) => `Cobrado ${amount} de ${total}`,
  overdue: "Fuera de plazo",
  toReview: "Justificantes por revisar",
  onTime: "En plazo",
  ofMembers: (count: number) => (count === 1 ? "1 educando" : `${count} educandos`),
  reviewReceipts: "Revisar justificantes",
  remindOverdue: "Recordar fuera de plazo",
} as const;
