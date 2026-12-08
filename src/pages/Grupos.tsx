import { useState, type CSSProperties } from 'react';
import { DIAS, DIAS_C, diaSemana, hoyISO } from '../lib/fechas';
import { usePerfil } from '../lib/sesion';
import {
  alumnosDe, duracionMin, formatoHoras, hora, nombreBloque, profesorDe, useDatosGrupos, type DatosGrupos, type Grupo
} from '../lib/grupos';
import HojaGrupo from '../components/HojaGrupo';
import Parejas from '../components/Parejas';
import Programacion from '../components/Programacion';

const estiloNivel = (color?: string) => ({ ['--lv' as string]: color ?? 'var(--accent)' }) as CSSProperties;
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Profesor de esta semana (en las parejas de rotación, el que le toca esta semana). */
function nombreProfesor(d: DatosGrupos, g: Grupo) {
  const p = d.profesores.find(x => x.id === profesorDe(d, g, hoyISO()));
  if (g.pareja_id) return { texto: `${p?.nombre ?? '—'} esta semana`, deBaja: !!p && !p.activo, pareja: true };
  return { texto: p ? p.nombre : 'Sin profesor fijo (rotación)', deBaja: !!p && !p.activo, pareja: false };
}

/** Tarjeta de un grupo en la vista «Por día». */
function TarjetaGrupo({ d, g, onAbrir, esAdmin }: { d: DatosGrupos; g: Grupo; onAbrir: () => void; esAdmin: boolean }) {
  const n = d.niveles.find(x => x.id === g.nivel_id);
  const { activos } = alumnosDe(d, g.id);
  const prof = nombreProfesor(d, g);
  const completo = activos.length >= g.aforo;
  const nombres = activos.slice(0, 4).map(a => a.nombre).join(', ') + (activos.length > 4 ? ` y ${activos.length - 4} más` : '');
  return (
    <button className="gcard" style={estiloNivel(n?.color)} onClick={onAbrir}>
      <div className="t"><b>{hora(g.hora_inicio)}</b><span>{hora(g.hora_fin)}</span></div>
      <div className="m">
        <b>{nombreBloque(d, g)}</b>
        <span>{prof.texto}{prof.pareja && <span className="pill mute">Rotación semanal</span>}{prof.deBaja && <span className="pill warn">Profesor de baja</span>}
          {esAdmin && !g.publico && <span className="pill warn">Indica niños o adultos</span>}
          {!g.sigue_programacion && <span className="pill mute">Fuera de la programación</span>}</span>
        <div className="bar"><i style={{ width: `${Math.min(100, Math.round((activos.length / g.aforo) * 100))}%` }} /></div>
        <div className="names">{activos.length ? nombres : 'Sin alumnos apuntados'}</div>
      </div>
      <div className="r">
        <span className={`occ num${completo ? ' full' : ''}`}>{activos.length}/{g.aforo}</span>
        <span className="sm muted">{completo ? 'Completo' : `${g.aforo - activos.length} libres`}</span>
      </div>
    </button>
  );
}

