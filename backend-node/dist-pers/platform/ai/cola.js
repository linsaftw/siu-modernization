export class Semaforo {
    capacidad;
    libres;
    espera = [];
    constructor(capacidad) {
        this.capacidad = capacidad;
        if (!Number.isInteger(capacidad) || capacidad < 1) {
            throw new RangeError(`capacidad de semaforo invalida: ${capacidad}`);
        }
        this.libres = capacidad;
    }
    get ocupados() {
        return this.capacidad - this.libres;
    }
    get pendientes() {
        return this.espera.length;
    }
    adquirir(signal) {
        if (signal?.aborted)
            return Promise.reject(signal.reason);
        if (this.libres > 0) {
            this.libres -= 1;
            return Promise.resolve(this.liberador());
        }
        return new Promise((resolve, reject) => {
            const entrada = {
                conceder: () => {
                    signal?.removeEventListener('abort', alAbortar);
                    resolve(this.liberador());
                },
            };
            const alAbortar = () => {
                const i = this.espera.indexOf(entrada);
                if (i >= 0)
                    this.espera.splice(i, 1);
                reject(signal?.reason);
            };
            this.espera.push(entrada);
            signal?.addEventListener('abort', alAbortar, { once: true });
        });
    }
    liberador() {
        let liberado = false;
        return () => {
            if (liberado)
                return;
            liberado = true;
            const siguiente = this.espera.shift();
            if (siguiente)
                siguiente.conceder();
            else
                this.libres += 1;
        };
    }
}
//# sourceMappingURL=cola.js.map