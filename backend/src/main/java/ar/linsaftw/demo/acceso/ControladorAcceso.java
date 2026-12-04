package ar.linsaftw.demo.acceso;

import ar.linsaftw.demo.acceso.RepositorioAcceso.FilaResumenUsuario;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * API de acceso bajo /api/demo/v1/acceso. La autorizacion de cada ruta se declara en
 * ConfiguracionAcceso (denegar por defecto) y se valida en el servidor, no solo en la SPA.
 */
@RestController
@RequestMapping("/api/demo/v1/acceso")
class ControladorAcceso {

    private static final SecurityContextRepository CONTEXTO_SESION = new HttpSessionSecurityContextRepository();

    record SolicitudLogin(@NotBlank @Size(max = 64) String usuario,
                          @NotBlank @Size(max = 128) String clave) {
    }

    record SolicitudRecuperacion(@NotBlank @Size(max = 64) String usuario) {
    }

    record ConfirmacionRecuperacion(@NotBlank @Size(max = 128) String token,
                                    @NotBlank @Size(max = 256) String clave) {
    }

    record SesionDto(String usuario, String rol, long institucionId) {
    }

    record UsuarioDto(long id, String usuario, String nombreVisible, String rol) {
    }

    record MensajeDto(String mensaje) {
    }

    private final ServicioAcceso servicio;
    private final SessionRegistry sesiones;

    ControladorAcceso(ServicioAcceso servicio, SessionRegistry sesiones) {
        this.servicio = servicio;
        this.sesiones = sesiones;
    }

    /** Token CSRF para la SPA. Llamar antes de cualquier POST, PUT o DELETE. */
    @GetMapping("/csrf")
    Map<String, String> csrf(HttpServletRequest request) {
        CsrfToken token = (CsrfToken) request.getAttribute(CsrfToken.class.getName());
        return Map.of(
                "nombreCabecera", token.getHeaderName(),
                "nombreParametro", token.getParameterName(),
                "token", token.getToken());
    }

    @PostMapping("/sesiones")
    ResponseEntity<SesionDto> iniciar(@Valid @RequestBody SolicitudLogin cuerpo,
                                      HttpServletRequest request, HttpServletResponse response) {
        PrincipalAcceso principal = servicio.autenticar(cuerpo.usuario(), cuerpo.clave(), request.getRemoteAddr());

        // Session fixation: el identificador previo al login deja de autenticar.
        if (request.getSession(false) != null) {
            request.changeSessionId();
        }
        SecurityContext contexto = SecurityContextHolder.createEmptyContext();
        contexto.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_" + principal.rol().name()))));
        CONTEXTO_SESION.saveContext(contexto, request, response);
        HttpSession sesion = request.getSession(false);
        sesiones.registerNewSession(sesion.getId(), principal);

        return ResponseEntity.ok(new SesionDto(principal.usuario(), principal.rol().name(), principal.institucionId()));
    }

    @GetMapping("/sesion")
    SesionDto actual(@AuthenticationPrincipal PrincipalAcceso principal) {
        return new SesionDto(principal.usuario(), principal.rol().name(), principal.institucionId());
    }

    @DeleteMapping("/sesiones")
    ResponseEntity<Void> cerrar(@AuthenticationPrincipal PrincipalAcceso principal, HttpServletRequest request) {
        servicio.cerrarSesion(principal);
        HttpSession sesion = request.getSession(false);
        if (sesion != null) {
            sesion.invalidate();
        }
        SecurityContextHolder.clearContext();
        return ResponseEntity.noContent().build();
    }

    /** Respuesta identica para cuentas existentes e inexistentes (I-02). */
    @PostMapping("/recuperaciones")
    ResponseEntity<MensajeDto> solicitarRecuperacion(@Valid @RequestBody SolicitudRecuperacion cuerpo,
                                                     HttpServletRequest request) {
        servicio.solicitarRecuperacion(cuerpo.usuario(), request.getRemoteAddr());
        return ResponseEntity.status(HttpStatus.ACCEPTED)
                .body(new MensajeDto(ServicioAcceso.MENSAJE_RECUPERACION_UNIFORME));
    }

    @PostMapping("/recuperaciones/confirmaciones")
    ResponseEntity<Void> confirmarRecuperacion(@Valid @RequestBody ConfirmacionRecuperacion cuerpo,
                                               HttpServletRequest request) {
        servicio.confirmarRecuperacion(cuerpo.token(), cuerpo.clave(), request.getRemoteAddr());
        return ResponseEntity.noContent().build();
    }

    /** Solo ADMIN, y solo usuarios de su propia institucion. */
    @GetMapping("/usuarios")
    List<UsuarioDto> listarUsuarios(@AuthenticationPrincipal PrincipalAcceso principal) {
        return servicio.listarUsuarios(principal.institucionId()).stream().map(ControladorAcceso::aDto).toList();
    }

    /** Recurso ajeno a la institucion responde 404, igual que uno inexistente (T-01). */
    @GetMapping("/usuarios/{id}")
    UsuarioDto obtenerUsuario(@PathVariable long id, @AuthenticationPrincipal PrincipalAcceso principal) {
        return aDto(servicio.obtenerUsuario(id, principal.institucionId()));
    }

    /** ANALISTA o ADMIN: solo conteos agregados de la institucion, sin filas individuales. */
    @GetMapping("/analisis/resumen")
    Map<String, Long> resumen(@AuthenticationPrincipal PrincipalAcceso principal) {
        return servicio.resumenPorRol(principal.institucionId());
    }

    private static UsuarioDto aDto(FilaResumenUsuario f) {
        return new UsuarioDto(f.id(), f.usuario(), f.nombreVisible(), f.rol().name());
    }
}
