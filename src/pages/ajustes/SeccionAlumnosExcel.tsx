import { useMemo, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { mensajeErrorBD } from '../../lib/errores';
import { hoyISO } from '../../lib/fechas';
import { useDatosGrupos, type DatosGrupos } from '../../lib/grupos';
import { useCambiosPendientes } from '../../lib/cambiosPendientes';
import { guardarArchivo } from '../../lib/compartir';
import {
  CAMPOS, MAX_FILAS, TITULOS, aCSV, analizar, celdaTexto, filasAyuda, filasExportacion, leerArchivo, leerTexto, mapaInicial,
  textoGrupo, type AlumnoCompleto, type Campo, type FilaAnalizada, type Tabla
} from '../../lib/importar';

type Mensaje = { ok: boolean; texto: string } | null;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const ANCHOS = [16, 24, 14, 16, 15, 34, 24, 16, 28, 26, 10, 36, 12];

/** Crea un .xlsx con una hoja de alumnos (títulos en verde) y, si se pide, una hoja de ayuda. */
async function crearExcel(filas: (string | Date | null)[][], ayuda: string[][] | null): Promise<Blob> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const titulos = [...TITULOS, ...(filas[0]?.length > TITULOS.length ? ['Fecha de alta'] : [])];
  const cabecera = titulos.map(t => ({ value: t, fontWeight: 'bold' as const, color: '#FFFFFF', backgroundColor: '#1D5842' }));
  const datos = filas.map(f => f.map(v => (v instanceof Date ? { value: v, type: Date, format: 'dd/mm/yyyy' } : v === '' ? null : v)));
  const hojas = [{
    sheet: 'Alumnos', data: [cabecera, ...datos], stickyRowsCount: 1,
    columns: titulos.map((_, i) => ({ width: ANCHOS[i] ?? 14 }))
  }];
  if (ayuda) hojas.push({
    sheet: 'Grupos y ayuda', data: ayuda.map((f, i) => f.map(v => (['Cómo rellenar la plantilla', 'Niveles', 'Grupos'].includes(v) || i === 0
      ? { value: v, fontWeight: 'bold' as const, color: '#1D5842', backgroundColor: '#FFFFFF' } : v))) as never,
    stickyRowsCount: 0, columns: [{ width: 90 }]
  });
  return writeXlsxFile(hojas as never).toBlob();
}

const nombreFila = (f: FilaAnalizada) => `${f.alumno.nombre} ${f.alumno.apellidos}`.trim();

