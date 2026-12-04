import { noEncontrado, parametro } from './compartido-v2.js';
import { problemaV2 } from './compartido-v2.js';
import {
  ACTIVIDADES_PLAN_VERSION_V2,
  CURSOS_V2,
  DOCENTES_V2,
  OFERTA_CURSOS_V2,
  PERSONA_AGENDA_V2,
  PERSONA_DATOSANALITICO_V2,
  PERSONA_DATOSPERSONALES_V2,
  PLANES_VERSIONES_V2,
} from './sinteticoV2G21Datos.js';
import type { RespuestaV2, SolicitudV2 } from './tipos.js';

/**
 * Lecturas v2 de personas, docentes, cursos, oferta-cursos y planes-versiones con la semilla Java
 * (ids y forma copiados del oraculo). Un id fuera de la semilla responde 404 como Java.
 */

function porPersona(tabla: Readonly<Record<string, unknown>>, req: SolicitudV2): RespuestaV2 {
  const persona = parametro(req.params, 'persona');
  const cuerpo = persona === undefined ? undefined : tabla[persona];
  if (cuerpo === undefined) return noEncontrado(req);
  return { status: 200, body: cuerpo };
}

export function agendaPersonaSintetica(_ctx: unknown, req: SolicitudV2): RespuestaV2 {
  return porPersona(PERSONA_AGENDA_V2, req);
}

export function datosAnaliticoSintetico(_ctx: unknown, req: SolicitudV2): RespuestaV2 {
  return porPersona(PERSONA_DATOSANALITICO_V2, req);
}

export function datosPersonalesSintetico(_ctx: unknown, req: SolicitudV2): RespuestaV2 {
  return porPersona(PERSONA_DATOSPERSONALES_V2, req);
}

export function docentesSintetico(): RespuestaV2 {
  return { status: 200, body: DOCENTES_V2 };
}

export function cursosSintetico(): RespuestaV2 {
  return { status: 200, body: CURSOS_V2 };
}

export function ofertaCursosSintetica(): RespuestaV2 {
  return { status: 200, body: OFERTA_CURSOS_V2 };
}

export function planesVersionesSintetico(): RespuestaV2 {
  return { status: 200, body: PLANES_VERSIONES_V2 };
}

export function actividadesPlanVersionSintetica(_ctx: unknown, req: SolicitudV2): RespuestaV2 {
  const id = parametro(req.params, 'id_plan_version');
  const cuerpo = id === undefined ? undefined : ACTIVIDADES_PLAN_VERSION_V2[id];
  if (cuerpo === undefined) {
    return {
      status: 404,
      body: problemaV2(404, 'COMPAT_RECURSO_NO_EXISTE', `El plan version ${id ?? ''} no existe.`, req),
    };
  }
  return { status: 200, body: cuerpo };
}
