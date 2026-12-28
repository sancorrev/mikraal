import { ApiError } from "../http";
import type { Access } from "./types";

const unavailable = () => Promise.reject(new ApiError("unavailable", 0));

/** Until the identity provider is connected (D8: its own pages, reached by redirect) nobody can sign in for real. */
export const unavailableAccess: Access = {
  state: () => Promise.resolve({ stage: "anonymous" }),
  terms: unavailable,
  signIn: unavailable,
  signUp: unavailable,
  verifyEmail: unavailable,
  resendCode: unavailable,
  saveDetails: unavailable,
  signOut: () => Promise.resolve(),
};
