package app.mikraal.grupo.interno;

import app.mikraal.acceso.api.SinPermiso;
import app.mikraal.grupo.api.GruposPublicos;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.errores.ErrorDeNegocio;
import java.security.SecureRandom;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.text.Normalizer;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Paquete 04. Encontrar un grupo: la proyección {@code grupo.ficha_publica} con solo los campos públicos, el
 * enlace del grupo y «Ya estoy en este grupo». La proyección la rehace el módulo en la misma transacción que
 * cambia los ajustes ({@link #refrescar()}).
 */
class FichasPublicas implements GruposPublicos {

    static final int POR_PAGINA = 20;
    static final int PETICIONES_AL_DIA = 3;
    private static final SecureRandom AZAR = new SecureRandom();

    private final ModuloBd bd;
    private final Lecturas lecturas;
    private final AccesoDelSolicitante acceso;
    private final Limites limites;
    private final JsonMapper json;

    FichasPublicas(ModuloBd bd, Lecturas lecturas, AccesoDelSolicitante acceso, Limites limites, JsonMapper json) {
        this.bd = bd;
        this.lecturas = lecturas;
        this.acceso = acceso;
        this.limites = limites;
        this.json = json;
    }

    // --- Familia ---------------------------------------------------------------------------------------------

    @Override
    public Pagina buscar(String texto, int pagina) {
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        String t = normalizar(texto);
        if (t.length() < 3 || t.length() > 80 || pagina < 1 || pagina > 50) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        limites.comprobar("buscar/" + cuenta, 30, Duration.ofMinutes(1));
        String patron = "%" + t.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        List<FichaPublica> filas = bd.tx().sinGrupo(() -> bd.jdbc().sql(SELECT + """
                 where buscable and texto_busqueda like ? escape '\\'
                 order by nombre, grupo_id limit ? offset ?""")
                .params(patron, POR_PAGINA + 1, (pagina - 1) * POR_PAGINA).query(this::fila).list());
        boolean hayMas = filas.size() > POR_PAGINA;
        return new Pagina(hayMas ? filas.subList(0, POR_PAGINA) : filas, pagina, hayMas);
    }

    @Override
    public FichaPublica ficha(UUID grupoId) {
        ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        return bd.tx().sinGrupo(() -> bd.jdbc().sql(SELECT + " where buscable and grupo_id = ?").param(grupoId)
                .query(this::fila).optional()).orElseThrow(Lecturas::noEncontrado);
    }

    @Override
    public FichaPublica porEnlace(String codigo) {
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        limites.comprobar("enlace/" + cuenta, 10, Duration.ofMinutes(1));
        return bd.tx().sinGrupo(() -> bd.jdbc().sql(SELECT + """
                 where verificado and grupo_id = (select grupo_id from enlace_grupo where codigo = ? and revocado_en is null)""")
                .param(codigo == null ? "" : codigo).query(this::fila).optional()).orElseThrow(Lecturas::noEncontrado);
    }

    @Override
    public UUID pedirVinculo(PeticionDeVinculo p) {
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        if (p.id() == null || p.fechaNacimiento() == null || !texto(p.nombre(), 80) || !texto(p.apellidos(), 120)) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        UUID tenant = acceso.grupoParaPedir(p.grupoId(), p.codigoEnlace());
        // No se busca al educando: siempre las mismas operaciones, exista o no (mismo tiempo, misma respuesta).
        return acceso.enGrupo(cuenta, tenant, () -> {
            lecturas.bloquear(cuenta);
            boolean repetida = bd.jdbc().sql("select count(*) from buzon_peticiones where peticion_id = ?").param(p.id())
                    .query(Integer.class).single() > 0;
            if (repetida) {
                return p.id();
            }
            Timestamp ahora = lecturas.ahora();
            int hoy = bd.jdbc().sql("select count(*) from buzon_peticiones where cuenta_id = ? and creada_en > ?")
                    .params(cuenta, Timestamp.from(ahora.toInstant().minus(Duration.ofDays(1)))).query(Integer.class).single();
            if (hoy >= PETICIONES_AL_DIA) {
                throw new ErrorDeNegocio("limite-de-solicitudes", 429, Map.of("limite", PETICIONES_AL_DIA));
            }
            boolean bloqueada = bd.jdbc().sql("select count(*) from bloqueo_cuenta where cuenta_id = ?").param(cuenta)
                    .query(Integer.class).single() > 0;
            bd.jdbc().sql("""
                    insert into peticion_vinculo (id, tenant_id, cuenta_id, nombre, apellidos, fecha_nacimiento, descartada, creada_en)
                    values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?, ?)""")
                    .params(p.id(), cuenta, p.nombre().trim(), p.apellidos().trim(), Date.valueOf(p.fechaNacimiento()), bloqueada, ahora)
                    .update();
            bd.jdbc().sql("insert into buzon_peticiones (peticion_id, cuenta_id, creada_en) values (?, ?, ?)")
                    .params(p.id(), cuenta, ahora).update();
            return p.id();
        });
    }

    // --- Dentro del grupo activo -----------------------------------------------------------------------------

    /** La ficha tal como la verá una familia, construida desde las tablas del grupo (transacción con grupo). */
    FichaPublica construir() {
        UUID tenant = ContextoActual.tenantObligatorio();
        Map<String, Object> g = bd.jdbc().sql("select nombre, coalesce(municipio, ''), verificado, plazo_abierto from grupo where id = ?")
                .param(tenant).query((rs, n) -> Map.<String, Object>of("nombre", rs.getString(1), "municipio", rs.getString(2),
                        "verificado", rs.getBoolean(3), "plazo", rs.getBoolean(4))).single();
        Optional<String> ronda = bd.jdbc().sql("select nombre from ronda where estado = 'abierta'").query(String.class).optional();
        boolean abierto = (Boolean) g.get("verificado") && (Boolean) g.get("plazo") && ronda.isPresent();
        List<SeccionPublica> secciones = bd.jdbc().sql("select tipo, nombre, edad_min, edad_max from seccion order by edad_min")
                .query((rs, n) -> new SeccionPublica(rs.getString(1), rs.getString(2), rs.getInt(3), rs.getInt(4))).list();
        return new FichaPublica(tenant, (String) g.get("nombre"), (String) g.get("municipio"), abierto,
                abierto ? ronda.get() : null, secciones);
    }

    /** Rehace la proyección pública del grupo activo, en la transacción del llamador. */
    void refrescar() {
        UUID tenant = ContextoActual.tenantObligatorio();
        FichaPublica f = construir();
        Map<String, Object> g = bd.jdbc().sql("select verificado, visibilidad from grupo where id = ?").param(tenant)
                .query((rs, n) -> Map.<String, Object>of("verificado", rs.getBoolean(1), "visibilidad", rs.getString(2))).single();
        boolean verificado = (Boolean) g.get("verificado");
        LocalDate inicio = bd.jdbc().sql("select desde from ronda where estado = 'abierta'").query(LocalDate.class).optional().orElse(null);
        bd.jdbc().sql("""
                insert into ficha_publica (grupo_id, nombre, municipio, texto_busqueda, verificado, buscable, plazo_abierto,
                                           ronda_nombre, ronda_inicio, secciones, actualizada_en)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, cast(? as jsonb), ?)
                on conflict (grupo_id) do update set nombre = excluded.nombre, municipio = excluded.municipio,
                  texto_busqueda = excluded.texto_busqueda, verificado = excluded.verificado, buscable = excluded.buscable,
                  plazo_abierto = excluded.plazo_abierto, ronda_nombre = excluded.ronda_nombre,
                  ronda_inicio = excluded.ronda_inicio, secciones = excluded.secciones, actualizada_en = excluded.actualizada_en""")
                .params(tenant, f.nombre(), f.municipio(), normalizar(f.nombre() + " " + f.municipio()), verificado,
                        verificado && "buscable".equals(g.get("visibilidad")), f.plazoAbierto(), f.rondaNombre(),
                        inicio == null ? null : Date.valueOf(inicio), json.writeValueAsString(f.secciones()), lecturas.ahora())
                .update();
    }

    /** Enlace vigente del grupo activo; si no tiene, lo crea. */
    String enlaceVigente() {
        UUID tenant = ContextoActual.tenantObligatorio();
        return bd.jdbc().sql("select codigo from enlace_grupo where grupo_id = ? and revocado_en is null").param(tenant)
                .query(String.class).optional().orElseGet(this::enlaceNuevo);
    }

    /** Revoca el vigente (si lo hay) y crea otro. El anterior deja de servir al momento. */
    String enlaceNuevo() {
        UUID tenant = ContextoActual.tenantObligatorio();
        lecturas.bloquear(tenant);
        Timestamp ahora = lecturas.ahora();
        bd.jdbc().sql("update enlace_grupo set revocado_en = ? where grupo_id = ? and revocado_en is null").params(ahora, tenant).update();
        byte[] b = new byte[16];
        AZAR.nextBytes(b);
        String codigo = Base64.getUrlEncoder().withoutPadding().encodeToString(b);
        bd.jdbc().sql("insert into enlace_grupo (codigo, grupo_id, creado_en) values (?, ?, ?)").params(codigo, tenant, ahora).update();
        return codigo;
    }

    // --- Ayudas ----------------------------------------------------------------------------------------------

    private static final String SELECT = "select grupo_id, nombre, municipio, plazo_abierto, ronda_nombre, secciones::text from ficha_publica";

    private FichaPublica fila(ResultSet rs, int n) throws SQLException {
        List<SeccionPublica> secciones = new ArrayList<>(json.readValue(rs.getString(6), new TypeReference<List<SeccionPublica>>() { }));
        return new FichaPublica(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getBoolean(4), rs.getString(5),
                secciones);
    }

    /** Minúsculas, sin tildes ni espacios repetidos: así se guarda y así se busca. */
    static String normalizar(String s) {
        if (s == null) {
            return "";
        }
        String sinTildes = Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return sinTildes.toLowerCase(Locale.ROOT).trim().replaceAll("\\s+", " ");
    }

    static boolean texto(String s, int max) {
        return s != null && !s.isBlank() && s.length() <= max;
    }
}
