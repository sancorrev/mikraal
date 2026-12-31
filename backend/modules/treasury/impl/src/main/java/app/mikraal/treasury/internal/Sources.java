package app.mikraal.treasury.internal;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.treasury.api.PaymentControl;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Package 17. What many are asked to pay for: a fee, an activity or an order form. An activity lives in another module, so it is
 * known by the payments it asked for. Always inside a transaction with the group set.
 */
class Sources {

    /** Of a row {@code p} of {@code payment}; null for what is asked of one family. */
    static final String ID = "coalesce(p.fee_id, p.activity_id, (select o.form_id from member_order o where o.id = p.order_id))";

    private static final String ALL = """
            select x.id, x.kind, coalesce(max(f.title), max(o.title), (array_agg(x.title order by x.created_at desc))[1]) as title
            from (select %s as id, p.kind, p.title, p.created_at, p.round_id, p.status from payment p where p.kind <> 'individual') x
            left join fee f on f.id = x.id left join order_form o on o.id = x.id\s""".formatted(ID);
    private static final String NEWEST = " group by x.id, x.kind order by min(x.created_at) desc, x.id";

    private final ModuleDb db;

    Sources(ModuleDb db) {
        this.db = db;
    }

    /** Those of a round, and those of any other that somebody has not paid. */
    List<PaymentControl.Source> askedIn(UUID round) {
        return db.jdbc().sql(ALL + "where x.status <> 'cancelled' and (x.round_id = ? or x.status <> 'paid')" + NEWEST).param(round)
                .query(PaymentControl.Source.class).list();
    }

    List<PaymentControl.Source> all() {
        return db.jdbc().sql(ALL + NEWEST).query(PaymentControl.Source.class).list();
    }

    Optional<PaymentControl.Source> find(UUID id) {
        return db.jdbc().sql(ALL + "where x.id = ?" + NEWEST).param(id).query(PaymentControl.Source.class).optional();
    }
}
