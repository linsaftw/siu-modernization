package ar.linsaftw.demo.soporte;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Cliente HTTP real (JDK) contra el servidor embebido, con login real del modulo acceso.
 * Maneja cookie de sesion y token CSRF a mano. Compartido por las pruebas de todos los modulos.
 */
public final class ClienteAccesoPrueba {

    private static final Pattern TOKEN = Pattern.compile("\"token\":\"([^\"]+)\"");
    private static final Pattern CABECERA = Pattern.compile("\"nombreCabecera\":\"([^\"]+)\"");

    public record Respuesta(int estado, String cuerpo, String setCookie, String retryAfter) {
    }

    /** Cookie JSESSIONID (texto "JSESSIONID=...") con el token CSRF de esa sesion. */
    public record Sesion(String cookie, String cabeceraCsrf, String tokenCsrf) {
    }

    /** Credenciales sinteticas del servicio de compat Guarani (los mismos valores por defecto del servidor). */
    public static final String USUARIO_GUARANI_PRUEBA = "guarani-compat-sintetico";
    public static final String CLAVE_GUARANI_PRUEBA = "compat-sintetica-2027";
    private static final String PREFIJO_GUARANI = "/guarani/rest/";

    private final String base;
    private final String autorizacionGuarani;
    private final HttpClient http = HttpClient.newBuilder()
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();

    /** Cliente con Basic sintetico por defecto para /guarani/rest/** (solo se envia a esas rutas). */
    public ClienteAccesoPrueba(int puerto) {
        this(puerto, basic(USUARIO_GUARANI_PRUEBA, CLAVE_GUARANI_PRUEBA));
    }

    /** Cliente con una cabecera Authorization dada para /guarani/rest/**; null = sin credenciales. */
    public ClienteAccesoPrueba(int puerto, String autorizacionGuarani) {
        this.base = "http://localhost:" + puerto;
        this.autorizacionGuarani = autorizacionGuarani;
    }

    public static ClienteAccesoPrueba sinCredenciales(int puerto) {
        return new ClienteAccesoPrueba(puerto, null);
    }

    public static String basic(String usuario, String clave) {
        return "Basic " + java.util.Base64.getEncoder()
                .encodeToString((usuario + ":" + clave).getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    public Respuesta enviar(String metodo, String ruta, String cuerpo, String cookie, Sesion csrf) {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(base + ruta))
                .header("Accept", "application/json");
        if (cookie != null) {
            builder.header("Cookie", cookie);
        }
        if (autorizacionGuarani != null && ruta.startsWith(PREFIJO_GUARANI)) {
            builder.header("Authorization", autorizacionGuarani);
        }
        if (csrf != null) {
            builder.header(csrf.cabeceraCsrf(), csrf.tokenCsrf());
        }
        HttpRequest.BodyPublisher publicador = cuerpo == null
                ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(cuerpo);
        if (cuerpo != null) {
            builder.header("Content-Type", "application/json");
        }
        try {
            HttpResponse<String> r = http.send(builder.method(metodo, publicador).build(),
                    HttpResponse.BodyHandlers.ofString());
            String setCookie = r.headers().firstValue("Set-Cookie").orElse(null);
            String retry = r.headers().firstValue("Retry-After").orElse(null);
            return new Respuesta(r.statusCode(), r.body(), setCookie, retry);
        } catch (IOException e) {
            throw new IllegalStateException("Fallo de E/S contra el servidor de prueba", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }

    /** POST anonimo con su propio par sesion+CSRF (el token solo vale junto a la cookie que lo emitio). */
    public Respuesta enviarAnonimo(String metodo, String ruta, String cuerpo) {
        Sesion s = csrf(null);
        return enviar(metodo, ruta, cuerpo, s.cookie(), s);
    }

    /** Obtiene un token CSRF para la cookie dada (o una sesion anonima nueva si cookie es null). */
    public Sesion csrf(String cookie) {
        Respuesta r = enviar("GET", "/api/demo/v1/acceso/csrf", null, cookie, null);
        if (r.estado() != 200) {
            throw new IllegalStateException("No se obtuvo CSRF: " + r.estado());
        }
        String cookieFinal = r.setCookie() != null ? cookieDe(r.setCookie()) : cookie;
        return new Sesion(cookieFinal,
                extraer(CABECERA, r.cuerpo()),
                extraer(TOKEN, r.cuerpo()));
    }

    /** Login completo: obtiene CSRF anonimo y envia credenciales. */
    public Respuesta login(String usuario, String clave) {
        Sesion anonima = csrf(null);
        return enviar("POST", "/api/demo/v1/acceso/sesiones",
                "{\"usuario\":\"%s\",\"clave\":\"%s\"}".formatted(usuario, clave),
                anonima.cookie(), anonima);
    }

    /** Login exitoso: devuelve la cookie de la sesion nueva. */
    public String loginCookie(String usuario, String clave) {
        Respuesta r = login(usuario, clave);
        if (r.estado() != 200) {
            throw new IllegalStateException("Login esperado 200 y fue " + r.estado() + " " + r.cuerpo());
        }
        return cookieDe(r.setCookie());
    }

    /** Mutacion autenticada: primero obtiene CSRF para la misma sesion. */
    public Respuesta mutar(String metodo, String ruta, String cuerpo, String cookie) {
        Sesion s = csrf(cookie);
        return enviar(metodo, ruta, cuerpo, s.cookie(), s);
    }

    /** Lectura autenticada (GET sin CSRF) con la cookie de una sesion ya logueada. */
    public Respuesta leer(String ruta, String cookie) {
        return enviar("GET", ruta, null, cookie, null);
    }

    public static String cookieDe(String setCookie) {
        int fin = setCookie.indexOf(';');
        return fin < 0 ? setCookie : setCookie.substring(0, fin);
    }

    public static Optional<String> valorCookie(String setCookie, String nombre) {
        return setCookie == null ? Optional.empty() : Optional.of(setCookie)
                .filter(s -> s.startsWith(nombre + "="))
                .map(s -> s.substring(nombre.length() + 1));
    }

    private static String extraer(Pattern patron, String texto) {
        Matcher m = patron.matcher(texto);
        if (!m.find()) {
            throw new IllegalStateException("Patron no encontrado en respuesta CSRF");
        }
        return m.group(1);
    }
}
