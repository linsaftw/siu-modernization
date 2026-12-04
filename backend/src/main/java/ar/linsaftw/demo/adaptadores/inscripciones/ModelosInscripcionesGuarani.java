package ar.linsaftw.demo.adaptadores.inscripciones;

import java.util.List;

/**
 * Modelos de respuesta del grupo inscripciones-convocatorias del namespace compat Guarani. Los nombres de
 * componente son los del spec publico (docs/inventory/specs/guarani_v1.json y guarani_v2.json) para que la
 * serializacion coincida con la forma del contrato. Datos sinteticos; no es drop-in de Guarani real.
 */
final class ModelosInscripcionesGuarani {

    private ModelosInscripcionesGuarani() {
    }

    record Convocatoria(int convocatoria, String titulo) {
    }

    record Inscripcion(int inscripcion, int nro_transaccion, String apellido, String nombres, String genero,
            String nro_documento, int tipo_documento, int pais_documento, String email, String telefono,
            String fecha_inscripcion, String estado, int propuesta, int id_actividad, int id_comision,
            String sq_token) {
    }

    record InscripcionMesa(int inscripcion, int nro_transaccion, String apellido, String nombres, String genero,
            String nro_documento, int tipo_documento, int pais_documento, String email, String telefono,
            String fecha_inscripcion, String estado, int llamado_mesa) {
    }

    record Preinscripto(String usuario, String id_preinscripcion) {
    }

    record LicenciaEstudiantil(int licencia, int persona, String licencia_financiera, String permite_rendir_examen,
            int alcance, String alcance_descr, String fecha_desde, String fecha_hasta, String estado, int motivo,
            String motivo_descr, String observaciones, List<Integer> propuestas) {
    }
}
