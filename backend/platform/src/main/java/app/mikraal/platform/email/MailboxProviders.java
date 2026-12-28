package app.mikraal.platform.email;

import java.util.List;
import java.util.Optional;

/** Package 11. The providers this installation has set up; there may be none. */
public class MailboxProviders {

    private final List<MailboxProvider> all;

    public MailboxProviders(List<MailboxProvider> all) {
        this.all = List.copyOf(all);
    }

    public List<String> names() {
        return all.stream().map(MailboxProvider::name).toList();
    }

    public Optional<MailboxProvider> of(String name) {
        return all.stream().filter(p -> p.name().equals(name)).findFirst();
    }
}
