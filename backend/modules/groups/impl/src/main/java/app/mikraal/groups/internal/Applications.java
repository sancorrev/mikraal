package app.mikraal.groups.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Enrollments;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.language.Language;
import app.mikraal.platform.language.TextCatalog;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 04. Reading and writing {@code groups.enrollment_application}, shared by family and kraal. Always
 * inside a transaction with the group set.
 */
class Applications {

    record Row(UUID id, UUID tenant, UUID account, String applicantEmail, String forWhom, String status, UUID roundId,
                String name, String surnames, LocalDate birthDate, String siblings, UUID sectionId,
                List<Enrollments.EnrolledGuardian> guardians, Enrollments.Contact contact, String memberEmail,
                String familyMessage, String internalNote, UUID memberId, Instant created, Instant submitted,
                Instant waitlisted, Instant decided, long version) {

        Enrollments.MemberData member() {
            return new Enrollments.MemberData(name, surnames, birthDate, siblings);
        }

        Optional<Enrollments.EnrolledGuardian> applicant() {
            return guardians.stream().filter(Enrollments.EnrolledGuardian::isMe).findFirst();
        }
    }

    private static final String CATALOG = "enrollment-update";

    private final ModuleDb db;
    private final Accounts accounts;
    private final TextCatalog texts;
    private final JsonMapper json;

    Applications(ModuleDb db, Accounts accounts, TextCatalog texts, JsonMapper json) {
        this.db = db;
        this.accounts = accounts;
        this.texts = texts;
        this.json = json;
    }

    Optional<Row> search(UUID id) {
        return db.jdbc().sql(SELECT + " where id = ?").param(id).query(this::row).optional();
    }

    /** The row locked until the end of the transaction: two decisions on the same application are serialized. */
    Optional<Row> block(UUID id) {
        return db.jdbc().sql(SELECT + " where id = ? for update").param(id).query(this::row).optional();
    }

    List<Row> all(String where, Object... params) {
        return db.jdbc().sql(SELECT + " " + where).params(params).query(this::row).list();
    }

    /** Round age: round start year minus birth year (2014 in 2026–27: 12). */
    int ageInRound(UUID roundId, LocalDate birth) {
        LocalDate home = roundId == null ? null
                : db.jdbc().sql("select valid_from from round where id = ?").param(roundId).query(LocalDate.class).optional().orElse(null);
        if (home == null) {
            home = db.jdbc().sql("select valid_from from round where status = 'open'").query(LocalDate.class).optional()
                    .orElse(LocalDate.now());
        }
        return birth == null ? 0 : home.getYear() - birth.getYear();
    }

    /** The section that covers that round age, if any. mikraal computes it; the family does not choose it. */
    Optional<Families.Section> sectionForAge(int age) {
        return db.jdbc().sql("select id, name, type from section where ? between min_age and max_age order by min_age limit 1")
                .param(age).query((rs, n) -> new Families.Section(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)))
                .optional();
    }

    Optional<Families.Section> section(UUID id) {
        if (id == null) {
            return Optional.empty();
        }
        return db.jdbc().sql("select id, name, type from section where id = ?").param(id)
                .query((rs, n) -> new Families.Section(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3))).optional();
    }

    Optional<UUID> openRound() {
        return db.jdbc().sql("select id from round where status = 'open'").query(UUID.class).optional();
    }

    String roundName(UUID roundId) {
        return roundId == null ? null : db.jdbc().sql("select name from round where id = ?").param(roundId).query(String.class)
                .optional().orElse(null);
    }

    String guardiansJson(List<Enrollments.EnrolledGuardian> guardians) {
        return json.writeValueAsString(guardians == null ? List.of() : guardians);
    }

    String contactJson(Enrollments.Contact c) {
        return c == null ? null : json.writeValueAsString(c);
    }

    void bumpVersion(UUID id, Timestamp now) {
        db.jdbc().sql("update enrollment_application set version = version + 1, updated_at = ? where id = ?").params(now, id).update();
    }

    void closeInInbox(UUID id) {
        db.jdbc().sql("update application_inbox set open = false where application_id = ?").param(id).update();
    }

    /**
     * Notice to the applicant that their application changed: the group's name and nothing about the minor. Added to the
     * list to be sent on commit.
     */
    void notify(List<EmailChannel.Email> emails, Row f, String group) {
        Language language = accounts.languageOf(f.account()).flatMap(Language::fromLabel).orElse(Language.ES_ES);
        emails.add(new EmailChannel.Email(f.applicantEmail(), texts.text(CATALOG, "subject", language),
                texts.text(CATALOG, "body", language, group)));
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    private static final String SELECT = """
            select id, tenant_id, account_id, applicant_email, for_whom, status, round_id, name, surnames, birth_date,
                   siblings, section_id, guardians::text, emergency_contact::text, member_email, family_message,
                   internal_note, member_id, created_at, submitted_at, waitlisted_since, decided_at, version
            from enrollment_application""";

    private Row row(ResultSet rs, int n) throws SQLException {
        List<Enrollments.EnrolledGuardian> guardians = new ArrayList<>(json.readValue(rs.getString(13),
                new TypeReference<List<Enrollments.EnrolledGuardian>>() { }));
        String c = rs.getString(14);
        return new Row(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class), rs.getString(4),
                rs.getString(5), rs.getString(6), rs.getObject(7, UUID.class), rs.getString(8), rs.getString(9),
                rs.getObject(10, LocalDate.class), rs.getString(11), rs.getObject(12, UUID.class), guardians,
                c == null ? null : json.readValue(c, Enrollments.Contact.class), rs.getString(15), rs.getString(16),
                rs.getString(17), rs.getObject(18, UUID.class), instant(rs, 19), instant(rs, 20), instant(rs, 21),
                instant(rs, 22), rs.getLong(23));
    }

    private static Instant instant(ResultSet rs, int i) throws SQLException {
        Timestamp t = rs.getTimestamp(i);
        return t == null ? null : t.toInstant();
    }
}
