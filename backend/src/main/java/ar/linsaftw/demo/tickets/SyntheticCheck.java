package ar.linsaftw.demo.tickets;

import java.util.function.UnaryOperator;

/**
 * Chequeo sintetico ejecutable. buggy reproduce el comportamiento defectuoso del codigo actual;
 * fixed es la variante corregida que el paso PATCH registra y el paso GREEN verifica.
 */
public record SyntheticCheck(String id, String description, UnaryOperator<String> buggy, UnaryOperator<String> fixed) {
}
