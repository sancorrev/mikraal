/** Where the calendar is. Only opaque ids and dates in the address, never a title nor a name. */
export const CALENDAR = "/calendario";
export const CALENDAR_MONTH = `${CALENDAR}/mes`;
export const CALENDAR_LINK = `${CALENDAR}/enlace`;
export const activityPlace = (id: string) => `${CALENDAR}/${encodeURIComponent(id)}`;
export const signUpPlace = (id: string) => `${activityPlace(id)}/inscribir`;
/** What waits for an answer: an offered place, what the kraal signed up, or signing again. */
export const answerPlace = (id: string) => `${activityPlace(id)}/firmar`;
export const cancelPlace = (id: string, memberId: string) => `${activityPlace(id)}/cancelar/${encodeURIComponent(memberId)}`;
