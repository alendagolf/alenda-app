import { useSesion } from '../lib/sesion';

/** Pantallas para una cuenta que no puede entrar a los datos de la escuela. */
export default function SinAcceso() {
  const s = useSesion();
  const email = 'session' in s ? s.session.user.email : '';
  const errorConexion = s.fase === 'error-perfil';
  return (
    <div className="acceso">
      <div className="acceso-caja">
        <img className="acceso-logo" src="/logo-alenda.png" alt="Alenda Golf" width={180} height={41} />
        {errorConexion ? (
          <>
            <h1>No se han podido cargar tus datos</h1>
            <p className="muted">Comprueba la conexión e inténtalo de nuevo.</p>
            <button className="btn block" onClick={s.reintentar}>Reintentar</button>
          </>
        ) : (
          <>
            <h1>Tu cuenta no está dada de alta en la escuela</h1>
            <p className="muted">Has entrado como <b>{email}</b>, pero este email no figura en la lista de profesores. Habla con el administrador.</p>
          </>
        )}
        <button className="btn block ghost" onClick={s.salir}>Cerrar sesión</button>
      </div>
    </div>
  );
}
