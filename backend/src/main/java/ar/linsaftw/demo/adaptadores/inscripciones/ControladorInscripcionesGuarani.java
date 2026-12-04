package ar.linsaftw.demo.adaptadores.inscripciones;

import ar.linsaftw.demo.adaptadores.inscripciones.ModelosInscripcionesGuarani.Convocatoria;
import ar.linsaftw.demo.adaptadores.inscripciones.ModelosInscripcionesGuarani.Inscripcion;
import ar.linsaftw.demo.adaptadores.inscripciones.ModelosInscripcionesGuarani.InscripcionMesa;
import ar.linsaftw.demo.adaptadores.inscripciones.ModelosInscripcionesGuarani.LicenciaEstudiantil;
import ar.linsaftw.demo.adaptadores.inscripciones.ModelosInscripcionesGuarani.Preinscripto;
import java.util.List;
import java.util.Locale;
import java.util.stream.IntStream;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Operaciones GET del grupo inscripciones-convocatorias del namespace compat Guarani (ADR 0014). Mapeos
 * especificos por ruta: no hay catch-all aqui. Datos sinteticos y deterministas (semilla 2027), sin
 * consultas a PostgreSQL: la fuente publica no define una tabla equivalente para estas respuestas.
 *
 * <p>Implementadas: GET convocatorias, inscripciones, inscripciones-mesas y preinscriptos (v1 y v2), y
 * GET licencias-estudiantiles (v2). Filtros: solo los indicados en el metodo; el resto del query se ignora.
 * Las operaciones con {@code {id}} y las PUT/POST del grupo siguen en 501 (ver la lista en el informe).
 */
@RestController
class ControladorInscripcionesGuarani {

    static final List<Convocatoria> CONVOCATORIAS = IntStream.rangeClosed(1, 4)
            .mapToObj(i -> new Convocatoria(100 + i, "Convocatoria sintetica " + i))
            .toList();

    static final List<Inscripcion> INSCRIPCIONES = IntStream.rangeClosed(1, 6)
            .mapToObj(i -> new Inscripcion(5000 + i, 7000 + i, "Apellido" + i, "Nombre" + i,
                    i % 2 == 0 ? "F" : "M", String.format("%08d", 30000000 + i), 1, 80,
                    "demo" + i + "@ejemplo.invalido", "0000-" + i, "2027-03-" + String.format("%02d", i),
                    i % 3 == 0 ? "PENDIENTE" : "CONFIRMADA", 10 + i % 2, 200 + i, 300 + i % 3,
                    "token-sintetico-" + i))
            .toList();

    static final List<InscripcionMesa> INSCRIPCIONES_MESAS = IntStream.rangeClosed(1, 3)
            .mapToObj(i -> new InscripcionMesa(6000 + i, 8000 + i, "ApellidoMesa" + i, "NombreMesa" + i,
                    "M", String.format("%08d", 40000000 + i), 1, 80, "mesa" + i + "@ejemplo.invalido",
                    "0000-m" + i, "2027-06-" + String.format("%02d", i), "CONFIRMADA", 900 + i))
            .toList();

    static final List<Preinscripto> PREINSCRIPTOS = IntStream.rangeClosed(1, 3)
            .mapToObj(i -> new Preinscripto("usuario-sintetico-" + i, "pre-sintetica-" + i))
            .toList();

    static final List<LicenciaEstudiantil> LICENCIAS = IntStream.rangeClosed(1, 2)
            .mapToObj(i -> new LicenciaEstudiantil(700 + i, 3000 + i, "N", "S", 1, "Alcance sintetico",
                    "2027-04-0" + i, "2027-04-3" + i, "VIGENTE", 2, "Motivo sintetico",
                    "Observacion sintetica " + i, List.of(10 + i)))
            .toList();

    @GetMapping({"/guarani/rest/v1/convocatorias", "/guarani/rest/v2/convocatorias"})
    List<Convocatoria> convocatorias(@RequestParam(name = "titulo", required = false) String titulo) {
        return CONVOCATORIAS.stream()
                .filter(c -> titulo == null || c.titulo().toLowerCase(Locale.ROOT)
                        .contains(titulo.toLowerCase(Locale.ROOT)))
                .toList();
    }

    @GetMapping({"/guarani/rest/v1/inscripciones", "/guarani/rest/v2/inscripciones"})
    List<Inscripcion> inscripciones(@RequestParam(name = "comision", required = false) String comision,
            @RequestParam(name = "nro_transaccion", required = false) String nroTransaccion) {
        return INSCRIPCIONES.stream()
                .filter(i -> comision == null || String.valueOf(i.id_comision()).equals(comision))
                .filter(i -> nroTransaccion == null || String.valueOf(i.nro_transaccion()).equals(nroTransaccion))
                .toList();
    }

    @GetMapping({"/guarani/rest/v1/inscripciones-mesas", "/guarani/rest/v2/inscripciones-mesas"})
    List<InscripcionMesa> inscripcionesMesas(
            @RequestParam(name = "llamado_mesa", required = false) String llamadoMesa,
            @RequestParam(name = "nro_transaccion", required = false) String nroTransaccion) {
        return INSCRIPCIONES_MESAS.stream()
                .filter(m -> llamadoMesa == null || String.valueOf(m.llamado_mesa()).equals(llamadoMesa))
                .filter(m -> nroTransaccion == null || String.valueOf(m.nro_transaccion()).equals(nroTransaccion))
                .toList();
    }

    @GetMapping({"/guarani/rest/v1/preinscriptos", "/guarani/rest/v2/preinscriptos"})
    List<Preinscripto> preinscriptos(@RequestParam(name = "usuario", required = false) String usuario) {
        return PREINSCRIPTOS.stream()
                .filter(p -> usuario == null || p.usuario().equals(usuario))
                .toList();
    }

    @GetMapping("/guarani/rest/v2/licencias-estudiantiles")
    List<LicenciaEstudiantil> licenciasEstudiantiles(@RequestParam(name = "persona", required = false) String persona) {
        return LICENCIAS.stream()
                .filter(l -> persona == null || String.valueOf(l.persona()).equals(persona))
                .toList();
    }
}