export default function Grupos() {
  const perfil = usePerfil();
  const esAdmin = perfil.rol === 'admin';
  const { datos, error, recargar } = useDatosGrupos();
  const [vista, setVista] = useState<'dia' | 'semana' | 'prog'>('dia');
  const [dia, setDia] = useState(() => diaSemana(hoyISO()));
  const [filtro, setFiltro] = useState<string | null>(null);   // null = aún sin elegir
  const [hoja, setHoja] = useState<{ id: string | null } | null>(null);

  if (error) return (
    <div className="vista">
      <p className="error" role="alert">{error}</p>
      <button className="btn sm ghost" onClick={recargar}>Reintentar</button>
    </div>
  );
  if (!datos) return <div className="vista"><p className="muted">Cargando grupos…</p></div>;

  // Cada profesor ve primero sus grupos en el horario; el administrador, toda la escuela
  // Las parejas de rotación cuentan con el profesor que les toca esta semana
  const hoy = hoyISO();
  const de = (g: Grupo) => profesorDe(datos, g, hoy);
  const tieneGrupos = datos.grupos.some(g => de(g) === perfil.id);
  const prof = filtro ?? (!esAdmin && tieneGrupos ? perfil.id : '');
  const profesoresFiltro = datos.profesores.filter(p => p.activo || datos.grupos.some(g => de(g) === p.id));

  const botonNuevo = esAdmin && <button className="btn sm" onClick={() => setHoja({ id: null })}>+ Nuevo grupo</button>;
  const abrir = (g: Grupo) => setHoja({ id: g.id });

  let contenido;
  if (vista === 'prog') {
    contenido = <Programacion datos={datos} />;
  } else if (vista === 'dia') {
    const gs = datos.grupos.filter(g => g.dia_semana === dia);
    const alumnos = gs.reduce((t, g) => t + alumnosDe(datos, g.id).activos.length, 0);
    contenido = <>
      <div className="sec-t">
        <div><h2>{DIAS[dia]}</h2><span className="sm muted">{plural(gs.length, 'grupo', 'grupos')} · {plural(alumnos, 'alumno', 'alumnos')}</span></div>
        {botonNuevo}
      </div>
      {gs.length
        ? <div className="lista-grupos">{gs.map(g => <TarjetaGrupo key={g.id} d={datos} g={g} esAdmin={esAdmin} onAbrir={() => abrir(g)} />)}</div>
        : <div className="empty"><b>No hay grupos el {DIAS[dia].toLowerCase()}</b>
            {esAdmin ? 'Pulsa «+ Nuevo grupo» para crear el primero.' : 'Cuando el administrador cree grupos para este día, aparecerán aquí.'}</div>}
    </>;
  } else {
    const gs = datos.grupos.filter(g => !prof || de(g) === prof);
    const minutos = gs.reduce((t, g) => t + duracionMin(g), 0);
    const dias = [1, 2, 3, 4, 5, 6, 7].filter(d => gs.some(g => g.dia_semana === d));
    const resumen = [...profesoresFiltro.map(p => ({ id: p.id, nombre: p.nombre, gs: datos.grupos.filter(g => de(g) === p.id) })),
      { id: 'rot', nombre: 'Sin profesor fijo (rotación)', gs: datos.grupos.filter(g => !de(g)) }].filter(r => r.gs.length);
    contenido = <>
      <div className="sec-t">
        <div>
          <h2>{prof ? datos.profesores.find(p => p.id === prof)?.nombre : 'Toda la escuela'}</h2>
          <span className="sm muted num">{plural(gs.length, 'grupo', 'grupos')} · {formatoHoras(minutos)} {datos.parejas.length ? 'esta semana' : 'a la semana'}</span>
        </div>
        {botonNuevo}
      </div>
      {!gs.length ? (
        <div className="empty">
          {prof ? <><b>Sin grupos asignados</b>Este profesor no tiene grupos con profesor fijo.</>
            : <><b>Todavía no hay grupos creados</b>{esAdmin ? 'Pulsa «+ Nuevo grupo» para crear el primero.' : 'Aquí verás el horario de toda la semana.'}</>}
        </div>
      ) : <>
        {!prof && resumen.length > 0 && (
          <section className="card resumen-horas" aria-label="Horas por profesor">
            <h3>Horas por profesor</h3>
            <dl className="datos">
              {resumen.map(r => <div key={r.id} className="contents">
                <dt>{r.nombre}</dt>
                <dd className="num">{plural(r.gs.length, 'grupo', 'grupos')} · {formatoHoras(r.gs.reduce((t, g) => t + duracionMin(g), 0))}</dd>
              </div>)}
            </dl>
          </section>
        )}
        <div className="horario">
          {dias.map(d => (
            <section className="hd" key={d} aria-label={DIAS[d]}>
              <h3>{DIAS[d]}</h3>
              {gs.filter(g => g.dia_semana === d).map(g => {
                const n = datos.niveles.find(x => x.id === g.nivel_id);
                const p = nombreProfesor(datos, g);
                return (
                  <button className="hb" key={g.id} style={estiloNivel(n?.color)} onClick={() => abrir(g)}>
                    <b className="num">{hora(g.hora_inicio)}–{hora(g.hora_fin)}</b>
                    <span className="lvn">{nombreBloque(datos, g)}</span>
                    <span>{p.deBaja ? `${p.texto} (de baja)` : p.texto} · {alumnosDe(datos, g.id).activos.length}/{g.aforo}</span>
                  </button>
                );
              })}
            </section>
          ))}
        </div>
      </>}
      <Parejas datos={datos} onCambiado={recargar} />
    </>;
  }

  return (
    <div className="vista">
      <div className="vista-cab">
        <div className="tabs2" role="group" aria-label="Vista de grupos">
          <button aria-pressed={vista === 'dia'} onClick={() => setVista('dia')}>Por día</button>
          <button aria-pressed={vista === 'semana'} onClick={() => setVista('semana')}>Horario semanal</button>
          <button aria-pressed={vista === 'prog'} onClick={() => setVista('prog')}>Programación</button>
        </div>
        {vista === 'prog' ? null : vista === 'dia' ? (
          <div className="days" role="group" aria-label="Día de la semana">
            {[1, 2, 3, 4, 5, 6, 7].map(d => (
              <button key={d} className="chip" aria-pressed={dia === d} onClick={() => setDia(d)} aria-label={DIAS[d]}>
                {DIAS_C[d]}<span className="tab-n">{datos.grupos.filter(g => g.dia_semana === d).length}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="chips" role="group" aria-label="Profesor">
            <button className="chip" aria-pressed={!prof} onClick={() => setFiltro('')}>Todos</button>
            {profesoresFiltro.map(p => (
              <button key={p.id} className="chip" aria-pressed={prof === p.id} onClick={() => setFiltro(p.id)}>
                {p.id === perfil.id ? 'Mis grupos' : p.nombre}
              </button>
            ))}
          </div>
        )}
      </div>

      {contenido}

      {hoja && (
        <HojaGrupo datos={datos} grupoId={hoja.id} diaInicial={dia}
          onCerrar={() => setHoja(null)} onCambiado={recargar} />
      )}
    </div>
  );
}
