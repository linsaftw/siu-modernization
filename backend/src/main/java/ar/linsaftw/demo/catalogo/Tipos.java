package ar.linsaftw.demo.catalogo;

/** Enumeraciones del catalogo G07. Los nombres coinciden con los CHECK de las migraciones V200-V203. */
public final class Tipos {

	private Tipos() {
	}

	public enum EstadoCarrera { ACTIVA, INACTIVA }

	public enum EstadoPlan { BORRADOR, VIGENTE, HISTORICO }

	public enum Cuatrimestre {
		C1, C2, ANUAL;

		/** Una materia anual se dicta en el primer cuatrimestre; C1/C2 solo en su periodo. */
		public boolean admiteEn(Cuatrimestre periodo) {
			return this == ANUAL ? periodo == C1 : this == periodo;
		}
	}

	public enum TipoMateria { OBLIGATORIA, OPTATIVA }

	/** REGULAR: para cursar se exige regularidad o aprobacion. APROBADA: para cursar se exige aprobacion. */
	public enum TipoCorrelatividad { REGULAR, APROBADA }

	public enum Turno { MANANA, TARDE, NOCHE }

	public enum EstadoComision { ABIERTA, CERRADA }

	public enum TipoCertificado { PLAN_DE_ESTUDIOS }
}