export default function SeccionAlumnosExcel() {
  const { datos, error, recargar } = useDatosGrupos();
  const [tabla, setTabla] = useState<Tabla | null>(null);
  const [archivo, setArchivo] = useState('');
  const [mapa, setMapa] = useState<Campo[]>([]);
  const [pegado, setPegado] = useState('');
  const [ocupado, setOcupado] = useState<'' | 'leer' | 'importar' | 'excel' | 'csv' | 'plantilla'>('');
  const [mensaje, setMensaje] = useState<Mensaje>(null);
  const hoy = hoyISO();
  useCambiosPendientes('importar-alumnos', !!tabla);

  const analisis = useMemo(() => (tabla && datos ? analizar(tabla, mapa, datos, hoy) : null), [tabla, mapa, datos, hoy]);

  if (error) return (
    <section className="card" aria-label="Alumnos en Excel">
      <h3>Alumnos en Excel</h3>
      <p className="error" role="alert">{error}</p>
      <button className="btn sm ghost" onClick={recargar}>Reintentar</button>
    </section>
  );
  if (!datos) return <section className="card" aria-label="Alumnos en Excel"><h3>Alumnos en Excel</h3><p className="muted sm">Cargando…</p></section>;

  const ejemplo = datos.alumnos.filter(a => a.ejemplo).length;

  const preparar = (t: Tabla, nombre: string) => {
    if (t.length < 2) { setMensaje({ ok: false, texto: 'No hay alumnos: la primera fila deben ser los títulos de las columnas y debajo, un alumno por fila.' }); return; }
    setTabla(t); setArchivo(nombre); setMapa(mapaInicial(t[0])); setMensaje(null);
  };

  const elegirArchivo = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setOcupado('leer'); setMensaje(null);
    try { preparar(await leerArchivo(f), f.name); }
    catch (err) { setMensaje({ ok: false, texto: err instanceof Error ? err.message : 'No se ha podido leer el archivo.' }); }
    setOcupado('');
  };

  const cancelar = () => { setTabla(null); setArchivo(''); setMapa([]); setMensaje(null); };

  const descargarPlantilla = async () => {
    setOcupado('plantilla'); setMensaje(null);
    try {
      const r = await guardarArchivo(await crearExcel([], filasAyuda(datos)), 'plantilla-alumnos-alenda.xlsx', XLSX);
      if (r === 'descargado') setMensaje({ ok: true, texto: 'Plantilla descargada. En la segunda hoja tienes la lista de grupos y niveles.' });
    } catch { setMensaje({ ok: false, texto: 'No se ha podido crear la plantilla.' }); }
    setOcupado('');
  };

  const exportar = async (formato: 'excel' | 'csv') => {
    setOcupado(formato); setMensaje(null);
    const { data, error } = await supabase!.from('alumnos').select('*');
    if (error) { setMensaje({ ok: false, texto: mensajeErrorBD(error) }); setOcupado(''); return; }
    const filas = filasExportacion(data as AlumnoCompleto[], datos);
    const nombre = `alumnos-alenda-${hoy}`;
    try {
      const r = formato === 'excel'
        ? await guardarArchivo(await crearExcel(filas, null), `${nombre}.xlsx`, XLSX)
        : await guardarArchivo(new Blob([aCSV([[...TITULOS, 'Fecha de alta'], ...filas])], { type: 'text/csv;charset=utf-8' }), `${nombre}.csv`, 'text/csv');
      if (r === 'descargado') setMensaje({ ok: true, texto: `Descargados ${filas.length} alumnos.` });
    } catch { setMensaje({ ok: false, texto: 'No se ha podido crear el archivo.' }); }
    setOcupado('');
  };

  const importar = async () => {
    if (!analisis?.nuevos.length) return;
    setOcupado('importar'); setMensaje(null);
    const filas = analisis.nuevos.map(f => ({ id: crypto.randomUUID(), ...f.alumno }));
    const asignaciones = analisis.nuevos.flatMap((f, i) => f.grupos.map(g => ({ alumno_id: filas[i].id, grupo_id: g.id })));
    let creados = 0, apuntados = 0, fallo: string | null = null;
    for (let i = 0; i < filas.length && !fallo; i += 2000) {
      const trozo = filas.slice(i, i + 2000);   // de una vez: un solo apunte «importó N alumnos» en el registro
      const { error } = await supabase!.from('alumnos').insert(trozo);
      if (error) fallo = mensajeErrorBD(error); else creados += trozo.length;
    }
    const creadosIds = new Set(filas.slice(0, creados).map(f => f.id));
    const validas = asignaciones.filter(a => creadosIds.has(a.alumno_id));
    for (let i = 0; i < validas.length && !fallo; i += 4000) {
      const trozo = validas.slice(i, i + 4000);
      const { error } = await supabase!.from('alumno_grupo').insert(trozo);
      if (error) fallo = mensajeErrorBD(error); else apuntados += trozo.length;
    }
    await recargar();
    setOcupado('');
    if (fallo) {
      setMensaje({ ok: false, texto: `${fallo} Se han creado ${creados} de ${filas.length} alumnos y ${apuntados} de ${asignaciones.length} plazas en grupos. Revisa la lista de alumnos antes de volver a importar: los ya creados se saltarán.` });
    } else {
      cancelar();
      setMensaje({ ok: true, texto: `Importados ${creados} ${creados === 1 ? 'alumno' : 'alumnos'}${apuntados ? `, con ${apuntados} ${apuntados === 1 ? 'plaza' : 'plazas'} en grupos` : ''}.` });
    }
  };

  return (
    <section className="card excel" aria-label="Alumnos en Excel">
      <h3>Alumnos en Excel</h3>
      <p>Descarga la lista de alumnos o importa un Excel con sus grupos. Los datos de los alumnos son de menores: guarda los archivos en un sitio seguro y bórralos cuando no los necesites.</p>
      {ejemplo > 0 && <p className="nota-borrador sm">Hay {ejemplo} alumnos de ejemplo en la app. Bórralos antes de cargar los alumnos reales.</p>}

      {!tabla && <>
        <h4>Descargar los alumnos</h4>
        <div className="fila-botones">
          <button className="btn sm" onClick={() => exportar('excel')} disabled={!!ocupado}>{ocupado === 'excel' ? 'Preparando…' : 'Descargar Excel'}</button>
          <button className="btn sm ghost" onClick={() => exportar('csv')} disabled={!!ocupado}>{ocupado === 'csv' ? 'Preparando…' : 'Descargar CSV'}</button>
        </div>
        <p className="sm">Con todos los datos y sus grupos (Activos, Lista de espera y Bajas). Sirve también como copia de seguridad.</p>

        <h4>Importar alumnos</h4>
        <ol className="pasos-imp">
          <li>Descarga la plantilla. En su segunda hoja tienes la lista de grupos tal como hay que escribirlos.</li>
          <li>Rellénala, o usa tu propio Excel: la primera fila, con los títulos; debajo, un alumno por fila.</li>
          <li>Elige el archivo: antes de guardar nada verás qué se va a importar.</li>
        </ol>
        <div className="fila-botones">
          <button className="btn sm ghost" onClick={descargarPlantilla} disabled={!!ocupado}>{ocupado === 'plantilla' ? 'Preparando…' : 'Descargar plantilla'}</button>
          <label className={`btn sm${ocupado ? ' deshabilitado' : ''}`}>
            {ocupado === 'leer' ? 'Leyendo…' : 'Elegir archivo (.xlsx o .csv)'}
            <input type="file" accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden
              onChange={elegirArchivo} disabled={!!ocupado} aria-label="Elegir archivo de alumnos" />
          </label>
        </div>
        <details className="pegar">
          <summary>O pega las celdas copiadas de Excel</summary>
          <textarea className="inp" rows={4} value={pegado} onChange={e => setPegado(e.target.value)}
            placeholder={'Nombre\tApellidos\tGrupo…\nLucía\tGarcía\tSábado 10:00'} aria-label="Celdas pegadas" />
          <button className="btn sm" onClick={() => preparar(leerTexto(pegado), 'celdas pegadas')} disabled={!pegado.trim()}>Revisar lo pegado</button>
        </details>
      </>}

      {tabla && analisis && <Revision tabla={tabla} archivo={archivo} mapa={mapa} setMapa={setMapa} datos={datos}
        analisis={analisis} ocupado={ocupado === 'importar'} onImportar={importar} onCancelar={cancelar} />}

      {mensaje && <p className={mensaje.ok ? 'ok-msg' : 'error'} role="status">{mensaje.texto}
        {mensaje.ok && /Importados/.test(mensaje.texto) && <> <Link to="/alumnos">Ver alumnos</Link></>}</p>}
    </section>
  );
}

