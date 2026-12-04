package ar.linsaftw.demo.pagos.dominio;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

class FirmaWebhookSandboxTest {

	private static final String SECRETO = "secreto-sintetico-unit-2027";
	private static final long AHORA = 1_800_000_000L;
	private static final byte[] CUERPO = "{\"eventId\":\"evt-1\"}".getBytes(StandardCharsets.UTF_8);

	@Test
	void firmaValidaDentroDeVentanaSeAcepta() {
		String firma = FirmaWebhookSandbox.firmar(SECRETO, AHORA, CUERPO);
		assertThat(FirmaWebhookSandbox.verificar(SECRETO, AHORA, CUERPO, firma, AHORA, 300)).isTrue();
		assertThat(FirmaWebhookSandbox.verificar(SECRETO, AHORA, CUERPO, firma, AHORA + 300, 300)).isTrue();
	}

	@Test
	void cuerpoAlteradoOSecretoDistintoSeRechazan() {
		String firma = FirmaWebhookSandbox.firmar(SECRETO, AHORA, CUERPO);
		byte[] alterado = "{\"eventId\":\"evt-2\"}".getBytes(StandardCharsets.UTF_8);
		assertThat(FirmaWebhookSandbox.verificar(SECRETO, AHORA, alterado, firma, AHORA, 300)).isFalse();
		assertThat(FirmaWebhookSandbox.verificar("otro-secreto", AHORA, CUERPO, firma, AHORA, 300)).isFalse();
	}

	@Test
	void timestampFueraDeVentanaOSinPrefijoSeRechazan() {
		String firma = FirmaWebhookSandbox.firmar(SECRETO, AHORA, CUERPO);
		assertThat(FirmaWebhookSandbox.verificar(SECRETO, AHORA, CUERPO, firma, AHORA + 301, 300)).isFalse();
		assertThat(FirmaWebhookSandbox.verificar(SECRETO, AHORA, CUERPO, null, AHORA, 300)).isFalse();
		assertThat(FirmaWebhookSandbox.verificar(SECRETO, AHORA, CUERPO, firma.substring(3), AHORA, 300)).isFalse();
		assertThat(FirmaWebhookSandbox.verificar("", AHORA, CUERPO, firma, AHORA, 300)).isFalse();
	}

	@Test
	void validacionDelEventoRechazaCamposFueraDeFormato() {
		EventoWebhook ok = new EventoWebhook("evt-unit-00001", EventoWebhook.PAGO_EXITOSO, "PAG-ABCDEF0123456789",
				new BigDecimal("12.50"), "USD");
		assertThat(ok.errorDeValidacion()).isNull();

		EventoWebhook tipo = new EventoWebhook("evt-unit-00001", "refund.created", "PAG-ABCDEF0123456789",
				new BigDecimal("12.50"), "USD");
		assertThat(tipo.errorDeValidacion()).isNotNull();

		EventoWebhook monto = new EventoWebhook("evt-unit-00001", EventoWebhook.PAGO_EXITOSO, "PAG-ABCDEF0123456789",
				new BigDecimal("12.501"), "USD");
		assertThat(monto.errorDeValidacion()).isNotNull();
	}
}
