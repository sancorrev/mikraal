package app.mikraal.treasury.internal;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.EventConsumer;
import app.mikraal.platform.outbox.EventReceived;
import java.util.Set;
import java.util.UUID;

/**
 * Package 13. The fees follow the members: whoever comes in gets a plan to confirm, whoever renews late, with the round
 * already open, owes them directly like the rest of the group, and whoever leaves stops owing what they have not paid.
 */
class MemberFees implements EventConsumer {

    private final ModuleDb db;
    private final FeeBook book;
    private final OrderBook orders;
    private final TreasuryAccess access;

    MemberFees(ModuleDb db, FeeBook book, OrderBook orders, TreasuryAccess access) {
        this.db = db;
        this.book = book;
        this.orders = orders;
        this.access = access;
    }

    @Override
    public String name() {
        return "treasury.member-fees";
    }

    @Override
    public Set<String> types() {
        return Set.of("groups.enrollment-admitted.v1", "groups.member-registered.v1", "groups.renewal-completed.v1", "groups.person-withdrawn.v1");
    }

    @Override
    public ModuleDb module() {
        return db;
    }

    @Override
    public void process(EventReceived event) {
        UUID member = UUID.fromString(event.data().path("memberId").asString());
        if ("groups.person-withdrawn.v1".equals(event.type())) {
            orders.leave(member);
            book.leave(member);
        } else {
            String round = event.data().path("roundId").asString("");
            book.comeIn(member, "groups.renewal-completed.v1".equals(event.type()) ? UUID.fromString(round) : null, access.today());
        }
    }
}
