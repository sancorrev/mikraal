package app.mikraal.grupo.interno;

import app.mikraal.acceso.api.Objeto;
import app.mikraal.acceso.api.Permisos;
import app.mikraal.acceso.api.Relaciones;
import app.mikraal.acceso.api.SinPermiso;
import app.mikraal.grupo.api.AjustesDeInscripcion;
import app.mikraal.grupo.api.Familias;
import app.mikraal.grupo.api.GestionDeInscripciones;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.errores.ErrorDeNegocio;
import java.sql.Timestamp;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Paquete 04. Ajustes de inscripción del grupo activo: solo la coordinación de grupo. */
class AjustesJdbc implements AjustesDeInscripcion {

    static final String PREFIJO_ENLACE = "mikraal://enlaces/";

    private final ModuloBd bd;
    private final Lecturas lecturas;
    private final Permisos permisos;
    private final FichasPublicas fichas;

    AjustesJdbc(ModuloBd bd, Lecturas lecturas, Permisos permisos, FichasPublicas fichas) {
        this.bd = bd;
        this.lecturas = lecturas;
        this.permisos = permisos;
        this.fichas = fichas;
    }

    @Override
    public Ajustes ver() {
        exigir();
        return bd.tx().enGrupo(() -> leer(fichas.enlaceVigente()));
    }

    @Override
    public Ajustes cambiar(String visibilidad, boolean plazoAbierto, List<Tope> topes) {
        exigir();
        if (!Set.of("solo_enlace", "buscable").contains(visibilidad)
                || (topes != null && topes.stream().anyMatch(t -> t.seccionId() == null || (t.tope() != null && (t.tope() < 0 || t.tope() > 500))))) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        return bd.tx().enGrupo(() -> {
            UUID tenant = ContextoActual.tenantObligatorio();
            boolean verificado = bd.jdbc().sql("select verificado from grupo where id = ? for update").param(tenant).query(Boolean.class).single();
            if (!verificado && ("buscable".equals(visibilidad) || plazoAbierto)) {
                throw new ErrorDeNegocio("grupo-sin-verificar", 409);
            }
            bd.jdbc().sql("update grupo set visibilidad = ?, plazo_abierto = ? where id = ?").params(visibilidad, plazoAbierto, tenant).update();
            for (Tope t : topes == null ? List.<Tope>of() : topes) {
                if (bd.jdbc().sql("update seccion set tope = ? where id = ?").params(t.tope(), t.seccionId()).update() == 0) {
                    throw Lecturas.noEncontrado();
                }
            }
            fichas.refrescar();
            return leer(fichas.enlaceVigente());
        });
    }

    @Override
    public Ajustes renovarEnlace() {
        exigir();
        return bd.tx().enGrupo(() -> leer(fichas.enlaceNuevo()));
    }

    private Ajustes leer(String codigo) {
        UUID tenant = ContextoActual.tenantObligatorio();
        Object[] g = bd.jdbc().sql("select verificado, visibilidad, plazo_abierto from grupo where id = ?").param(tenant)
                .query((rs, n) -> new Object[] {rs.getBoolean(1), rs.getString(2), rs.getBoolean(3)}).single();
        Timestamp creado = bd.jdbc().sql("select creado_en from enlace_grupo where codigo = ?").param(codigo).query(Timestamp.class).single();
        Timestamp ahora = lecturas.ahora();
        List<GestionDeInscripciones.Ocupacion> secciones = bd.jdbc().sql("""
                select s.id, s.nombre, s.tipo, s.tope,
                  (select count(*) from pertenencia pe join ronda ro on ro.id = pe.ronda_id and ro.estado = 'abierta'
                   where pe.seccion_id = s.id and pe.rol = 'educando' and pe.desde <= ? and (pe.hasta is null or pe.hasta > ?))
                from seccion s order by s.edad_min""")
                .params(ahora, ahora)
                .query((rs, n) -> new GestionDeInscripciones.Ocupacion(
                        new Familias.Seccion(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)), rs.getInt(5),
                        (Integer) rs.getObject(4))).list();
        return new Ajustes((Boolean) g[0], (String) g[1], (Boolean) g[2], new Enlace(codigo, PREFIJO_ENLACE + codigo, creado.toInstant()),
                secciones, fichas.construir());
    }

    private void exigir() {
        UUID tenant = ContextoActual.tenantObligatorio();
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        permisos.exigir(cuenta, Relaciones.COORDINACION, Objeto.grupo(tenant));
    }
}
