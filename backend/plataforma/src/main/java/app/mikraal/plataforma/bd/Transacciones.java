package app.mikraal.plataforma.bd;

import java.util.function.Supplier;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Forma de abrir transacciones en un módulo. Por defecto exigen grupo. {@link #sinGrupo} es solo para las
 * tablas de la lista revisada de tablas sin grupo (grupos, catálogos, cuentas).
 */
public final class Transacciones {

    private final GestorTransacciones gestor;
    private final TransactionTemplate requerida;
    private final TransactionTemplate nueva;
    private final TransactionTemplate lectura;

    public Transacciones(GestorTransacciones gestor) {
        this.gestor = gestor;
        this.requerida = new TransactionTemplate(gestor);
        this.nueva = new TransactionTemplate(gestor);
        this.nueva.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.lectura = new TransactionTemplate(gestor);
        this.lectura.setReadOnly(true);
    }

    /** Transacción con el grupo del contexto. Se une a la del mismo módulo si ya hay una abierta. */
    public <T> T enGrupo(Supplier<T> accion) {
        return requerida.execute(estado -> accion.get());
    }

    public void enGrupo(Runnable accion) {
        enGrupo(() -> {
            accion.run();
            return null;
        });
    }

    /** Transacción nueva e independiente con el grupo del contexto. */
    public <T> T enGrupoNueva(Supplier<T> accion) {
        return nueva.execute(estado -> accion.get());
    }

    public void enGrupoNueva(Runnable accion) {
        enGrupoNueva(() -> {
            accion.run();
            return null;
        });
    }

    /** Transacción de solo lectura con el grupo del contexto. */
    public <T> T lectura(Supplier<T> accion) {
        return lectura.execute(estado -> accion.get());
    }

    /** Transacción sin grupo: RLS no deja ver ninguna fila de grupo. */
    public <T> T sinGrupo(Supplier<T> accion) {
        return conMarca(requerida, accion);
    }

    /** Transacción nueva sin grupo. */
    public <T> T sinGrupoNueva(Supplier<T> accion) {
        return conMarca(nueva, accion);
    }

    private <T> T conMarca(TransactionTemplate plantilla, Supplier<T> accion) {
        boolean anterior = gestor.marcarSinGrupo(true);
        try {
            return plantilla.execute(estado -> {
                // La marca solo vale para abrir esta transacción: dentro, las nuevas vuelven a exigir grupo.
                gestor.marcarSinGrupo(anterior);
                return accion.get();
            });
        } finally {
            gestor.marcarSinGrupo(anterior);
        }
    }
}
