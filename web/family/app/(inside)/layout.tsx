import { InsideProvider } from "@/components/inside/InsideProvider";

/** Every screen of the app after signing in: who is here and in which group, asked once. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <InsideProvider>{children}</InsideProvider>;
}
