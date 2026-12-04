/**
 * Semilla idempotente de cuentas ficticias de la demo (port de SemillaAccesoDemo.java).
 * Datos 100% sinteticos: correos en dominio .example y clave de demo configurable (por defecto la del baseline).
 *
 * Mismas reglas que el Java:
 * - Instituciones INST-SINT-A / INST-SINT-B con ON CONFLICT DO NOTHING.
 * - Usuarios existentes (por nombre) se saltean; solo se hashea la clave de los insertados.
 * - Una institucion ausente aborta la siembra con error (transaccion revertida).
 * - Las cuentas por viewport de e2e (alumno.a.movil360, alumno.a.tablet768) son parte de la semilla:
 *   cada proyecto Playwright muta datos de su propio alumno y corre en paralelo.
 *
 * Arranque: el Java la ejecuta como ApplicationRunner condicionado a demo.acceso.semilla.habilitada
 * (matchIfMissing = true). Aqui el arranque lo decide el llamador con semillaHabilitada().
 */
import { withTransaction, type ConnectablePool, type TxClient } from '../../platform/db/pool.js';
import type { HasherClaves } from './recuperacion.js';

export const ROLES_ACCESO = ['ALUMNO', 'DOCENTE', 'ADMIN', 'ANALISTA'] as const;
export type RolAcceso = (typeof ROLES_ACCESO)[number];

export interface UsuarioSemilla {
  readonly usuario: string;
  readonly nombre: string;
  readonly rol: RolAcceso;
  readonly institucion: string;
}

export interface InstitucionSemilla {
  readonly codigo: string;
  readonly nombre: string;
}

export const INSTITUCIONES_SEMILLA: readonly InstitucionSemilla[] = [
  { codigo: 'INST-SINT-A', nombre: 'Institucion sintetica A' },
  { codigo: 'INST-SINT-B', nombre: 'Institucion sintetica B' },
];

/** Mismo orden que SemillaAccesoDemo.USUARIOS. */
export const USUARIOS_SEMILLA: readonly UsuarioSemilla[] = [
  { usuario: 'alumno.a', nombre: 'Alumna sintetica A', rol: 'ALUMNO', institucion: 'INST-SINT-A' },
  { usuario: 'docente.a', nombre: 'Docente sintetico A', rol: 'DOCENTE', institucion: 'INST-SINT-A' },
  { usuario: 'admin.a', nombre: 'Administracion sintetica A', rol: 'ADMIN', institucion: 'INST-SINT-A' },
  { usuario: 'analista.a', nombre: 'Analista sintetico A', rol: 'ANALISTA', institucion: 'INST-SINT-A' },
  { usuario: 'alumno.b', nombre: 'Alumno sintetico B', rol: 'ALUMNO', institucion: 'INST-SINT-B' },
  { usuario: 'admin.b', nombre: 'Administracion sintetica B', rol: 'ADMIN', institucion: 'INST-SINT-B' },
  // Cuentas propias por viewport de e2e: G01/G02 mutan datos del alumno (borrador, inscripcion).
  { usuario: 'alumno.a.movil360', nombre: 'Alumna sintetica A movil 360', rol: 'ALUMNO', institucion: 'INST-SINT-A' },
  { usuario: 'alumno.a.tablet768', nombre: 'Alumna sintetica A tablet 768', rol: 'ALUMNO', institucion: 'INST-SINT-A' },
];

/** Valor por defecto de demo.acceso.semilla.clave (SemillaAccesoDemo). */
export const CLAVE_DEMO_POR_DEFECTO = 'Clave-Sintetica-2027!';

/**
 * Equivale a @ConditionalOnProperty(havingValue = "true", matchIfMissing = true): ausente = habilitada;
 * presente = habilitada solo si su valor es exactamente "true".
 */
export function semillaHabilitada(valorPropiedad: string | undefined): boolean {
  return valorPropiedad === undefined || valorPropiedad === 'true';
}

const SQL_INSERTAR_INSTITUCIONES = `
INSERT INTO acc_institucion (codigo, nombre) VALUES
    ('INST-SINT-A', 'Institucion sintetica A'),
    ('INST-SINT-B', 'Institucion sintetica B')
ON CONFLICT (codigo) DO NOTHING`;

const SQL_EXISTE_USUARIO = `
SELECT count(*)::int AS total FROM acc_usuario WHERE usuario = $1`;

const SQL_INSTITUCION_ID = `
SELECT id FROM acc_institucion WHERE codigo = $1`;

const SQL_INSERTAR_USUARIO = `
INSERT INTO acc_usuario (institucion_id, usuario, correo, nombre_visible, rol, clave_hash)
VALUES ($1, $2, $3, $4, $5, $6)`;

async function consultar<T>(tx: TxClient, sql: string, valores: readonly unknown[]): Promise<T[]> {
  const resultado = (await tx.query(sql, valores)) as { rows: T[] };
  return resultado.rows;
}

/**
 * Siembra idempotente en una sola transaccion. `clave` es la clave en claro de las cuentas demo
 * (la configuracion la provee; nunca se persiste en claro: solo su hash).
 */
export async function sembrarAccesoDemo(
  pool: ConnectablePool,
  hasher: HasherClaves,
  clave: string = CLAVE_DEMO_POR_DEFECTO,
): Promise<void> {
  await withTransaction(pool, async (tx) => {
    await tx.query(SQL_INSERTAR_INSTITUCIONES);
    for (const u of USUARIOS_SEMILLA) {
      const existentes = await consultar<{ total: number | string }>(tx, SQL_EXISTE_USUARIO, [u.usuario]);
      if (Number(existentes[0]?.total ?? 0) > 0) {
        continue;
      }
      const instituciones = await consultar<{ id: number | string }>(tx, SQL_INSTITUCION_ID, [u.institucion]);
      const institucion = instituciones[0];
      if (institucion === undefined) {
        throw new Error(`Institucion sintetica ausente: ${u.institucion}`);
      }
      await tx.query(SQL_INSERTAR_USUARIO, [
        Number(institucion.id),
        u.usuario,
        `${u.usuario}@demo.example`,
        u.nombre,
        u.rol,
        await hasher.hashear(clave),
      ]);
    }
  });
}
