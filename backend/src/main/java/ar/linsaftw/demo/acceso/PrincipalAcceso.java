package ar.linsaftw.demo.acceso;

/**
 * Identidad autenticada guardada en la sesion. El tenant (institucionId) sale siempre de la sesion,
 * nunca de parametros del cliente.
 */
public record PrincipalAcceso(long id, long institucionId, String usuario, Rol rol) {
}
