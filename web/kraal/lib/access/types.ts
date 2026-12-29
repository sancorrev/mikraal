/** Where this browser is, as the server says it. */
export interface SessionState {
  isOpen: boolean;
  /** There was a session and it is over: it expired or was closed from another device. Told once. */
  hasEnded: boolean;
  /** The page the person was going to before signing in. Told once. */
  returnTo?: string;
}

/** The session of this browser. It lives in a cookie no script can see: here there is only what can be asked of it. */
export interface Access {
  state(signal?: AbortSignal): Promise<SessionState>;
  /** Leaves this web for the provider's pages, which send the person back to `/entrando`. */
  signIn(returnTo?: string): Promise<void>;
  /** This browser's session, and with it the one of the family app in the same browser (S211). */
  signOut(): Promise<void>;
  /** Every session of the account, this one too. */
  signOutEverywhere(): Promise<void>;
  /** The group this web works with. The server only accepts one the account belongs to. */
  chooseGroup(groupId: string): Promise<void>;
}
