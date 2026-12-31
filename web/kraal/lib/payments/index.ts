import { api, openLink } from "../api";
import { apiControl, apiFees, apiLedger, apiPayments, apiPlans, apiTreasury } from "./api-source";
import type { ControlDesk, FeeDesk, LedgerDesk, PaymentDesk, PlanDesk, TreasuryDesk } from "./types";

export const payments: PaymentDesk = apiPayments(api, openLink);
export const fees: FeeDesk = apiFees(api);
export const plans: PlanDesk = apiPlans(api);
export const treasury: TreasuryDesk = apiTreasury(api);
export const control: ControlDesk = apiControl(api);
export const ledger: LedgerDesk = apiLedger(api);
