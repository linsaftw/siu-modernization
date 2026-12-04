package ar.linsaftw.demo.tickets;

import java.sql.Types;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Pipeline AI01: cada llamada a advance ejecuta exactamente una etapa sobre el run bloqueado
 * (SELECT ... FOR UPDATE). El run termina en PR_DRAFTED (borrador, no enviado) y luego espera
 * decision humana. Ninguna etapa hace push, merge, cierre de ticket externo ni deploy.
 */
@Service
public class TicketPipelineService {

    /** Modulos del alcance de la demo (docs/CONTRACTS.md). */
    static final Set<String> MODULES = Set.of(
            "preinscripcion", "inscripcion", "catalogo", "notas", "acceso", "araucano",
            "interop", "tablero", "simulador", "pagos", "tickets");

    private static final Pattern SEVERE = Pattern.compile("(?i)sobreventa|crash|p[ée]rdida|pierde");

    private final JdbcClient jdbc;
    private final CheckCatalog catalog;

    public TicketPipelineService(JdbcClient jdbc, CheckCatalog catalog) {
        this.jdbc = jdbc;
        this.catalog = catalog;
    }

    public record TicketRun(UUID id, String ticketKey, TicketSource source, String module, String title,
                            String checkId, String input, String expected, String severity,
                            TicketStatus status, String prDraft, Instant createdAt, Instant updatedAt) {
    }

    public record StageEvent(Stage stage, boolean passed, String evidence, Instant at) {
    }

    public record Approval(Decision decision, String decidedBy, String note, Instant decidedAt) {
    }

    public record RunView(TicketRun run, List<StageEvent> events, Approval approval) {
    }

    public record CreateResult(RunView view, boolean created) {
    }

    record StageResult(boolean passed, String evidence, String severity, String prDraft) {
        static StageResult fail(String evidence) {
            return new StageResult(false, evidence, null, null);
        }
    }

