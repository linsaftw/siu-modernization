import { describe, expect, it } from 'vitest';
import { responderConClaims } from '../../src/modules/knowledge/citas/claims.js';
import type { Fragmento } from '../../src/modules/knowledge/memoria/busqueda.js';
import { proveedorOffline, type ProveedorIA } from '../../src/modules/knowledge/provider/proveedor.js';

// C05: pregunta respondible -> claims con citas resolubles; pregunta sin fuente -> abstencion.
// Datos sinteticos.

const FUENTE: Fragmento = {
  ref: 'r1',
  sourceVersionId: 'sv-1',
  doi: '10.1234/sintetico.1',
  tituloFuente: 'Fuente sintetica',
  texto: 'La derivada mide la variacion instantanea. Este texto habla de otra cosa.',
  retractada: false,
  scope: 'NATIONAL',
  scopeId: 'mat',
};

describe('C05 citas y abstencion', () => {
  it('pregunta respondible: cada claim citado resuelve a un fragmento recuperado y coincide en ref y doi', async () => {
    const r = await responderConClaims(proveedorOffline, 'variacion derivada', [FUENTE], 1000);
    expect(r.estado).toBe('SUPPORTED');
    if (r.estado !== 'SUPPORTED') return;
    expect(r.claims.length).toBeGreaterThan(0);
    for (const c of r.claims) {
      expect(c.citas.length).toBeGreaterThan(0);
      for (const k of c.citas) expect(k).toEqual({ ref: 'r1', doi: '10.1234/sintetico.1' });
    }
  });

  it('pregunta sin fuente: sin fragmentos devuelve ABSTAINED sin llamar al proveedor', async () => {
    let llamadas = 0;
    const espia: ProveedorIA = { nombre: 'espia', responder: async () => { llamadas += 1; return '{"claims":[]}'; } };
    expect(await responderConClaims(espia, 'cualquier cosa', [], 1000)).toEqual({ estado: 'ABSTAINED', motivo: 'SIN_FRAGMENTOS' });
    expect(llamadas).toBe(0);
  });

  it('pregunta sin relacion con las fuentes: abstencion, sin claims ni texto', async () => {
    const r = await responderConClaims(proveedorOffline, 'geografia volcanica', [FUENTE], 1000);
    expect(r).toEqual({ estado: 'ABSTAINED', motivo: 'SIN_CLAIM_CITADO_RESOLVIBLE' });
  });

  it('claim inventado con ref inexistente se descarta; el claim valido se conserva', async () => {
    const inventa: ProveedorIA = {
      nombre: 'inventa',
      responder: async () =>
        JSON.stringify({
          claims: [
            { texto: 'Afirmacion inventada.', citas: [{ ref: 'r999', doi: '10.9/falso' }] },
            { texto: 'La derivada mide la variacion instantanea.', citas: [{ ref: 'r1', doi: '10.1234/sintetico.1' }] },
          ],
        }),
    };
    const r = await responderConClaims(inventa, 'derivada', [FUENTE], 1000);
    expect(r.estado).toBe('SUPPORTED');
    if (r.estado !== 'SUPPORTED') return;
    expect(r.claims.map((c) => c.texto)).toEqual(['La derivada mide la variacion instantanea.']);
    expect(JSON.stringify(r)).not.toContain('Afirmacion inventada');
  });

  it('claim sin citas o con cita a fuente retractada no se muestra', async () => {
    const retractada: Fragmento = { ...FUENTE, ref: 'r2', doi: '10.1234/retr', retractada: true };
    const sinCitas: ProveedorIA = {
      nombre: 'sin-citas',
      responder: async () => JSON.stringify({ claims: [{ texto: 'Sin cita.', citas: [] }] }),
    };
    expect(await responderConClaims(sinCitas, 'derivada', [FUENTE], 1000)).toEqual({ estado: 'ABSTAINED', motivo: 'SIN_CLAIM_CITADO_RESOLVIBLE' });
    const citaRetractada: ProveedorIA = {
      nombre: 'retractada',
      responder: async () => JSON.stringify({ claims: [{ texto: 'Basado en fuente retirada.', citas: [{ ref: 'r2', doi: '10.1234/retr' }] }] }),
    };
    expect(await responderConClaims(citaRetractada, 'derivada', [retractada], 1000)).toEqual({ estado: 'ABSTAINED', motivo: 'SIN_CLAIM_CITADO_RESOLVIBLE' });
  });
});
