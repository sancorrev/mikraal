package app.mikraal.platform.personaldata;

import java.util.Set;

/**
 * Package 14. What a module puts in the copy a person takes of their data. Each module has one, and it runs in the
 * context of the account that asked: it writes only what that account may see today, with the same checks as the app.
 * {@code backend/personal-data.yaml} says which table ends in which section, and a test fails if one is left out.
 */
public interface PersonalDataExporter {

    String module();

    /** Every section it can write. */
    Set<String> sections();

    void export(ExportScope scope, Export out);
}
