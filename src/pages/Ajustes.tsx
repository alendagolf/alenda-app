import { useEffect, useState, type FormEvent } from 'react';
import { usePerfil, useSesion } from '../lib/sesion';
import { aplicarTema, leerTema, type Tema } from '../lib/tema';
import { comprobarConexion, type EstadoConexion } from '../lib/supabase';
import SeccionEscuela from './ajustes/SeccionEscuela';
import SeccionNiveles from './ajustes/SeccionNiveles';
import SeccionProfesores from './ajustes/SeccionProfesores';
import SeccionPeriodos from './ajustes/SeccionPeriodos';
import SeccionAreas from './ajustes/SeccionAreas';
import SeccionAlumnosExcel from './ajustes/SeccionAlumnosExcel';
import SeccionRegistro from './ajustes/SeccionRegistro';

const CONEXION: Record<EstadoConexion, [string, string]> = {
  'sin-configurar': ['mute', 'Pendiente de conectar'],
  comprobando: ['mute', 'Comprobando…'],
  conectada: ['ok', 'Conectada (UE)'],
  'clave-no-valida': ['warn', 'Clave no válida'],
  'sin-respuesta': ['warn', 'Sin respuesta']
};

const TEMAS: [Tema, string][] = [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']];

function CambiarPassword() {
  const { cambiarPassword } = useSesion();
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (nueva.length < 8) { setMsg({ ok: false, texto: 'La contraseña debe tener al menos 8 caracteres.' }); return; }
    if (nueva !== repetida) { setMsg({ ok: false, texto: 'Las dos contraseñas no coinciden.' }); return; }
    setEnviando(true); setMsg(null);
    const err = await cambiarPassword(nueva);
    setEnviando(false);
    if (err) setMsg({ ok: false, texto: err });
    else { setMsg({ ok: true, texto: 'Contraseña cambiada.' }); setNueva(''); setRepetida(''); }
  };

  return (
    <form className="acceso-form" onSubmit={enviar} noValidate>
      <label className="fld"><span>Nueva contraseña (mínimo 8 caracteres)</span>
        <input className="inp" type="password" autoComplete="new-password" value={nueva} onChange={e => setNueva(e.target.value)} /></label>
      <label className="fld"><span>Repite la nueva contraseña</span>
        <input className="inp" type="password" autoComplete="new-password" value={repetida} onChange={e => setRepetida(e.target.value)} /></label>
      {msg && <p className={msg.ok ? 'ok-msg' : 'error'} role="status">{msg.texto}</p>}
      <button className="btn sm" type="submit" disabled={enviando || !nueva}>{enviando ? 'Guardando…' : 'Cambiar contraseña'}</button>
    </form>
  );
}

export default function Ajustes() {
  const perfil = usePerfil();
  const { salir } = useSesion();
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
        <h3>Mi perfil</h3>
        <dl className="datos">
          <dt>Nombre</dt><dd>{perfil.nombre}</dd>
          <dt>Email</dt><dd>{perfil.email}</dd>
          <dt>Rol</dt><dd>{perfil.rol === 'admin' ? 'Administrador' : 'Profesor'}</dd>
          <dt>Alumnos</dt>
          <dd>{perfil.rol === 'admin' ? 'Gestión completa'
            : perfil.gestiona_alumnos ? 'Consulta, alta y edición de fichas' : 'Consulta de fichas'}</dd>
        </dl>
        <CambiarPassword />
        <button className="btn sm ghost" onClick={salir}>Cerrar sesión</button>
      </section>

      <section className="card">
        <h3>Apariencia</h3>
        <p>Automático sigue el modo claro u oscuro del móvil. Se guarda solo en este dispositivo.</p>
        <div className="seg" role="group" aria-label="Tema de color">
          {TEMAS.map(([v, l]) => (
            <button key={v} className="segbtn" aria-pressed={tema === v} onClick={() => cambiar(v)}>{l}</button>
          ))}
        </div>
      </section>

      {perfil.rol === 'admin' && <>
        <div className="separador">
          <h2>Configuración de la escuela</h2>
          <span>Solo la ves y la cambias tú, como administrador. Cada apartado se guarda por separado.</span>
        </div>
        <SeccionEscuela />
        <SeccionNiveles />
        <SeccionProfesores />
        <SeccionPeriodos />
        <SeccionAreas />
        <SeccionAlumnosExcel />
        <SeccionRegistro />
      </>}

      <section className="card">
        <h3>Acerca de la app</h3>
        <dl className="datos">
          <dt>Versión</dt><dd>0.13 · ausencias del equipo</dd>
          <dt>Base de datos</dt>
          <dd><span className={`pill ${claseCx}`}>{textoCx}</span></dd>
        </dl>
      </section>
    </div>
  );
}
