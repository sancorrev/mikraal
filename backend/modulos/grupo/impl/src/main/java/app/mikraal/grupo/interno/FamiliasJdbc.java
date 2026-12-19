package app.mikraal.grupo.interno;

import app.mikraal.acceso.api.Cuentas;
import app.mikraal.acceso.api.Objeto;
import app.mikraal.acceso.api.Permisos;
import app.mikraal.acceso.api.Relaciones;
import app.mikraal.acceso.api.SinPermiso;
import app.mikraal.grupo.api.Familias;
import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.errores.ErrorDeNegocio;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Paquete 03. Hijos, ficha y autorizaciones del titular, en el grupo activo. */
class FamiliasJdbc implements Familias {

    private final ModuloBd bd;
    private final Lecturas lecturas;
    private final Cuentas cuentas;
    private final Permisos permisos;
    private final DerechosTutor derechosTutor;

    FamiliasJdbc(ModuloBd bd, Lecturas lecturas, Cuentas cuentas, Permisos permisos, DerechosTutor derechosTutor) {
        this.bd = bd;
        this.lecturas = lecturas;
        this.cuentas = cuentas;
        this.permisos = permisos;
        this.derechosTutor = derechosTutor;
    }

    @Override
    public List<Hijo> misHijos() {
        UUID tenant = ContextoActual.tenantObligatorio();
        Set<UUID> yo = misPersonas(tenant);
        return bd.tx().enGrupo(() -> {
            List<Hijo> hijos = new ArrayList<>();
            for (UUID persona : yo) {
                for (UUID educando : lecturas.educandosDe(persona)) {
                    Lecturas.Persona p = lecturas.persona(educando).orElse(null);
                    if (p == null) {
                        continue;
                    }
                    Set<String> mios = lecturas.tutores(educando).stream().filter(t -> t.tutorId().equals(persona))
                            .findFirst().map(Lecturas.TutorVigente::derechos).orElse(Set.of());
                    hijos.add(new Hijo(p.id(), p.nombre(), p.apellidos(), lecturas.seccion(educando).orElse(null), mios));
                }
            }
            hijos.sort((a, b) -> a.nombre().compareTo(b.nombre()));
            return hijos;
        });
    }

    @Override
    public Ficha fichaDeHijo(UUID educandoId) {
        UUID tenant = ContextoActual.tenantObligatorio();
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        Set<UUID> yo = misPersonas(tenant);
        return bd.tx().enGrupo(() -> {
            // Un educando que no es hijo de la cuenta, o de otro grupo, responde igual que uno que no existe.
            Lecturas.Persona p = lecturas.persona(educandoId).orElseThrow(Lecturas::noEncontrado);
            List<Lecturas.TutorVigente> tutores = lecturas.tutores(educandoId);
            Lecturas.TutorVigente mio = tutores.stream().filter(t -> yo.contains(t.tutorId())).findFirst()
                    .orElseThrow(Lecturas::noEncontrado);
            if (!permisos.puede(cuenta, Relaciones.PUEDE_VER, Objeto.educando(educandoId))) {
                throw new ErrorDeNegocio("sin-derecho", 403, Map.of("derecho", "ver"));
            }
            return ficha(p, tutores, Set.of(mio.tutorId()), mio.derechos());
        });
    }

    @Override
    public Ficha miFicha() {
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        ContextoActual.tenantObligatorio();
        return bd.tx().enGrupo(() -> {
            UUID persona = lecturas.fichaDeTitular(cuenta).orElseThrow(() -> new ErrorDeNegocio("no-es-titular", 404));
            permisos.exigir(cuenta, Relaciones.TITULAR, Objeto.educando(persona));
            return ficha(lecturas.personaOError(persona), lecturas.tutores(persona), Set.of(), Familias.DERECHOS);
        });
    }

    @Override
    public Ficha cambiarAutorizacion(UUID tutorPersonaId, Set<String> derechos) {
        Set<String> nuevos = Lecturas.validar(derechos);
        UUID cuenta = ContextoActual.cuentaId().orElseThrow(SinPermiso::new);
        ContextoActual.tenantObligatorio();
        UUID educando = bd.tx().enGrupo(() -> {
            UUID persona = lecturas.fichaDeTitular(cuenta).orElseThrow(() -> new ErrorDeNegocio("no-es-titular", 404));
            permisos.exigir(cuenta, Relaciones.TITULAR, Objeto.educando(persona));
            Lecturas.TutorVigente tutor = lecturas.tutores(persona).stream().filter(t -> t.tutorId().equals(tutorPersonaId))
                    .findFirst().orElseThrow(Lecturas::noEncontrado);
            // Confirmar sin cambios también se guarda: es la confirmación que pide D2.
            derechosTutor.cambiar(tutor, persona, nuevos, "titular", null, cuenta);
            return persona;
        });
        derechosTutor.esperarAplicado(tutorPersonaId, educando, nuevos);
        return miFicha();
    }

    private Ficha ficha(Lecturas.Persona p, List<Lecturas.TutorVigente> tutores, Set<UUID> yo, Set<String> misDerechos) {
        List<Tutor> vistos = tutores.stream().map(t -> new Tutor(t.tutorId(), t.nombre(), t.apellidos(), t.parentesco(),
                t.derechos(), yo.contains(t.tutorId()), "titular".equals(t.origen()),
                "titular".equals(t.origen()) ? t.desde() : null)).toList();
        boolean titular = lecturas.titularDe(p.id()).isPresent();
        return new Ficha(p.id(), p.nombre(), p.apellidos(), p.fechaNacimiento(), lecturas.seccion(p.id()).orElse(null),
                lecturas.enElGrupoDesde(p.id()), lecturas.mayorDeEdad(p.fechaNacimiento()), titular, misDerechos, vistos,
                p.version());
    }

    private Set<UUID> misPersonas(UUID tenant) {
        Set<UUID> r = new java.util.HashSet<>();
        cuentas.misVinculos().stream().filter(v -> v.tenantId().equals(tenant)).forEach(v -> r.add(v.personaId()));
        return r;
    }
}
