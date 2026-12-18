package app.mikraal.app.seguridad;

import app.mikraal.acceso.api.Sesiones;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.UncheckedIOException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Fija el {@link Contexto} de la petición a partir del token ya validado y de la sesión en servidor: cuenta y
 * grupo activo. El grupo nunca sale de un parámetro, una cabecera o el cuerpo de la petición.
 */
class FiltroDeContexto extends OncePerRequestFilter {

    private final Sesiones sesiones;

    FiltroDeContexto(Sesiones sesiones) {
        this.sesiones = sesiones;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        if (!(SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken token)) {
            chain.doFilter(req, res);
            return;
        }
        Sesiones.SesionResuelta s = sesiones.resolver(token.getToken().getSubject(), token.getToken().getClaimAsString("sid"));
        Contexto contexto = new Contexto(s.cuentaId().orElse(null), s.tenantId().orElse(null), null);
        try {
            ContextoActual.con(contexto, () -> {
                try {
                    chain.doFilter(req, res);
                } catch (IOException e) {
                    throw new UncheckedIOException(e);
                } catch (ServletException e) {
                    throw new EnvolturaServlet(e);
                }
            });
        } catch (UncheckedIOException e) {
            throw e.getCause();
        } catch (EnvolturaServlet e) {
            throw (ServletException) e.getCause();
        }
    }

    private static final class EnvolturaServlet extends RuntimeException {
        EnvolturaServlet(ServletException e) {
            super(e);
        }
    }
}
