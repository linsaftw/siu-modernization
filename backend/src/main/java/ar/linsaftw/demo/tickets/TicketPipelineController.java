package ar.linsaftw.demo.tickets;

import ar.linsaftw.demo.tickets.TicketPipelineService.CreateResult;
import ar.linsaftw.demo.tickets.TicketPipelineService.RunView;
import jakarta.validation.Valid;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/demo/v1/tickets/runs")
public class TicketPipelineController {

    static final String MAINTAINER_ROLE = "ROLE_MAINTAINER";

    private final TicketPipelineService service;

    public TicketPipelineController(TicketPipelineService service) {
        this.service = service;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<RunView> create(@Valid @RequestBody TicketRequest request) {
        CreateResult result = service.create(request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.view());
    }

    @GetMapping("/{id}")
    public RunView get(@PathVariable UUID id) {
        return service.view(id);
    }

    @PostMapping("/{id}/stages/next")
    public RunView nextStage(@PathVariable UUID id,
                             @RequestParam(name = "expectedStatus", required = false) TicketStatus expectedStatus) {
        return service.advance(id, Optional.ofNullable(expectedStatus));
    }

    /** Ejecuta etapas hasta dejar el borrador listo para revision (PR_DRAFTED) o hasta estado terminal. */
    @PostMapping("/{id}/stages/run")
    public RunView runToReview(@PathVariable UUID id) {
        RunView view = service.view(id);
        while (!view.run().status().terminal() && view.run().status() != TicketStatus.PR_DRAFTED) {
            view = service.advance(id, Optional.empty());
        }
        return view;
    }

    @PostMapping(value = "/{id}/decision", consumes = MediaType.APPLICATION_JSON_VALUE)
    public RunView decide(@PathVariable UUID id, @Valid @RequestBody DecisionRequest body, Authentication auth) {
        boolean maintainer = auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> MAINTAINER_ROLE.equals(a.getAuthority()));
        if (!maintainer) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "requiere rol de mantenedor");
        }
        return service.decide(id, body.decision(), auth.getName(), body.note());
    }
}
