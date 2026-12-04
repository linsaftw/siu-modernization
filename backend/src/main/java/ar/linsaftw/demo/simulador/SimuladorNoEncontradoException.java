package ar.linsaftw.demo.simulador;

import java.util.UUID;

/** Recurso del simulador inexistente; se traduce a 404. */
public class SimuladorNoEncontradoException extends RuntimeException {

	public SimuladorNoEncontradoException(String recurso, UUID id) {
		super(recurso + " no encontrado: " + id);
	}
}
