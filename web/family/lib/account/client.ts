import { commonApi } from "../common-api";
import type { Account, MyAccount } from "./types";

/** changeMyData, as in the contract. */
export const accountApi: MyAccount = {
  change: (change) => commonApi<Account>("PATCH", "/v1/accounts/me", change),
};
