// D04: abortos y reintentos idempotentes. Cubre leases de scripts/factory (funciones puras, sin DB).
// Huecos reales (it.todo): no hay clave de idempotencia en la fabrica ni prueba de aborto a mitad de run.
import { describe, expect, it } from 'vitest';
import { acquire, cancel, newSlot, release, type Table } from '../../../scripts/factory/leases.mts';

const AHORA = 1_000_000;
const TTL = 60_000;

function tablaCon(taskId: string, maxAttempts: number): Table {
  return { [taskId]: newSlot(taskId, maxAttempts) };
}

describe('D04 abortos y reintentos idempotentes', () => {
  it('reintentos acotados: tras agotar max_attempts la tarea queda FAILED y no se reabre', () => {
    let t = tablaCon('T1', 2);
    const a1 = acquire(t, 'T1', 'agente-a', AHORA, TTL);
    expect(a1.ok).toBe(true);
    if (!a1.ok) return;
    const r1 = release(a1.table, 'T1', 'agente-a', false);
    expect(r1.ok && r1.table.T1?.status).toBe('PENDING');
    if (!r1.ok) return;
    const a2 = acquire(r1.table, 'T1', 'agente-b', AHORA, TTL);
    expect(a2.ok).toBe(true);
    if (!a2.ok) return;
    const r2 = release(a2.table, 'T1', 'agente-b', false);
    expect(r2.ok && r2.table.T1?.status).toBe('FAILED');
    if (!r2.ok) return;
    t = r2.table;
    const a3 = acquire(t, 'T1', 'agente-c', AHORA, TTL);
    expect(a3.ok).toBe(false);
    expect(t.T1?.attempts).toBe(2);
  });

  it('aborto (cancelacion) deja la tarea CANCELLED sin lease y no admite nuevo intento', () => {
    const t = tablaCon('T2', 3);
    const a = acquire(t, 'T2', 'agente-a', AHORA, TTL);
    if (!a.ok) throw new Error('acquire deberia aceptar');
    const c = cancel(a.table, 'T2');
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(c.table.T2?.status).toBe('CANCELLED');
    expect(c.table.T2?.lease).toBeNull();
    const retry = acquire(c.table, 'T2', 'agente-b', AHORA, TTL);
    expect(retry.ok).toBe(false);
    expect(c.table.T2?.attempts).toBe(1);
  });

  it('reintento sobre tarea DONE no duplica efecto: no se vuelve a adquirir ni a contar', () => {
    const t = tablaCon('T3', 3);
    const a = acquire(t, 'T3', 'agente-a', AHORA, TTL);
    if (!a.ok) throw new Error('acquire deberia aceptar');
    const d = release(a.table, 'T3', 'agente-a', true);
    if (!d.ok) throw new Error('release deberia aceptar');
    expect(d.table.T3?.status).toBe('DONE');
    const again = acquire(d.table, 'T3', 'agente-a', AHORA, TTL);
    expect(again.ok).toBe(false);
    expect(d.table.T3?.attempts).toBe(1);
  });

  it('lease activo de otro agente impide un segundo intento concurrente', () => {
    const a = acquire(tablaCon('T4', 3), 'T4', 'agente-a', AHORA, TTL);
    if (!a.ok) throw new Error('acquire deberia aceptar');
    const b = acquire(a.table, 'T4', 'agente-b', AHORA, TTL);
    expect(b.ok).toBe(false);
  });

  it.todo('idempotencia por clave: repetir POST/run con la misma clave no duplica efectos (motivo: la fabrica no define clave idempotente; no existe en src/modules/factory ni scripts/factory)');
  it.todo('aborto a mitad de run deja ledger.jsonl consistente (motivo: checkLedger valida el archivo, pero no hay prueba de aborto a mitad de run ni de reanudacion)');
});
