package app.mikraal.plataforma.auditoria;

import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.id.Ids;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.UUID;

/**
 * Auditoría de solo inserción en {@code plataforma.auditoria}: quién (cuenta), en nombre de qué cargo o
 * vínculo, qué dato, sobre quién, cuándo y con qué motivo. Se escribe en su propia transacción: queda
 * constancia del acceso aunque la operación falle después.
 */
public class Auditoria {

    private final ModuloBd plataforma;
    private final Clock reloj;

    public Auditoria(ModuloBd plataforma, Clock reloj) {
        this.plataforma = plataforma;
        this.reloj = reloj;
    }

    /**
     * @param dato     qué dato, por ejemplo {@code salud.ficha}
     * @param accion   {@code consultar}, {@code modificar}, {@code exportar}…
     * @param sujetoId persona a la que pertenece el dato
     * @param motivo   motivo declarado o código de motivo; nunca el dato
     */
    public UUID registrar(String dato, String accion, UUID sujetoId, String motivo) {
        Contexto ctx = ContextoActual.get().orElseThrow(() -> new IllegalStateException("Auditoría sin contexto"));
        UUID tenant = ContextoActual.tenantObligatorio();
        UUID id = Ids.nuevo();
        plataforma.tx().enGrupoNueva(() -> plataforma.jdbc()
                .sql("""
                     insert into auditoria (id, tenant_id, cuenta_id, en_nombre_de, dato, accion, sujeto_id, motivo, cuando)
                     values (?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                .params(id, tenant, ctx.cuentaId(), ctx.enNombreDe(), dato, accion, sujetoId, motivo,
                        Timestamp.from(reloj.instant()))
                .update());
        return id;
    }
}
