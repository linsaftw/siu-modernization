/**
 * Semaforo FIFO de concurrencia. adquirir() devuelve un liberador idempotente; un slot liberado
 * pasa directo al siguiente en espera (sin ventana de carrera). Abortar una espera la retira de la cola.
 */
interface EsperaSemaforo {
  conceder(): void;
}

export class Semaforo {
  private libres: number;
  private readonly espera: EsperaSemaforo[] = [];

  constructor(readonly capacidad: number) {
    if (!Number.isInteger(capacidad) || capacidad < 1) {
      throw new RangeError(`capacidad de semaforo invalida: ${capacidad}`);
    }
    this.libres = capacidad;
  }

  get ocupados(): number {
    return this.capacidad - this.libres;
  }

  get pendientes(): number {
    return this.espera.length;
  }

  adquirir(signal?: AbortSignal): Promise<() => void> {
    if (signal?.aborted) return Promise.reject(signal.reason);
    if (this.libres > 0) {
      this.libres -= 1;
      return Promise.resolve(this.liberador());
    }
    return new Promise<() => void>((resolve, reject) => {
      const entrada: EsperaSemaforo = {
        conceder: () => {
          signal?.removeEventListener('abort', alAbortar);
          resolve(this.liberador());
        },
      };
      const alAbortar = (): void => {
        const i = this.espera.indexOf(entrada);
        if (i >= 0) this.espera.splice(i, 1);
        reject(signal?.reason);
      };
      this.espera.push(entrada);
      signal?.addEventListener('abort', alAbortar, { once: true });
    });
  }

  private liberador(): () => void {
    let liberado = false;
    return () => {
      if (liberado) return;
      liberado = true;
      const siguiente = this.espera.shift();
      if (siguiente) siguiente.conceder();
      else this.libres += 1;
    };
  }
}
