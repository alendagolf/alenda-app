import { useState, type CSSProperties } from 'react';
import { usePerfil } from '../lib/sesion';
import { fechaCorta, hoyISO, lunesDe, sumarDias } from '../lib/fechas';
import { coloresGrupo, etiquetaCorta, nombreBloque, type DatosGrupos } from '../lib/grupos';
import {
  bloquesDe, claseSemana, claveBloque, useProgramacion, type Bloque, type Contenido, type DatosProgramacion
} from '../lib/programacion';
import HojaSemana, { textoSemana } from './HojaSemana';
import HojaFicha from './HojaFicha';
import { estiloContenido, paraQuien } from './FichaVista';
import { IconoAnterior, IconoSiguiente } from './Iconos';

const SEMANAS = 8;
const ABREVIATURA: Record<string, string> = { swing: 'Swing', corto: 'Corto', putt: 'Putt', campo: 'Campo' };
const abreviar = (c: Contenido) => ABREVIATURA[c.id] ?? c.nombre.split(' ')[0];

/** Vista «Programación» de Grupos: calendario por bloques y semanas, y biblioteca de fichas de sesión. */
export default function Programacion({ datos }: { datos: DatosGrupos }) {
  const perfil = usePerfil();
  const puede = perfil.coordina_programacion;
  const { programacion: prog, error, recargar } = useProgramacion();
  const [sub, setSub] = useState<'calendario' | 'fichas'>('calendario');
  const estaSemana = lunesDe(hoyISO());
  const [desde, setDesde] = useState(estaSemana);
  const [celda, setCelda] = useState<{ bloque: Bloque; semana: string } | null>(null);
  const [ficha, setFicha] = useState<{ id: string | null; contenido?: string } | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  if (error) return <>
    <p className="error" role="alert">{error}</p>
    <button className="btn sm ghost" onClick={recargar}>Reintentar</button>
  </>;
  if (!prog) return <p className="muted">Cargando programación…</p>;

  const guardado = async (texto: string) => { await recargar(); setCelda(null); setFicha(null); setMensaje(texto); };
  const bloques = bloquesDe(datos);
  const semanas = Array.from({ length: SEMANAS }, (_, i) => sumarDias(desde, i * 7));
  const fuera = datos.grupos.filter(g => !g.sigue_programacion);
  const sinPublico = datos.grupos.filter(g => !g.publico && g.sigue_programacion).length;

  return <>
    <div className="chips" role="group" aria-label="Qué ver de la programación">
      <button className="chip" aria-pressed={sub === 'calendario'} onClick={() => { setSub('calendario'); setMensaje(null); }}>Calendario</button>
      <button className="chip" aria-pressed={sub === 'fichas'} onClick={() => { setSub('fichas'); setMensaje(null); }}>Fichas de sesión <span className="tab-n">{prog.fichas.length}</span></button>
    </div>
    {mensaje && <p className="ok-msg" role="status">{mensaje}</p>}

    {sub === 'calendario' ? <>
      <div className="sec-t">
        <div><h2>Programación por semanas</h2>
          <span className="sm muted">Del {fechaCorta(desde)} al {fechaCorta(sumarDias(desde, SEMANAS * 7 - 1))}</span></div>
      </div>
      <div className="nav-semanas">
        <button className="iconbtn" onClick={() => setDesde(sumarDias(desde, -28))} aria-label="4 semanas antes"><IconoAnterior /></button>
        <button className="chip" onClick={() => setDesde(estaSemana)} disabled={desde === estaSemana}>Esta semana</button>
        <button className="iconbtn" onClick={() => setDesde(sumarDias(desde, 28))} aria-label="4 semanas después"><IconoSiguiente /></button>
      </div>

      {!bloques.length ? (
        <div className="empty"><b>Todavía no hay bloques</b>Los bloques salen de los grupos: indica en cada grupo si es de niños o de adultos.</div>
      ) : (
        <div className="prog-tabla" role="region" aria-label="Programación por bloques y semanas" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col" className="bloque">Bloque</th>
                {semanas.map(s => (
                  <th scope="col" key={s} className={s === estaSemana ? 'actual' : undefined} aria-label={textoSemana(s)}>
                    {fechaCorta(s).replace('.', '')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bloques.map(b => {
                const n = datos.niveles.find(x => x.id === b.nivel_id);
                return (
                  <tr key={claveBloque(b)}>
                    <th scope="row" className="bloque" style={coloresGrupo(datos, b) as CSSProperties}>
                      <span className="nv-linea"><i className="nv-punto" aria-hidden="true" />{n?.nombre ?? 'Sin nivel'}</span><span className={`pb-txt ${b.publico}`}>{b.publico === 'ninos' ? 'Niños' : 'Adultos'}</span>
                    </th>
                    {semanas.map(s => {
                      const c = claseSemana(prog, datos.niveles, b, s);
                      return (
                        <td key={s} className={s === estaSemana ? 'actual' : undefined}>
                          {c && <button className={`celda${c.fila ? ' manual' : ''}`} style={estiloContenido(c.contenido)}
                            aria-label={`${n?.nombre} ${b.publico === 'ninos' ? 'niños' : 'adultos'}, ${textoSemana(s).toLowerCase()}: ${c.contenido.nombre}${c.fila ? ' (cambiada a mano)' : ''}`}
                            onClick={() => { setMensaje(null); setCelda({ bloque: b, semana: s }); }}>
                            {abreviar(c.contenido)}
                          </button>}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <section className="card leyenda-prog" aria-label="Contenidos y zonas">
        <ul>
          {prog.contenidos.map(c => (
            <li key={c.id} style={estiloContenido(c)}><span className="ct-punto" aria-hidden="true" /><span><b>{c.nombre}</b> · {c.zona}</span></li>
          ))}
        </ul>
        <p className="sm">Cada semana, todos los grupos de un bloque (nivel y público) trabajan el mismo contenido. Por defecto se sigue un ciclo de {prog.contenidos.length} semanas, escalonado entre bloques; las casillas con borde están cambiadas a mano.
          {' '}{puede ? 'Toca una casilla para ver la ficha o cambiar esa semana.' : 'Toca una casilla para ver la ficha de esa semana.'}</p>
        {sinPublico > 0 && <p className="sm aviso-txt">{sinPublico === 1 ? 'Hay 1 grupo' : `Hay ${sinPublico} grupos`} sin indicar niños o adultos: no aparecen en la programación.</p>}
      </section>

      {fuera.length > 0 && (
        <section className="card" aria-label="Grupos fuera de la programación">
          <h3>Grupos fuera de la programación</h3>
          <ul className="lista-simple">
            {fuera.map(g => <li key={g.id}><b>{etiquetaCorta(g)}</b> · {nombreBloque(datos, g)}</li>)}
          </ul>
          <p className="sm">{puede ? 'Para volver a incluir un grupo, ábrelo en «Por día» y activa «Sigue la programación».' : 'Juan Pedro y Castro deciden qué grupos siguen la programación.'}</p>
        </section>
      )}
    </> : (
      <ListaFichas datos={datos} prog={prog} puede={puede} onAbrir={(id, contenido) => { setMensaje(null); setFicha({ id, contenido }); }} />
    )}

    {celda && <HojaSemana datos={datos} prog={prog} bloque={celda.bloque} semana={celda.semana} puedeEditar={puede}
      onCerrar={() => setCelda(null)} onGuardado={guardado} />}
    {ficha && <HojaFicha prog={prog} niveles={datos.niveles} fichaId={ficha.id} contenidoInicial={ficha.contenido} puedeEditar={puede}
      onCerrar={() => setFicha(null)} onCambiado={guardado} />}
  </>;
}

function ListaFichas({ datos, prog, puede, onAbrir }: {
  datos: DatosGrupos; prog: DatosProgramacion; puede: boolean;
  onAbrir: (id: string | null, contenido?: string) => void;
}) {
  return <>
    <div className="sec-t">
      <div><h2>Fichas de sesión</h2><span className="sm muted">Qué y cómo se trabaja cada contenido en cada nivel</span></div>
      {puede && <button className="btn sm" onClick={() => onAbrir(null)}>+ Nueva ficha</button>}
    </div>
    {!prog.fichas.length && (
      <div className="empty"><b>Todavía no hay fichas de sesión</b>
        {puede ? 'Pulsa «+ Nueva ficha» para crear la primera. Cada semana de la programación usará la ficha de su contenido y su nivel.' : 'Las preparan Juan Pedro y Castro.'}</div>
    )}
    {prog.contenidos.map(c => {
      const lista = prog.fichas.filter(f => f.contenido_id === c.id);
      if (!lista.length) return null;
      return (
        <section key={c.id} className="card fichas-contenido" style={estiloContenido(c)} aria-label={`Fichas de ${c.nombre}`}>
          <h3><span className="ct-punto" aria-hidden="true" />{c.nombre} <span className="pill mute">{lista.length}</span></h3>
          <ul>
            {lista.map(f => (
              <li key={f.id}><button className="ficha-item" onClick={() => onAbrir(f.id)}>
                <b>{f.titulo}</b><span>{paraQuien(f, datos.niveles)}{f.enlace ? ' · con documento' : ''}</span>
              </button></li>
            ))}
          </ul>
        </section>
      );
    })}
  </>;
}
