import { RenewalProvider } from "./RenewalProvider";

/** Every step of 32 shares what the server said of the renewal, asked once and again on coming back to it. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RenewalProvider>{children}</RenewalProvider>;
}
