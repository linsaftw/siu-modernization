/**
 * Doble en memoria del subconjunto de SQL que usan recuperacion.ts y semilla.ts. Solo para pruebas unitarias
 * de logica: NO reemplaza a PostgreSQL real (las pruebas de SQL y de concurrencia son db.test.ts, pendientes).
 * Soporta BEGIN/COMMIT/ROLLBACK con snapshot, para verificar que un fallo revierte el consumo del token.
 */
import type { ConnectablePool, ReleasableClient } from '../../src/platform/db/pool.js';

export interface UsuarioFake {
  id: number;
  institucion_id: number;
  usuario: string;
  correo: string;
  nombre_visible: string;
  rol: string;
  clave_hash: string;
  activo: boolean;
}

export interface TokenFake {
  usuario_id: number;
  token_hash: string;
  usado: boolean;
  vencido: boolean;
}

export interface EstadoFake {
  usuarios: UsuarioFake[];
  instituciones: Array<{ id: number; codigo: string; nombre: string }>;
  tokens: TokenFake[];
  limites: Record<string, number>;
  buzon: Array<{ usuario_id: number; destinatario: string; asunto: string; cuerpo: string }>;
  auditoria: Array<{ institucion_id: number | null; usuario_id: number | null; evento: string; resultado: string }>;
}

function estadoVacio(): EstadoFake {
  return { usuarios: [], instituciones: [], tokens: [], limites: {}, buzon: [], auditoria: [] };
}

export class FakeDb implements ConnectablePool {
  estado: EstadoFake = estadoVacio();
  private readonly pilaSnapshots: EstadoFake[] = [];
  private proximoId = 1;

  /** Institucion sintetica A y B presentes, como tras la migracion. */
  constructor(conInstituciones = true) {
    if (conInstituciones) {
      this.estado.instituciones.push({ id: 1, codigo: 'INST-SINT-A', nombre: 'A' });
      this.estado.instituciones.push({ id: 2, codigo: 'INST-SINT-B', nombre: 'B' });
    }
  }

  async connect(): Promise<ReleasableClient> {
    return {
      query: async (text: string, valores: readonly unknown[] = []) => this.ejecutar(text, valores),
      release: () => undefined,
    };
  }

  /** Inserta un usuario sintetico directamente (equivale a repositorio.insertarUsuario). */
  agregarUsuario(usuario: string, institucionId: number, claveHash: string, rol = 'ALUMNO'): number {
    const id = this.proximoId++;
    this.estado.usuarios.push({
      id,
      institucion_id: institucionId,
      usuario,
      correo: `${usuario}@demo.example`,
      nombre_visible: usuario,
      rol,
      clave_hash: claveHash,
      activo: true,
    });
    return id;
  }

  private ejecutar(text: string, v: readonly unknown[]): { rows: unknown[] } {
    const t = text.trim();
    if (t === 'BEGIN') {
      this.pilaSnapshots.push(structuredClone(this.estado));
      return { rows: [] };
    }
    if (t === 'COMMIT') {
      this.pilaSnapshots.pop();
      return { rows: [] };
    }
    if (t === 'ROLLBACK') {
      const previo = this.pilaSnapshots.pop();
      if (previo !== undefined) {
        this.estado = previo;
      }
      return { rows: [] };
    }

    const e = this.estado;
    if (t.startsWith('INSERT INTO acc_limite_tasa')) {
      const clave = String(v[0]);
      e.limites[clave] = (e.limites[clave] ?? 0) + 1;
      return { rows: [{ conteo: e.limites[clave] }] };
    }
    if (t.startsWith('SELECT id, institucion_id')) {
      if (t.includes('WHERE usuario = $1')) {
        return { rows: e.usuarios.filter((u) => u.usuario === v[0] && u.activo) };
      }
      if (t.includes('WHERE id = $1')) {
        return { rows: e.usuarios.filter((u) => u.id === Number(v[0])) };
      }
    }
    if (t.startsWith('UPDATE acc_token_recuperacion') && t.includes('token_hash = $1')) {
      const token = e.tokens.find((k) => k.token_hash === v[0] && !k.usado && !k.vencido
        && e.usuarios.some((u) => u.id === k.usuario_id && u.activo));
      if (token === undefined) {
        return { rows: [] };
      }
      token.usado = true;
      return { rows: [{ usuario_id: token.usuario_id }] };
    }
    if (t.startsWith('UPDATE acc_token_recuperacion')) {
      for (const k of e.tokens) {
        if (k.usuario_id === Number(v[0]) && !k.usado) {
          k.usado = true;
        }
      }
      return { rows: [] };
    }
    if (t.startsWith('INSERT INTO acc_token_recuperacion')) {
      e.tokens.push({ usuario_id: Number(v[0]), token_hash: String(v[1]), usado: false, vencido: false });
      return { rows: [] };
    }
    if (t.startsWith('UPDATE acc_usuario')) {
      const u = e.usuarios.find((x) => x.id === Number(v[0]));
      if (u !== undefined) {
        u.clave_hash = String(v[1]);
      }
      return { rows: [] };
    }
    if (t.startsWith('INSERT INTO acc_buzon_simulado')) {
      e.buzon.push({
        usuario_id: Number(v[0]),
        destinatario: String(v[1]),
        asunto: String(v[2]),
        cuerpo: String(v[3]),
      });
      return { rows: [] };
    }
    if (t.startsWith('INSERT INTO acc_auditoria')) {
      e.auditoria.push({
        institucion_id: v[0] === null ? null : Number(v[0]),
        usuario_id: v[1] === null ? null : Number(v[1]),
        evento: String(v[2]),
        resultado: String(v[3]),
      });
      return { rows: [] };
    }
    if (t.startsWith('INSERT INTO acc_institucion')) {
      for (const inst of [{ codigo: 'INST-SINT-A', nombre: 'Institucion sintetica A' },
        { codigo: 'INST-SINT-B', nombre: 'Institucion sintetica B' }]) {
        if (!e.instituciones.some((i) => i.codigo === inst.codigo)) {
          e.instituciones.push({ id: this.proximoId++, codigo: inst.codigo, nombre: inst.nombre });
        }
      }
      return { rows: [] };
    }
    if (t.includes('count(*)')) {
      return { rows: [{ total: e.usuarios.filter((u) => u.usuario === v[0]).length }] };
    }
    if (t.startsWith('SELECT id FROM acc_institucion')) {
      return { rows: e.instituciones.filter((i) => i.codigo === v[0]).map((i) => ({ id: i.id })) };
    }
    if (t.startsWith('INSERT INTO acc_usuario')) {
      const id = this.proximoId++;
      e.usuarios.push({
        id,
        institucion_id: Number(v[0]),
        usuario: String(v[1]),
        correo: String(v[2]),
        nombre_visible: String(v[3]),
        rol: String(v[4]),
        clave_hash: String(v[5]),
        activo: true,
      });
      return { rows: [] };
    }
    throw new Error(`FakeDb: SQL no soportado: ${t.slice(0, 60)}`);
  }
}
