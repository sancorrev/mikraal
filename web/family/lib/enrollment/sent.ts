import type { Enrollment } from "./types";

/**
 * The application just sent, kept in memory only for 14 to show it without asking again. On a reload, 14
 * asks the server for this account's applications.
 */
let lastSent: Enrollment | undefined;

export const rememberSent = (e: Enrollment) => {
  lastSent = e;
};
export const recallSent = () => lastSent;
