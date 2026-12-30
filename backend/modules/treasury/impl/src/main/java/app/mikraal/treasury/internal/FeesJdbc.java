package app.mikraal.treasury.internal;

import app.mikraal.groups.api.BillableMembers;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.Fees;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/** Package 13. The payments set up for many. */
class FeesJdbc implements Fees {

    private static final int MAX_PARTS = 12;

    private record Totals(int members, long asked, long paid) {
        static final Totals NONE = new Totals(0, 0, 0);
    }

    private final ModuleDb db;
    private final FeeBook book;
    private final TreasurySettingsJdbc settings;
    private final TreasuryAccess access;
    private final BillableMembers groups;
    private final NoticeAudiences people;
    private final Clock clock;

    FeesJdbc(ModuleDb db, FeeBook book, TreasurySettingsJdbc settings, TreasuryAccess access, BillableMembers groups, NoticeAudiences people,
             Clock clock) {
        this.db = db;
        this.book = book;
        this.settings = settings;
        this.access = access;
        this.groups = groups;
        this.people = people;
        this.clock = clock;
    }

    @Override
    public List<Fee> list() {
        access.manage();
        return views(db.tx().readOnly(book::fees));
    }

    private List<Fee> views(List<FeeBook.FeeRow> rows) {
        Map<UUID, Families.Section> sections = people.sections(rows.stream().flatMap(f -> f.sections().stream()).collect(Collectors.toSet()));
        Map<UUID, String> rounds = groups.roundNames(rows.stream().map(FeeBook.FeeRow::round).collect(Collectors.toSet()));
        Map<UUID, Totals> totals = db.tx().readOnly(() -> totals(rows.stream().map(FeeBook.FeeRow::id).toList()));
        return rows.stream().map(f -> {
            Totals t = totals.getOrDefault(f.id(), Totals.NONE);
            List<Integer> parts = FeeCalculator.split(f.amountCents(), f.dueDates().size());
            List<Instalment> instalments = new ArrayList<>();
            for (int i = 0; i < parts.size(); i++) {
                instalments.add(new Instalment(i + 1, f.dueDates().get(i), parts.get(i)));
            }
            return new Fee(f.id(), f.title(), f.amountCents(), f.allSections(),
                    f.sections().stream().map(sections::get).filter(Objects::nonNull).map(PaymentManagementJdbc::section).toList(),
                    rounds.getOrDefault(f.round(), ""), instalments, f.siblingDiscount(), f.status(), t.members(), t.asked(), t.paid(), f.createdAt());
        }).toList();
    }

    private Map<UUID, Totals> totals(Collection<UUID> fees) {
        Map<UUID, Totals> r = new HashMap<>();
        db.jdbc().sql("""
                select fee_id, count(distinct member_id), sum(amount_cents), coalesce(sum(verified_cents), 0)
                from payment where fee_id = any(?) and status <> 'cancelled' group by fee_id""").param(fees.toArray(UUID[]::new))
                .query((rs, n) -> r.put(rs.getObject(1, UUID.class), new Totals(rs.getInt(2), rs.getLong(3), rs.getLong(4)))).list();
        return r;
    }

    private Fee view(UUID id) {
        return views(List.of(db.tx().readOnly(() -> book.fee(id)).orElseThrow(TreasuryAccess::notFound))).getFirst();
    }

    @Override
    public Fee create(NewFee f) {
        UUID account = access.manage();
        if (f.id() == null) {
            throw TreasuryAccess.invalid("id");
        }
        String title = PaymentManagementJdbc.title(f.title());
        PaymentManagementJdbc.amount(f.amountCents(), "amountCents");
        List<UUID> sections = f.sectionIds() == null ? List.of() : f.sectionIds();
        if (sections.contains(null) || f.allSections() != sections.isEmpty() || Set.copyOf(sections).size() != sections.size()) {
            throw TreasuryAccess.invalid("sectionIds");
        }
        List<LocalDate> days = f.dueDates();
        if (days == null || days.isEmpty() || days.size() > MAX_PARTS || days.contains(null) || days.size() > f.amountCents()) {
            throw TreasuryAccess.invalid("dueDates");
        }
        NewFee clean = new NewFee(f.id(), title, f.amountCents(), f.allSections(), sections, days, f.siblingDiscount());
        if (db.tx().readOnly(() -> known(clean))) {
            return view(f.id());
        }
        LocalDate last = null;
        LocalDate today = access.today();
        for (LocalDate d : days) {
            PaymentManagementJdbc.dueDate(d, today, "dueDates");
            if (last != null && !d.isAfter(last)) {
                throw TreasuryAccess.invalid("dueDates");
            }
            last = d;
        }
        if (people.sections(sections).size() != sections.size()) {
            throw TreasuryAccess.invalid("sectionIds");
        }
        UUID round = groups.openRound().orElseThrow(PaymentManagementJdbc::noOpenRound).id();
        db.tx().inGroup(() -> {
            settings.required();
            book.lock();
            if (known(clean)) {
                return null;
            }
            UUID tenant = CurrentContext.tenantRequired();
            int created = db.jdbc().sql("""
                    insert into fee (id, tenant_id, round_id, title, amount_cents, all_sections, section_ids, sibling_discount, status,
                      created_by_account_id, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?) on conflict (id) do nothing""")
                    .params(f.id(), tenant, round, title, f.amountCents(), f.allSections(), sections.toArray(UUID[]::new), f.siblingDiscount(),
                            account, Timestamp.from(clock.instant())).update();
            if (created == 0) {
                throw conflict(); // The id exists in another group.
            }
            for (int i = 0; i < days.size(); i++) {
                db.jdbc().sql("insert into fee_instalment (tenant_id, fee_id, position, due_date) values (?, ?, ?, ?)")
                        .params(tenant, f.id(), i + 1, days.get(i)).update();
            }
            book.ask(book.fee(f.id()).orElseThrow(), groups.current(), account);
            return null;
        });
        return view(f.id());
    }

    private boolean known(NewFee f) {
        return book.fee(f.id()).map(r -> {
            if (!r.title().equals(f.title()) || r.amountCents() != f.amountCents() || !Set.copyOf(r.sections()).equals(Set.copyOf(f.sectionIds()))
                    || !r.dueDates().equals(f.dueDates()) || r.siblingDiscount() != f.siblingDiscount()) {
                throw conflict();
            }
            return true;
        }).orElse(false);
    }

    private static BusinessError conflict() {
        return new BusinessError("conflict", 409);
    }

    @Override
    public Fee close(UUID id, boolean cancelUnpaid) {
        UUID account = access.manage();
        db.tx().inGroup(() -> {
            book.lock();
            book.fee(id).orElseThrow(TreasuryAccess::notFound);
            db.jdbc().sql("update fee set status = 'closed', closed_at = ? where id = ? and status = 'active'")
                    .params(Timestamp.from(clock.instant()), id).update();
            if (cancelUnpaid) {
                book.cancelUnpaid(id, account);
            }
            return null;
        });
        return view(id);
    }
}
