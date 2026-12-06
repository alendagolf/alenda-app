import { useState } from 'react';
import { DIAS, DIAS_C, diaSemana, hoyISO } from '../lib/fechas';

export default function Grupos() {
  const [vista, setVista] = useState<'dia' | 'semana'>('dia');
  const [dia, setDia] = useState(() => diaSemana(hoyISO()));

  return (
    <div className="vista">
      <div className="vista-cab">
        <div className="tabs2" role="group" aria-label="Vista de grupos">
          <button aria-pressed={vista === 'dia'} onClick={() => setVista('dia')}>Por día</button>
          <button aria-pressed={vista === 'semana'} onClick={() => setVista('semana')}>Horario semanal</button>
        </div>
        {vista === 'dia' && (
          <div className="days" role="group" aria-label="Día de la semana">
            {[1, 2, 3, 4, 5, 6, 7].map(d => (
              <button key={d} className="chip" aria-pressed={dia === d} onClick={() => setDia(d)}>
                {DIAS_C[d]}<span className="tab-n">0</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="sec-t">
        <div>
          <h2>{vista === 'dia' ? DIAS[dia] : 'Toda la escuela'}</h2>
          <span className="sm muted">0 grupos</span>
        </div>
        <button className="btn sm" disabled>+ Nuevo grupo</button>
      </div>
      <div className="empty">
        <b>Todavía no hay grupos creados</b>
        {vista === 'dia' ? 'Aquí verás los grupos de cada día, con su ocupación y sus alumnos.' : 'Aquí verás el horario de toda la semana y las horas de cada profesor.'}
      </div>
    </div>
  );
}
