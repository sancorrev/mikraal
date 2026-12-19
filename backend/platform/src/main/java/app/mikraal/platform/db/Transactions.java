package app.mikraal.platform.db;

import java.util.function.Supplier;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * How to open transactions in a module. By default they require a group. {@link #withoutGroup} is only for the
 * tables in the reviewed list of group-less tables (groups, catalogs, accounts).
 */
public final class Transactions {

    private final TransactionManager manager;
    private final TransactionTemplate required;
    private final TransactionTemplate newOne;
    private final TransactionTemplate readOnly;

    public Transactions(TransactionManager manager) {
        this.manager = manager;
        this.required = new TransactionTemplate(manager);
        this.newOne = new TransactionTemplate(manager);
        this.newOne.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.readOnly = new TransactionTemplate(manager);
        this.readOnly.setReadOnly(true);
    }

    /** Transaction with the context's group. Joins the module's open one if there is one. */
    public <T> T inGroup(Supplier<T> action) {
        return required.execute(status -> action.get());
    }

    public void inGroup(Runnable action) {
        inGroup(() -> {
            action.run();
            return null;
        });
    }

    /** New, independent transaction with the context's group. */
    public <T> T inGroupNew(Supplier<T> action) {
        return newOne.execute(status -> action.get());
    }

    public void inGroupNew(Runnable action) {
        inGroupNew(() -> {
            action.run();
            return null;
        });
    }

    /** Read-only transaction with the context's group. */
    public <T> T readOnly(Supplier<T> action) {
        return readOnly.execute(status -> action.get());
    }

    /** Transaction without a group: RLS shows no group row. */
    public <T> T withoutGroup(Supplier<T> action) {
        return withMark(required, action);
    }

    /** New transaction without a group. */
    public <T> T withoutGroupNew(Supplier<T> action) {
        return withMark(newOne, action);
    }

    private <T> T withMark(TransactionTemplate template, Supplier<T> action) {
        boolean previous = manager.markWithoutGroup(true);
        try {
            return template.execute(status -> {
                // The mark only applies to opening this transaction: inside it, new ones require a group again.
                manager.markWithoutGroup(previous);
                return action.get();
            });
        } finally {
            manager.markWithoutGroup(previous);
        }
    }
}
