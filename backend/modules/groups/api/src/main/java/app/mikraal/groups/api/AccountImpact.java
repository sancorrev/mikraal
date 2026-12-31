package app.mikraal.groups.api;

import java.util.List;
import java.util.UUID;

/** Package 14. What deleting the account would mean in each group it is linked to. Nothing here prevents it. */
public interface AccountImpact {

    /** @param onlyGuardian nobody else with an account could act for them */
    record Person(UUID id, String name, boolean isMe, boolean inGroup, boolean onlyGuardian) {
    }

    record Group(UUID id, String name, List<Person> people, boolean onlyCoordinator) {
    }

    /** Of the account of the context, in all its groups. */
    List<Group> mine();
}
