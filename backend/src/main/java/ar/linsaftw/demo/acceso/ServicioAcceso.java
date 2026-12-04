package ar.linsaftw.demo.acceso;

import ar.linsaftw.demo.acceso.RepositorioAcceso.FilaResumenUsuario;
import ar.linsaftw.demo.acceso.RepositorioAcceso.FilaUsuario;
import ar.linsaftw.demo.acceso.RepositorioAcceso.RolConteo;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.stream.Collectors;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.core.session.SessionInformation;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reglas de acceso: autenticacion local ficticia, recuperacion con token de un uso, limites de tasa,
 * y consultas de usuarios siempre acotadas a la institucion de la sesion.
 */
@Service
class ServicioAcceso {

    static final String MENSAJE_RECUPERACION_UNIFORME =
            "Si la cuenta existe, se envio un enlace de recuperacion a su correo registrado.";

    private final AccesoProperties props;
    private final RepositorioAcceso repositorio;
    private final ClaveHasher hasher;
    private final LimitadorTasa limitador;
    private final SessionRegistry sesiones;

    ServicioAcceso(AccesoProperties props, RepositorioAcceso repositorio, ClaveHasher hasher,
                   LimitadorTasa limitador, SessionRegistry sesiones) {
        this.props = props;
        this.repositorio = repositorio;
        this.hasher = hasher;
        this.limitador = limitador;
        this.sesiones = sesiones;
    }

    /** Autentica con usuario y clave. Errores uniformes: no distingue usuario inexistente de clave errada. */
    PrincipalAcceso autenticar(String usuarioCrudo, String clave, String ip) {
        String usuario = normalizar(usuarioCrudo);
        limitar("login-ip", ip, props.loginPorIp(), props.ventanaLogin());
        limitar("login-usuario", usuario, props.loginPorUsuario(), props.ventanaLogin());

        Optional<FilaUsuario> fila = repositorio.buscarActivoPorUsuario(usuario);
        boolean ok;
        if (fila.isPresent()) {
            ok = hasher.coincide(clave, fila.get().claveHash());
        } else {
            hasher.coincideFicticio(clave);
            ok = false;
        }
        if (!ok) {
            repositorio.auditar(null, fila.map(FilaUsuario::id).orElse(null), "LOGIN", "FALLO");
            throw AccesoException.credencialesInvalidas();
        }
        FilaUsuario f = fila.get();
        repositorio.auditar(f.institucionId(), f.id(), "LOGIN", "OK");
        return principalDe(f);
    }

    void cerrarSesion(PrincipalAcceso principal) {
        repositorio.auditar(principal.institucionId(), principal.id(), "LOGOUT", "OK");
    }

    /**
     * Solicita recuperacion. La respuesta del controlador es siempre la misma; los limites se cuentan
     * por IP y por usuario normalizado, exista o no la cuenta.
     */
    @Transactional
    void solicitarRecuperacion(String usuarioCrudo, String ip) {
        String usuario = normalizar(usuarioCrudo);
        limitar("rec-ip", ip, props.recuperacionPorIp(), props.ventanaRecuperacion());
        limitar("rec-usuario", usuario, props.recuperacionPorUsuario(), props.ventanaRecuperacion());

        String token = Criptografia.generarToken();
        Optional<FilaUsuario> fila = repositorio.buscarActivoPorUsuario(usuario);
        if (fila.isEmpty()) {
            return;
        }
        FilaUsuario f = fila.get();
        repositorio.invalidarTokensActivos(f.id());
        repositorio.insertarToken(f.id(), Criptografia.sha256Hex(token), props.tokenVigencia());
        String enlace = props.urlBasePublica() + "/recuperar?token=" + token;
        repositorio.insertarCorreoSimulado(f.id(), f.correo(), "Recuperacion de acceso (demo sintetica)",
                "Enlace de un solo uso, vence en " + props.tokenVigencia().toMinutes() + " minutos: " + enlace);
        repositorio.auditar(f.institucionId(), f.id(), "RECUPERACION_SOLICITADA", "ENVIADA");
    }

    /**
     * Confirma recuperacion: consume el token de forma atomica, fija la nueva clave, invalida tokens
     * restantes y cierra las sesiones previas del usuario. Cualquier fallo revierte el consumo del token.
     */
    @Transactional
    void confirmarRecuperacion(String token, String clave, String ip) {
        limitar("conf-ip", ip, props.confirmacionPorIp(), props.ventanaLogin());

        Optional<Long> usuarioId = repositorio.consumirToken(Criptografia.sha256Hex(token));
        if (usuarioId.isEmpty()) {
            throw AccesoException.tokenInvalido();
        }
        FilaUsuario f = repositorio.buscarPorId(usuarioId.get()).orElseThrow(AccesoException::tokenInvalido);
        PoliticaClave.validar(f.usuario(), clave);

        repositorio.actualizarClave(f.id(), hasher.hashear(clave));
        repositorio.invalidarTokensActivos(f.id());
        expirarSesiones(principalDe(f));
        repositorio.auditar(f.institucionId(), f.id(), "RECUPERACION_CONFIRMADA", "OK");
    }

    List<FilaResumenUsuario> listarUsuarios(long institucionId) {
        return repositorio.listarEnInstitucion(institucionId);
    }

    FilaResumenUsuario obtenerUsuario(long id, long institucionId) {
        return repositorio.buscarEnInstitucion(id, institucionId).orElseThrow(AccesoException::noEncontrado);
    }

    /** Conteo agregado por rol dentro de la institucion del analista. No expone filas individuales. */
    Map<String, Long> resumenPorRol(long institucionId) {
        return repositorio.contarPorRol(institucionId).stream()
                .collect(Collectors.toMap(c -> c.rol().name(), RolConteo::total, (a, b) -> a, TreeMap::new));
    }

    private void limitar(String accion, String valor, int maximo, Duration ventana) {
        if (!limitador.permitir(accion, valor, maximo, ventana)) {
            throw AccesoException.limiteAlcanzado(ventana.toSeconds());
        }
    }

    private void expirarSesiones(PrincipalAcceso principal) {
        for (SessionInformation info : sesiones.getAllSessions(principal, false)) {
            info.expireNow();
        }
    }

    static PrincipalAcceso principalDe(FilaUsuario f) {
        return new PrincipalAcceso(f.id(), f.institucionId(), f.usuario(), f.rol());
    }

    private static String normalizar(String usuario) {
        return usuario == null ? "" : usuario.trim().toLowerCase(Locale.ROOT);
    }
}
