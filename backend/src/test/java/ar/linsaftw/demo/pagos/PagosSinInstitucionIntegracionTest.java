package ar.linsaftw.demo.pagos;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ar.linsaftw.demo.soporte.PostgresPrueba;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Sesion de rol administrativo SIN autoridad INSTITUCION_&lt;id&gt; (tenant ausente): 403, no 400.
 * Falta de permiso sobre el tenant, no error de payload.
 */
@SpringBootTest(properties = "demo.pagos.seed-enabled=false")
@AutoConfigureMockMvc
class PagosSinInstitucionIntegracionTest {

    private static final String OPERACIONES = "/api/demo/v1/pagos/sandbox/operaciones";
    private static final String ASIENTOS = "/api/demo/v1/pagos/sandbox/asientos";

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registro) {
        PostgresPrueba.registrar(registro);
    }

    @Autowired
    MockMvc mvc;

    @Test
    void adminSinTenantRecibeProhibidoEnOperaciones() throws Exception {
        mvc.perform(get(OPERACIONES).with(user("sin-tenant").authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("INSTITUCION_AUSENTE"));
    }

    @Test
    void analistaSinTenantRecibeProhibidoEnAsientos() throws Exception {
        mvc.perform(get(ASIENTOS).with(user("sin-tenant").authorities(new SimpleGrantedAuthority("ROLE_ANALISTA"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("INSTITUCION_AUSENTE"));
    }
}
