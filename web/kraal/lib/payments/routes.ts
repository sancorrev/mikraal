/** Where the payments live. */
export const PAYMENTS = "/pagos";
export const PROOFS = `${PAYMENTS}/justificantes` as const;
export const PLANS = `${PAYMENTS}/planes` as const;
export const FEES = `${PAYMENTS}/cuotas` as const;
export const NEW_FEE = `${FEES}/nueva` as const;
export const ACCOUNT = `${PAYMENTS}/cuenta` as const;
/** Where the provider sends back whoever is going to change the account, after signing in again. */
export const CHANGE_ACCOUNT = `${ACCOUNT}/cambiar` as const;
export const paymentHref = (id: string) => `${PAYMENTS}/${id}`;
export const proofHref = (paymentId: string) => `${PROOFS}/${paymentId}`;
export const feeHref = (id: string) => `${FEES}/${id}`;
