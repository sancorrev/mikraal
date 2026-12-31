# Event schemas

One JSON schema (draft 2020-12) per type and version, named after the type: `access.account-created.v1.json`.
The schema describes the `data` field of the CloudEvents envelope; the platform sets the envelope (`specversion`,
`id`, `source`, `type`, `time`, `tenantid`, `schemaversion`).

- Publishing an event without a schema, or one that does not satisfy it, fails.
- An incompatible change is a new type (`.v2`); the previous one stays while there are consumers.
- Events never carry health data or more personal data than strictly needed: identifiers are better.

**Account events** (package 02): those about the account, unique across the platform, and not about a group.
Their schema carries `"x-scope": "account"` and the envelope carries `accountid` instead of `tenantid`. Any
other type without a group goes to `platform.event_errors`.

| Type | Package | Scope |
|---|---|---|
| `access.account-created.v1` | 02 | account |
| `groups.guardian-linked.v1` | 03 | group |
| `groups.holder-linked.v1` | 03 | group |
| `groups.guardian-rights-changed.v1` | 03 | group |
| `groups.member-came-of-age.v1` | 03 | group |
| `access.account-linked.v1` | 03 | group |
| `groups.member-registered.v1` | 03 | group |
| `groups.enrollment-submitted.v1` | 04 | group |
| `groups.enrollment-waitlisted.v1` | 04 | group |
| `groups.enrollment-admitted.v1` | 04 | group |
| `groups.enrollment-rejected.v1` | 04 | group |
| `groups.member-data-changed.v1` | 08 | group |
| `groups.update-period-opened.v1` | 08 | group |
| `groups.data-confirmed.v1` | 08 | group |
| `groups.round-opened.v1` | 10 | group |
| `groups.renewal-completed.v1` | 10 | group |
| `groups.person-withdrawn.v1` | 10 | group |
| `groups.member-section-changed.v1` | 10 | group |
| `activities.notice-sent.v1` | 11 | group |
| `access.sessions-closed.v1` | 11 | account |
| `activities.announcement-published.v1` | 11 | group |
| `activities.reading-confirmed.v1` | 11 | group |
| `groups.member-request-resolved.v1` | 11 | group |
| `groups.text-published.v1` | 11 | group |
| `groups.document-expiring.v1` | 11 | group |
| `groups.renewal-reminder-requested.v1` | 11 | group |
| `groups.update-reminder-requested.v1` | 11 | group |
| `treasury.payments-requested.v1` | 13 | group |
| `treasury.payment-verified.v1` | 13 | group |
| `treasury.payment-waived.v1` | 13 | group |
| `treasury.payment-rejected.v1` | 13 | group |
| `treasury.receipt-issued.v1` | 13 | group |
| `treasury.payment-no-longer-due.v1` | 13 | group |
| `treasury.payment-overdue.v1` | 13 | group |
| `treasury.refund-due.v1` | 13 | group |
| `treasury.payment-plan-proposed.v1` | 13 | group |
| `treasury.group-account-changed.v1` | 13 | group |
| `access.account-deleted.v1` | 14 | account |
| `groups.data-export-ready.v1` | 14 | group |
| `groups.rights-request-submitted.v1` | 14 | group |
| `groups.rights-request-due.v1` | 14 | group |
| `groups.rights-request-resolved.v1` | 14 | group |
| `groups.member-erased.v1` | 14 | group |
