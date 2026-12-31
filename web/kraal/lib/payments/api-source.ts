import { body, type KraalApi } from "../api/client";
import type { ControlDesk, FeeDesk, LedgerDesk, PaymentDesk, PlanDesk, TreasuryDesk } from "./types";

const of = (id: string) => ({ path: { id } });

/** `openLink` brings a file from its link, which is used at once and forgotten. */
export function apiPayments(api: KraalApi, openLink: (link: string) => Promise<Blob>): PaymentDesk {
  return {
    summary: (signal) => body(api.GET("/v1/kraal/payments-summary", { signal })),
    list: (query, signal) => body(api.GET("/v1/kraal/payments", { params: { query }, signal })),
    one: (id, signal) => body(api.GET("/v1/kraal/payments/{id}", { params: of(id), signal })),
    members: async (signal) => (await body(api.GET("/v1/kraal/payment-members", { signal }))).members,
    ask: (payment) => body(api.POST("/v1/kraal/payments", { body: payment })),
    verify: (id, proofId) => body(api.POST("/v1/kraal/payments/{id}/verify", { params: of(id), body: { proofId } })),
    reject: (id, proofId, familyMessage) => body(api.POST("/v1/kraal/payments/{id}/reject", { params: of(id), body: { proofId, familyMessage } })),
    cancel: (id) => body(api.POST("/v1/kraal/payments/{id}/cancel", { params: of(id) })),
    settleRefund: (id, outcome) => body(api.POST("/v1/kraal/payments/{id}/refund", { params: of(id), body: { outcome } })),
    receipt: async (id) => (await body(api.GET("/v1/kraal/payments/{id}/receipt", { params: of(id), parseAs: "blob" }))) as unknown as Blob,
    openProof: async (id, proofId) => openLink((await body(api.GET("/v1/kraal/payments/{id}/proofs/{proofId}/link", { params: { path: { id, proofId } } }))).url),
  };
}

export function apiFees(api: KraalApi): FeeDesk {
  return {
    list: async (signal) => (await body(api.GET("/v1/kraal/fees", { signal }))).fees,
    preview: (terms, signal) => body(api.POST("/v1/kraal/fees/preview", { body: terms, signal })),
    create: (fee) => body(api.POST("/v1/kraal/fees", { body: fee })),
    close: (id, cancelUnpaid) => body(api.POST("/v1/kraal/fees/{id}/close", { params: of(id), body: { cancelUnpaid } })),
  };
}

export function apiPlans(api: KraalApi): PlanDesk {
  return {
    list: async (signal) => (await body(api.GET("/v1/kraal/payment-plans", { signal }))).plans,
    adjust: (id, adjustment) => body(api.PUT("/v1/kraal/payment-plans/{id}", { params: of(id), body: adjustment })),
    confirm: (id, version) => body(api.POST("/v1/kraal/payment-plans/{id}/confirm", { params: of(id), body: { version } })),
  };
}

export function apiTreasury(api: KraalApi): TreasuryDesk {
  return {
    current: (signal) => body(api.GET("/v1/kraal/treasury-settings", { signal })),
    changeAccount: (id, account) => body(api.PUT("/v1/kraal/treasury-settings/accounts/{id}", { params: of(id), body: account })),
    changeDiscount: (discount) => body(api.PUT("/v1/kraal/treasury-settings/sibling-discount", { body: discount })),
  };
}

export function apiControl(api: KraalApi): ControlDesk {
  return {
    board: (query, signal) => body(api.GET("/v1/kraal/payment-board", { params: { query }, signal })),
    file: async (query) => (await body(api.GET("/v1/kraal/payment-board/file", { params: { query }, parseAs: "blob" }))) as unknown as Blob,
    mark: async (payments) => void (await body(api.POST("/v1/kraal/payments/by-hand", { body: payments }))),
    undo: (id, reason) => body(api.POST("/v1/kraal/payments/{id}/undo", { params: of(id), body: { reason } })),
  };
}

export function apiLedger(api: KraalApi): LedgerDesk {
  return {
    of: (roundId, signal) => body(api.GET("/v1/kraal/ledger", { params: { query: { roundId } }, signal })),
    record: async (movement) => void (await body(api.POST("/v1/kraal/ledger/movements", { body: movement }))),
    voidOne: async (id, reason) => void (await body(api.POST("/v1/kraal/ledger/movements/{id}/void", { params: of(id), body: { reason } }))),
  };
}
