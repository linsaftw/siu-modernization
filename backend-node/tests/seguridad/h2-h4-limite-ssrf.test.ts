import { describe, expect, it } from 'vitest';
import {
  configLimiteBasicDesdeEntorno,
  LIMITE_BASIC_DEFECTO,
  registrarFalloBasic,
  type PermitirIntento,
} from '../../src/modules/compat/auth/limite-basic.js';
import { ipEsPrivada, verificarDestinoResuelto } from '../../src/modules/knowledge/ingesta/ssrf.js';

describe('STRIDE H-2: limitador de fallos Basic en compat', () => {
  it('configuracion por defecto cuando el entorno no define valores validos', () => {
    expect(configLimiteBasicDesdeEntorno({})).toEqual(LIMITE_BASIC_DEFECTO);
    expect(configLimiteBasicDesdeEntorno({ COMPAT_BASIC_MAX_FALLOS: '0', COMPAT_BASIC_VENTANA_S: 'x' })).toEqual(
      LIMITE_BASIC_DEFECTO,
    );
  });

  it('lee maximo y ventana desde el entorno (ventana en segundos)', () => {
    const cfg = configLimiteBasicDesdeEntorno({ COMPAT_BASIC_MAX_FALLOS: '3', COMPAT_BASIC_VENTANA_S: '60' });
    expect(cfg).toEqual({ maximoFallos: 3, ventanaMs: 60_000 });
  });

  it('cuenta fallos por IP y devuelve false al exceder el maximo (=> 429)', async () => {
    const conteos = new Map<string, number>();
    const permitir: PermitirIntento = async (accion, valor, maximo) => {
      const clave = `${accion}:${valor}`;
      const n = (conteos.get(clave) ?? 0) + 1;
      conteos.set(clave, n);
      return n <= maximo;
    };
    const cfg = { maximoFallos: 2, ventanaMs: 60_000 };
    expect(await registrarFalloBasic(permitir, '10.9.9.9', cfg)).toBe(true);
    expect(await registrarFalloBasic(permitir, '10.9.9.9', cfg)).toBe(true);
    expect(await registrarFalloBasic(permitir, '10.9.9.9', cfg)).toBe(false);
    // otra IP no queda afectada
    expect(await registrarFalloBasic(permitir, '10.9.9.8', cfg)).toBe(true);
  });

  it('pasa maximo y ventana al limitador compartido', async () => {
    let recibido: unknown[] = [];
    const permitir: PermitirIntento = async (...args) => {
      recibido = args;
      return true;
    };
    await registrarFalloBasic(permitir, '1.2.3.4', { maximoFallos: 5, ventanaMs: 1000 });
    expect(recibido).toEqual(['compat-basic-fallo', '1.2.3.4', 5, 1000]);
  });
});

describe('STRIDE H-4: rechazo de IP privada resuelta (DNS rebinding)', () => {
  it('clasifica IPv4 privadas, reservadas y publicas', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1']) {
      expect(ipEsPrivada(ip), ip).toBe(true);
    }
    for (const ip of ['8.8.8.8', '172.32.0.1', '151.101.1.1']) {
      expect(ipEsPrivada(ip), ip).toBe(false);
    }
  });

  it('clasifica IPv6 y mapeadas a IPv4 privada', () => {
    for (const ip of ['::1', '::', 'fc00::1', 'fd12::1', 'fe80::1', '::ffff:10.0.0.5', '::ffff:127.0.0.1']) {
      expect(ipEsPrivada(ip), ip).toBe(true);
    }
    expect(ipEsPrivada('2606:4700::1111')).toBe(false);
    expect(ipEsPrivada('::ffff:8.8.8.8')).toBe(false);
  });

  it('no parseable => privada (fail closed)', () => {
    expect(ipEsPrivada('no-es-ip')).toBe(true);
  });

  it('rechaza host publico que resuelve a IP privada (rebinding)', async () => {
    const url = new URL('https://api.crossref.org/works');
    const resolver = async () => ['93.184.216.34', '10.0.0.7'];
    await expect(verificarDestinoResuelto(url, resolver)).rejects.toThrow('privada');
  });

  it('acepta host cuyas direcciones son todas publicas', async () => {
    const url = new URL('https://api.openalex.org/works');
    await expect(verificarDestinoResuelto(url, async () => ['93.184.216.34'])).resolves.toBeUndefined();
  });

  it('rechaza resolucion vacia y IP literal privada sin consultar DNS', async () => {
    const url = new URL('https://api.crossref.org/works');
    await expect(verificarDestinoResuelto(url, async () => [])).rejects.toThrow('sin resolucion');
    const literal = new URL('https://[::1]/x');
    await expect(verificarDestinoResuelto(literal, async () => ['8.8.8.8'])).rejects.toThrow('privada');
  });
});
