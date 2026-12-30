import type { FileUpload } from "../documents/types";
import { familyApi, familyFile } from "../family-api";
import type { PaymentDetail, Payments, PaymentsOverview } from "./types";

const PAYMENTS = "/v1/family/payments";
const payment = (id: string) => `${PAYMENTS}/${encodeURIComponent(id)}`;
const proof = (id: string, proofId: string) => `${payment(id)}/proofs/${encodeURIComponent(proofId)}`;

/** listMyPayments, viewMyPayment and what a family does with a payment, as in the contract. */
export const paymentsApi: Payments = {
  overview: (memberId) => familyApi<PaymentsOverview>("GET", memberId ? `${PAYMENTS}?${new URLSearchParams({ memberId })}` : PAYMENTS),
  view: (id) => familyApi<PaymentDetail>("GET", payment(id)),
  startProof: (id, file) => familyApi<FileUpload>("POST", `${payment(id)}/proofs`, file),
  sendProof: (id, proofId) => familyApi<PaymentDetail>("POST", `${proof(id, proofId)}/send`),
  proofLink: (id, proofId) => familyApi<{ url: string; expiresAt: string }>("GET", `${proof(id, proofId)}/link`),
  receipt: (id) => familyFile(`${payment(id)}/receipt`),
  acknowledgeAccount: (accountId) => familyApi<void>("POST", `/v1/family/group-accounts/${encodeURIComponent(accountId)}/acknowledge`),
};
