package ar.linsaftw.demo.preinscripcion;

import ar.linsaftw.demo.preinscripcion.CampoPreinscripcion.Tipo;
import java.time.Clock;
import java.time.LocalDate;
import java.time.Period;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Validación de campos de la preinscripción.
 *
 * <p>Regla de borrador: lo que se guarda siempre tiene formato válido; los campos vacíos o incompletos
 * se admiten y figuran como pendientes. Al enviar, todo campo obligatorio debe estar completo.
 */
@Component
public class ReglasCampos {

    static final int EDAD_MINIMA = 16;
    static final int EDAD_MAXIMA = 110;
    static final int ANIO_MINIMO = 1950;

    private static final Pattern NOMBRE = Pattern.compile("^\\p{L}[\\p{L}'. -]*$");
    private static final Pattern EMAIL =
            Pattern.compile("^[\\p{L}\\p{N}._%+-]+@[\\p{L}\\p{N}-]+(\\.[\\p{L}\\p{N}-]+)*\\.\\p{L}{2,}$");
    private static final Pattern TELEFONO = Pattern.compile("^\\+?[0-9 ()-]+$");
    private static final Pattern DNI = Pattern.compile("^\\d{7,8}$");
    private static final Pattern PASAPORTE = Pattern.compile("^[A-Z0-9]{6,12}$");
    private static final Pattern CODIGO_POSTAL = Pattern.compile("^[A-Z]?\\d{4}[A-Z]{0,3}$");
    private static final Pattern ANIO = Pattern.compile("^\\d{4}$");
    private static final DateTimeFormatter FORMATO_FECHA =
            DateTimeFormatter.ofPattern("uuuu-MM-dd").withResolverStyle(ResolverStyle.STRICT);

    private final Clock reloj;

    public ReglasCampos(Clock reloj) {
        this.reloj = reloj;
    }

