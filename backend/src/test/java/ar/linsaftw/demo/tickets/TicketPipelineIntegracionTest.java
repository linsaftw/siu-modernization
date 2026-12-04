package ar.linsaftw.demo.tickets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import ar.linsaftw.demo.tickets.TicketPipelineService.CreateResult;
import ar.linsaftw.demo.tickets.TicketPipelineService.RunView;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/** Pipeline AI01 contra PostgreSQL real (Testcontainers, version fijada 17). Datos sinteticos. */
@SpringBootTest
@Import(TicketPipelineIntegracionTest.PostgresConfig.class)
class TicketPipelineIntegracionTest {

    @TestConfiguration(proxyBeanMethods = false)
    static class PostgresConfig {
        @Bean
        @ServiceConnection
        PostgreSQLContainer postgresContainer() {
            return new PostgreSQLContainer(DockerImageName.parse("postgres:17"));
        }
    }

    private static final String REDONDEO = "notas.redondeo.media-hacia-arriba";
    private static final String CUPOS = "cupos.ultimo-cupo";

    @Autowired
    TicketPipelineService service;

    @Autowired
    JdbcClient jdbc;

    @BeforeEach
    @AfterEach
    void cleanTables() {
        jdbc.sql("delete from tk_approval").update();
        jdbc.sql("delete from tk_stage_event").update();
        jdbc.sql("delete from tk_ticket_run").update();
    }

    private static TicketRequest redondeo(String key) {
        return new TicketRequest(key, TicketSource.SYNTHETIC, "notas", "Nota 6,45 se redondea a 6,4 en vez de 6,5",
                REDONDEO, "6.45", "6.5");
    }

    private static TicketRequest cupos(String key) {
        return new TicketRequest(key, TicketSource.SYNTHETIC, "inscripcion", "Ultimo cupo con sobreventa",
                CUPOS, "1;3", "1");
    }

    private RunView runAll(UUID id) {
        RunView view = service.view(id);
        while (!view.run().status().terminal() && view.run().status() != TicketStatus.PR_DRAFTED) {
            view = service.advance(id, Optional.empty());
        }
        return view;
    }

    @Test
    void fullPipelineReachesDraftWithRedThenGreenEvidence() {
        CreateResult created = service.create(redondeo("syn-notas-001"));
        assertThat(created.created()).isTrue();

        RunView view = runAll(created.view().run().id());

        assertThat(view.run().status()).isEqualTo(TicketStatus.PR_DRAFTED);
        assertThat(view.events()).extracting(TicketPipelineService.StageEvent::stage).containsExactly(
                Stage.TRIAGE, Stage.REPRODUCE, Stage.RED_TEST, Stage.PATCH, Stage.GREEN_TEST, Stage.PR_DRAFT);
        assertThat(view.events()).allMatch(TicketPipelineService.StageEvent::passed);
        assertThat(view.run().severity()).isEqualTo("MEDIUM");
        assertThat(view.events().get(2).evidence()).contains("actual=6.4").contains("result=RED");
        assertThat(view.events().get(4).evidence()).contains("actual=6.5").contains("result=GREEN");
        assertThat(view.run().prDraft()).contains("BORRADOR").contains("sin despliegue");
        assertThat(view.approval()).isNull();
    }

    @Test
    void createIsIdempotentForSameKeyAndRejectsDifferentPayload() {
        CreateResult first = service.create(redondeo("syn-idem-01"));
        CreateResult second = service.create(redondeo("syn-idem-01"));

        assertThat(second.created()).isFalse();
        assertThat(second.view().run().id()).isEqualTo(first.view().run().id());

        TicketRequest changed = new TicketRequest("syn-idem-01", TicketSource.SYNTHETIC, "notas",
                "otro titulo", REDONDEO, "6.45", "6.5");
        assertThatThrownBy(() -> service.create(changed))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("409");
    }

