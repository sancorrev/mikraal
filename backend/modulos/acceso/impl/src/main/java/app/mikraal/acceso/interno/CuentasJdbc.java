package app.mikraal.acceso.interno;

import app.mikraal.acceso.api.AltaPendiente;
import app.mikraal.acceso.api.Condiciones;
import app.mikraal.acceso.api.CondicionesDesactualizadas;
import app.mikraal.acceso.api.CorreoSinVerificar;
import app.mikraal.acceso.api.Cuentas;
import app.mikraal.acceso.api.MayoriaDeEdadNoConfirmada;
import app.mikraal.acceso.api.ProveedorDeIdentidad;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.errores.ErrorDeNegocio;
import app.mikraal.plataforma.idioma.Idioma;
import app.mikraal.plataforma.outbox.Evento;
import app.mikraal.plataforma.outbox.Outbox;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Cuentas en {@code acceso.cuenta} (solo identificadores, sin RLS) y {@code acceso.cuenta_datos} (RLS por
 * {@code app.cuenta_id}: solo la ve la propia cuenta).
 */
class CuentasJdbc implements Cuentas {

    private static final Logger LOG = LoggerFactory.getLogger(CuentasJdbc.class);
    private static final String COLUMNAS = """
            cuenta_id, correo, nombre, apellidos, telefono, idioma, condiciones_version, condiciones_aceptadas_en, version""";

    private final ModuloBd bd;
    private final Outbox outbox;
    private final Condiciones condiciones;
    private final ProveedorDeIdentidad proveedor;
    private final Clock reloj;

    CuentasJdbc(ModuloBd bd, Outbox outbox, Condiciones condiciones, ProveedorDeIdentidad proveedor, Clock reloj) {
        this.bd = bd;
        this.outbox = outbox;
        this.condiciones = condiciones;
        this.proveedor = proveedor;
        this.reloj = reloj;
    }

    @Override
    public ResultadoAlta completarAlta(String idpSujeto, Alta alta) {
        return bd.tx().sinGrupo(() -> {
            Optional<UUID> existente = idDeSujeto(idpSujeto);
            if (existente.isPresent()) {
                fijarCuenta(existente.get());
                Optional<Vista> datos = leer(existente.get());
                if (datos.isPresent()) {
                    return new ResultadoAlta(datos.get(), false);
                }
            }
            validar(alta);
            Timestamp ahora = Timestamp.from(reloj.instant());
            bd.jdbc().sql("insert into cuenta (id, idp_sujeto, creada_en) values (?, ?, ?) on conflict do nothing")
                    .params(alta.id(), idpSujeto, ahora).update();
            // Si el id ya era de otra cuenta, el sujeto sigue sin cuenta: el cliente debe generar otro id.
            UUID id = idDeSujeto(idpSujeto).orElseThrow(() -> new ErrorDeNegocio("conflicto", 409));
            fijarCuenta(id);
            String idioma = alta.idioma() == null ? Idioma.actual().etiqueta()
                    : Idioma.deEtiqueta(alta.idioma()).orElseThrow(() -> new ErrorDeNegocio("peticion-no-valida", 400)).etiqueta();
            int insertadas = bd.jdbc().sql("""
                    insert into cuenta_datos (cuenta_id, correo, correo_verificado_en, idioma, mayor_de_edad_en,
                                              condiciones_version, condiciones_aceptadas_en, actualizada_en)
                    values (?, ?, ?, ?, ?, ?, ?, ?) on conflict do nothing""")
                    .params(id, alta.correo().trim().toLowerCase(Locale.ROOT), ahora, idioma, ahora,
                            alta.versionCondiciones(), ahora, ahora)
                    .update();
            if (insertadas == 1) {
                outbox.publicarDeCuenta(Evento.nuevo("acceso.cuenta-creada.v1", Map.of("cuentaId", id.toString())), id);
            }
            return new ResultadoAlta(leer(id).orElseThrow(), insertadas == 1);
        });
    }

    private void validar(Alta alta) {
        if (!alta.correoVerificado() || alta.correo() == null || alta.correo().isBlank()) {
            throw new CorreoSinVerificar();
        }
        if (!alta.mayorDeEdad()) {
            throw new MayoriaDeEdadNoConfirmada();
        }
        String vigente = condiciones.vigentes().version();
        if (!vigente.equals(alta.versionCondiciones())) {
            throw new CondicionesDesactualizadas(vigente);
        }
    }

    /** Dentro de la transacción de alta: la cuenta acaba de salir del token validado, nunca de la petición. */
    private void fijarCuenta(UUID id) {
        bd.jdbc().sql("select set_config('app.cuenta_id', ?, true)").param(id.toString()).query(String.class).single();
    }

    private Optional<UUID> idDeSujeto(String idpSujeto) {
        return bd.jdbc().sql("select id from cuenta where idp_sujeto = ? and borrada_en is null")
                .param(idpSujeto).query(UUID.class).optional();
    }

    private Optional<Vista> leer(UUID id) {
        return bd.jdbc().sql("select " + COLUMNAS + " from cuenta_datos where cuenta_id = ?")
                .param(id).query(CuentasJdbc::vista).optional();
    }

