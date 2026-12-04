package ar.linsaftw.demo.preinscripcion;

import ar.linsaftw.demo.preinscripcion.PreinscripcionDto.BorradorVista;
import ar.linsaftw.demo.preinscripcion.PreinscripcionDto.ConfirmacionVista;
import ar.linsaftw.demo.preinscripcion.PreinscripcionDto.EnvioRespuesta;
import ar.linsaftw.demo.preinscripcion.PreinscripcionDto.EstadoPaso;
import ar.linsaftw.demo.preinscripcion.PreinscripcionDto.ResumenBorrador;
import ar.linsaftw.demo.preinscripcion.PreinscripcionDto.Verificacion;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Casos de uso de la preinscripción con borrador (G01).
 *
 * <p>Todas las operaciones de escritura toman un bloqueo de fila sobre el borrador del titular, así que
 * dos pestañas o dos reintentos no pueden enviar dos veces ni pisar cambios ajenos.
 */
@Service
public class PreinscripcionServicio {

    private static final String ALGORITMO = "SHA-256";
    private static final String ALFABETO_CODIGO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    private static final int LARGO_CODIGO = 8;

    private final BorradorRepositorio repositorio;
    private final ReglasCampos reglas;
    private final Clock reloj;
    private final SecureRandom azar = new SecureRandom();

    public PreinscripcionServicio(BorradorRepositorio repositorio, ReglasCampos reglas, Clock reloj) {
        this.repositorio = repositorio;
        this.reglas = reglas;
        this.reloj = reloj;
    }

    /** Resultado de crear: {@code creado} es false cuando se reanudó un borrador existente. */
    public record Creacion(BorradorVista borrador, boolean creado) {
    }

    @Transactional
    public Creacion crear(String titular, String periodo, String programa) {
        if (repositorio.existeEnviada(titular, periodo, programa)) {
            throw new PreinscripcionErrores.Conflicto(
                    "Ya existe una preinscripción enviada para este período y programa.");
        }
        int insertados = repositorio.insertarBorrador(UUID.randomUUID(), titular, periodo, programa, ahora());
        Borrador borrador = repositorio.buscarBorradorActivo(titular, periodo, programa)
                .orElseThrow(() -> new PreinscripcionErrores.Conflicto(
                        "No fue posible abrir el borrador. Intente nuevamente."));
        return new Creacion(vista(borrador), insertados == 1);
    }

    @Transactional(readOnly = true)
    public List<ResumenBorrador> listar(String titular) {
        return repositorio.listar(titular).stream().map(PreinscripcionServicio::resumen).toList();
    }

    @Transactional(readOnly = true)
    public BorradorVista obtener(String titular, UUID id) {
        return vista(cargar(titular, id, false));
    }

    @Transactional
    public BorradorVista guardarPaso(
            String titular, UUID id, PasoPreinscripcion paso, long version, Map<String, Object> campos) {
        Borrador borrador = cargar(titular, id, true);
        exigirBorrador(borrador);
        exigirVersion(borrador, version);
        Map<String, Object> cambios = reglas.normalizarCambios(paso, campos, borrador.datos());
        repositorio.actualizarPaso(id, cambios, paso.orden(), ahora());
        return vista(cargar(titular, id, false));
    }

    /**
     * Envía el borrador. Si ya estaba enviado devuelve la misma confirmación (reenvío idempotente) sin
     * importar la versión que se informe.
     */
    @Transactional
    public EnvioRespuesta enviar(String titular, UUID id, long version) {
        Borrador borrador = cargar(titular, id, true);
        if (borrador.enviada()) {
            return new EnvioRespuesta(confirmacion(borrador), true);
        }
        exigirVersion(borrador, version);
        Map<String, String> errores = reglas.erroresEnvio(borrador.datos());
        if (!errores.isEmpty()) {
            throw new PreinscripcionErrores.Validacion(errores);
        }
        OffsetDateTime ahora = ahora();
        String codigo = nuevoCodigo();
        String huella = huella(borrador.id(), borrador.periodo(), borrador.programa(), codigo, borrador.datos());
        repositorio.marcarEnviada(id, ahora, codigo, huella);
        return new EnvioRespuesta(confirmacion(cargar(titular, id, false)), false);
    }

