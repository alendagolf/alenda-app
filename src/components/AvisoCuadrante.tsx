import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { fechaCorta } from '../lib/fechas';
import {
  DIA_LIMITE, DIA_PUBLICAR, diaLargo, esTarde, limiteAusencias, primerDiaMes, soloMes, sumarMeses, type Ausencia, type Cuadrante
} from '../lib/calendario';

type Estado = { siguiente: Cuadrante | null; choques: { a: Ausencia; nombre: string }[] };

/**
 * Recordatorios del calendario en «Hoy»:
 *  · del 10 al 20, marcar las ausencias del mes siguiente (todo el equipo);
 *  · desde el 21, revisar y publicar el cuadrante del mes siguiente antes del 25 (administrador);
 *  · ausencias fuera de plazo de profesores que tienen clase en un cuadrante publicado (administrador).
 * Si falta la migración del calendario, no muestra nada.
 */
export default function AvisoCuadrante({ hoy, admin, perfilId }: { hoy: string; admin: boolean; perfilId: string }) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const mesSiguiente = sumarMeses(primerDiaMes(hoy), 1);
  const dia = Number(hoy.slice(8));

  useEffect(() => {
    if (!supabase || !admin) return;
    let vivo = true;
    (async () => {
      const [c, a, cl, p] = await Promise.all([
        supabase!.from('cuadrantes').select('mes, estado, sin_clase, generado, publicado').eq('mes', mesSiguiente),
        supabase!.from('ausencias').select('id, profesor_id, fecha, motivo, creada').gte('fecha', hoy).lt('fecha', sumarMeses(mesSiguiente, 1)),
        supabase!.from('cuadrante_clases').select('fecha, profesor_id, mes').in('mes', [primerDiaMes(hoy), mesSiguiente]).not('profesor_id', 'is', null),
        supabase!.from('cuadrantes').select('mes, estado').in('mes', [primerDiaMes(hoy), mesSiguiente]).eq('estado', 'publicado')
      ]);
      if (!vivo || c.error || a.error || cl.error || p.error) return;
      const publicados = new Set((p.data as { mes: string }[]).map(x => x.mes));
      const conClase = new Set((cl.data as { fecha: string; profesor_id: string; mes: string }[])
        .filter(x => publicados.has(x.mes)).map(x => `${x.fecha}|${x.profesor_id}`));
      const ausencias = (a.data as Ausencia[]).filter(x => esTarde(x) && conClase.has(`${x.fecha}|${x.profesor_id}`));
      let nombres = new Map<string, string>();
      if (ausencias.length) {
        const r = await supabase!.from('profesores').select('id, nombre').in('id', [...new Set(ausencias.map(x => x.profesor_id))]);
        nombres = new Map(((r.data ?? []) as { id: string; nombre: string }[]).map(x => [x.id, x.nombre]));
      }
      if (vivo) setEstado({
        siguiente: (c.data as Cuadrante[])[0] ?? null,
        choques: ausencias.map(x => ({ a: x, nombre: nombres.get(x.profesor_id) ?? 'Un profesor' }))
      });
    })();
    return () => { vivo = false; };
  }, [hoy, admin, mesSiguiente, perfilId]);

  const avisos: { clave: string; texto: ReactNode }[] = [];
  if (dia >= 10 && dia <= DIA_LIMITE) {
    avisos.push({ clave: 'plazo', texto: <>Marca tus ausencias de <b>{soloMes(mesSiguiente)}</b> antes del {fechaCorta(limiteAusencias(mesSiguiente))}.</> });
  }
  if (admin && estado && dia > DIA_LIMITE && estado.siguiente?.estado !== 'publicado') {
    const cual = estado.siguiente?.generado ? 'está en borrador' : 'está sin generar';
    avisos.push({
      clave: 'publicar',
      texto: dia <= DIA_PUBLICAR
        ? <>El cuadrante de <b>{soloMes(mesSiguiente)}</b> {cual}. Revísalo y publícalo antes del día {DIA_PUBLICAR}.</>
        : <>El cuadrante de <b>{soloMes(mesSiguiente)}</b> {cual} y ya ha pasado el día {DIA_PUBLICAR}: publícalo cuanto antes.</>
    });
  }
  for (const c of estado?.choques ?? []) {
    avisos.push({ clave: c.a.id, texto: <><b>{c.nombre}</b> ha marcado fuera de plazo una ausencia el {diaLargo(c.a.fecha).toLowerCase()} de {soloMes(primerDiaMes(c.a.fecha))} y tiene clase en el cuadrante publicado: busca sustituto.</> });
  }
  if (!avisos.length) return null;

  return (
    <section className="card aviso-cal" aria-label="Avisos del calendario">
      {avisos.map(x => <p key={x.clave}>{x.texto}</p>)}
      <Link to="/calendario" className="btn sm ghost">Ir al calendario</Link>
    </section>
  );
}