function Revision({ tabla, archivo, mapa, setMapa, datos, analisis, ocupado, onImportar, onCancelar }: {
  tabla: Tabla; archivo: string; mapa: Campo[]; setMapa: (m: Campo[]) => void; datos: DatosGrupos;
  analisis: ReturnType<typeof analizar>; ocupado: boolean; onImportar: () => void; onCancelar: () => void;
}) {
  const titulos = tabla[0];
  const filas = tabla.length - 1;
  const sinNombre = !mapa.includes('nombre') && !mapa.includes('completo');
  const { nuevos, repetidos, errores, conAvisos } = analisis;
  const conGrupo = nuevos.filter(f => f.grupos.length).length;
  const ejemplos = (j: number) => tabla.slice(1).map(r => celdaTexto(r[j] ?? null)).filter(Boolean).slice(0, 2).join(' · ');
  const nivel = (id: string | null) => datos.niveles.find(n => n.id === id)?.nombre;

  return <>
    <h4>Revisar la importación</h4>
    <p className="sm"><b>{archivo}</b>: {filas} {filas === 1 ? 'fila' : 'filas'}{filas > MAX_FILAS ? ` (solo se leen las ${MAX_FILAS} primeras)` : ''}.</p>

    <div className="columnas-imp" role="group" aria-label="Columnas del archivo">
      <p className="sm">¿Qué dato hay en cada columna? Lo hemos adivinado por el título; cámbialo si no es correcto.</p>
      {titulos.map((t, j) => (
        <label key={j} className="col-imp">
          <span><b>{celdaTexto(t) || `Columna ${j + 1}`}</b><i>{ejemplos(j) || 'vacía'}</i></span>
          <select className="inp" value={mapa[j] ?? ''} onChange={e => setMapa(mapa.map((m, k) => (k === j ? e.target.value as Campo : m)))}
            aria-label={`Dato de la columna ${celdaTexto(t) || j + 1}`}>
            {CAMPOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      ))}
    </div>

    {sinNombre ? <p className="error" role="alert">Indica qué columna tiene el nombre del alumno.</p> : <>
      <div className="resumen-imp" aria-label="Resumen">
        <span className="pill ok">{nuevos.length} {nuevos.length === 1 ? 'nuevo' : 'nuevos'}</span>
        {conGrupo > 0 && <span className="pill mute">{conGrupo} con grupo</span>}
        {repetidos.length > 0 && <span className="pill mute">{repetidos.length} ya en la app</span>}
        {conAvisos.length > 0 && <span className="pill warn">{conAvisos.length} con avisos</span>}
        {errores.length > 0 && <span className="pill bad">{errores.length} sin importar</span>}
      </div>

      {errores.length > 0 && <div className="bloque-imp">
        <b>No se importan</b>
        <ul className="lista-imp">{errores.map(f => <li key={f.fila}><span className="num">Fila {f.fila}</span> {f.problemas.join('; ')}</li>)}</ul>
      </div>}
      {conAvisos.length > 0 && <div className="bloque-imp">
        <b>Se importan, pero revisa estos datos</b>
        <ul className="lista-imp">{conAvisos.map(f => <li key={f.fila}><span className="num">Fila {f.fila}</span> <b>{nombreFila(f)}</b>: {f.problemas.join('; ')}</li>)}</ul>
        <span className="sm muted">Puedes corregirlos en el Excel y volver a elegirlo, o completarlos luego en la ficha de cada alumno.</span>
      </div>}
      {repetidos.length > 0 && <details className="bloque-imp">
        <summary>{repetidos.length} ya {repetidos.length === 1 ? 'está' : 'están'} en la app (mismo nombre y apellidos): no se tocan</summary>
        <ul className="lista-imp">{repetidos.map(f => <li key={f.fila}><span className="num">Fila {f.fila}</span> {nombreFila(f)}</li>)}</ul>
      </details>}
      {nuevos.length > 0 && <details className="bloque-imp">
        <summary>Ver los {nuevos.length} alumnos nuevos</summary>
        <ul className="lista-imp">{nuevos.map(f => <li key={f.fila}>
          <b>{nombreFila(f)}</b>{nivel(f.alumno.nivel_id) ? ` · ${nivel(f.alumno.nivel_id)}` : ''}
          {f.alumno.estado !== 'activo' && ` · ${f.alumno.estado === 'espera' ? 'Lista de espera' : 'Baja'}`}
          {f.grupos.length > 0 && <span className="sm muted"> · {f.grupos.map(g => textoGrupo(datos, g)).join('; ')}</span>}
        </li>)}</ul>
      </details>}
    </>}

    <div className="fila-botones">
      <button className="btn sm" onClick={onImportar} disabled={ocupado || sinNombre || !nuevos.length}>
        {ocupado ? 'Importando…' : nuevos.length ? `Importar ${nuevos.length} ${nuevos.length === 1 ? 'alumno' : 'alumnos'}` : 'No hay alumnos nuevos'}
      </button>
      <button className="btn sm ghost" onClick={onCancelar} disabled={ocupado}>Cancelar</button>
    </div>
  </>;
}