    @Test
    void unknownCheckOrModuleIsRejectedBeforeRunning() {
        TicketRequest badCheck = new TicketRequest("syn-bad-check", TicketSource.SYNTHETIC, "notas",
                "titulo", "no.existe", "1", "1");
        assertThatThrownBy(() -> service.create(badCheck)).isInstanceOf(ResponseStatusException.class);

        TicketRequest badModule = new TicketRequest("syn-bad-mod", TicketSource.SYNTHETIC, "fuera",
                "titulo", REDONDEO, "6.45", "6.5");
        assertThatThrownBy(() -> service.create(badModule)).isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void nonReproducibleSymptomFailsAtReproduceAndStopsRun() {
        // expected coincide con el comportamiento actual: no hay defecto que reproducir.
        TicketRequest noBug = new TicketRequest("syn-noreproduce", TicketSource.SYNTHETIC, "notas",
                "titulo", REDONDEO, "6.45", "6.4");
        UUID id = service.create(noBug).view().run().id();

        RunView view = runAll(id);

        assertThat(view.run().status()).isEqualTo(TicketStatus.FAILED);
        assertThat(view.events()).hasSize(2);
        assertThat(view.events().get(1).stage()).isEqualTo(Stage.REPRODUCE);
        assertThat(view.events().get(1).passed()).isFalse();
        assertThat(view.run().prDraft()).isNull();
    }

    @Test
    void concurrentAdvanceWithExpectedStatusRunsTriageOnce() throws Exception {
        UUID id = service.create(cupos("syn-concurrent-1")).view().run().id();
        ExecutorService pool = Executors.newFixedThreadPool(4);
        try {
            List<Callable<String>> calls = new ArrayList<>();
            for (int i = 0; i < 4; i++) {
                calls.add(() -> {
                    try {
                        service.advance(id, Optional.of(TicketStatus.NEW));
                        return "ok";
                    } catch (ResponseStatusException e) {
                        return "conflict";
                    }
                });
            }
            List<String> outcomes = new ArrayList<>();
            for (var f : pool.invokeAll(calls)) {
                outcomes.add(f.get());
            }
            assertThat(outcomes.stream().filter("ok"::equals).count()).isEqualTo(1);
        } finally {
            pool.shutdownNow();
        }
        RunView view = service.view(id);
        assertThat(view.run().status()).isEqualTo(TicketStatus.TRIAGED);
        assertThat(view.events()).hasSize(1);
    }

    @Test
    void humanDecisionIsOnlyAllowedOnDraftAndApprovalIsTerminal() {
        UUID id = service.create(cupos("syn-decision-1")).view().run().id();

        assertThatThrownBy(() -> service.decide(id, Decision.APPROVE, "mantenedor", null))
                .isInstanceOf(ResponseStatusException.class);

        RunView draft = runAll(id);
        assertThat(draft.run().status()).isEqualTo(TicketStatus.PR_DRAFTED);
        assertThat(draft.run().severity()).isEqualTo("HIGH");

        RunView approved = service.decide(id, Decision.APPROVE, "mantenedor-demo", "revisado");
        assertThat(approved.run().status()).isEqualTo(TicketStatus.APPROVED);
        assertThat(approved.approval().decidedBy()).isEqualTo("mantenedor-demo");
        assertThat(approved.approval().decision()).isEqualTo(Decision.APPROVE);

        assertThatThrownBy(() -> service.advance(id, Optional.empty())).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.decide(id, Decision.REJECT, "otro", null))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void publicTicketIsTriagedWithoutExternalActionsAndCanBeRejected() {
        TicketRequest publicTicket = new TicketRequest("pub-ticket-7", TicketSource.PUBLIC, "tickets",
                "Reporte publico de cupos", CUPOS, "1;3", "1");
        UUID id = service.create(publicTicket).view().run().id();

        RunView draft = runAll(id);
        assertThat(draft.events().get(0).evidence()).contains("external_actions=none");
        assertThat(draft.run().source()).isEqualTo(TicketSource.PUBLIC);

        RunView rejected = service.decide(id, Decision.REJECT, "mantenedor-demo", "fuera de alcance");
        assertThat(rejected.run().status()).isEqualTo(TicketStatus.REJECTED);
    }
}