    /**
     * Normaliza los cambios de un paso y valida el formato de todos los campos del paso ya combinados con
     * los datos actuales. Lanza {@link PreinscripcionErrores.Validacion} si algo no es válido; en ese caso
     * no se guarda nada.
     */
    public Map<String, Object> normalizarCambios(
            PasoPreinscripcion paso, Map<String, Object> cambios, Map<String, Object> actuales) {
        Map<String, String> errores = new TreeMap<>();
        Map<String, Object> limpios = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entrada : cambios.entrySet()) {
            String clave = entrada.getKey();
            Optional<CampoPreinscripcion> campo = paso.campo(clave);
            if (campo.isEmpty()) {
                errores.put(clave, "Campo desconocido para este paso.");
                continue;
            }
            CampoPreinscripcion c = campo.get();
            Object valor = entrada.getValue();
            if (valor == null) {
                if (esBooleano(c)) {
                    errores.put(clave, "Debe indicar verdadero o falso.");
                } else {
                    limpios.put(clave, "");
                }
            } else if (valor instanceof String || valor instanceof Boolean) {
                limpios.put(clave, normalizar(c, valor));
            } else {
                errores.put(clave, "Tipo de valor no admitido.");
            }
        }
        if (!errores.isEmpty()) {
            throw new PreinscripcionErrores.Validacion(errores);
        }
        Map<String, Object> combinado = new HashMap<>(actuales);
        combinado.putAll(limpios);
        Map<String, String> formato = erroresFormato(paso, combinado);
        if (!formato.isEmpty()) {
            throw new PreinscripcionErrores.Validacion(formato);
        }
        return limpios;
    }

    /** Errores de formato de los campos del paso que tienen valor. Los vacíos no son errores aquí. */
    public Map<String, String> erroresFormato(PasoPreinscripcion paso, Map<String, Object> datos) {
        Map<String, String> errores = new TreeMap<>();
        for (CampoPreinscripcion c : paso.campos()) {
            Object valor = datos.get(c.clave());
            if (faltante(valor)) {
                continue;
            }
            String error = formato(c, valor, datos);
            if (error != null) {
                errores.put(c.clave(), error);
            }
        }
        return errores;
    }

    /** Claves obligatorias del paso que todavía no están completas. */
    public List<String> pendientes(PasoPreinscripcion paso, Map<String, Object> datos) {
        List<String> claves = new ArrayList<>();
        for (CampoPreinscripcion c : paso.campos()) {
            if (c.obligatorio(datos) && !completo(c, datos.get(c.clave()))) {
                claves.add(c.clave());
            }
        }
        return claves;
    }

    /** Todos los errores que impiden enviar: formato de cualquier campo y obligatorios pendientes. */
    public Map<String, String> erroresEnvio(Map<String, Object> datos) {
        Map<String, String> errores = new TreeMap<>();
        for (PasoPreinscripcion paso : PasoPreinscripcion.values()) {
            errores.putAll(erroresFormato(paso, datos));
            for (CampoPreinscripcion c : paso.campos()) {
                if (c.obligatorio(datos) && !completo(c, datos.get(c.clave()))) {
                    String mensaje = c.tipo() == Tipo.DECLARACION
                            ? "Debe aceptar esta declaración para enviar."
                            : "Campo obligatorio.";
                    errores.putIfAbsent(c.clave(), mensaje);
                }
            }
        }
        return errores;
    }

    private static Object normalizar(CampoPreinscripcion c, Object valor) {
        if (!(valor instanceof String s)) {
            return valor;
        }
        String recortado = s.strip();
        return switch (c.tipo()) {
            case DOCUMENTO, CODIGO_POSTAL -> recortado.toUpperCase(Locale.ROOT);
            case EMAIL -> recortado.toLowerCase(Locale.ROOT);
            default -> recortado;
        };
    }

    private String formato(CampoPreinscripcion c, Object valor, Map<String, Object> datos) {
        if (esBooleano(c)) {
            return valor instanceof Boolean ? null : "Debe indicar verdadero o falso.";
        }
        if (!(valor instanceof String s)) {
            return "Tipo de valor no admitido.";
        }
        if (c.maximo() > 0 && s.length() > c.maximo()) {
            return "Supera el máximo de " + c.maximo() + " caracteres.";
        }
        return switch (c.tipo()) {
            case TEXTO -> s.chars().anyMatch(Character::isISOControl) ? "Contiene caracteres no permitidos." : null;
            case NOMBRE -> NOMBRE.matcher(s).matches() ? null
                    : "Use solo letras, espacios, apóstrofo, punto o guion.";
            case EMAIL -> EMAIL.matcher(s).matches() ? null : "Ingrese un correo electrónico válido.";
            case TELEFONO -> telefonoValido(s) ? null : "Ingrese un teléfono con entre 6 y 15 dígitos.";
            case FECHA -> fechaValida(s);
            case OPCION -> c.opciones().contains(s) ? null : "Opción no disponible.";
            case DOCUMENTO -> documentoValido(s, datos.get("tipo_documento"));
            case CODIGO_POSTAL -> CODIGO_POSTAL.matcher(s.toUpperCase(Locale.ROOT)).matches() ? null
                    : "Código postal con formato inválido.";
            case ANIO -> anioValido(s);
            default -> null;
        };
    }

    private String fechaValida(String s) {
        LocalDate fecha;
        try {
            fecha = LocalDate.parse(s, FORMATO_FECHA);
        } catch (DateTimeParseException e) {
            return "Ingrese una fecha válida (AAAA-MM-DD).";
        }
        LocalDate hoy = LocalDate.now(reloj);
        if (fecha.isAfter(hoy)) {
            return "La fecha no puede ser futura.";
        }
        int edad = Period.between(fecha, hoy).getYears();
        if (edad < EDAD_MINIMA || edad > EDAD_MAXIMA) {
            return "La edad debe estar entre " + EDAD_MINIMA + " y " + EDAD_MAXIMA + " años.";
        }
        return null;
    }

    private String anioValido(String s) {
        if (!ANIO.matcher(s).matches()) {
            return "Ingrese un año de 4 dígitos.";
        }
        int anio = Integer.parseInt(s);
        int maximo = LocalDate.now(reloj).getYear();
        return anio >= ANIO_MINIMO && anio <= maximo ? null
                : "El año debe estar entre " + ANIO_MINIMO + " y " + maximo + ".";
    }

    private static String documentoValido(String s, Object tipo) {
        String numero = s.toUpperCase(Locale.ROOT);
        if ("DNI".equals(tipo)) {
            return DNI.matcher(numero).matches() ? null : "El DNI debe tener 7 u 8 dígitos.";
        }
        if ("PASAPORTE".equals(tipo)) {
            return PASAPORTE.matcher(numero).matches() ? null
                    : "El pasaporte debe tener entre 6 y 12 letras o números.";
        }
        return null;
    }

    private static boolean telefonoValido(String s) {
        if (!TELEFONO.matcher(s).matches()) {
            return false;
        }
        long digitos = s.chars().filter(Character::isDigit).count();
        return digitos >= 6 && digitos <= 15;
    }

    private static boolean completo(CampoPreinscripcion c, Object valor) {
        if (c.tipo() == Tipo.DECLARACION) {
            return Boolean.TRUE.equals(valor);
        }
        if (esBooleano(c)) {
            return valor instanceof Boolean;
        }
        return !faltante(valor);
    }

    private static boolean esBooleano(CampoPreinscripcion c) {
        return c.tipo() == Tipo.BOOLEANO || c.tipo() == Tipo.DECLARACION;
    }

    private static boolean faltante(Object valor) {
        return valor == null || (valor instanceof String s && s.isBlank());
    }
}