    @Transactional(readOnly = true)
    public ConfirmacionVista confirmacion(String titular, UUID id) {
        Borrador borrador = cargar(titular, id, false);
        if (!borrador.enviada()) {
            throw new PreinscripcionErrores.Conflicto("La preinscripción todavía no fue enviada.");
        }
        return confirmacion(borrador);
    }

    private Borrador cargar(String titular, UUID id, boolean bloquear) {
        return repositorio.buscar(titular, id, bloquear).orElseThrow(PreinscripcionErrores.NoEncontrada::new);
    }

    private static void exigirBorrador(Borrador borrador) {
        if (borrador.enviada()) {
            throw new PreinscripcionErrores.Conflicto(
                    "La preinscripción ya fue enviada y no admite cambios.");
        }
    }

    private static void exigirVersion(Borrador borrador, long version) {
        if (borrador.version() != version) {
            throw new PreinscripcionErrores.VersionDesactualizada(borrador.version());
        }
    }

    private ConfirmacionVista confirmacion(Borrador borrador) {
        String recalculada = huella(
                borrador.id(), borrador.periodo(), borrador.programa(), borrador.codigo(), borrador.datos());
        boolean coincide = MessageDigest.isEqual(
                recalculada.getBytes(StandardCharsets.UTF_8),
                borrador.huella().getBytes(StandardCharsets.UTF_8));
        return new ConfirmacionVista(
                borrador.id(),
                borrador.codigo(),
                borrador.periodo(),
                borrador.programa(),
                borrador.enviadoEn(),
                new Verificacion(ALGORITMO, borrador.huella(), coincide));
    }

    private BorradorVista vista(Borrador borrador) {
        List<EstadoPaso> pasos = new ArrayList<>();
        boolean listo = true;
        for (PasoPreinscripcion paso : PasoPreinscripcion.values()) {
            List<String> pendientes = reglas.pendientes(paso, borrador.datos());
            boolean completo = pendientes.isEmpty() && reglas.erroresFormato(paso, borrador.datos()).isEmpty();
            listo = listo && completo;
            pasos.add(new EstadoPaso(paso.clave(), paso.orden(), completo, pendientes));
        }
        return new BorradorVista(
                borrador.id(),
                borrador.periodo(),
                borrador.programa(),
                borrador.estado(),
                borrador.version(),
                borrador.pasoActual(),
                borrador.creadoEn(),
                borrador.actualizadoEn(),
                borrador.enviadoEn(),
                borrador.datos(),
                pasos,
                listo);
    }

    private static ResumenBorrador resumen(Borrador borrador) {
        return new ResumenBorrador(
                borrador.id(),
                borrador.periodo(),
                borrador.programa(),
                borrador.estado(),
                borrador.version(),
                borrador.pasoActual(),
                borrador.actualizadoEn(),
                borrador.enviadoEn());
    }

    private String nuevoCodigo() {
        StringBuilder codigo = new StringBuilder("PRE-")
                .append(LocalDate.now(reloj).getYear())
                .append('-');
        for (int i = 0; i < LARGO_CODIGO; i++) {
            codigo.append(ALFABETO_CODIGO.charAt(azar.nextInt(ALFABETO_CODIGO.length())));
        }
        return codigo.toString();
    }

    /** Huella canónica: identificadores y datos en orden de clave. Permite recalcularla al consultar. */
    static String huella(UUID id, String periodo, String programa, String codigo, Map<String, Object> datos) {
        StringBuilder canonico = new StringBuilder()
                .append("id=").append(id).append('\n')
                .append("periodo=").append(periodo).append('\n')
                .append("programa=").append(programa).append('\n')
                .append("codigo=").append(codigo).append('\n');
        new TreeMap<>(datos).forEach((clave, valor) -> canonico.append(clave).append('=').append(valor).append('\n'));
        try {
            byte[] digest = MessageDigest.getInstance(ALGORITMO)
                    .digest(canonico.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 no disponible en la JVM", e);
        }
    }

    private OffsetDateTime ahora() {
        return OffsetDateTime.now(reloj);
    }
}
