package app.mikraal.access.internal;

import java.util.Set;

import app.mikraal.access.api.Accounts;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.personaldata.Export;
import app.mikraal.platform.personaldata.ExportScope;
import app.mikraal.platform.personaldata.PersonalDataExporter;

/** Package 14. The account itself and its open sessions: only in the copy of the whole family. */
final class AccessExporter implements PersonalDataExporter {

    private final ModuleDb db;
    private final Accounts accounts;

    AccessExporter(ModuleDb db, Accounts accounts) {
        this.db = db;
        this.accounts = accounts;
    }

    @Override
    public String module() {
        return "access";
    }

    @Override
    public Set<String> sections() {
        return Set.of("account", "sessions");
    }

    @Override
    public void export(ExportScope scope, Export out) {
        if (!scope.wholeFamily()) {
            return;
        }
        Accounts.View a = accounts.me();
        out.add("account").text("email", a.email()).text("name", a.name()).text("surnames", a.surnames()).text("phone", a.phone())
                .code("language", a.language()).text("termsVersion", a.termsVersion()).instant("termsAcceptedAt", a.termsAcceptedAt());
        CurrentContext.with(Context.ofAccount(scope.account(), null), () -> db.tx().withoutGroup(() -> db.jdbc()
                .sql("select created_at, closed_at from session where account_id = ? order by created_at").param(scope.account())
                .query((rs, n) -> out.add("sessions").instant("from", rs.getTimestamp(1).toInstant())
                        .instant("to", rs.getTimestamp(2) == null ? null : rs.getTimestamp(2).toInstant())).list()));
    }
}
