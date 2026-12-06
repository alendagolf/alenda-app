import { useState } from 'react';

const ESTADOS = [['activo', 'Activos'], ['espera', 'Lista de espera'], ['baja', 'Bajas'], ['todos', 'Todos']] as const;

export default function Alumnos() {
  const [estado, setEstado] = useState<string>('activo');

  return (
    <div className="vista">
      <div className="vista-cab">
        <div className="search">
          <input className="inp" type="search" placeholder="Buscar alumno o familia" aria-label="Buscar alumno" disabled />
          <button className="btn" disabled>+ Nuevo</button>
        </div>
        <div className="chips" role="group" aria-label="Estado">
          {ESTADOS.map(([v, l]) => (
            <button key={v} className="chip" aria-pressed={estado === v} onClick={() => setEstado(v)}>
              {l}<span className="tab-n">0</span>
            </button>
          ))}
        </div>
      </div>
      <div className="empty">
        <b>Todavía no hay alumnos</b>
        Se podrán añadir uno a uno o importar desde Excel, con su grupo asignado.
      </div>
    </div>
  );
}