    @Transactional
    public CreateResult create(TicketRequest req) {
        if (!MODULES.contains(req.module())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "modulo fuera de alcance: " + req.module());
        }
        if (catalog.find(req.checkId()).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "checkId desconocido: " + req.checkId());
        }
        int inserted = jdbc.sql("""
                insert into tk_ticket_run (id, ticket_key, source, module, title, check_id, input_value, expected_value, status)
                values (:id, :key, :source, :module, :title, :check, :input, :expected, 'NEW')
                on conflict (ticket_key) do nothing
                """)
                .param("id", UUID.randomUUID())
                .param("key", req.ticketKey())
                .param("source", req.source().name())
                .param("module", req.module())
                .param("title", req.title())
                .param("check", req.checkId())
                .param("input", req.input())
                .param("expected", req.expected())
                .update();
        TicketRun run = findByKey(req.ticketKey()).orElseThrow();
        if (inserted == 0 && !samePayload(run, req)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "ticketKey ya existe con otro contenido");
        }
        return new CreateResult(view(run.id()), inserted == 1);
    }

    /**
     * Ejecuta la siguiente etapa. Si expectedStatus viene, solo corre si el run esta en ese estado
     * (idempotencia frente a reintentos y peticiones concurrentes).
     */
    @Transactional
    public RunView advance(UUID id, Optional<TicketStatus> expectedStatus) {
        TicketRun run = lock(id);
        if (expectedStatus.isPresent() && expectedStatus.get() != run.status()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "estado actual " + run.status() + " != esperado");
        }
        Stage stage = Stage.nextFor(run.status()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.CONFLICT, "sin etapa siguiente desde " + run.status()));

        StageResult result;
        try {
            result = execute(stage, run, events(id));
        } catch (RuntimeException e) {
            result = StageResult.fail("error en etapa " + stage + ": " + e.getClass().getSimpleName() + " " + e.getMessage());
        }
        TicketStatus next = result.passed() ? stage.successStatus() : TicketStatus.FAILED;

        jdbc.sql("insert into tk_stage_event (run_id, stage, passed, evidence) values (:id, :stage, :passed, :evidence)")
                .param("id", id)
                .param("stage", stage.name())
                .param("passed", result.passed())
                .param("evidence", result.evidence())
                .update();
        jdbc.sql("""
                update tk_ticket_run
                   set status = :status,
                       severity = coalesce(:severity, severity),
                       pr_draft = coalesce(:draft, pr_draft),
                       version = version + 1,
                       updated_at = now()
                 where id = :id
                """)
                .param("status", next.name())
                .param("severity", result.severity(), Types.VARCHAR)
                .param("draft", result.prDraft(), Types.LONGVARCHAR)
                .param("id", id)
                .update();
        return view(id);
    }

    /** Decision humana sobre el borrador. Solo cambia estado interno; no fusiona, no cierra, no despliega. */
    @Transactional
    public RunView decide(UUID id, Decision decision, String actor, String note) {
        TicketRun run = lock(id);
        if (run.status() != TicketStatus.PR_DRAFTED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "solo se decide un borrador PR_DRAFTED; estado " + run.status());
        }
        jdbc.sql("insert into tk_approval (run_id, decision, decided_by, note) values (:id, :decision, :actor, :note)")
                .param("id", id)
                .param("decision", decision.name())
                .param("actor", actor)
                .param("note", note, Types.VARCHAR)
                .update();
        TicketStatus next = decision == Decision.APPROVE ? TicketStatus.APPROVED : TicketStatus.REJECTED;
        jdbc.sql("update tk_ticket_run set status = :status, version = version + 1, updated_at = now() where id = :id")
                .param("status", next.name())
                .param("id", id)
                .update();
        return view(id);
    }

    @Transactional(readOnly = true)
    public RunView view(UUID id) {
        TicketRun run = jdbc.sql(SELECT_RUN + " where id = :id")
                .param("id", id)
                .query(TicketPipelineService::mapRun)
                .optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "run no encontrado"));
        Approval approval = jdbc.sql("select decision, decided_by, note, decided_at from tk_approval where run_id = :id")
                .param("id", id)
                .query((rs, n) -> new Approval(Decision.valueOf(rs.getString("decision")), rs.getString("decided_by"),
                        rs.getString("note"), rs.getTimestamp("decided_at").toInstant()))
                .optional()
                .orElse(null);
        return new RunView(run, events(id), approval);
    }

    private static final String SELECT_RUN = """
            select id, ticket_key, source, module, title, check_id, input_value, expected_value,
                   severity, status, pr_draft, created_at, updated_at
              from tk_ticket_run
            """;

    private TicketRun lock(UUID id) {
        return jdbc.sql(SELECT_RUN + " where id = :id for update")
                .param("id", id)
                .query(TicketPipelineService::mapRun)
                .optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "run no encontrado"));
    }

    private Optional<TicketRun> findByKey(String key) {
        return jdbc.sql(SELECT_RUN + " where ticket_key = :key")
                .param("key", key)
                .query(TicketPipelineService::mapRun)
                .optional();
    }

    private List<StageEvent> events(UUID id) {
        return jdbc.sql("select stage, passed, evidence, created_at from tk_stage_event where run_id = :id order by id")
                .param("id", id)
                .query((rs, n) -> new StageEvent(Stage.valueOf(rs.getString("stage")), rs.getBoolean("passed"),
                        rs.getString("evidence"), rs.getTimestamp("created_at").toInstant()))
                .list();
    }

    private static TicketRun mapRun(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new TicketRun(
                rs.getObject("id", UUID.class),
                rs.getString("ticket_key"),
                TicketSource.valueOf(rs.getString("source")),
                rs.getString("module"),
                rs.getString("title"),
                rs.getString("check_id"),
                rs.getString("input_value"),
                rs.getString("expected_value"),
                rs.getString("severity"),
                TicketStatus.valueOf(rs.getString("status")),
                rs.getString("pr_draft"),
                rs.getTimestamp("created_at").toInstant(),
                rs.getTimestamp("updated_at").toInstant());
    }

    private static boolean samePayload(TicketRun run, TicketRequest req) {
        return run.source() == req.source() && run.module().equals(req.module()) && run.title().equals(req.title())
                && run.checkId().equals(req.checkId()) && run.input().equals(req.input())
                && run.expected().equals(req.expected());
    }

    private StageResult execute(Stage stage, TicketRun run, List<StageEvent> prior) {
        Optional<SyntheticCheck> found = catalog.find(run.checkId());
        if (found.isEmpty()) {
            return StageResult.fail("check desconocido: " + run.checkId());
        }
        SyntheticCheck check = found.get();
        return switch (stage) {
            case TRIAGE -> {
                String severity = SEVERE.matcher(run.title()).find() ? "HIGH" : "MEDIUM";
                yield new StageResult(true,
                        "source=%s module=%s check=%s severity=%s external_actions=none"
                                .formatted(run.source(), run.module(), check.id(), severity),
                        severity, null);
            }
            case REPRODUCE -> {
                String observed = check.buggy().apply(run.input());
                boolean reproduced = !observed.equals(run.expected());
                yield new StageResult(reproduced,
                        "input=%s observed=%s expected=%s reproduced=%s"
                                .formatted(run.input(), observed, run.expected(), reproduced),
                        null, null);
            }
            case RED_TEST -> {
                String actual = check.buggy().apply(run.input());
                boolean red = !actual.equals(run.expected());
                yield new StageResult(red,
                        "assert check=%s expected=%s actual=%s result=%s"
                                .formatted(check.id(), run.expected(), actual, red ? "RED" : "NOT_RED"),
                        null, null);
            }
            case PATCH -> new StageResult(true,
                    "patch=catalog:%s:fixed diff_applied_to_source_tree=false".formatted(check.id()),
                    null, null);
            case GREEN_TEST -> {
                String actual = check.fixed().apply(run.input());
                boolean green = actual.equals(run.expected());
                yield new StageResult(green,
                        "assert check=%s expected=%s actual=%s result=%s"
                                .formatted(check.id(), run.expected(), actual, green ? "GREEN" : "NOT_GREEN"),
                        null, null);
            }
            case PR_DRAFT -> new StageResult(true, "pr_draft_generated=true pr_sent=false",
                    null, buildDraft(run, prior));
        };
    }

    private static String buildDraft(TicketRun run, List<StageEvent> prior) {
        String red = evidenceOf(prior, Stage.RED_TEST);
        String green = evidenceOf(prior, Stage.GREEN_TEST);
        return """
                ## Borrador: %s
                - Ticket sintetico: %s (origen %s)
                - Modulo: %s
                - Chequeo: %s
                - Test rojo: %s
                - Test verde: %s
                - Estado: BORRADOR. No enviado a remoto, no fusionado, sin despliegue.
                - Requiere aprobacion del mantenedor antes de cualquier accion.
                """.formatted(run.title(), run.ticketKey(), run.source(), run.module(), run.checkId(), red, green);
    }

    private static String evidenceOf(List<StageEvent> events, Stage stage) {
        return events.stream().filter(e -> e.stage() == stage).map(StageEvent::evidence).findFirst().orElse("-");
    }
}
