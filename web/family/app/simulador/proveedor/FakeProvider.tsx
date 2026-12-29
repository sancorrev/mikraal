"use client";

import { useState } from "react";
import { fakeRequest } from "@/lib/fake/client";
import { ApiError } from "@/lib/http";

/**
 * A pretend provider, in Spanish because only the team sees it. Without mikraal's look on purpose: the real pages are
 * Keycloak's (infra/local/keycloak/extension) and this must not be taken for them. It asks for no password.
 */
export function FakeProvider({ signUp }: { signUp: boolean }) {
  const [problem, setProblem] = useState<string>();
  const send = async (form: FormData) => {
    setProblem(undefined);
    try {
      await fakeRequest("POST", signUp ? "/v1/access/sign-up" : "/v1/access/sign-in", { email: form.get("email") });
      location.assign("/entrando");
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setProblem(code === "invalid-credentials" ? "No hay ninguna cuenta con ese correo." : code === "invalid-data" ? "Ese correo no vale." : "Ha fallado.");
    }
  };
  return (
    <main style={{ padding: 24, display: "grid", gap: 16, font: "16px/1.5 system-ui" }}>
      <h1 style={{ fontSize: 20 }}>Proveedor de mentira: {signUp ? "crear cuenta" : "entrar"}</h1>
      <p>Solo con datos inventados. Las páginas de verdad son las de Keycloak. Prueba con carla.molina@example.com.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(new FormData(e.currentTarget));
        }}
        style={{ display: "grid", gap: 12 }}
      >
        <label htmlFor="email">Correo</label>
        <input id="email" name="email" type="email" autoComplete="off" required style={{ padding: 12, border: "1px solid", font: "inherit" }} />
        {problem && <p role="alert">{problem}</p>}
        <button type="submit" style={{ padding: 12, border: "1px solid", font: "inherit" }}>Seguir</button>
      </form>
      <a href="/">Volver a la app</a>
    </main>
  );
}
