package app.mikraal.plataforma.cifrado;

import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.ContextoActual;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.Optional;
import java.util.UUID;

/**
 * Cifrado de campo por sobre. Cada grupo y ronda tiene su clave de datos, guardada envuelta por la clave
 * maestra ({@link AlmacenDeClaves}) en {@code plataforma.claves_datos}.
 *
 * <p>Formato del campo: {@code 0x01 | ronda (16 bytes) | IV (12) | texto cifrado y etiqueta}. El dato
 * adicional autenticado incluye grupo, tabla, columna y fila: un valor copiado a otra fila no se descifra.
 *
 * <p>Destruir la clave de una ronda deja ilegibles todos sus campos y no afecta a los de otras rondas.
 */
public class CifradoDeCampos {

    private static final byte VERSION = 1;

    private final ModuloBd plataforma;
    private final AlmacenDeClaves almacen;
    private final Clock reloj;

    public CifradoDeCampos(ModuloBd plataforma, AlmacenDeClaves almacen, Clock reloj) {
        this.plataforma = plataforma;
        this.almacen = almacen;
        this.reloj = reloj;
    }

    /** Dónde vive el campo. Se autentica junto al dato. */
    public record Ubicacion(String tabla, String columna, UUID filaId) {
    }

    public byte[] cifrar(UUID rondaId, String claro, Ubicacion donde) {
        UUID tenant = ContextoActual.tenantObligatorio();
        byte[] clave = claveDeDatos(tenant, rondaId, true).orElseThrow(ClaveDestruida::new);
        byte[] ct = Aes.cifrar(clave, claro.getBytes(StandardCharsets.UTF_8), aad(tenant, rondaId, donde));
        return ByteBuffer.allocate(1 + 16 + ct.length).put(VERSION)
                .putLong(rondaId.getMostSignificantBits()).putLong(rondaId.getLeastSignificantBits())
                .put(ct).array();
    }

    public String descifrar(byte[] cifrado, Ubicacion donde) {
        UUID tenant = ContextoActual.tenantObligatorio();
        if (cifrado == null || cifrado.length < 17 || cifrado[0] != VERSION) {
            throw new DatoIlegible();
        }
        ByteBuffer b = ByteBuffer.wrap(cifrado);
        b.get();
        UUID rondaId = new UUID(b.getLong(), b.getLong());
        byte[] ct = new byte[b.remaining()];
        b.get(ct);
        byte[] clave = claveDeDatos(tenant, rondaId, false).orElseThrow(DatoIlegible::new);
        try {
            return new String(Aes.descifrar(clave, ct, aad(tenant, rondaId, donde)), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException e) {
            throw new DatoIlegible();
        }
    }

    /** Ronda del campo cifrado, sin descifrarlo. */
    public static UUID rondaDe(byte[] cifrado) {
        ByteBuffer b = ByteBuffer.wrap(cifrado);
        b.get();
        return new UUID(b.getLong(), b.getLong());
    }

    /** Destruye la clave de datos de la ronda en el grupo activo. Es irreversible. */
    public void destruirClave(UUID rondaId) {
        UUID tenant = ContextoActual.tenantObligatorio();
        plataforma.tx().enGrupoNueva(() -> plataforma.jdbc()
                .sql("""
                     insert into claves_datos (tenant_id, ronda_id, clave_envuelta, creada_en, destruida_en)
                     values (?, ?, null, ?, ?)
                     on conflict (tenant_id, ronda_id) do update
                       set clave_envuelta = null, destruida_en = coalesce(claves_datos.destruida_en, excluded.destruida_en)""")
                .params(tenant, rondaId, ahora(), ahora())
                .update());
    }

    private Optional<byte[]> claveDeDatos(UUID tenant, UUID rondaId, boolean crearSiFalta) {
        String contexto = "grupo=" + tenant + "|ronda=" + rondaId;
        return plataforma.tx().enGrupoNueva(() -> {
            Optional<Optional<byte[]>> fila = leerClave(rondaId);
            if (fila.isEmpty() && crearSiFalta) {
                byte[] nueva = Aes.claveNueva();
                plataforma.jdbc()
                        .sql("insert into claves_datos (tenant_id, ronda_id, clave_envuelta, creada_en) values (?, ?, ?, ?) "
                             + "on conflict do nothing")
                        .params(tenant, rondaId, almacen.envolver(nueva, contexto), ahora())
                        .update();
                fila = leerClave(rondaId);
            }
            return fila.flatMap(e -> e).map(envuelta -> almacen.desenvolver(envuelta, contexto));
        });
    }

    /** Vacío si no existe; {@code Optional.of(Optional.empty())} si está destruida. */
    private Optional<Optional<byte[]>> leerClave(UUID rondaId) {
        return plataforma.jdbc().sql("select clave_envuelta from claves_datos where ronda_id = ?")
                .param(rondaId)
                .query((rs, n) -> Optional.ofNullable(rs.getBytes(1)))
                .optional();
    }

    private Timestamp ahora() {
        return Timestamp.from(reloj.instant());
    }

    private static String aad(UUID tenant, UUID rondaId, Ubicacion donde) {
        return "mikraal/v1|" + tenant + "|" + rondaId + "|" + donde.tabla() + "|" + donde.columna() + "|" + donde.filaId();
    }
}
