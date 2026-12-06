import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { usePerfil } from '../lib/sesion';
import {
  etiquetaCorta, gruposDe, iniciales, nombreAlumno, ordenAlumnos, useDatosGrupos, type AlumnoBreve
} from '../lib/grupos';

const ESTADOS = [['activo', 'Activos'], ['espera', 'Lista de espera'], ['baja', 'Bajas'], ['todos', 'Todos']] as const;
type FiltroEstado = typeof ESTADOS[number][0];

/** Sin tildes ni mayúsculas, para buscar «lucia» y encontrar «Lucía». */
const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function Alumnos() {
  const perfil = usePerfil();
  const { datos, error, recargar } = useDatosGrupos();
  const [estado, setEstado] = useState<FiltroEstado>('activo');
  const [nivel, setNivel] = useState('');
  const [texto, setTexto] = useState('');

  if (error) return (
    <div className="vista">
      <p className="error" role="alert">{error}</p>
      <button className="btn sm ghost" onClick={recargar}>Reintentar</button>
    </div>
  );
  if (!datos) return <div className="vista"><p className="muted">Cargando alumnos…</p></div>;

  const busca = normal(texto.trim());
  const coincide = (a: AlumnoBreve) => !busca || normal(`${a.nombre} ${a.apellidos} ${a.tutor}`).includes(busca);
  const base = datos.alumnos.filter(a => coincide(a) && (!nivel || a.nivel_id === nivel));
  const cuenta = (e: FiltroEstado) => base.filter(a => e === 'todos' || a.estado === e).length;
  const lista = base.filter(a => estado === 'todos' || a.estado === estado).sort(ordenAlumnos);
  const nombreNivel = (id: string | null) => datos.niveles.find(n => n.id === id);

  return (
    <div className="vista">
      <div className="vista-cab">
        <div className="search">
          <input className="inp" type="search" placeholder="Buscar alumno o familia" aria-label="Buscar alumno o familia"
            value={texto} onChange={e => setTexto(e.target.value)} />
          {perfil.gestiona_alumnos && <Link className="btn" to="/alumnos/nuevo">+ Nuevo</Link>}
        </div>
        <div className="chips" role="group" aria-label="Estado">
          {ESTADOS.map(([v, l]) => (
            <button key={v} className="chip" aria-pressed={estado === v} onClick={() => setEstado(v)}>
              {l}<span className="tab-n">{cuenta(v)}</span>
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Nivel">
          <button className="chip" aria-pressed={!nivel} onClick={() => setNivel('')}>Todos los niveles</button>
          {datos.niveles.map(n => (
            <button key={n.id} className="chip" aria-pressed={nivel === n.id} onClick={() => setNivel(n.id)}>
              <span className="punto" style={{ background: n.color }} />{n.nombre}
            </button>
          ))}
        </div>
      </div>

      {!datos.alumnos.length ? (
        <div className="empty">
          <b>Todavía no hay alumnos</b>
          {perfil.gestiona_alumnos ? 'Pulsa «+ Nuevo» para dar de alta al primero. Más adelante se podrán importar desde Excel.'
            : 'Cuando se den de alta alumnos, aparecerán aquí.'}
        </div>
      ) : !lista.length ? (
        <div className="empty"><b>Ningún alumno coincide</b>Prueba con otro nombre o cambia los filtros.</div>
      ) : (
        <ul className="lista-fichas" aria-label="Alumnos">
          {lista.map(a => {
            const n = nombreNivel(a.nivel_id);
            const gs = gruposDe(datos, a.id);
            return (
              <li key={a.id}>
                <Link to={`/alumnos/${a.id}`} className="fila-alumno">
                  <span className="avatar" style={{ ['--lv' as string]: n?.color } as CSSProperties}>{iniciales(a)}</span>
                  <span className="info">
                    <b>{nombreAlumno(a)}{a.ejemplo && <span className="pill mute">Ejemplo</span>}</b>
                    <span>{n?.nombre ?? 'Sin nivel'} · {gs.length ? gs.map(etiquetaCorta).join(', ') : 'Sin grupo'}</span>
                  </span>
                  {a.estado !== 'activo' && estado === 'todos' && (
                    <span className="pill mute">{a.estado === 'espera' ? 'Espera' : 'Baja'}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
