package app.mikraal.groups.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.groups.api.HealthRecords.Allergies;
import app.mikraal.groups.api.HealthRecords.Allergy;
import app.mikraal.groups.api.HealthRecords.Block;
import app.mikraal.groups.api.HealthRecords.Contact;
import app.mikraal.groups.api.HealthRecords.Content;
import app.mikraal.groups.api.HealthRecords.ExtraAnswer;
import app.mikraal.groups.api.HealthRecords.Field;
import app.mikraal.groups.api.HealthRecords.Form;
import app.mikraal.groups.api.HealthRecords.Medication;
import app.mikraal.groups.api.HealthRecords.Medicine;
import app.mikraal.platform.errors.BusinessError;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/** Package 07: the content rules of the health record, without the database. Made-up content. */
class HealthContentRulesTest {

    static final UUID SWIM = UUID.randomUUID();
    static final UUID SIZE = UUID.randomUUID();
    static final Map<UUID, String> FIELDS = Map.of(SWIM, "yes-no", SIZE, "text");

    static Content valid() {
        return new Content(new Allergies("yes", List.of(new Allergy("Polen inventado", null, "Antihistamínico"))),
                new Medication("no", List.of()), new Block("no", null), new Block("unanswered", null),
                new Block("yes", "Observación inventada"), List.of(new Contact("Abuela", "600000001", "abuela")), null);
    }

    static List<String> fields(Content c) {
        try {
            HealthContentRules.validate(c, FIELDS);
        } catch (BusinessError e) {
            assertThat(e.code()).isEqualTo("invalid-request");
            return ((List<?>) e.details().get("fields")).stream().map(String::valueOf).toList();
        }
        return List.of();
    }

    @Test
    void a_valid_content_is_kept_as_written_with_empty_extra_fields() {
        Content c = HealthContentRules.validate(valid(), FIELDS);
        assertThat(c.extraFields()).isEmpty();
        assertThat(c.allergies().items().get(0).what()).isEqualTo("Polen inventado");
        assertThat(c.conditions().answer()).isEqualTo("unanswered");
    }

    @Test
    void every_wrong_field_is_named_by_its_path_and_never_by_its_value() {
        Content v = valid();
        assertThat(fields(new Content(new Allergies("no", v.allergies().items()), v.medication(), v.diet(), v.conditions(),
                v.observations(), v.emergencyContacts(), null))).containsExactly("allergies.items");
        assertThat(fields(new Content(new Allergies("yes", List.of()), v.medication(), v.diet(), v.conditions(),
                v.observations(), v.emergencyContacts(), null))).containsExactly("allergies.items");
        assertThat(fields(new Content(v.allergies(), new Medication("yes", List.of(new Medicine(" ", null, null, null))),
                v.diet(), v.conditions(), v.observations(), v.emergencyContacts(), null)))
                .containsExactly("medication.items[0].name", "medication.items[0].carriesIt");
        assertThat(fields(new Content(v.allergies(), v.medication(), new Block("yes", null), new Block("maybe", null),
                new Block("no", "x"), v.emergencyContacts(), null))).containsExactly("diet.details", "conditions", "observations.details");
        assertThat(fields(new Content(null, null, null, null, null, null, null)))
                .containsExactly("allergies", "medication", "diet", "conditions", "observations", "emergencyContacts");
        assertThat(fields(new Content(v.allergies(), v.medication(), v.diet(), v.conditions(), v.observations(),
                List.of(new Contact("A", "1", null)), null))).containsExactly("emergencyContacts[0].phone");
        assertThat(fields(new Content(v.allergies(), v.medication(), v.diet(), v.conditions(), v.observations(),
                v.emergencyContacts(), List.of(new ExtraAnswer(SWIM, "yes", null), new ExtraAnswer(SWIM, "no", null),
                new ExtraAnswer(SIZE, "yes", null), new ExtraAnswer(UUID.randomUUID(), "yes", null)))))
                .containsExactly("extraFields[1]", "extraFields[2]", "extraFields[3]");
        assertThatThrownBy(() -> HealthContentRules.validate(null, FIELDS)).isInstanceOf(BusinessError.class);
    }

    @Test
    void the_changes_are_the_paths_that_differ() {
        JsonMapper json = JsonMapper.builder().build();
        Content a = valid();
        Content b = new Content(a.allergies(), new Medication("yes", List.of(new Medicine("Jarabe", "5 ml", null, true))),
                new Block("unanswered", null), a.conditions(), a.observations(),
                List.of(a.emergencyContacts().get(0), new Contact("Tío", "600000002", null)), null);
        assertThat(HealthContentRules.changes(json, a, a)).isEmpty();
        assertThat(HealthContentRules.changes(json, a, b))
                .containsExactly("medication.answer", "medication.items[0]", "diet.answer", "emergencyContacts[1]");
    }

    @Test
    void the_form_has_at_most_five_fields_each_once_with_a_known_kind() {
        HealthContentRules.validateForm(new Form(List.of(new Field(SWIM, "¿Sabe nadar?", "yes-no"))));
        assertThatThrownBy(() -> HealthContentRules.validateForm(new Form(List.of(new Field(SWIM, "a", "yes-no"),
                new Field(SWIM, "b", "text"))))).isInstanceOf(BusinessError.class);
        assertThatThrownBy(() -> HealthContentRules.validateForm(new Form(List.of(new Field(SWIM, "a", "number")))))
                .isInstanceOf(BusinessError.class);
        assertThatThrownBy(() -> HealthContentRules.validateForm(new Form(java.util.stream.IntStream.range(0, 6)
                .mapToObj(i -> new Field(UUID.randomUUID(), "c" + i, "text")).toList()))).isInstanceOf(BusinessError.class);
        assertThatThrownBy(() -> HealthContentRules.validateForm(null)).isInstanceOf(BusinessError.class);
    }
}
