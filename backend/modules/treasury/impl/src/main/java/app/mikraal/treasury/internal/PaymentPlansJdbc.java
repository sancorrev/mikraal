package app.mikraal.treasury.internal;

import app.mikraal.groups.api.BillableMembers;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.PaymentManagement;
import app.mikraal.treasury.api.PaymentPlans;
import app.mikraal.treasury.api.Payments;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Package 13. The plans of whoever comes in, until the treasury confirms them. */
class PaymentPlansJdbc implements PaymentPlans {

    private static final int MAX_REASON = 500;

    private final ModuleDb db;
    private final FeeBook book;
    private final TreasurySettingsJdbc settings;
    private final TreasuryAccess access;
    private final BillableMembers groups;
    private final PaymentManagementJdbc payments;
    private final Clock clock;

    PaymentPlansJdbc(ModuleDb db, FeeBook book, TreasurySettingsJdbc settings, TreasuryAccess access, BillableMembers groups,
                     PaymentManagementJdbc payments, Clock clock) {
        this.db = db;
        this.book = book;
        this.settings = settings;
        this.access = access;
        this.groups = groups;
        this.payments = payments;
        this.clock = clock;
    }

    @Override
    public List<Plan> toConfirm() {
        access.manage();
        return views(db.tx().readOnly(book::proposed));
    }

    @Override
    public Plan detail(UUID id) {
        access.manage();
        return view(id);
    }

    private Plan view(UUID id) {
        return views(List.of(db.tx().readOnly(() -> book.plan(id, false)).orElseThrow(TreasuryAccess::notFound))).getFirst();
    }

    private List<Plan> views(List<FeeBook.PlanRow> rows) {
        Set<UUID> ids = rows.stream().map(FeeBook.PlanRow::member).collect(Collectors.toSet());
        Map<UUID, PaymentManagement.Member> members = payments.members(ids);
        Map<UUID, Set<UUID>> siblings = groups.siblings(ids);
        Map<UUID, List<FeeBook.LineRow>> lines = db.tx().readOnly(() -> book.lines(rows.stream().map(FeeBook.PlanRow::id).toList()));
        return rows.stream().map(p -> {
            List<Line> l = lines.getOrDefault(p.id(), List.of()).stream().map(x -> new Line(x.id(), x.title(),
                    x.parts() > 1 ? new Payments.Instalment(x.position(), x.parts()) : null, x.dueDate(), x.baseCents(), x.discountCents(), x.amountCents(),
                    x.adjusted())).toList();
            return new Plan(p.id(), p.version(), p.status(), members.get(p.member()), siblings.getOrDefault(p.member(), Set.of()).size(), l,
                    l.stream().mapToInt(Line::amountCents).sum(), p.reason(), p.createdAt());
        }).toList();
    }

    private FeeBook.PlanRow open(UUID id, long version) {
        FeeBook.PlanRow p = book.plan(id, true).orElseThrow(TreasuryAccess::notFound);
        if (!FeeBook.PROPOSED.equals(p.status())) {
            throw new BusinessError("payment-plan-not-open", 409, Map.of("planStatus", p.status()));
        }
        if (p.version() != version) {
            throw new BusinessError("payment-plan-changed", 409, Map.of("version", p.version()));
        }
        return p;
    }

    @Override
    public Plan adjust(UUID id, long version, String reason, List<LineChange> changes) {
        access.manage();
        String why = reason == null ? "" : reason.strip();
        if (why.isEmpty() || why.length() > MAX_REASON) {
            throw TreasuryAccess.invalid("reason");
        }
        if (changes == null || changes.isEmpty() || changes.stream().anyMatch(c -> c == null || c.id() == null || c.dueDate() == null)
                || changes.stream().map(LineChange::id).distinct().count() != changes.size()) {
            throw TreasuryAccess.invalid("lines");
        }
        LocalDate today = access.today();
        db.tx().inGroup(() -> {
            book.lock();
            FeeBook.PlanRow p = open(id, version);
            Map<UUID, FeeBook.LineRow> lines = book.lines(List.of(id)).getOrDefault(id, List.of()).stream()
                    .collect(Collectors.toMap(FeeBook.LineRow::id, Function.identity()));
            for (LineChange c : changes) {
                FeeBook.LineRow l = lines.get(c.id());
                if (l == null || c.amountCents() < 0 || c.amountCents() > PaymentManagementJdbc.MAX_CENTS) {
                    throw TreasuryAccess.invalid("lines");
                }
                if (c.amountCents() == l.amountCents() && c.dueDate().equals(l.dueDate())) {
                    continue;
                }
                if (!c.dueDate().equals(l.dueDate())) {
                    PaymentManagementJdbc.dueDate(c.dueDate(), today, "lines");
                }
                db.jdbc().sql("update payment_plan_line set amount_cents = ?, due_date = ?, adjusted = adjusted or amount_cents <> ? where id = ?")
                        .params(c.amountCents(), c.dueDate(), c.amountCents(), l.id()).update();
            }
            return db.jdbc().sql("update payment_plan set adjustment_reason = ?, version = version + 1, updated_at = ? where id = ?")
                    .params(why, Timestamp.from(clock.instant()), p.id()).update();
        });
        return view(id);
    }

    @Override
    public Plan confirm(UUID id, long version) {
        UUID account = access.manage();
        db.tx().inGroup(() -> {
            book.lock();
            boolean done = book.plan(id, true).filter(p -> FeeBook.CONFIRMED.equals(p.status())).isPresent();
            if (!done) {
                FeeBook.PlanRow p = open(id, version);
                settings.required();
                book.confirm(p, account);
            }
            return null;
        });
        return view(id);
    }
}
