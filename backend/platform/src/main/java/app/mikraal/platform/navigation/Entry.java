package app.mikraal.platform.navigation;

import java.util.Set;

/**
 * Who gets in somewhere of the active group: whoever has any of these relations on the group itself or on any of its
 * sections. It only says it; the answer is the permission provider's.
 */
public record Entry(Set<String> onGroup, Set<String> onSection) {

    public Entry {
        onGroup = Set.copyOf(onGroup);
        onSection = Set.copyOf(onSection);
    }
}
