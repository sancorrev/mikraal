# Local Keycloak

`mikraal-realm.json` is imported when `make up` starts. LOCAL ONLY (D4: the production provider is still to be
decided and the backend only speaks standard OIDC).

- Users: the accounts in `infra/local/seed/seed.yaml`, with the same id (`idp_subject`). A test checks that they
  match.
- Password for all of them: `SEED_PASSWORD` from `.env` (see `.env.example`). Those with a position also have the
  second factor with the `SEED_TOTP` secret.
- Client `mikraal-app`: authorization code with PKCE for the family app. Confidential: only the backend has its secret
  (`KEYCLOAK_APP_SECRET` from `.env`), and the only way back is `http://localhost:3000/v1/session/callback`.
- Client `mikraal-kraal`: the same for the kraal web, which signs in on its own (S191). Its secret is
  `KEYCLOAK_KRAAL_SECRET` and its only way back, `http://localhost:3001/v1/session/callback`.
- Client `bruno`: username and password (plus the code if there is a second factor). **It must not exist in any
  other environment**: it only lives in this file, which is never deployed.
- Tokens last 5 minutes and carry the `mikraal-api` audience and the session `sid`. Those of the `bruno` client
  last 30 minutes, so a long run of the collections does not have to refresh them.
- Only here, a TOTP code can be reused within its 30 seconds (`otpPolicyCodeReusable`): the three collections log
  in with the same people almost at the same time.

## Package 02

- Custom flows `mikraal browser` and `mikraal direct grant`: their authenticators declare `pwd` and `otp`, so the
  `amr` mapper says in the token whether the login used a second factor. Without them the claim is empty.
- Client `mikraal-backend` (secret `KEYCLOAK_BACKEND_SECRET` from `.env`): service account only, with
  `manage-users` and the `kc-admin-api` scope, which adds the admin API audience. The backend uses it to close
  all of a person's sessions, or the one of a browser when it signs out or when the kraal's ends.
- Email verification is required; emails go to Mailpit (http://localhost:8025).
- Sign-up asks only for the email (the user profile leaves the name to the administrator: the app asks for it in "Your
  details") and, once verified, for a password of at least 12 characters. The link in the email lasts 5 minutes.
- A refresh token works once. **How long a session lasts is decided by the backend** (`mikraal.web-session` in
  `application.yaml`, S192): the family app, 30 days; the kraal web, 2 hours without use and 10 hours at most. The realm
  keeps the person for 31 days, only so as not to end it before. `bruno` keeps its own shorter one.
- That the provider remembers the person does not open the kraal web: the backend sends `prompt=login` and `max_age=0`,
  and checks in the token (`auth_time`, `amr`) that password and second factor have just been asked for.

## Running the family app against the real backend

1. `.env` needs `KEYCLOAK_APP_SECRET` and `KEYCLOAK_KRAAL_SECRET`. A new one has them (`make up` copies `.env.example`);
   add the lines to an older one.
2. From the root: `make up && make seed`. Keycloak only imports the realm when it is created: if it was already there
   from before this change, `docker compose -f infra/local/compose.yml --env-file .env up -d --force-recreate keycloak`.
3. From `web/`: `pnpm install`, and then

   ```
   MIKRAAL_DATA=api MIKRAAL_API_URL=http://localhost:8080 pnpm dev
   ```

   It has to be port 3000 and `localhost`, not an IP address: it is the only origin the backend and Keycloak accept.
4. Open http://localhost:3000 in Chrome or Firefox. **Not in Safari**: it does not keep `Secure` cookies on plain http.
5. Sign in with a seed account (`ana.campos@example.com` and `SEED_PASSWORD`), or create one with a made-up
   `@example.com` address: its email is at http://localhost:8025.

`MIKRAAL_API_URL` is read when the app starts, not when it is built. Without `MIKRAAL_DATA=api` the app uses the invented
data and needs none of this. The tests that go this way: `pnpm e2e:real`, from `web/`, with port 3000 free.
