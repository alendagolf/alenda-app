import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { mensajeErrorBD } from '../../lib/errores';
import { usePerfil, useSesion } from '../../lib/sesion';
import { BotonesFila, Seccion, contar, idsQuitados, listaNombres, nuevoId, plural, repetido, useEditable } from './comun';

type Fila = {
  id: string; nombre: string; email: string; rol: 'admin' | 'profesor'; activo: boolean;
  enlazado: boolean;        // tiene cuenta de acceso (solo lectura)
  gestiona: boolean;        // gestiona alumnos (fijo, solo lectura)
  dias: number[];           // días de la rotación de fin de semana: 6 = sábado, 7 = domingo
};

const ROTACION: [string, number[]][] = [['No', []], ['Sáb', [6]], ['Dom', [7]], ['Sáb y dom', [6, 7]]];
const mismosDias = (a: number[], b: number[]) => [...a].sort().join() === [...b].sort().join();

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function cargar(): Promise<Fila[]> {
  const { data, error } = await supabase!.from('profesores').select('*').order('rol').order('nombre');
  if (error) throw new Error(mensajeErrorBD(error));
  return data.map(p => ({
    id: p.id, nombre: p.nombre, email: p.email ?? '', rol: p.rol, activo: p.activo,
    enlazado: p.user_id != null, gestiona: p.gestiona_alumnos === true, dias: p.dias_rotacion ?? []
  }));
}

