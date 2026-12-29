import { OnlyFor } from "./OnlyFor";

/** A page for whoever manages families and documents (`managesFamilies`). */
export const OnlyManagers = ({ children }: { children: React.ReactNode }) => <OnlyFor destination="families">{children}</OnlyFor>;
