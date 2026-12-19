package app.mikraal.acceso.interno;

import app.mikraal.acceso.api.Objeto;
import app.mikraal.acceso.api.Permisos;
import app.mikraal.acceso.api.Relaciones;
import app.mikraal.acceso.api.Tupla;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.outbox.ConsumidorDeEventos;
import app.mikraal.plataforma.outbox.Evento;
import app.mikraal.plataforma.outbox.EventoRecibido;
import app.mikraal.plataforma.outbox.Outbox;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/**
 * Paquete 03. Aplica en acceso lo que decide grupo: vincula la cuenta a la persona al aceptar una invitación y deja
 * los permisos (OpenFGA) exactamente como los derechos vigentes. Idempotente: repetir un evento no cambia nada.
 */
class VinculosYDerechos implements ConsumidorDeEventos {

    static final String TUTOR_VINCULADO = "grupo.tutor-vinculado.v1";
    static final String TITULAR_VINCULADO = "grupo.titular-vinculado.v1";
    static final String DERECHOS_CAMBIADOS = "grupo.derechos-tutor-cambiados.v1";
    static final String EDUCANDO_DADO_DE_ALTA = "grupo.educando-dado-de-alta.v1";

    private final ModuloBd bd;
    private final Outbox outbox;
    private final Permisos permisos;
    private final Clock reloj;

    VinculosYDerechos(ModuloBd bd, Outbox outbox, Permisos permisos, Clock reloj) {
        this.bd = bd;
        this.outbox = outbox;
        this.permisos = permisos;
        this.reloj = reloj;
    }

    @Override
    public String nombre() {
        return "acceso.vinculos-y-derechos";
    }

    @Override
    public Set<String> tipos() {
        return Set.of(TUTOR_VINCULADO, TITULAR_VINCULADO, DERECHOS_CAMBIADOS, EDUCANDO_DADO_DE_ALTA);
    }

    @Override
    public ModuloBd modulo() {
        return bd;
    }

    @Override
    public void procesar(EventoRecibido evento) {
        JsonNode d = evento.datos();
        UUID tenant = evento.tenantId();
        switch (evento.tipo()) {
            case TUTOR_VINCULADO -> {
                UUID cuenta = uuid(d, "cuentaId");
                UUID persona = uuid(d, "personaId");
                Objeto quien = Objeto.cuenta(cuenta);
                for (JsonNode e : d.get("educandos")) {
                    UUID educando = uuid(e, "educandoId");
                    estructura(tenant, educando, e.path("seccionId"));
                    permisos.conceder(List.of(Tupla.de(quien, Relaciones.TUTOR, Objeto.educando(educando))));
                    dejarDerechos(cuenta, educando, derechos(e));
                }
                vincular(tenant, cuenta, persona, "tutor");
            }
            case TITULAR_VINCULADO -> {
                UUID cuenta = uuid(d, "cuentaId");
                UUID persona = uuid(d, "personaId");
                estructura(tenant, persona, d.path("seccionId"));
                permisos.conceder(List.of(Tupla.de(Objeto.cuenta(cuenta), Relaciones.TITULAR, Objeto.educando(persona))));
                vincular(tenant, cuenta, persona, "titular");
            }
            case DERECHOS_CAMBIADOS -> {
                // Si el tutor aún no tiene cuenta, no hay permisos que tocar: llegarán con tutor-vinculado.
                cuentaDe(tenant, uuid(d, "tutorPersonaId"))
                        .ifPresent(cuenta -> dejarDerechos(cuenta, uuid(d, "educandoId"), derechos(d)));
            }
            case EDUCANDO_DADO_DE_ALTA -> estructura(tenant, uuid(d, "educandoId"), d.path("seccionId"));
            default -> throw new IllegalArgumentException(evento.tipo());
        }
    }

    /** Concede los derechos de la lista y retira el resto: retirar es lo que no puede quedarse a medias. */
    private void dejarDerechos(UUID cuenta, UUID educando, Set<String> derechos) {
        Objeto quien = Objeto.cuenta(cuenta);
        Objeto objeto = Objeto.educando(educando);
        List<Tupla> conceder = new ArrayList<>();
        List<Tupla> retirar = new ArrayList<>();
        for (Map.Entry<String, String> e : Relaciones.DE_DERECHO.entrySet()) {
            (derechos.contains(e.getKey()) ? conceder : retirar).add(Tupla.de(quien, e.getValue(), objeto));
        }
        permisos.retirar(retirar);
        permisos.conceder(conceder);
    }

    private void estructura(UUID tenant, UUID educando, JsonNode seccion) {
        List<Tupla> t = new ArrayList<>();
        t.add(Tupla.de(Objeto.grupo(tenant), Relaciones.GRUPO, Objeto.educando(educando)));
        if (seccion != null && seccion.isString()) {
            t.add(Tupla.de(Objeto.seccion(UUID.fromString(seccion.asString())), Relaciones.SECCION, Objeto.educando(educando)));
        }
        permisos.conceder(t);
    }

    private void vincular(UUID tenant, UUID cuenta, UUID persona, String como) {
        UUID vinculo = UUID.nameUUIDFromBytes((cuenta + "/" + persona).getBytes(StandardCharsets.UTF_8));
        int nuevo = bd.jdbc().sql("""
                insert into cuenta_persona (id, tenant_id, cuenta_id, persona_id, desde) values (?, ?, ?, ?, ?)
                on conflict do nothing""")
                .params(vinculo, tenant, cuenta, persona, Timestamp.from(reloj.instant())).update();
        if (nuevo == 1) {
            outbox.publicar(Evento.nuevo("acceso.cuenta-vinculada.v1",
                    Map.of("cuentaId", cuenta, "personaId", persona, "como", como)));
        }
    }

    private Optional<UUID> cuentaDe(UUID tenant, UUID persona) {
        Timestamp ahora = Timestamp.from(reloj.instant());
        return bd.jdbc().sql("""
                select cuenta_id from cuenta_persona where tenant_id = ? and persona_id = ?
                and desde <= ? and (hasta is null or hasta > ?)""")
                .params(tenant, persona, ahora, ahora).query(UUID.class).optional();
    }

    private static Set<String> derechos(JsonNode n) {
        Set<String> r = new HashSet<>();
        n.get("derechos").forEach(x -> r.add(x.asString()));
        return r;
    }

    private static UUID uuid(JsonNode n, String campo) {
        return UUID.fromString(n.get(campo).asString());
    }
}
