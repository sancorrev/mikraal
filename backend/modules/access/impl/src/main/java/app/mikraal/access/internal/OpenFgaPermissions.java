package app.mikraal.access.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Tuple;
import app.mikraal.platform.context.RequestMemo;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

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
        return !allowed(accountId, List.of(new Check(relation, object))).isEmpty();
    }

    @Override
    public Set<Check> allowed(UUID accountId, Collection<Check> checks) {
        if (accountId == null || checks.isEmpty()) {
            return Set.of();
        }
        // In the family home and the kraal summary several areas ask the same: once per request, never kept for the next one.
        Map<Check, Boolean> known = RequestMemo.of(List.of("access.checks", accountId), HashMap::new);
        List<Check> unknown = checks.stream().distinct().filter(c -> !known.containsKey(c)).toList();
        if (!unknown.isEmpty()) {
            String user = FgaObject.account(accountId).toString();
            List<Boolean> answers = fga.check(unknown.stream()
                    .map(c -> new OpenFgaClient.Key(user, c.relation(), c.object().toString())).toList());
            for (int i = 0; i < unknown.size(); i++) {
                known.put(unknown.get(i), answers.get(i));
            }
        }
        return checks.stream().filter(known::get).collect(Collectors.toSet());
    }

    @Override
    public List<UUID> objectsWith(UUID accountId, String relation, String type) {
        return RequestMemo.of(List.of("access.objects", accountId, relation, type),
                () -> fga.listObjects(FgaObject.account(accountId).toString(), relation, type).stream()
                        .map(or -> UUID.fromString(or.substring(or.indexOf(':') + 1)))
                        .toList());
    }

    @Override
    public void grant(Collection<Tuple> tuples) {
        fga.write(tuples.stream().map(OpenFgaPermissions::key).toList(), List.of());
    }

    @Override
    public void withdraw(Collection<Tuple> tuples) {
        fga.write(List.of(), tuples.stream().map(OpenFgaPermissions::key).toList());
    }

    @Override
    public void forgetAccount(UUID accountId) {
        String user = FgaObject.account(accountId).toString();
        for (String type : fga.types()) {
            remove(fga.read(user, type + ":"));
        }
    }

    @Override
    public void forget(FgaObject object) {
        remove(fga.read(null, object.toString()));
    }

    private void remove(List<OpenFgaClient.Key> keys) {
        for (int i = 0; i < keys.size(); i += OpenFgaClient.BATCH) {
            fga.write(List.of(), keys.subList(i, Math.min(i + OpenFgaClient.BATCH, keys.size())));
        }
    }

    private static OpenFgaClient.Key key(Tuple t) {
        return new OpenFgaClient.Key(t.subject().toString(), t.relation(), t.object().toString());
    }
}
