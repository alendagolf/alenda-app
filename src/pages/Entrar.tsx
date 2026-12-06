import { useState, type FormEvent } from 'react';
import { useSesion } from '../lib/sesion';
import { supabaseConfigurado } from '../lib/supabase';

export default function Entrar() {
  const { entrar } = useSesion();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ver, setVer] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) { setError('Escribe tu email y tu contraseña.'); return; }
    setEnviando(true); setError(null);
    const err = await entrar(email, password);
    setEnviando(false);
    if (err) setError(err);
  };

  return (
    <div className="acceso">
      <div className="acceso-caja">
        <img className="acceso-logo" src="/logo-alenda.png" alt="Alenda Golf" width={180} height={41} />
        <div>
          <h1>Entrar</h1>
          <p className="muted">Gestión de la escuela · solo para el equipo</p>
        </div>
        {!supabaseConfigurado && <div className="banner"><b>Sin conexión.</b> La app no está conectada a la base de datos.</div>}
        <form className="acceso-form" onSubmit={enviar} noValidate>
          <label className="fld">
            <span>Email</span>
            <input className="inp" type="email" inputMode="email" autoComplete="username" autoCapitalize="none"
                   spellCheck={false} value={email} onChange={e => setEmail(e.target.value)} />
          </label>
          <label className="fld">
            <span>Contraseña</span>
            <div className="pass">
              <input className="inp" type={ver ? 'text' : 'password'} autoComplete="current-password"
                     value={password} onChange={e => setPassword(e.target.value)} />
              <button type="button" className="btn sm ghost" onClick={() => setVer(v => !v)} aria-pressed={ver}>
                {ver ? 'Ocultar' : 'Ver'}
              </button>
            </div>
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn block" type="submit" disabled={enviando || !supabaseConfigurado}>
            {enviando ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
        <p className="sm muted">¿Has olvidado la contraseña o todavía no tienes cuenta? Pídesela al administrador de la escuela.</p>
      </div>
    </div>
  );
}
