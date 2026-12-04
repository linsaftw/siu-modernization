package ar.linsaftw.demo.tickets;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Ticket sintetico a procesar. checkId referencia un chequeo del catalogo (CheckCatalog) con
 * variante buggy (estado actual) y fixed (parche registrado). input/expected son textos.
 */
public record TicketRequest(
        @NotBlank @Pattern(regexp = "[A-Za-z0-9._-]{3,64}") String ticketKey,
        @NotNull TicketSource source,
        @NotBlank @Size(max = 32) String module,
        @NotBlank @Size(max = 200) String title,
        @NotBlank @Size(max = 96) String checkId,
        @NotNull @Size(max = 500) String input,
        @NotNull @Size(max = 500) String expected) {
}
