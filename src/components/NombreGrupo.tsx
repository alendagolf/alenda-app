import type { CSSProperties } from 'react';
import { PUBLICOS, type DatosGrupos, type Grupo } from '../lib/grupos';

/** «● Iniciación · Niños»: el punto lleva el color del nivel y el público, su color (niños o adultos). */
export default function NombreGrupo({ d, g }: { d: Pick<DatosGrupos, 'niveles'>; g: Pick<Grupo, 'nivel_id' | 'publico'> }) {
  const n = d.niveles.find(x => x.id === g.nivel_id);
  return (
    <span className="nombre-grupo">
      <i className="nv-punto" style={{ ['--lv' as string]: n?.color ?? 'var(--muted)' } as CSSProperties} aria-hidden="true" />
      {n?.nombre ?? 'Sin nivel'}
      {g.publico && <> · <span className={`pb-txt ${g.publico}`}>{PUBLICOS[g.publico]}</span></>}
    </span>
  );
}

/** Leyenda de colores: franja principal = niños o adultos; punto = nivel. */
export function LeyendaPublico() {
  return (
    <p className="leyenda-publico" aria-label="Leyenda de colores">
      <span><i className="ninos" aria-hidden="true" />Niños</span>
      <span><i className="adultos" aria-hidden="true" />Adultos</span>
      <span><b className="nv-punto" style={{ ['--lv' as string]: 'var(--muted)' } as CSSProperties} aria-hidden="true" />Punto: color del nivel</span>
    </p>
  );
}