export default function SeccionProfesores() {
  const ed = useEditable('profesores', cargar);
  const yo = usePerfil();
  const { recargarPerfil } = useSesion();
  const [comprobando, setComprobando] = useState<string | null>(null);
  const filas = ed.borrador;

  const cambiar = (i: number, c: Partial<Fila>) => ed.editar(l => l.map((f, j) => (j === i ? { ...f, ...c } : f)));

  const quitar = async (i: number) => {
    const f = filas![i];
    if (ed.original!.some(o => o.id === f.id)) {
      setComprobando(f.id);
      try {
        const [grupos, notas, pases, par1, par2] = await Promise.all([
          contar('grupos', 'profesor_id', f.id), contar('notas_tecnicas', 'profesor_id', f.id), contar('sesiones', 'registrada_por', f.id),
          contar('parejas_rotacion', 'profesor_1', f.id).catch(() => 0), contar('parejas_rotacion', 'profesor_2', f.id).catch(() => 0)
        ]);
        if (par1 + par2) { ed.avisar(`No se puede borrar a ${f.nombre}: está en una pareja de rotación semanal. Deshaz antes la pareja en Grupos → Horario semanal, o dale de baja.`); return; }
        if (grupos) { ed.avisar(`No se puede borrar a ${f.nombre}: tiene ${plural(grupos, 'grupo', 'grupos')}. Asigna antes esos grupos a otro profesor o dale de baja.`); return; }
        if (notas + pases) { ed.avisar(`${f.nombre} tiene notas o pases de lista firmados. Dale de baja en lugar de borrarlo: dejará de entrar y su historial se conserva.`); return; }
      } catch (e) {
        ed.avisar(e instanceof Error ? e.message : 'No se ha podido comprobar si el profesor tiene grupos.');
        return;
      } finally {
        setComprobando(null);
      }
    }
    ed.editar(l => l.filter((_, j) => j !== i));
  };

  const guardar = () => ed.guardar(async (b, o) => {
    if (b.some(f => !f.nombre.trim())) return 'Todos los profesores necesitan un nombre.';
    const rep = repetido(b.map(f => f.nombre));
    if (rep) return `Hay dos profesores con el nombre «${rep}».`;
    const malo = b.find(f => f.email.trim() && !EMAIL.test(f.email.trim()));
    if (malo) return `El email de ${malo.nombre.trim()} no es válido.`;
    const repEmail = repetido(b.map(f => f.email).filter(e => e.trim()));
    if (repEmail) return `El email ${repEmail} está puesto en dos profesores.`;
    if (!b.some(f => f.rol === 'admin' && f.activo)) return 'Tiene que quedar al menos un administrador activo.';
    const quitados = idsQuitados(o, b);
    if (quitados.length && !window.confirm(`Se borrará a ${listaNombres(quitados.map(q => q.nombre))} de la lista de profesores. ¿Continuar?`)) return 'No se ha guardado nada.';
    if (quitados.length) {
      const { error } = await supabase!.from('profesores').delete().in('id', quitados.map(q => q.id));
      if (error) return mensajeErrorBD(error, { enUso: 'Algún profesor que quieres borrar tiene grupos asignados.' });
    }
    const { error } = await supabase!.from('profesores').upsert(b.map(f => ({
      id: f.id, nombre: f.nombre.trim(), email: f.email.trim().toLowerCase() || null, rol: f.rol, activo: f.activo, dias_rotacion: f.dias
    })));
    if (error) return mensajeErrorBD(error, { duplicado: 'Ese email ya lo tiene otro profesor.' });
    await recargarPerfil();
    return null;
  });

  return (
    <Seccion titulo="Profesores" ed={ed} onGuardar={guardar}
      descripcion="Quien está de baja no puede entrar en la app, pero sus notas y pases de lista se conservan. Un profesor con grupos o con historial no se puede borrar. «Rotación de fin de semana» indica qué días puede entrar en el cuadrante de sábados y domingos.">
      {filas && <>
        <div className="lista">
          {filas.map((f, i) => {
            const soyYo = f.id === yo.id;
            return (
              <div className={`item${f.activo ? '' : ' baja'}`} key={f.id}>
                <div className="fila">
                  <input className="inp" value={f.nombre} maxLength={60} placeholder="Nombre" aria-label="Nombre del profesor"
                    onChange={e => cambiar(i, { nombre: e.target.value })} />
                  <BotonesFila nombre={f.nombre} i={i} total={filas.length} onQuitar={() => quitar(i)}
                    quitarBloqueado={soyYo || comprobando === f.id} motivoBloqueo="No puedes borrarte a ti mismo" />
                </div>
                <input className="inp" type="email" inputMode="email" autoComplete="off" value={f.email} maxLength={120}
                  placeholder="Email (necesario para darle acceso)" aria-label={`Email de ${f.nombre}`}
                  onChange={e => cambiar(i, { email: e.target.value })} />
                <div className="fila">
                  <select className="inp" value={f.rol} disabled={soyYo} aria-label={`Rol de ${f.nombre}`}
                    onChange={e => cambiar(i, { rol: e.target.value as Fila['rol'] })}>
                    <option value="profesor">Profesor</option>
                    <option value="admin">Administrador</option>
                  </select>
                  <div className="seg" role="group" aria-label={`Estado de ${f.nombre}`}>
                    <button type="button" className="segbtn" aria-pressed={f.activo} disabled={soyYo} onClick={() => cambiar(i, { activo: true })}>Activo</button>
                    <button type="button" className="segbtn" aria-pressed={!f.activo} disabled={soyYo} onClick={() => cambiar(i, { activo: false })}>De baja</button>
                  </div>
                </div>
                <div className="fld"><span>Rotación de fin de semana</span>
                  <div className="seg" role="group" aria-label={`Rotación de fin de semana de ${f.nombre}`}>
                    {ROTACION.map(([t, d]) => (
                      <button key={t} type="button" className="segbtn" aria-pressed={mismosDias(f.dias, d)} onClick={() => cambiar(i, { dias: d })}>{t}</button>
                    ))}
                  </div></div>
                <div className="etiquetas">
                  {soyYo && <span className="pill ok">Tú</span>}
                  {f.enlazado ? <span className="pill ok">Cuenta enlazada</span> : <span className="pill mute">Sin cuenta</span>}
                  {f.gestiona && f.rol === 'profesor' && <span className="pill warn">Gestiona alumnos</span>}
                  {!f.activo && <span className="pill mute">De baja</span>}
                </div>
                {soyYo && <span className="sm muted">No puedes quitarte el rol de administrador ni darte de baja a ti mismo.</span>}
              </div>
            );
          })}
        </div>
        <button className="btn sm ghost" type="button"
          onClick={() => ed.editar(l => [...l, { id: nuevoId(), nombre: '', email: '', rol: 'profesor', activo: true, enlazado: false, gestiona: false, dias: [] }])}>
          + Añadir profesor
        </button>
        <details className="det ayuda">
          <summary>Cómo dar acceso a un profesor</summary>
          <ol>
            <li>Escribe aquí su email y pulsa «Guardar cambios».</li>
            <li>En Supabase, entra en <b>Authentication → Users → Add user → Create new user</b>.</li>
            <li>Pon el mismo email y una contraseña provisional, deja marcado «Auto Confirm User» y pulsa «Create user».</li>
            <li>Dale la contraseña en persona. Al entrar, puede cambiarla en Ajustes → Mi perfil.</li>
          </ol>
          <p className="sm">La cuenta se enlaza sola con el profesor por el email y aquí pasará a poner «Cuenta enlazada».</p>
        </details>
      </>}
    </Seccion>
  );
}
