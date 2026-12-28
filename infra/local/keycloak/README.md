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
  details") and, once verified, for a password of at least 12 characters. The link to verify lasts 60 minutes and the one to
  recover the password, 30 (S243).
- A refresh token works once. **How long a session lasts is decided by the backend** (`mikraal.web-session` in
  `application.yaml`, S192): the family app, 30 days; the kraal web, 2 hours without use and 10 hours at most. The realm
  keeps the person for 31 days, only so as not to end it before. `bruno` keeps its own shorter one.
- That the provider remembers the person does not open the kraal web: the backend sends `prompt=login` and `max_age=0`,
  and checks in the token (`auth_time`, `amr`) that password and second factor have just been asked for.

## Mikraal's pages and emails (`extension/`)

A small Keycloak extension, built by Gradle as `:keycloak-extension` into one jar that `make up` mounts in
`/opt/keycloak/providers`. The backend does not know it exists: it keeps speaking standard OIDC.

- `src/main/resources/theme/mikraal`: templates and texts of the pages (`login`) and the emails (`email`). A page without a
  template of ours still gets our frame, through `registrationLayout` in `template.ftl`.
- `tools/generate.mjs`: colours, spacing, fonts, logo and components come from `docs/diseno` and from the family app's own
  CSS. **Nothing generated is committed**: it is made on each build, so there is no second copy to go out of date. It needs Node 22
  or later.
- Texts: ours are only in Spanish; Keycloak's are used in Catalan and Basque. Valencian falls to Catalan and anything to
  Spanish: Keycloak ends in English, so the build puts the Spanish texts in the place of the English ones.
- `SignUpForm` and `ConfirmEmail`: signing up shows the same whether the email has an account or not, in the same time, and
  its owner gets an email that says so (S241).
- `QuietEmailTemplates`: at most five emails an hour for each address and kind, 40 seconds apart. What goes over is not
  sent, and the page does not say it. Emails are sent after answering.

The realm has its own flows for signing up and recovering (`mikraal registration`, `mikraal reset credentials`). Recovering
also asks for the second factor of whoever has one. The account console and the device flow are off: nobody uses them, and
their pages would be Keycloak's. Event logging is off because it writes emails.

To see a change: `make up` builds the jar, and then Keycloak has to be created again (see below).

### When updating Keycloak

The version is in three places, and a test fails if they differ: `backend/gradle/libs.versions.toml`,
`infra/local/compose.yml` and `LocalKeycloak.java`. The extension uses internal interfaces of Keycloak (it warns of it when it
starts), so they may change in any version:

1. Build and run `./gradlew :keycloak-extension:test :app:test --tests '*ProviderPagesTest'` from `backend/`. They find
   interfaces that have changed, new English texts without a Spanish one, and pages that are not ours.
2. Compare `theme/base/login` and `theme/base/email` of the new version with the previous one, template by template, for those
   we replace: new fields, other names. Also `resources/js/authChecker.js`, which `page.js` uses.
3. `BrowserHistoryHelper`: it writes a script before `</head>`. Ours says `</head >` so that it does not, and `page.js` does
   its job.
4. Run `pnpm e2e:real` from `web/`: it goes through the pages in a browser and compares them with the references.
5. The realm: new default flows, required actions or features that open pages nobody has looked at.

## Running the family app against the real backend

1. `.env` needs `KEYCLOAK_APP_SECRET` and `KEYCLOAK_KRAAL_SECRET`. A new one has them (`make up` copies `.env.example`);
   add the lines to an older one.
2. From the root: `make up && make seed`. Keycloak only imports the realm when it is created: if it was already there
   from before a change in the realm or in `extension/`, `docker compose -f infra/local/compose.yml --env-file .env up -d --force-recreate keycloak`.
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
