package ar.linsaftw.demo.tablero;

import ar.linsaftw.demo.tablero.TableroDtos.Campo;
import ar.linsaftw.demo.tablero.TableroDtos.Diccionario;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Diccionario de datos publicado junto con los agregados del tablero. */
final class TableroDiccionario {

	static final String REGLA_SUPRESION = "Un grupo con poblacion menor que k no publica metricas: "
			+ "suprimido=true y valores nulos. La poblacion es ingresantes, inscriptos, docentes requeridos o cargos segun indicador.";

	private static final List<Campo> CAMPOS = List.of(
			// oferta
			new Campo("oferta", "materia", "texto", "codigo", "Codigo de materia dentro de la institucion y periodo."),
			new Campo("oferta", "comisiones", "entero", "unidades", "Cantidad de comisiones ofrecidas de la materia."),
			new Campo("oferta", "cupo", "entero", "lugares", "Suma de cupos de las comisiones."),
			new Campo("oferta", "inscriptos", "entero", "personas", "Suma de inscriptos en las comisiones. Es la poblacion de supresion."),
			new Campo("oferta", "ocupacion", "decimal[4]", "proporcion", "inscriptos / cupo. Nulo si cupo es 0."),
			// retencion
			new Campo("retencion", "carrera", "texto", "codigo", "Codigo de carrera."),
			new Campo("retencion", "cohorte", "texto", "periodo", "Periodo de ingreso de la cohorte (formato AAAA-N)."),
			new Campo("retencion", "periodo", "texto", "periodo", "Periodo observado en el que se mide la reinscripcion (formato AAAA-N)."),
			new Campo("retencion", "ingresantes", "entero", "personas", "Ingresantes de la cohorte. Es la poblacion de supresion."),
			new Campo("retencion", "retenidos", "entero", "personas", "Ingresantes de la cohorte reinscriptos en el periodo observado."),
			new Campo("retencion", "tasa_retencion", "decimal[4]", "proporcion", "retenidos / ingresantes."),
			// cobertura
			new Campo("cobertura", "carrera", "texto", "codigo", "Codigo de carrera."),
			new Campo("cobertura", "comisiones", "entero", "unidades", "Cantidad de comisiones de la carrera en el periodo."),
			new Campo("cobertura", "docentes_requeridos", "entero", "puestos", "Suma de puestos docentes requeridos por las comisiones. Es la poblacion de supresion."),
			new Campo("cobertura", "docentes_asignados", "entero", "puestos", "Suma de puestos docentes asignados."),
			new Campo("cobertura", "cobertura", "decimal[4]", "proporcion", "docentes_asignados / docentes_requeridos. Nulo si requeridos es 0."),
			new Campo("cobertura", "comisiones_sin_cobertura", "entero", "unidades", "Comisiones con menos docentes asignados que requeridos."),
			// dedicaciones
			new Campo("dedicaciones", "dedicacion", "texto", "categoria", "EXCLUSIVA, SEMIEXCLUSIVA o SIMPLE."),
			new Campo("dedicaciones", "cargos", "entero", "cargos", "Cantidad de cargos de la categoria. Es la poblacion de supresion."),
			new Campo("dedicaciones", "horas_contratadas", "decimal[2]", "horas/semana", "Horas contratadas agregadas de la categoria."),
			new Campo("dedicaciones", "horas_reportadas", "decimal[2]", "horas/semana", "Horas de actividad reportadas agregadas de la categoria."),
			new Campo("dedicaciones", "ejecucion", "decimal[4]", "proporcion", "horas_reportadas / horas_contratadas. Nulo si contratadas es 0."));

	private TableroDiccionario() {
	}

	static Diccionario completo(int kActual) {
		return new Diccionario(TableroProperties.K_MINIMO_NORMATIVO, kActual, REGLA_SUPRESION, CAMPOS);
	}

	static List<Campo> de(Indicador indicador) {
		List<Campo> campos = new ArrayList<>();
		for (Campo campo : CAMPOS) {
			if (campo.indicador().equals(indicador.codigo().toLowerCase(Locale.ROOT))) {
				campos.add(campo);
			}
		}
		return campos;
	}
}
