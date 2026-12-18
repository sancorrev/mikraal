package app.mikraal.acceso.interno;

import app.mikraal.acceso.api.Objeto;
import app.mikraal.acceso.api.Permisos;
import app.mikraal.acceso.api.Tupla;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** {@link Permisos} sobre OpenFGA. */
class PermisosOpenFga implements Permisos {

    private final OpenFgaCliente fga;

    PermisosOpenFga(OpenFgaCliente fga) {
        this.fga = fga;
    }

    @Override
    public boolean puede(UUID cuentaId, String relacion, Objeto objeto) {
        if (cuentaId == null) {
            return false;
        }
        return fga.check(new OpenFgaCliente.Clave(Objeto.cuenta(cuentaId).toString(), relacion, objeto.toString()));
    }

    @Override
    public List<UUID> objetosCon(UUID cuentaId, String relacion, String tipo) {
        return fga.listObjects(Objeto.cuenta(cuentaId).toString(), relacion, tipo).stream()
                .map(o -> UUID.fromString(o.substring(o.indexOf(':') + 1)))
                .toList();
    }

    @Override
    public void conceder(Collection<Tupla> tuplas) {
        fga.escribir(tuplas.stream().map(PermisosOpenFga::clave).toList(), List.of());
    }

    @Override
    public void retirar(Collection<Tupla> tuplas) {
        fga.escribir(List.of(), tuplas.stream().map(PermisosOpenFga::clave).toList());
    }

    private static OpenFgaCliente.Clave clave(Tupla t) {
        return new OpenFgaCliente.Clave(t.sujeto().toString(), t.relacion(), t.objeto().toString());
    }
}
