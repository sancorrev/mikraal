import { api, openLink } from "../api";
import { apiFees, apiPayments, apiPlans, apiTreasury } from "./api-source";
import type { FeeDesk, PaymentDesk, PlanDesk, TreasuryDesk } from "./types";

export const payments: PaymentDesk = apiPayments(api, openLink);
export const fees: FeeDesk = apiFees(api);
export const plans: PlanDesk = apiPlans(api);
export const treasury: TreasuryDesk = apiTreasury(api);
