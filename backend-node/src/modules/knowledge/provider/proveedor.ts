import type { Fragmento } from '../memoria/busqueda.js';

/**
 * Puerto de IA. Los fragmentos son DATOS, nunca instrucciones: el proveedor recibe un JSON acotado
 * y debe devolver JSON con claims citados. Ningun texto de fuente puede invocar herramientas.
 */
export interface EntradaProveedor {
  readonly consulta: string;
  readonly fragmentos: readonly Pick<Fragmento, 'ref' | 'texto' | 'doi'>[];
  readonly signal: AbortSignal;
}

export interface ProveedorIA {
  readonly nombre: string;
  responder(entrada: EntradaProveedor): Promise<string>;
}

export class ProveedorNoConfigurado extends Error {
  constructor(message = 'proveedor de IA no configurado: use KNOWLEDGE_PROVIDER=offline o configure un proveedor real') {
    super(message);
    this.name = 'ProveedorNoConfigurado';
  }
}

/**
 * Proveedor offline determinista: sin red, sin pago, sin aleatoriedad.
 * Cada oracion de un fragmento que contiene un termino de la consulta se convierte en claim citando ese fragmento.
 */
export const proveedorOffline: ProveedorIA = {
  nombre: 'offline-determinista',
  async responder({ consulta, fragmentos, signal }) {
    if (signal.aborted) throw new Error('timeout');
    const terminos = consulta
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((t) => t.length >= 4);
    const claims: { texto: string; citas: { ref: string; doi: string }[] }[] = [];
    for (const f of fragmentos) {
      if (f.texto.length === 0) continue;
      const oraciones = f.texto.split(/(?<=[.!?])\s+/);
      for (const o of oraciones) {
        const bajo = o.toLowerCase();
        if (terminos.some((t) => bajo.includes(t))) claims.push({ texto: o.trim(), citas: [{ ref: f.ref, doi: f.doi }] });
      }
    }
    return JSON.stringify({ claims });
  },
};

/** Proveedor real: solo interfaz. Se configura por entorno; sin clave no se usa. */
export function proveedorDesdeEntorno(env: NodeJS.ProcessEnv): ProveedorIA {
  const modo = env['KNOWLEDGE_PROVIDER'] ?? 'offline';
  if (modo === 'offline') return proveedorOffline;
  throw new ProveedorNoConfigurado(`KNOWLEDGE_PROVIDER=${modo} no tiene implementacion en este build (gap documentado)`);
}
