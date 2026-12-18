package app.mikraal.plataforma.outbox;

import com.networknt.schema.Schema;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.SpecificationVersion;
import java.io.InputStream;
import java.util.List;
import tools.jackson.databind.JsonNode;

/** Esquema JSON (draft 2020-12) de un tipo de evento. */
final class ValidadorDeEsquema {

    private static final SchemaRegistry REGISTRO = SchemaRegistry.withDefaultDialect(SpecificationVersion.DRAFT_2020_12);

    private final Schema esquema;

    private ValidadorDeEsquema(Schema esquema) {
        this.esquema = esquema;
    }

    static ValidadorDeEsquema de(InputStream in) {
        return new ValidadorDeEsquema(REGISTRO.getSchema(in));
    }

    /** Errores como «ruta del dato → regla del esquema». Nunca incluye el valor. */
    List<String> validar(JsonNode datos) {
        return esquema.validate(datos).stream()
                .map(e -> e.getInstanceLocation() + " -> " + e.getSchemaLocation())
                .toList();
    }
}
