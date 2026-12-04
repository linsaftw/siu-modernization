package ar.linsaftw.demo.tickets;

public enum TicketStatus {
    NEW,
    TRIAGED,
    REPRODUCED,
    RED,
    PATCHED,
    GREEN,
    PR_DRAFTED,
    APPROVED,
    REJECTED,
    FAILED;

    public boolean terminal() {
        return this == APPROVED || this == REJECTED || this == FAILED;
    }
}
