package app.mikraal.access.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Tuple;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.EventConsumer;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.EventReceived;
import app.mikraal.platform.outbox.Outbox;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/**
 * Package 03. Applies in access what groups decides: links the account to the person when an invitation is accepted and
 * leaves the permissions (OpenFGA) exactly as the current rights. Idempotent: repeating an event changes nothing.
 */
class LinksAndRights implements EventConsumer {

    static final String GUARDIAN_LINKED = "groups.guardian-linked.v1";
    static final String HOLDER_LINKED = "groups.holder-linked.v1";
    static final String RIGHTS_CHANGED = "groups.guardian-rights-changed.v1";
    static final String MEMBER_REGISTERED = "groups.member-registered.v1";
    static final String SECTION_CHANGED = "groups.member-section-changed.v1";
    static final String PERSON_WITHDRAWN = "groups.person-withdrawn.v1";

    private final ModuleDb db;
    private final Outbox outbox;
    private final Permissions permissions;
    private final Clock clock;

    LinksAndRights(ModuleDb db, Outbox outbox, Permissions permissions, Clock clock) {
        this.db = db;
        this.outbox = outbox;
        this.permissions = permissions;
        this.clock = clock;
    }

    @Override
    public String name() {
        return "access.links-and-rights";
    }

    @Override
    public Set<String> types() {
        return Set.of(GUARDIAN_LINKED, HOLDER_LINKED, RIGHTS_CHANGED, MEMBER_REGISTERED, SECTION_CHANGED, PERSON_WITHDRAWN);
    }

    @Override
    public ModuleDb module() {
        return db;
    }

    @Override
    public void process(EventReceived event) {
        JsonNode d = event.data();
        UUID tenant = event.tenantId();
        if (d.hasNonNull("accountId") && deleted(uuid(d, "accountId"))) {
            // Accepted an invitation and deleted the account before this arrived: nothing to link.
            return;
        }
        switch (event.type()) {
            case GUARDIAN_LINKED -> {
                UUID account = uuid(d, "accountId");
                UUID person = uuid(d, "personId");
                FgaObject who = FgaObject.account(account);
                for (JsonNode e : d.get("members")) {
                    UUID member = uuid(e, "memberId");
                    structure(tenant, member, e.path("sectionId"));
                    permissions.grant(List.of(Tuple.of(who, Relations.GUARDIAN, FgaObject.member(member))));
                    keepRights(account, member, rights(e));
                }
                link(tenant, account, person, "guardian");
            }
            case HOLDER_LINKED -> {
                UUID account = uuid(d, "accountId");
                UUID person = uuid(d, "personId");
                structure(tenant, person, d.path("sectionId"));
                permissions.grant(List.of(Tuple.of(FgaObject.account(account), Relations.HOLDER, FgaObject.member(person))));
                link(tenant, account, person, "holder");
            }
            case RIGHTS_CHANGED -> {
                // If the guardian has no account yet, there are no permissions to touch: they will come with guardian-linked.
                accountOf(tenant, uuid(d, "guardianPersonId"))
                        .ifPresent(account -> keepRights(account, uuid(d, "memberId"), rights(d)));
            }
            case MEMBER_REGISTERED -> structure(tenant, uuid(d, "memberId"), d.path("sectionId"));
            case SECTION_CHANGED -> {
                // First out of the previous section: its kraal must not go on seeing the member (package 10).
                UUID member = uuid(d, "memberId");
                permissions.withdraw(List.of(section(uuid(d, "previousSectionId"), member)));
                permissions.grant(List.of(section(uuid(d, "sectionId"), member)));
            }
            case PERSON_WITHDRAWN -> {
                // The kraal loses the health data and every review; the record stays for the secretary and the group
                // coordination. The guardians and the holder keep their rights over their own data (package 10).
                UUID member = uuid(d, "memberId");
                FgaObject group = FgaObject.group(tenant);
                permissions.withdraw(List.of(section(uuid(d, "sectionId"), member),
                        Tuple.of(group, Relations.GROUP, FgaObject.member(member))));
                permissions.grant(List.of(Tuple.of(group, Relations.FORMER_GROUP, FgaObject.member(member))));
            }
            default -> throw new IllegalArgumentException(event.type());
        }
    }

    /** Grants the rights in the list and removes the rest: removing is what cannot be left half done. */
    private void keepRights(UUID account, UUID member, Set<String> rights) {
        FgaObject who = FgaObject.account(account);
        FgaObject object = FgaObject.member(member);
        List<Tuple> grant = new ArrayList<>();
        List<Tuple> withdraw = new ArrayList<>();
        for (Map.Entry<String, String> e : Relations.OF_RIGHT.entrySet()) {
            (rights.contains(e.getKey()) ? grant : withdraw).add(Tuple.of(who, e.getValue(), object));
        }
        permissions.withdraw(withdraw);
        permissions.grant(grant);
    }

    private static Tuple section(UUID section, UUID member) {
        return Tuple.of(FgaObject.section(section), Relations.SECTION, FgaObject.member(member));
    }

    /** Without a current section the member left the group: linking an account does not bring the kraal back to them. */
    private void structure(UUID tenant, UUID member, JsonNode section) {
        if (section == null || !section.isString()) {
            return;
        }
        permissions.grant(List.of(Tuple.of(FgaObject.group(tenant), Relations.GROUP, FgaObject.member(member)),
                section(UUID.fromString(section.asString()), member)));
    }

    private void link(UUID tenant, UUID account, UUID person, String as) {
        UUID link = UUID.nameUUIDFromBytes((account + "/" + person).getBytes(StandardCharsets.UTF_8));
        int created = db.jdbc().sql("""
                insert into account_person (id, tenant_id, account_id, person_id, valid_from) values (?, ?, ?, ?, ?)
                on conflict do nothing""")
                .params(link, tenant, account, person, Timestamp.from(clock.instant())).update();
        if (created == 1) {
            outbox.publish(Event.of("access.account-linked.v1",
                    Map.of("accountId", account, "personId", person, "as", as)));
        }
    }

    private boolean deleted(UUID account) {
        return db.jdbc().sql("select exists (select 1 from account where id = ? and deleted_at is not null)").param(account)
                .query(Boolean.class).single();
    }

    private Optional<UUID> accountOf(UUID tenant, UUID person) {
        Timestamp now = Timestamp.from(clock.instant());
        return db.jdbc().sql("""
                select account_id from account_person where tenant_id = ? and person_id = ?
                and valid_from <= ? and (valid_to is null or valid_to > ?)""")
                .params(tenant, person, now, now).query(UUID.class).optional();
    }

    private static Set<String> rights(JsonNode n) {
        Set<String> r = new HashSet<>();
        n.get("rights").forEach(x -> r.add(x.asString()));
        return r;
    }

    private static UUID uuid(JsonNode n, String field) {
        return UUID.fromString(n.get(field).asString());
    }
}
