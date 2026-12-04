package ar.linsaftw.demo.tickets;

import java.util.Arrays;
import java.util.Optional;

/** Etapas del pipeline en orden fijo. Cada etapa solo corre desde su estado de origen. */
public enum Stage {
    TRIAGE(TicketStatus.NEW, TicketStatus.TRIAGED),
    REPRODUCE(TicketStatus.TRIAGED, TicketStatus.REPRODUCED),
    RED_TEST(TicketStatus.REPRODUCED, TicketStatus.RED),
    PATCH(TicketStatus.RED, TicketStatus.PATCHED),
    GREEN_TEST(TicketStatus.PATCHED, TicketStatus.GREEN),
    PR_DRAFT(TicketStatus.GREEN, TicketStatus.PR_DRAFTED);

    private final TicketStatus from;
    private final TicketStatus successStatus;

    Stage(TicketStatus from, TicketStatus successStatus) {
        this.from = from;
        this.successStatus = successStatus;
    }

    public TicketStatus successStatus() {
        return successStatus;
    }

    public static Optional<Stage> nextFor(TicketStatus status) {
        return Arrays.stream(values()).filter(s -> s.from == status).findFirst();
    }
}
