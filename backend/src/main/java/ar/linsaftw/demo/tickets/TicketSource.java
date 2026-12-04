package ar.linsaftw.demo.tickets;

/** Origen del ticket. PUBLIC solo se triagea y reproduce; el pipeline nunca actua sobre el ticket externo. */
public enum TicketSource {
    SYNTHETIC,
    PUBLIC
}
