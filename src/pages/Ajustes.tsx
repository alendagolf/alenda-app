import { useEffect, useState } from 'react';
import { aplicarTema, leerTema, type Tema } from '../lib/tema';
import { comprobarConexion, type EstadoConexion } from '../lib/supabase';

const CONEXION: Record<EstadoConexion, [string, string]> = {
  'sin-configurar': ['mute', 'Pendiente de conectar'],
  comprobando: ['mute', 'Comprobando…'],
  conectada: ['ok', 'Conectada (UE)'],
  'clave-no-valida': ['warn', 'Clave no válida'],
  'sin-respuesta': ['warn', 'Sin respuesta']
};

const TEMAS: [Tema, string][] = [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']];

export default function Ajustes() {
  const [tema, setTema] = useState<Tema>(leerTema);
  const cambiar = (t: Tema) => { setTema(t); aplicarTema(t); };
  const [conexion, setConexion] = useState<EstadoConexion>('comprobando');
  useEffect(() => {
    let vivo = true;
    comprobarConexion().then(e => { if (vivo) setConexion(e); });
    return () => { vivo = false; };
  }, []);
  const [claseCx, textoCx] = CONEXION[conexion];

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
          <dt>Versión</dt><dd>0.2 · base de datos</dd>
          <dt>Base de datos</dt>
          <dd><span className={`pill ${claseCx}`}>{textoCx}</span></dd>
        </dl>
      </section>
    </div>
  );
}
