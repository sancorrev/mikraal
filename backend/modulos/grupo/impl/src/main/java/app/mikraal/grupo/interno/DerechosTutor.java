package app.mikraal.grupo.interno;

import app.mikraal.acceso.api.Cuentas;
import app.mikraal.acceso.api.Objeto;
import app.mikraal.acceso.api.Permisos;
import app.mikraal.acceso.api.Relaciones;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.id.Ids;
import app.mikraal.plataforma.outbox.Evento;
import app.mikraal.plataforma.outbox.Outbox;
import java.sql.Timestamp;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Paquete 03. Cambiar los derechos de un tutor: cierra la fila vigente y abre otra (historial con quién, cuándo,
 * antes, después y motivo), publica {@code grupo.derechos-tutor-cambiados.v1} y, ya confirmado, espera a que los
 * permisos queden exactamente así.
 */
class DerechosTutor {

    private final ModuloBd bd;
    private final Outbox outbox;
    private final Lecturas lecturas;
    private final Cuentas cuentas;
    private final Permisos permisos;
    private final AplicarAhora aplicar;

    DerechosTutor(ModuloBd bd, Outbox outbox, Lecturas lecturas, Cuentas cuentas, Permisos permisos, AplicarAhora aplicar) {
        this.bd = bd;
        this.outbox = outbox;
        this.lecturas = lecturas;
        this.cuentas = cuentas;
        this.permisos = permisos;
        this.aplicar = aplicar;
    }

    /** Dentro de la transacción del llamador. Devuelve false si no había nada que cambiar. */
    boolean cambiar(Lecturas.TutorVigente tutor, UUID educando, Set<String> derechos, String origen, String motivo, UUID actor) {
        // Bloquea la tutela: dos cambios a la vez sobre el mismo tutor se hacen uno detrás de otro.
        bd.jdbc().sql("select id from tutela where id = ? for update").param(tutor.tutelaId()).query(UUID.class).single();
        Timestamp ahora = lecturas.ahora();
        bd.jdbc().sql("update derechos_tutor set hasta = ? where tutela_id = ? and hasta is null")
                .params(ahora, tutor.tutelaId()).update();
        bd.jdbc().sql("""
                insert into derechos_tutor (id, tenant_id, tutela_id, derechos, origen, motivo, actor_cuenta_id, desde)
                values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?, ?)""")
                .params(Ids.nuevo(), tutor.tutelaId(), derechos.toArray(String[]::new), origen, motivo, actor, ahora)
                .update();
        bd.jdbc().sql("update persona set version = version + 1, actualizada_en = ? where id = ?").params(ahora, educando).update();
        outbox.publicar(Evento.nuevo("grupo.derechos-tutor-cambiados.v1", Map.of(
                "tutorPersonaId", tutor.tutorId(), "educandoId", educando, "derechos", Lecturas.lista(derechos), "origen", origen)));
        return true;
    }

    /** Fuera de la transacción, ya confirmada: los permisos del tutor quedan exactamente como sus derechos. */
    void esperarAplicado(UUID tutorPersona, UUID educando, Set<String> derechos) {
        UUID cuenta = cuentas.cuentasDePersonas(List.of(tutorPersona)).get(tutorPersona);
        if (cuenta == null) {
            return; // Sin cuenta no hay permisos que retirar.
        }
        Objeto objeto = Objeto.educando(educando);
        aplicar.hasta(() -> Relaciones.DE_DERECHO.entrySet().stream()
                .allMatch(e -> permisos.puede(cuenta, e.getValue(), objeto) == derechos.contains(e.getKey())));
    }

    /** Reparte ya los eventos pendientes (por ejemplo, los permisos de un educando recién dado de alta). */
    void repartir() {
        aplicar.repartir();
    }

    /** Reparte los eventos pendientes hasta que se cumple la condición (o 503 permisos-no-disponibles). */
    void hasta(java.util.function.BooleanSupplier aplicado) {
        aplicar.hasta(aplicado);
    }
}
