package app.mikraal.platform.outbox;

import com.networknt.schema.Schema;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.SpecificationVersion;
import java.io.InputStream;
import java.util.List;
import tools.jackson.databind.JsonNode;

/** JSON schema (draft 2020-12) of an event type. */
final class SchemaValidator {

    private static final SchemaRegistry LOG = SchemaRegistry.withDefaultDialect(SpecificationVersion.DRAFT_2020_12);

    private final Schema schema;

    private SchemaValidator(Schema schema) {
        this.schema = schema;
    }

    static SchemaValidator of(InputStream in) {
        return new SchemaValidator(LOG.getSchema(in));
    }

    /** Errors as "data path → schema rule". Never includes the value. */
    List<String> validate(JsonNode data) {
        return schema.validate(data).stream()
                .map(e -> e.getInstanceLocation() + " -> " + e.getSchemaLocation())
                .toList();
    }
}
