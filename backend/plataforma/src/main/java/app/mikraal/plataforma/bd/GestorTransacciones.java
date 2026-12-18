package app.mikraal.plataforma.bd;

import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.contexto.SinGrupoActivo;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.Optional;
import java.util.UUID;
import javax.sql.DataSource;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.TransactionDefinition;

/**
 * Gestor de transacciones de un módulo. Al abrir cada transacción fija, con alcance de transacción
 * ({@code SET LOCAL}), el grupo y la cuenta del contexto:
 *
 * <pre>select set_config('app.tenant_id', ?, true), set_config('app.cuenta_id', ?, true)</pre>
 *
 * <p>Una transacción de negocio sin grupo se rechaza aquí, antes de pedir una conexión. Solo las
 * transacciones abiertas con {@link Transacciones#sinGrupo} pueden empezar sin grupo, y en ellas RLS no deja
 * ver ninguna fila de grupo.
 */
public class GestorTransacciones extends JdbcTransactionManager {

    private static final String FIJAR =
            "select set_config('app.tenant_id', ?, true), set_config('app.cuenta_id', ?, true)";

    private final String modulo;
    private final ThreadLocal<Boolean> sinGrupo = ThreadLocal.withInitial(() -> false);

    public GestorTransacciones(String modulo, DataSource dataSource) {
        super(dataSource);
        this.modulo = modulo;
    }

    public String modulo() {
        return modulo;
    }

    boolean marcarSinGrupo(boolean valor) {
        boolean anterior = sinGrupo.get();
        sinGrupo.set(valor);
        return anterior;
    }

    @Override
    protected void doBegin(Object transaction, TransactionDefinition definition) {
        if (!sinGrupo.get() && ContextoActual.tenantId().isEmpty()) {
            throw new SinGrupoActivo();
        }
        super.doBegin(transaction, definition);
    }

    @Override
    protected void prepareTransactionalConnection(Connection con, TransactionDefinition definition)
            throws SQLException {
        super.prepareTransactionalConnection(con, definition);
        Optional<UUID> tenant = sinGrupo.get() ? Optional.empty() : ContextoActual.tenantId();
        Optional<UUID> cuenta = ContextoActual.cuentaId();
        try (PreparedStatement ps = con.prepareStatement(FIJAR)) {
            ps.setString(1, tenant.map(UUID::toString).orElse(""));
            ps.setString(2, cuenta.map(UUID::toString).orElse(""));
            ps.execute();
        }
    }
}
