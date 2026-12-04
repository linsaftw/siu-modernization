package ar.linsaftw.demo.interop.adaptadores;

import ar.linsaftw.demo.interop.dominio.FuenteOrigen;
import ar.linsaftw.demo.interop.dominio.TipoRegistro;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Random;
import java.util.TreeMap;

/**
 * Fuente sintetica determinista. Genera datos ficticios a partir de una semilla y, a proposito,
 * incluye defectos controlados para ejercitar calidad, cuarentena y deduplicacion:
 * <ul>
 *   <li>i mod 13 = 12: duplicado exacto del ultimo registro del mismo tipo (DUPLICADO).</li>
 *   <li>i mod 31 = 30: mismo key con un campo distinto (CONFLICTO_DEDUP).</li>
 *   <li>i mod 17 = 16: falta el ultimo campo requerido (CAMPO_REQUERIDO_FALTANTE).</li>
 * </ul>
 * Los documentos son sinteticos (rango 90000000..90000499) y no corresponden a personas reales.
 */
public final class FuenteSinteticaAdapter implements PuertoFuenteOrigen {

	private static final List<String> CARRERAS = List.of("CARR-SIST", "CARR-ADMI", "CARR-HIST");
	private static final List<String> TIPOS_ACTIVIDAD = List.of("PROMOCION", "FINAL", "REGULARIDAD");
	private static final List<String> RESULTADOS = List.of("APROBADO", "DESAPROBADO", "AUSENTE");
	private static final List<String> CONCEPTOS = List.of("DEDICACION", "CARGO", "ACTIVIDAD_NO_DOCENTE");
	private static final List<String> MOVIMIENTOS = List.of("MV-01", "MV-02", "MV-03");

	private final FuenteOrigen fuente;

	public FuenteSinteticaAdapter(FuenteOrigen fuente) {
		this.fuente = Objects.requireNonNull(fuente, "fuente");
	}

	@Override
	public FuenteOrigen fuente() {
		return fuente;
	}

	@Override
	public List<RegistroOrigen> leer(ConsultaOrigen c) {
		Random r = new Random(c.semilla() * 31L + fuente.ordinal());
		List<TipoRegistro> tipos = fuente.tipos();
		Map<TipoRegistro, Map<String, String>> ultimo = new EnumMap<>(TipoRegistro.class);
		List<RegistroOrigen> salida = new ArrayList<>(c.cantidad());

		for (int i = 0; i < c.cantidad(); i++) {
			TipoRegistro tipo = tipos.get(i % tipos.size());
			Map<String, String> completo = generar(tipo, i, c.periodo(), r);
			Map<String, String> previo = ultimo.get(tipo);
			Map<String, String> campos;
			if (previo != null && i % 13 == 12) {
				campos = new TreeMap<>(previo);
			} else if (previo != null && i % 31 == 30) {
				campos = new TreeMap<>(previo);
				alterarNoClave(tipo, campos);
			} else if (i % 17 == 16) {
				campos = new TreeMap<>(completo);
				List<String> req = tipo.camposRequeridos();
				campos.remove(req.get(req.size() - 1));
			} else {
				campos = completo;
			}
			ultimo.put(tipo, completo);
			salida.add(new RegistroOrigen(fuente, tipo, i + 1, campos));
		}
		return List.copyOf(salida);
	}

	private static Map<String, String> generar(TipoRegistro tipo, int i, int periodo, Random r) {
		Map<String, String> m = new TreeMap<>();
		String documento = String.format(Locale.ROOT, "%08d", 90_000_000 + (i * 7) % 500);
		switch (tipo) {
			case ALUMNO -> {
				m.put("documento", documento);
				m.put("anio_ingreso", String.valueOf(periodo - r.nextInt(6)));
				m.put("calidad", r.nextInt(10) < 8 ? "activo" : "pasivo");
			}
			case OFERTA -> {
				m.put("codigo_oferta", String.format(Locale.ROOT, "OF-%04d", i));
				m.put("carrera_codigo", CARRERAS.get(r.nextInt(CARRERAS.size())));
				m.put("cupo", String.valueOf(20 + r.nextInt(80)));
			}
			case ACTIVIDAD -> {
				m.put("documento", documento);
				m.put("codigo_oferta", String.format(Locale.ROOT, "OF-%04d", i % 40));
				m.put("tipo_actividad", TIPOS_ACTIVIDAD.get(r.nextInt(TIPOS_ACTIVIDAD.size())));
				m.put("resultado", RESULTADOS.get(r.nextInt(RESULTADOS.size())));
				m.put("fecha", String.format(Locale.ROOT, "%d-%02d-%02d", periodo, 4 + r.nextInt(9), 1 + r.nextInt(28)));
				m.put("nota", String.format(Locale.ROOT, "%d.%02d", r.nextInt(10), r.nextInt(100)));
			}
			case CARGO -> {
				m.put("legajo", String.format(Locale.ROOT, "L%05d", i % 300));
				m.put("periodo_mes", String.format(Locale.ROOT, "%d-%02d", periodo, 1 + r.nextInt(12)));
				m.put("concepto", CONCEPTOS.get(r.nextInt(CONCEPTOS.size())));
				m.put("horas", String.format(Locale.ROOT, "%d.%02d", r.nextInt(41), r.nextInt(100)));
			}
			case MOVIMIENTO_FINANCIERO -> {
				m.put("legajo", String.format(Locale.ROOT, "L%05d", i % 300));
				m.put("periodo_mes", String.format(Locale.ROOT, "%d-%02d", periodo, 1 + r.nextInt(12)));
				m.put("codigo_movimiento", MOVIMIENTOS.get(r.nextInt(MOVIMIENTOS.size())));
				m.put("monto", String.format(Locale.ROOT, "%d.%02d", r.nextInt(5000), r.nextInt(100)));
			}
			case ENCUESTA_RESPUESTA -> {
				m.put("id_encuesta", "ENC-" + periodo + "-01");
				m.put("id_respuesta", String.format(Locale.ROOT, "R%06d", i));
				m.put("pregunta_codigo", String.format(Locale.ROOT, "P%02d", 1 + r.nextInt(5)));
				m.put("valor", String.valueOf(1 + r.nextInt(5)));
			}
		}
		return m;
	}

	/** Cambia un campo no clave por un valor igualmente valido, para producir un conflicto de deduplicacion. */
	private static void alterarNoClave(TipoRegistro tipo, Map<String, String> campos) {
		switch (tipo) {
			case ALUMNO -> campos.put("anio_ingreso", String.valueOf(Integer.parseInt(campos.get("anio_ingreso")) - 1));
			case OFERTA -> campos.put("cupo", String.valueOf(Integer.parseInt(campos.get("cupo")) + 1));
			case ACTIVIDAD -> campos.put("resultado", "APROBADO".equals(campos.get("resultado")) ? "DESAPROBADO" : "APROBADO");
			case CARGO -> campos.put("horas", new BigDecimal(campos.get("horas")).add(BigDecimal.ONE).toPlainString());
			case MOVIMIENTO_FINANCIERO -> campos.put("monto", new BigDecimal(campos.get("monto")).add(BigDecimal.ONE).toPlainString());
			case ENCUESTA_RESPUESTA -> campos.put("valor", String.valueOf(Integer.parseInt(campos.get("valor")) % 5 + 1));
		}
	}
}
