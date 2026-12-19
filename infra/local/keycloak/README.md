# Local Keycloak

`mikraal-realm.json` is imported when `make up` starts. LOCAL ONLY (D4: the production provider is still to be
decided and the backend only speaks standard OIDC).

- Users: the accounts in `infra/local/seed/seed.yaml`, with the same id (`idp_subject`). A test checks that they
  match.
- Password for all of them: `SEED_PASSWORD` from `.env` (see `.env.example`). Those with a position also have the
  second factor with the `SEED_TOTP` secret.
- Client `mikraal-app`: authorization code with PKCE, for the app and the web.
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
  all of a person's sessions.
- Email verification is required; emails go to Mailpit (http://localhost:8025).
