import { useState } from 'react';
import { aplicarTema, leerTema, type Tema } from '../lib/tema';
import { supabaseConfigurado } from '../lib/supabase';

const TEMAS: [Tema, string][] = [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']];

export default function Ajustes() {
  const [tema, setTema] = useState<Tema>(leerTema);
  const cambiar = (t: Tema) => { setTema(t); aplicarTema(t); };

  return (
    <div className="vista">
      <h2 style={{ fontSize: 20 }}>Ajustes</h2>

      <section className="card">
        <h3>Apariencia</h3>
        <p>Automático sigue el modo claro u oscuro del móvil. Se guarda solo en este dispositivo.</p>
        <div className="seg" role="group" aria-label="Tema de color">
          {TEMAS.map(([v, l]) => (
            <button key={v} className="segbtn" aria-pressed={tema === v} onClick={() => cambiar(v)}>{l}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h3>Escuela</h3>
        <p>Nombre, logo, niveles, profesores, periodos de evaluación e importación de alumnos estarán aquí.</p>
      </section>

      <section className="card">
        <h3>Acerca de la app</h3>
        <dl className="datos">
          <dt>Versión</dt><dd>0.1 · esqueleto</dd>
          <dt>Base de datos</dt>
          <dd>{supabaseConfigurado ? <span className="pill ok">Conectada (UE)</span> : <span className="pill mute">Pendiente de conectar</span>}</dd>
        </dl>
      </section>
    </div>
  );
}