    private static Vista vista(ResultSet rs, int n) throws SQLException {
        return new Vista(rs.getObject("cuenta_id", UUID.class), rs.getString("correo"), rs.getString("nombre"),
                rs.getString("apellidos"), rs.getString("telefono"), rs.getString("idioma"),
                rs.getString("condiciones_version"), rs.getTimestamp("condiciones_aceptadas_en").toInstant(),
                rs.getLong("version"));
    }

    private static UUID miCuenta() {
        return ContextoActual.cuentaId().orElseThrow(AltaPendiente::new);
    }

    @Override
    public Vista yo() {
        UUID cuenta = miCuenta();
        return bd.tx().sinGrupo(() -> leer(cuenta)).orElseThrow(AltaPendiente::new);
    }

    @Override
    public Vista cambiarMisDatos(CambioDeDatos cambio) {
        UUID cuenta = miCuenta();
        String idioma = cambio.idioma() == null ? null
                : Idioma.deEtiqueta(cambio.idioma()).orElseThrow(() -> new ErrorDeNegocio("peticion-no-valida", 400)).etiqueta();
        return bd.tx().sinGrupo(() -> {
            int n = bd.jdbc().sql("""
                    update cuenta_datos set nombre = coalesce(?, nombre), apellidos = coalesce(?, apellidos),
                           telefono = coalesce(?, telefono), idioma = coalesce(?, idioma),
                           version = version + 1, actualizada_en = ?
                    where cuenta_id = ?""")
                    .params(limpio(cambio.nombre()), limpio(cambio.apellidos()), limpio(cambio.telefono()), idioma,
                            Timestamp.from(reloj.instant()), cuenta)
                    .update();
            if (n == 0) {
                throw new AltaPendiente();
            }
            return leer(cuenta).orElseThrow();
        });
    }

    private static String limpio(String s) {
        return s == null ? null : s.strip();
    }

    @Override
    public List<Vinculo> misVinculos() {
        UUID cuenta = miCuenta();
        return bd.tx().sinGrupo(() -> bd.jdbc().sql("""
                select tenant_id, persona_id from cuenta_persona
                where cuenta_id = ? and desde <= ? and (hasta is null or hasta > ?) order by tenant_id, persona_id""")
                .params(cuenta, Timestamp.from(reloj.instant()), Timestamp.from(reloj.instant()))
                .query((rs, n) -> new Vinculo(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class))).list());
    }

    @Override
    public boolean tengoVinculo(UUID tenantId, UUID personaId) {
        Optional<UUID> cuenta = ContextoActual.cuentaId();
        if (cuenta.isEmpty()) {
            return false;
        }
        Timestamp ahora = Timestamp.from(reloj.instant());
        // Sin grupo fijado: la política por cuenta deja ver solo los vínculos propios.
        return ContextoActual.con(Contexto.deCuenta(cuenta.get(), null), () -> bd.tx().sinGrupoNueva(() -> bd.jdbc().sql("""
                select exists (select 1 from cuenta_persona where cuenta_id = ? and tenant_id = ? and persona_id = ?
                               and desde <= ? and (hasta is null or hasta > ?))""")
                .params(cuenta.get(), tenantId, personaId, ahora, ahora).query(Boolean.class).single()));
    }

    @Override
    public void cerrarTodasMisSesiones() {
        UUID cuenta = miCuenta();
        String sujeto = bd.tx().sinGrupo(() -> {
            bd.jdbc().sql("update sesion set cerrada_en = ? where cuenta_id = ? and cerrada_en is null")
                    .params(Timestamp.from(reloj.instant()), cuenta).update();
            return bd.jdbc().sql("select idp_sujeto from cuenta where id = ?").param(cuenta).query(String.class).single();
        });
        try {
            proveedor.cerrarSesiones(sujeto);
        } catch (RuntimeException e) {
            // Las sesiones del backend ya están cerradas; repetir la operación es seguro.
            LOG.error("ALERTA no se han podido cerrar las sesiones en el proveedor de identidad: {}", e.getClass().getSimpleName());
            throw new ErrorDeNegocio("no-disponible", 503);
        }
    }

    @Override
    public Optional<String> idiomaDe(UUID cuentaId) {
        return ContextoActual.con(Contexto.deCuenta(cuentaId, null), () -> bd.tx().sinGrupoNueva(() -> bd.jdbc()
                .sql("select idioma from cuenta_datos where cuenta_id = ?").param(cuentaId).query(String.class).optional()));
    }

    @Override
    public java.util.Map<UUID, UUID> cuentasDePersonas(java.util.Collection<UUID> personas) {
        java.util.Map<UUID, UUID> r = new java.util.HashMap<>();
        if (personas.isEmpty()) {
            return r;
        }
        Timestamp ahora = Timestamp.from(reloj.instant());
        bd.tx().enGrupo(() -> bd.jdbc().sql("""
                select persona_id, cuenta_id from cuenta_persona
                where tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid and persona_id = any(?)
                  and desde <= ? and (hasta is null or hasta > ?)""")
                .params(personas.toArray(UUID[]::new), ahora, ahora)
                .query((rs, n) -> r.put(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class))).list());
        return r;
    }
}
