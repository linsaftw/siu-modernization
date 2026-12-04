package ar.linsaftw.demo.tickets;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

@Component
public class CheckCatalog {

    private final Map<String, SyntheticCheck> checks;

    public CheckCatalog() {
        List<SyntheticCheck> list = List.of(
                new SyntheticCheck(
                        "notas.redondeo.media-hacia-arriba",
                        "Redondeo de nota a una decimal, mitad hacia arriba (datos sinteticos)",
                        in -> new BigDecimal(in).setScale(1, RoundingMode.DOWN).toPlainString(),
                        in -> new BigDecimal(in).setScale(1, RoundingMode.HALF_UP).toPlainString()),
                new SyntheticCheck(
                        "cupos.ultimo-cupo",
                        "Admitidos para entrada 'cupos;solicitudes' sin sobreventa (datos sinteticos)",
                        in -> in.split(";")[1].trim(),
                        in -> {
                            String[] p = in.split(";");
                            return String.valueOf(Math.min(Integer.parseInt(p[0].trim()), Integer.parseInt(p[1].trim())));
                        }));
        this.checks = list.stream().collect(Collectors.toUnmodifiableMap(SyntheticCheck::id, Function.identity()));
    }

    public Optional<SyntheticCheck> find(String id) {
        return Optional.ofNullable(checks.get(id));
    }
}
