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

/** Who has paid: everything, or with the id of what it is looked at by. */
export const CONTROL = `${PAYMENTS}/quien-ha-pagado` as const;
export const controlHref = (sourceId: string | undefined) => (sourceId ? `${CONTROL}/${sourceId}` : CONTROL);
export const payerHref = (memberId: string) => `${CONTROL}/persona/${memberId}`;
export const LEDGER = `${PAYMENTS}/ingresos-y-gastos` as const;
