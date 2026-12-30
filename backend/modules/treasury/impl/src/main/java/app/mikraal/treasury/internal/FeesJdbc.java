package app.mikraal.treasury.internal;

import app.mikraal.groups.api.BillableMembers;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.Fees;
import app.mikraal.treasury.api.TreasurySettings;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/** Package 13. The payments set up for many. */
class FeesJdbc implements Fees {

    private static final int MAX_PARTS = 12;
    /** From here on the discount is the same. */
    private static final int MANY_SIBLINGS = 2;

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
            return new Fee(f.id(), f.title(), f.amountCents(), f.allSections(),
                    f.sections().stream().map(sections::get).filter(Objects::nonNull).map(PaymentManagementJdbc::section).toList(),
                    rounds.getOrDefault(f.round(), ""),
                    instalments(f.dueDates(), FeeCalculator.split(f.amountCents(), f.dueDates().size())), f.siblingDiscount(), f.status(), t.members(), t.asked(), t.paid(), f.createdAt());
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
    public Preview preview(Terms asked) {
        access.manage();
        Terms terms = wellFormed(asked);
        makesSense(terms);
        List<UUID> ids = groups.current().stream().filter(m -> terms.allSections() || terms.sectionIds().contains(m.section().id()))
                .map(BillableMembers.Member::id).toList();
        TreasurySettings.SiblingDiscount discount = db.tx().readOnly(settings::discount);
        if (!terms.siblingDiscount() || discount.threeOrMorePercent() == 0) {
            return new Preview(ids.size(), List.of(share(terms, 0, ids.size(), 0)));
        }
        Map<UUID, Set<UUID>> siblings = groups.siblings(ids);
        Map<Integer, Long> members = ids.stream()
                .collect(Collectors.groupingBy(id -> Math.min(siblings.getOrDefault(id, Set.of()).size(), MANY_SIBLINGS), Collectors.counting()));
        return new Preview(ids.size(), IntStream.rangeClosed(0, MANY_SIBLINGS).mapToObj(n -> share(terms, n, members.getOrDefault(n, 0L).intValue(),
                FeeCalculator.percent(n, discount.twoPercent(), discount.threeOrMorePercent()))).toList());
    }

    private static Share share(Terms terms, int siblings, int members, int percent) {
        List<Integer> amounts = FeeCalculator.parts(terms.amountCents(), percent, terms.dueDates().size()).stream()
                .map(FeeCalculator.Part::amountCents).toList();
        return new Share(siblings, members, amounts.stream().mapToInt(Integer::intValue).sum(), instalments(terms.dueDates(), amounts));
    }

    private static List<Instalment> instalments(List<LocalDate> days, List<Integer> amounts) {
        return IntStream.range(0, days.size()).mapToObj(i -> new Instalment(i + 1, days.get(i), amounts.get(i))).toList();
    }

    private static Terms wellFormed(Terms t) {
        PaymentManagementJdbc.amount(t.amountCents(), "amountCents");
        List<UUID> sections = t.sectionIds() == null ? List.of() : t.sectionIds();
        if (sections.contains(null) || t.allSections() != sections.isEmpty() || Set.copyOf(sections).size() != sections.size()) {
            throw TreasuryAccess.invalid("sectionIds");
        }
        List<LocalDate> days = t.dueDates();
        if (days == null || days.isEmpty() || days.size() > MAX_PARTS || days.contains(null) || days.size() > t.amountCents()) {
            throw TreasuryAccess.invalid("dueDates");
        }
        return new Terms(t.amountCents(), t.allSections(), sections, days, t.siblingDiscount());
    }

    /** From today on, in order, and with sections of this group. */
    private void makesSense(Terms t) {
        LocalDate last = null;
        LocalDate today = access.today();
        for (LocalDate d : t.dueDates()) {
            PaymentManagementJdbc.dueDate(d, today, "dueDates");
            if (last != null && !d.isAfter(last)) {
                throw TreasuryAccess.invalid("dueDates");
            }
            last = d;
        }
        if (people.sections(t.sectionIds()).size() != t.sectionIds().size()) {
            throw TreasuryAccess.invalid("sectionIds");
        }
    }

    @Override
    public Fee create(NewFee f) {
        UUID account = access.manage();
        if (f.id() == null) {
            throw TreasuryAccess.invalid("id");
        }
        String title = PaymentManagementJdbc.title(f.title());
        Terms terms = wellFormed(new Terms(f.amountCents(), f.allSections(), f.sectionIds(), f.dueDates(), f.siblingDiscount()));
        List<UUID> sections = terms.sectionIds();
        List<LocalDate> days = terms.dueDates();
        NewFee clean = new NewFee(f.id(), title, f.amountCents(), f.allSections(), sections, days, f.siblingDiscount());
        if (db.tx().readOnly(() -> known(clean))) {
            return view(f.id());
        }
        makesSense(terms);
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
