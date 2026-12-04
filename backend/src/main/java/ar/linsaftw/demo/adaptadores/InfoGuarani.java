package ar.linsaftw.demo.adaptadores;

/**
 * Forma de {@code definitions/info} del spec Guarani (guarani_v1.json y guarani_v2.json). Los nombres
 * de componente coinciden con el spec para que Jackson serialice el mismo JSON. Son valores de la demo
 * sintetica, no datos verificados de una instalacion Guarani real.
 */
record InfoGuarani(String nombre, String version, String api_version, String api_major, String api_minor) {

    static final String NOMBRE_DEMO = "Campus Abierto Demo (compat Guarani sintetica)";

    static InfoGuarani de(String version) {
        return switch (version) {
            case "v1" -> new InfoGuarani(NOMBRE_DEMO, "demo", "1", "1", "0");
            case "v2" -> new InfoGuarani(NOMBRE_DEMO, "demo", "2", "2", "0");
            default -> throw new IllegalArgumentException("version Guarani no soportada: " + version);
        };
    }
}
