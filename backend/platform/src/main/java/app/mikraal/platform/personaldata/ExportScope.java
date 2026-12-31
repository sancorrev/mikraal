package app.mikraal.platform.personaldata;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import app.mikraal.platform.language.Language;

/**
 * Who asks for the copy and of whom.
 *
 * @param member only that person; empty for the whole family, which also brings what belongs to the account itself
 * @param people the people in the copy, with the rights the account has over each one
 */
public record ExportScope(UUID account, Optional<UUID> member, List<Person> people, Language language) {

    public record Person(UUID id, String name, String surnames, boolean isMe, Set<String> rights) {

        public String fullName() {
            return name + " " + surnames;
        }
    }

    public boolean wholeFamily() {
        return member.isEmpty();
    }

    public List<Person> with(String right) {
        return people.stream().filter(p -> p.rights().contains(right)).toList();
    }
}
