package app.mikraal.app.testing;

import app.mikraal.platform.seed.Seed;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Easy access to the seed identifiers. */
public final class SeedData {

    public static final Seed SEED = Seed.fromClasspath();

    private SeedData() {
    }

    public static Seed.Node groupNode(String key) {
        return SEED.list("groups").stream().filter(g -> g.text("key").equals(key)).findFirst().orElseThrow();
    }

    public static UUID group(String key) {
        return groupNode(key).id("id");
    }

    public static UUID person(String group, String key) {
        return groupNode(group).list("people").stream().filter(p -> p.text("key").equals(key)).findFirst()
                .orElseThrow().id("id");
    }

    public static UUID section(String group, String key) {
        return groupNode(group).list("sections").stream().filter(p -> p.text("key").equals(key)).findFirst()
                .orElseThrow().id("id");
    }

    public static Seed.Node account(String key) {
        return SEED.list("accounts").stream().filter(c -> c.text("key").equals(key)).findFirst().orElseThrow();
    }

    public static UUID accountId(String key) {
        return account(key).id("id");
    }

    public static String subject(String key) {
        return account(key).text("idp_subject");
    }

    /** Personal texts of the seed (full names, emails and birth dates). */
    public static List<String> personalData() {
        List<String> r = new ArrayList<>();
        for (Seed.Node g : SEED.list("groups")) {
            for (Seed.Node p : g.list("people")) {
                r.add(p.text("name") + " " + p.text("surnames"));
                r.add(p.text("surnames"));
                r.add(p.text("birth_date"));
            }
            // Package 04: applications and link requests (made-up applicants with no person in the group yet).
            for (String list : List.of("enrollments", "link_requests")) {
                for (Seed.Node p : g.list(list)) {
                    r.add(p.text("name") + " " + p.text("surnames"));
                    r.add(p.text("surnames"));
                    if (p.has("applicant_email")) {
                        r.add(p.text("applicant_email"));
                    }
                }
            }
        }
        SEED.list("accounts").forEach(c -> r.add(c.text("email")));
        return r;
    }
}
