package ar.linsaftw.demo.acceso;

import org.springframework.http.HttpStatus;

/** Error de dominio de acceso. Los mensajes son uniformes para no revelar existencia de cuentas. */
public final class AccesoException extends RuntimeException {

    private final HttpStatus estado;
    private final String codigo;
    private final Long reintentarSegundos;

    private AccesoException(HttpStatus estado, String codigo, String mensaje, Long reintentarSegundos) {
        super(mensaje);
        this.estado = estado;
        this.codigo = codigo;
        this.reintentarSegundos = reintentarSegundos;
    }

    static AccesoException credencialesInvalidas() {
        return new AccesoException(HttpStatus.UNAUTHORIZED, "CREDENCIALES_INVALIDAS",
                "Usuario o clave incorrectos.", null);
    }

    static AccesoException limiteAlcanzado(long reintentarSegundos) {
        return new AccesoException(HttpStatus.TOO_MANY_REQUESTS, "DEMASIADOS_INTENTOS",
                "Demasiados intentos. Espere antes de volver a intentar.", reintentarSegundos);
    }

    static AccesoException tokenInvalido() {
        return new AccesoException(HttpStatus.BAD_REQUEST, "TOKEN_INVALIDO",
                "El enlace no es valido o ya no esta disponible.", null);
    }

    static AccesoException claveNoValida(String motivo) {
        return new AccesoException(HttpStatus.BAD_REQUEST, "CLAVE_NO_VALIDA", motivo, null);
    }

    static AccesoException noEncontrado() {
        return new AccesoException(HttpStatus.NOT_FOUND, "NO_ENCONTRADO", "Recurso no encontrado.", null);
    }

    public HttpStatus estado() {
        return estado;
    }

    public String codigo() {
        return codigo;
    }

    public Long reintentarSegundos() {
        return reintentarSegundos;
    }
}
