package app.mikraal.plataforma.cifrado;

/** Un campo cifrado no se puede leer: su clave se destruyó o el dato no corresponde a ese sitio. */
public class DatoIlegible extends RuntimeException {

    public DatoIlegible() {
        super("dato-ilegible", null, false, false);
    }
}
