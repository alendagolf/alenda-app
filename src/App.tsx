import { Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { IconoAjustes, IconoAlumnos, IconoCalendario, IconoGrupos, IconoHoy } from './components/Iconos';
import { fechaCorta, hoyISO } from './lib/fechas';
import Hoy from './pages/Hoy';
import Alumnos from './pages/Alumnos';
import FichaAlumno from './pages/FichaAlumno';
import Grupos from './pages/Grupos';
import Evaluar from './pages/Evaluar';
import Calendario from './pages/Calendario';
import Ajustes from './pages/Ajustes';
import Entrar from './pages/Entrar';
import SinAcceso from './pages/SinAcceso';
import { useSesion } from './lib/sesion';
import { EscuelaProvider, useEscuela } from './lib/escuela';
import { confirmarSalida } from './lib/cambiosPendientes';

const PESTANAS = [
  { ruta: '/hoy', nombre: 'Hoy', Icono: IconoHoy },
  { ruta: '/calendario', nombre: 'Calendario', Icono: IconoCalendario },
  { ruta: '/alumnos', nombre: 'Alumnos', Icono: IconoAlumnos },
  { ruta: '/grupos', nombre: 'Grupos', Icono: IconoGrupos },
  // «Evaluar» vuelve a las pestañas en la Fase 2 (evaluación e informes)
  { ruta: '/ajustes', nombre: 'Ajustes', Icono: IconoAjustes }
];

export default function App() {
  const sesion = useSesion();
  if (sesion.fase === 'cargando') return <div className="cargando">Cargando…</div>;
  if (sesion.fase === 'sin-sesion') return <Entrar />;
  if (sesion.fase !== 'dentro') return <SinAcceso />;
  return <EscuelaProvider><Dentro /></EscuelaProvider>;
}

function Dentro() {
  const sesion = useSesion();
  const { escuela } = useEscuela();
  if (sesion.fase !== 'dentro') return null;
  const { perfil } = sesion;

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <img src="/logo-alenda.png" alt={`Logo de ${escuela.nombre}`} width={110} height={40} />
          <div>
            <h1>{escuela.nombre}</h1>
            <div className="sub">{perfil.nombre} · {fechaCorta(hoyISO())}</div>
          </div>
        </div>
        <span className="pill warn" title="Versión de prueba: todavía no guarda datos">Prueba</span>
      </header>

      <main>
        <Routes>
          <Route path="/" element={<Navigate to="/hoy" replace />} />
          <Route path="/hoy" element={<Hoy />} />
          <Route path="/alumnos" element={<Alumnos />} />
          <Route path="/alumnos/:id" element={<FichaAlumno />} />
          <Route path="/grupos" element={<Grupos />} />
          <Route path="/calendario" element={<Calendario />} />
          <Route path="/evaluar" element={<Evaluar />} />
          <Route path="/ajustes" element={<Ajustes />} />
          <Route path="*" element={<Navigate to="/hoy" replace />} />
        </Routes>
      </main>

      <nav className="tabs" aria-label="Secciones">
        {PESTANAS.map(({ ruta, nombre, Icono }) => (
          <NavLink key={ruta} to={ruta} className="tab" onClick={e => { if (!confirmarSalida()) e.preventDefault(); }}>
            <Icono />
            {nombre}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
