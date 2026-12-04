package ar.linsaftw.demo.araucano;

import java.time.LocalDate;

/** Periodo academico Araucano: "informa 2018" = 01/04/2018 a 31/03/2019 (wiki Guarani-Araucano). */
record AraucanoPeriodo(int anio) {

	static AraucanoPeriodo de(int anio) {
		if (anio < 1900 || anio > 2999) {
			throw AraucanoException.solicitud("ARAU-400-PERIODO",
					"Año de período fuera de rango: " + anio,
					"Usar un año entre 1900 y 2999. El período va del 01/04/AAAA al 31/03/AAAA+1.");
		}
		return new AraucanoPeriodo(anio);
	}

	LocalDate inicio() {
		return LocalDate.of(anio, 4, 1);
	}

	LocalDate fin() {
		return LocalDate.of(anio + 1, 3, 31);
	}
}
