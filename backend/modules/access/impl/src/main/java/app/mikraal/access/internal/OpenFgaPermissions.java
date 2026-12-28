package app.mikraal.access.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Tuple;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** {@link Permissions} on OpenFGA. */
class OpenFgaPermissions implements Permissions {

    private final OpenFgaClient fga;

    OpenFgaPermissions(OpenFgaClient fga) {
        this.fga = fga;
    }

    @Override
    public boolean can(UUID accountId, String relation, FgaObject object) {
        if (accountId == null) {
            return false;
        }
        return fga.check(new OpenFgaClient.Key(FgaObject.account(accountId).toString(), relation, object.toString()));
    }

    @Override
    public Set<Check> allowed(UUID accountId, Collection<Check> checks) {
        if (accountId == null || checks.isEmpty()) {
            return Set.of();
        }
        List<Check> all = checks.stream().distinct().toList();
        String user = FgaObject.account(accountId).toString();
        List<Boolean> answers = fga.check(all.stream()
                .map(c -> new OpenFgaClient.Key(user, c.relation(), c.object().toString())).toList());
        Set<Check> r = new HashSet<>();
        for (int i = 0; i < all.size(); i++) {
            if (answers.get(i)) {
                r.add(all.get(i));
            }
        }
        return r;
    }

    @Override
    public List<UUID> objectsWith(UUID accountId, String relation, String type) {
        return fga.listObjects(FgaObject.account(accountId).toString(), relation, type).stream()
                .map(or -> UUID.fromString(or.substring(or.indexOf(':') + 1)))
                .toList();
    }

    @Override
    public void grant(Collection<Tuple> tuples) {
        fga.write(tuples.stream().map(OpenFgaPermissions::key).toList(), List.of());
    }

    @Override
    public void withdraw(Collection<Tuple> tuples) {
        fga.write(List.of(), tuples.stream().map(OpenFgaPermissions::key).toList());
    }

    private static OpenFgaClient.Key key(Tuple t) {
        return new OpenFgaClient.Key(t.subject().toString(), t.relation(), t.object().toString());
    }
}
