package app.mikraal.treasury.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.navigation.Entry;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.access.api.Forbidden;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Package 13. Who may do what with payments, always asked before opening a transaction. And which day it is in the group. */
class TreasuryAccess {

    /** Who opens the payments in the kraal web: whoever handles the group's money. */
    static final Entry MANAGE = new Entry(Set.of(Relations.MANAGE_PAYMENTS), Set.of());

    /** Of the members the account follows, those it may pay for. */
    record Payer(UUID account, Map<UUID, NoticeAudiences.Mine> members, Set<UUID> withoutRight) {
        /** Not even that there is a payment is said without the right. */
        NoticeAudiences.Mine member(UUID id) {
            if (withoutRight.contains(id)) {
                throw new BusinessError("missing-right", 403, Map.of("right", "pay"));
            }
            NoticeAudiences.Mine m = members.get(id);
            if (m == null) {
                throw notFound();
            }
            return m;
        }
    }

    private final Permissions permissions;
    private final NoticeAudiences people;
    private final Groups groups;
    private final Clock clock;

    TreasuryAccess(Permissions permissions, NoticeAudiences people, Groups groups, Clock clock) {
        this.permissions = permissions;
        this.people = people;
        this.groups = groups;
        this.clock = clock;
    }

    static BusinessError notFound() {
        return new BusinessError("not-found", 404);
    }

    static BusinessError invalid(String... fields) {
        return new BusinessError("invalid-request", 400, Map.of("fields", List.of(fields)));
    }

    UUID manage() {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        if (!manages(account)) {
            throw new Forbidden();
        }
        return account;
    }

    boolean manages(UUID account) {
        return permissions.can(account, Relations.MANAGE_PAYMENTS, FgaObject.group(CurrentContext.tenantRequired()));
    }

    Payer payer() {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        CurrentContext.tenantRequired();
        List<NoticeAudiences.Mine> mine = people.mine();
        Set<Permissions.Check> yes = permissions.allowed(account, mine.stream().map(TreasuryAccess::check).toList());
        return new Payer(account,
                mine.stream().filter(m -> yes.contains(check(m))).collect(Collectors.toMap(NoticeAudiences.Mine::id, Function.identity())),
                mine.stream().filter(m -> !yes.contains(check(m))).map(NoticeAudiences.Mine::id).collect(Collectors.toSet()));
    }

    private static Permissions.Check check(NoticeAudiences.Mine m) {
        return new Permissions.Check(Relations.CAN_PAY, FgaObject.member(m.id()));
    }

    ZoneId zone() {
        return groups.timeZone(CurrentContext.tenantRequired()).orElseThrow();
    }

    LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), zone());
    }

    String groupName() {
        return groups.name(CurrentContext.tenantRequired()).orElseThrow();
    }
}
