/**
 * Port de backend/src/test/java/ar/linsaftw/demo/preinscripcion/ReglasCamposTest.java (11 metodos).
 * Sin base de datos. Reloj fijo 2027-06-01T12:00:00Z, igual que Clock.fixed en Java.
 */
import { describe, expect, it } from 'vitest';
import { ReglasCampos, pasoDesdeClave } from '../../src/modules/preinscripcion/reglas.js';
import { PreinscripcionError } from '../../src/modules/preinscripcion/errores.js';
const reglas = new ReglasCampos({ ahora: () => new Date('2027-06-01T12:00:00Z') });
const paso = (clave) => {
    const encontrado = pasoDesdeClave(clave);
    if (encontrado === undefined) {
        throw new Error(`paso inexistente en el test: ${clave}`);
    }
    return encontrado;
};
function errorDe(clavePaso, clave, valor) {
    return reglas.erroresFormato(paso(clavePaso), { [clave]: valor })[clave];
}
function capturarValidacion(fn) {
    try {
        fn();
    }
    catch (e) {
        expect(e).toBeInstanceOf(PreinscripcionError);
        const err = e;
        expect(err.estado).toBe(422);
        return (err.extra['errores'] ?? {});
    }
    throw new Error('se esperaba PreinscripcionError 422');
}
describe('ReglasCampos (ReglasCamposTest.java)', () => {
    it('emailValidoPasaYEmailMalFormadoSeRechaza', () => {
        expect(errorDe('contacto', 'email', 'aspirante@example.test')).toBeUndefined();
        expect(errorDe('contacto', 'email', 'no-es-correo')).toBeDefined();
        expect(errorDe('contacto', 'email', 'a@b')).toBeDefined();
    });
    it('documentoDependeDelTipoElegido', () => {
        const dni = { tipo_documento: 'DNI', numero_documento: '30111222' };
        expect(reglas.erroresFormato(paso('datos_personales'), dni)).not.toHaveProperty('numero_documento');
        const dniInvalido = { tipo_documento: 'DNI', numero_documento: '30.111.222' };
        expect(reglas.erroresFormato(paso('datos_personales'), dniInvalido)).toHaveProperty('numero_documento');
        const pasaporte = { tipo_documento: 'PASAPORTE', numero_documento: 'ab123456' };
        expect(reglas.erroresFormato(paso('datos_personales'), pasaporte)).not.toHaveProperty('numero_documento');
    });
    it('fechaDeNacimientoRespetaFormatoFuturoYEdadMinima', () => {
        expect(errorDe('datos_personales', 'fecha_nacimiento', '1990-05-14')).toBeUndefined();
        expect(errorDe('datos_personales', 'fecha_nacimiento', '2027-06-02')).toBeDefined();
        expect(errorDe('datos_personales', 'fecha_nacimiento', '2011-06-01')).toBeUndefined();
        expect(errorDe('datos_personales', 'fecha_nacimiento', '2011-06-02')).toBeDefined();
        expect(errorDe('datos_personales', 'fecha_nacimiento', '2027-02-30')).toBeDefined();
    });
    it('codigoPostalAdmiteFormatoClasicoYNuevo', () => {
        expect(errorDe('contacto', 'codigo_postal', '1043')).toBeUndefined();
        expect(errorDe('contacto', 'codigo_postal', 'c1043aab')).toBeUndefined();
        expect(errorDe('contacto', 'codigo_postal', 'ABCDE')).toBeDefined();
    });
    it('anioDeEgresoSecundarioTieneLimites', () => {
        expect(errorDe('formacion', 'anio_egreso_secundario', '1949')).toBeDefined();
        expect(errorDe('formacion', 'anio_egreso_secundario', '2027')).toBeUndefined();
        expect(errorDe('formacion', 'anio_egreso_secundario', '2028')).toBeDefined();
    });
    it('institucionSecundariaEsObligatoriaSoloConTituloSecundario', () => {
        const con = reglas.erroresEnvio({ titulo_secundario: true });
        expect(con).toHaveProperty('institucion_secundaria');
        expect(con).toHaveProperty('anio_egreso_secundario');
        const sin = reglas.erroresEnvio({ titulo_secundario: false });
        expect(sin).not.toHaveProperty('institucion_secundaria');
        expect(sin).not.toHaveProperty('anio_egreso_secundario');
    });
    it('declaracionFalsaPuedeGuardarseEnBorradorPeroImpideEnviar', () => {
        const cambios = reglas.normalizarCambios(paso('documentacion'), { acepta_datos: false }, {});
        expect(cambios).toEqual({ acepta_datos: false });
        expect(reglas.erroresEnvio({ acepta_datos: false }))
            .toMatchObject({ acepta_datos: 'Debe aceptar esta declaración para enviar.' });
    });
    it('valorNullEnBooleanoSeRechazaYEnTextoSeLimpia', () => {
        expect(() => reglas.normalizarCambios(paso('formacion'), { titulo_secundario: null }, {}))
            .toThrow(PreinscripcionError);
        expect(reglas.normalizarCambios(paso('contacto'), { localidad: null }, {})).toEqual({ localidad: '' });
    });
    it('claveDesconocidaEnUnPasoSeRechazaSinGuardarNada', () => {
        const errores = capturarValidacion(() => reglas.normalizarCambios(paso('contacto'), { apellido: 'Pérez' }, {}));
        expect(errores).toHaveProperty('apellido');
    });
    it('cambioDeTipoDocumentoRevalidaElNumeroYubicaElErrorEnElNumero', () => {
        const actuales = { tipo_documento: 'PASAPORTE', numero_documento: 'ab123456' };
        const errores = capturarValidacion(() => reglas.normalizarCambios(paso('datos_personales'), { tipo_documento: 'DNI' }, actuales));
        expect(errores).toHaveProperty('numero_documento');
    });
    it('textoNormalizadoSeRecortaYDocumentoSeEnMayusculas', () => {
        const cambios = reglas.normalizarCambios(paso('datos_personales'), { apellido: '  Pérez ', tipo_documento: 'PASAPORTE', numero_documento: 'ab123456' }, {});
        expect(cambios).toMatchObject({ apellido: 'Pérez', numero_documento: 'AB123456' });
    });
});
//# sourceMappingURL=reglas.test.js.map