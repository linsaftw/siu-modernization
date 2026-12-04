package ar.linsaftw.demo.preinscripcion;

import ar.linsaftw.demo.preinscripcion.PreinscripcionDto.ActualizarPasoSolicitud;
import ar.linsaftw.demo.preinscripcion.PreinscripcionDto.BorradorVista;
import ar.linsaftw.demo.preinscripcion.PreinscripcionDto.ConfirmacionVista;
import ar.linsaftw.demo.preinscripcion.PreinscripcionDto.CrearBorradorSolicitud;
import ar.linsaftw.demo.preinscripcion.PreinscripcionDto.EnvioRespuesta;
import ar.linsaftw.demo.preinscripcion.PreinscripcionDto.EnviarSolicitud;
import ar.linsaftw.demo.preinscripcion.PreinscripcionDto.ResumenBorrador;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Borradores de preinscripción del aspirante autenticado. Cada operación se acota al titular. */
@RestController
@RequestMapping("/api/demo/v1/preinscripcion/borradores")
public class PreinscripcionControlador {

    private final PreinscripcionServicio servicio;

    public PreinscripcionControlador(PreinscripcionServicio servicio) {
        this.servicio = servicio;
    }

    /** 201 al abrir un borrador nuevo; 200 si ya existía uno activo para el período y programa. */
    @PostMapping
    public ResponseEntity<BorradorVista> crear(
            @Valid @RequestBody CrearBorradorSolicitud solicitud, Principal principal) {
        PreinscripcionServicio.Creacion creacion =
                servicio.crear(titular(principal), solicitud.periodo(), solicitud.programa());
        HttpStatus estado = creacion.creado() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(estado).body(creacion.borrador());
    }

    @GetMapping
    public List<ResumenBorrador> listar(Principal principal) {
        return servicio.listar(titular(principal));
    }

    /** Reanudación: devuelve campos, pasos pendientes y versión para continuar donde quedó. */
    @GetMapping("/{id}")
    public BorradorVista obtener(@PathVariable UUID id, Principal principal) {
        return servicio.obtener(titular(principal), id);
    }

    /** Autosave de un paso. 422 si algún valor tiene formato inválido (no se guarda); 409 si la versión es vieja. */
    @PutMapping("/{id}/pasos/{paso}")
    public BorradorVista guardarPaso(
            @PathVariable UUID id,
            @PathVariable String paso,
            @Valid @RequestBody ActualizarPasoSolicitud solicitud,
            Principal principal) {
        PasoPreinscripcion pasoPreinscripcion = PasoPreinscripcion.desdeClave(paso)
                .orElseThrow(PreinscripcionErrores.NoEncontrada::new);
        return servicio.guardarPaso(
                titular(principal), id, pasoPreinscripcion, solicitud.version(), solicitud.campos());
    }

    @PostMapping("/{id}/enviar")
    public EnvioRespuesta enviar(
            @PathVariable UUID id, @Valid @RequestBody EnviarSolicitud solicitud, Principal principal) {
        return servicio.enviar(titular(principal), id, solicitud.version());
    }

    @GetMapping("/{id}/confirmacion")
    public ConfirmacionVista confirmacion(@PathVariable UUID id, Principal principal) {
        return servicio.confirmacion(titular(principal), id);
    }

    private static String titular(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            throw new PreinscripcionErrores.NoAutenticada();
        }
        return principal.getName();
    }
}
