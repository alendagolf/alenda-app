import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { FILTROS, useRegistro, type FiltroTipo } from '../../lib/registro';
import { ListaApuntes } from '../../components/Registro';

/** Ajustes → Registro de cambios (solo el administrador). */
export default function SeccionRegistro() {
  const [tipo, setTipo] = useState<FiltroTipo>('');
  const [profesorId, setProfesorId] = useState('');
  const [profesores, setProfesores] = useState<{ id: string; nombre: string }[]>([]);
  const r = useRegistro({ tipo, profesorId: profesorId || undefined, limite: 50 });

  useEffect(() => {
    supabase?.from('profesores').select('id, nombre').order('nombre').then(({ data }) => setProfesores((data ?? []) as { id: string; nombre: string }[]));
  }, []);

  return (
    <section className="card registro" aria-label="Registro de cambios">
      <h3>Registro de cambios</h3>
      <p>Quién y cuándo pasó lista, corrigió una marca, canceló una clase, cambió una ficha o un grupo, o borró una nota. Lo escribe la app sola, nadie puede cambiarlo y se guarda 12 meses. De los datos de contacto solo se apunta qué dato cambió, no su valor.</p>
      {r.sinMigracion ? <p className="nota-borrador sm">Falta aplicar en Supabase la migración del registro de cambios. Hasta entonces no se apunta nada.</p> : <>
        <div className="chips" role="group" aria-label="Tipo de cambio">
          {FILTROS.map(([v, l]) => <button key={v} className="chip" aria-pressed={tipo === v} onClick={() => setTipo(v)}>{l}</button>)}
        </div>
        <label className="fld"><span>Profesor</span>
          <select className="inp" value={profesorId} onChange={e => setProfesorId(e.target.value)}>
            <option value="">Todos</option>
            {profesores.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </label>
        {r.error ? <><p className="error" role="alert">{r.error}</p><button className="btn sm ghost" onClick={r.recargar}>Reintentar</button></>
          : !r.apuntes ? <p className="sm muted">Cargando…</p>
            : !r.apuntes.length ? <p className="sm muted">No hay cambios con estos filtros.</p>
              : <ListaApuntes apuntes={r.apuntes} enlaces />}
        {r.hayMas && <button className="btn sm ghost" onClick={r.verMas} disabled={r.cargando}>{r.cargando ? 'Cargando…' : 'Ver más'}</button>}
      </>}
    </section>
  );
}
