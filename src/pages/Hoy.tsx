import { useState } from 'react';
import { IconoAnterior, IconoSiguiente } from '../components/Iconos';
import { fechaLarga, hoyISO, sumarDias } from '../lib/fechas';

export default function Hoy() {
  const [fecha, setFecha] = useState(hoyISO);
  const esHoy = fecha === hoyISO();

  return (
    <div className="vista">
      <div className="datenav">
        <button className="iconbtn" onClick={() => setFecha(f => sumarDias(f, -1))} aria-label="Día anterior"><IconoAnterior /></button>
        <div className="d">
          <b>{fechaLarga(fecha)}</b>
          {esHoy ? (
            <span>Hoy</span>
          ) : (
            <button className="chip" style={{ padding: '2px 10px', fontSize: 12 }} onClick={() => setFecha(hoyISO())}>Volver a hoy</button>
          )}
        </div>
        <button className="iconbtn" onClick={() => setFecha(f => sumarDias(f, 1))} aria-label="Día siguiente"><IconoSiguiente /></button>
      </div>

      <div className="kpis">
        <div className="kpi"><b>—</b><span>alumnos activos</span></div>
        <div className="kpi"><b>—</b><span>ocupación de grupos</span></div>
        <div className="kpi"><b>—</b><span>asistencia últimos 30 días</span></div>
        <div className="kpi"><b>—</b><span>en lista de espera</span></div>
      </div>

      <section className="vista-cab">
        <div className="sec-t"><h2>Grupos del día</h2><span>0 grupos</span></div>
        <div className="empty">
          <b>Todavía no hay grupos creados</b>
          Aquí aparecerán los grupos de cada día con su pase de lista.
        </div>
      </section>
    </div>
  );
}
