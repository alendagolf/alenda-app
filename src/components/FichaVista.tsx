import type { CSSProperties } from 'react';
import { PUBLICOS, type Nivel } from '../lib/grupos';
import type { ClaseSemana, Contenido, Ficha } from '../lib/programacion';

/** Color del contenido para pastillas y casillas. */
export const estiloContenido = (c?: Contenido | null) => ({ ['--ct' as string]: c?.color ?? 'var(--accent)' }) as CSSProperties;

/** «Putt · Zona de putt (putting green grande)» con su color. */
export function ContenidoZona({ clase, corto = false }: { clase: ClaseSemana; corto?: boolean }) {
  return (
    <span className="clase-semana" style={estiloContenido(clase.contenido)}>
      <span className="ct-punto" aria-hidden="true" />
      <b>{clase.contenido.nombre}</b>{!corto && clase.contenido.zona && <span> · {clase.contenido.zona}</span>}
    </span>
  );
}

/** A quién va dirigida una ficha: «Iniciación · Niños», «Todos los niveles · Adultos»… */
export function paraQuien(f: Pick<Ficha, 'nivel_id' | 'publico'>, niveles: Nivel[]) {
  const n = f.nivel_id ? niveles.find(x => x.id === f.nivel_id)?.nombre ?? 'Nivel borrado' : 'Todos los niveles';
  return f.publico ? `${n} · ${PUBLICOS[f.publico]}` : `${n} · Niños y adultos`;
}

const CAMPOS: { k: 'objetivo' | 'metodologia' | 'ejercicios' | 'material'; t: string }[] = [
  { k: 'objetivo', t: 'Objetivo' },
  { k: 'metodologia', t: 'Metodología y sistema' },
  { k: 'ejercicios', t: 'Ejercicios y juegos' },
  { k: 'material', t: 'Material' }
];

/** Contenido de una ficha de sesión, para leer antes o durante la clase. */
export function VerFicha({ ficha }: { ficha: Ficha }) {
  const vacia = CAMPOS.every(c => !ficha[c.k].trim()) && !ficha.enlace;
  return (
    <div className="ver-ficha">
      {CAMPOS.filter(c => ficha[c.k].trim()).map(c => (
        <div key={c.k}><h4>{c.t}</h4><p>{ficha[c.k]}</p></div>
      ))}
      {ficha.enlace && <a className="btn sm ghost" href={ficha.enlace} target="_blank" rel="noopener noreferrer">Abrir documento</a>}
      {vacia && <p className="sm muted">Esta ficha todavía no tiene contenido.</p>}
    </div>
  );
}

/** Clase de la semana dentro del pase de lista o de la hoja de un grupo: contenido, zona, indicaciones y ficha plegable. */
export function ClaseDeLaSemana({ clase, titulo = 'Clase de esta semana' }: { clase: ClaseSemana; titulo?: string }) {
  return (
    <section className="clase-caja" aria-label={titulo}>
      <div className="antetitulo">{titulo}</div>
      <ContenidoZona clase={clase} />
      {clase.nota && <p className="sm clase-nota">{clase.nota}</p>}
      {clase.ficha ? (
        <details className="ficha-plegable">
          <summary>Ver ficha: {clase.ficha.titulo}</summary>
          <VerFicha ficha={clase.ficha} />
        </details>
      ) : <p className="sm muted">Sin ficha de sesión para este contenido todavía.</p>}
    </section>
  );
}
