/** Where the activities live. */
export const ACTIVITIES = "/actividades";
export const NEW_ACTIVITY = `${ACTIVITIES}/nueva` as const;
export const activityHref = (id: string) => `${ACTIVITIES}/${id}`;
export const editActivityHref = (id: string) => `${ACTIVITIES}/${id}/editar`;
