package ar.linsaftw.demo.interop.dominio;

import java.util.List;

/**
 * Sistemas de origen declarados para interoperabilidad. Cada uno solo admite
 * los tipos canonicos que le corresponden segun la inspeccion de fuentes publicas.
 */
public enum FuenteOrigen {

	GUARANI(TipoRegistro.ALUMNO, TipoRegistro.OFERTA, TipoRegistro.ACTIVIDAD),
	ARAUCANO(TipoRegistro.ALUMNO, TipoRegistro.ACTIVIDAD),
	MAPUCHE(TipoRegistro.CARGO),
	PILAGA(TipoRegistro.MOVIMIENTO_FINANCIERO),
	KOLLA(TipoRegistro.ENCUESTA_RESPUESTA);

	private final List<TipoRegistro> tipos;

	FuenteOrigen(TipoRegistro... tipos) {
		this.tipos = List.of(tipos);
	}

	public List<TipoRegistro> tipos() {
		return tipos;
	}

	public boolean admite(TipoRegistro tipo) {
		return tipos.contains(tipo);
	}
}
