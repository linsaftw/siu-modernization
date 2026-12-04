package ar.linsaftw.demo.interop.adaptadores;

import ar.linsaftw.demo.interop.dominio.FuenteOrigen;
import java.util.List;

/**
 * Puerto de lectura de una fuente institucional. La implementacion por defecto es sintetica.
 * Un conector real (Guarani, Araucano, Mapuche, Pilaga, Kolla) no se registra sin configuracion
 * explicita y aprobada; ver docs/swarm/interop-requests.md.
 */
public interface PuertoFuenteOrigen {

	FuenteOrigen fuente();

	List<RegistroOrigen> leer(ConsultaOrigen consulta);
}
