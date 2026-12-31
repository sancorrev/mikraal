package app.mikraal.groups.internal;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;

import app.mikraal.access.api.Accounts;
import app.mikraal.groups.api.AccountImpact;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Groups;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;

/** {@link AccountImpact}: each group on its own, as if the account had it open. */
final class AccountImpactJdbc implements AccountImpact {

    private final ModuleDb db;
    private final Reads reads;
    private final Families families;
    private final Groups groups;
    private final Accounts accounts;
    private final WithdrawalsJdbc withdrawals;

    AccountImpactJdbc(ModuleDb db, Reads reads, Families families, Groups groups, Accounts accounts, WithdrawalsJdbc withdrawals) {
        this.db = db;
        this.reads = reads;
        this.families = families;
        this.groups = groups;
        this.accounts = accounts;
        this.withdrawals = withdrawals;
    }

    @Override
    public List<Group> mine() {
        UUID account = DocumentAccess.account();
        Map<UUID, Set<UUID>> links = accounts.myLinks().stream()
                .collect(Collectors.groupingBy(Accounts.Link::tenantId, TreeMap::new, Collectors.mapping(Accounts.Link::personId, Collectors.toSet())));
        List<Group> r = new ArrayList<>();
        links.forEach((tenant, me) -> r.add(CurrentContext.with(Context.ofAccount(account, tenant), () -> group(account, tenant, me))));
        r.sort(Comparator.comparing(Group::name));
        return r;
    }

    private Group group(UUID account, UUID tenant, Set<UUID> me) {
        List<Families.Managed> people = families.managedPeople();
        return db.tx().inGroup(() -> new Group(tenant, groups.name(tenant).orElse(""),
                people.stream().map(p -> new Person(p.id(), p.name(), p.isMe(), withdrawals.current(p.id()).isPresent(), !p.isMe() && alone(account, p.id())))
                        .toList(), onlyCoordinator(account, me)));
    }

    private boolean alone(UUID account, UUID member) {
        Set<UUID> others = new HashSet<>(reads.guardians(member).stream().map(Reads.CurrentGuardian::guardianId).toList());
        others.add(member);
        return accounts.accountsOfPeople(others).values().stream().allMatch(account::equals);
    }

    private boolean onlyCoordinator(UUID account, Set<UUID> me) {
        Timestamp now = reads.now();
        List<UUID> holding = db.jdbc().sql("""
                select person_id from position where type = 'group-coordinator' and valid_from <= ? and (valid_to is null or valid_to > ?)""")
                .params(now, now).query(UUID.class).list();
        return holding.stream().anyMatch(me::contains) && accounts.accountsOfPeople(holding).values().stream().allMatch(account::equals);
    }
}
