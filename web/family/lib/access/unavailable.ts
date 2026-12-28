import { ApiError } from "../http";
import type { Access } from "./types";

const unavailable = () => Promise.reject(new ApiError("unavailable", 0));

/** Until D8 is decided there is no real way to create an account or sign in from these screens. */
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
