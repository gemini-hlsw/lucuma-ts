# GPP Admin UI

The internal Admin interface for editing program administrative information
(Shortcut epic [5747](https://app.shortcut.com/lucuma/epic/5747), GPP design
doc chapter 11). Five views:

- **Programs** (sc-9090) — administrative parameters of accepted programs:
  class, ToO, contact scientists, active period, time awards, private note.
- **Proposals** (sc-9092) — review Director's Time / Poor Weather proposals;
  accepting applies the time award. Each selection runs the conflict
  (sc-9243) and archive-duplication (sc-9244) checks.
- **Change Requests** (sc-9094) — approve/deny PI configuration-change
  requests, grouped by program, with the same two checks.
- **Users** (sc-9096) — assign staff & NGO roles via SSO `addRole` /
  `deleteRole` (sc-8978).
- **Calls for Proposals** (sc-9098) — create & edit calls.

Two GraphQL services back one Apollo client (split on the operation's
`clientName` context): the **ODB** (programs, proposals, change requests,
calls) and **SSO** (the user roster and role mutations). Both schemas are
codegen-typed from the published `@gemini-hlsw/lucuma-odb-schemas` package
(the `/odb` and `/sso` exports). The sc-9244 duplication check reads the
archive search the ODB stores per observation, and asks the ODB to re-run it
(sc-11169).

```bash
pnpm admin-ui dev        # dev server (proxies /odb and /sso-graphql to dev services)
pnpm admin-ui codegen    # regenerate ODB types (required after GraphQL edits)
pnpm admin-ui test       # Vitest in Chromium
pnpm admin-ui build      # typecheck + production bundle
```

Deploys to Firebase Hosting on merge to `main` (the `resource-ui` pattern),
via the `admin-changes` / `deploy-admin` CI jobs. The Firebase site,
`admin-ui-dev` GitHub environment, and `.firebaserc` site ids still need to
be provisioned before the deploy job can succeed.
