package ar.linsaftw.demo.acceso;

import java.security.Principal;

/**
 * Identidad autenticada guardada en la sesion. El tenant (institucionId) sale siempre de la sesion,
 * nunca de parametros del cliente. Implementa Principal para que Authentication.getName() sea el usuario
 * (no el toString del record).
 */
public record PrincipalAcceso(long id, long institucionId, String usuario, Rol rol) implements Principal {

    @Override
    public String getName() {
        return usuario;
    }
}
