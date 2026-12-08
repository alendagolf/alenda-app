// Compartir el cuadrante por WhatsApp: como texto o como imagen (con el menú «Compartir» del móvil).
import { diaSemana } from './fechas';
import { diaLargo, horasTxt, nombreMes, type DiaCuadrante, type TotalProfesor } from './calendario';

export type Resultado = 'compartido' | 'whatsapp' | 'descargado' | 'cancelado';

const cancelado = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

/** Abre el menú «Compartir» del móvil con el texto; si no lo hay, abre WhatsApp con el texto ya escrito. */
export async function compartirTexto(texto: string): Promise<Resultado> {
  if (navigator.share) {
    try { await navigator.share({ text: texto }); return 'compartido'; }
    catch (e) { if (cancelado(e)) return 'cancelado'; }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  return 'whatsapp';
}

/** Comparte la imagen; si el navegador no puede compartir archivos, la descarga. */
export async function compartirImagen(imagen: Blob, nombre: string): Promise<Resultado> {
  const archivo = new File([imagen], nombre, { type: 'image/png' });
  if (navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); return 'compartido'; }
    catch (e) { if (cancelado(e)) return 'cancelado'; }
  }
  const url = URL.createObjectURL(imagen);
  const a = document.createElement('a');
  a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'descargado';
}

/**
 * Guarda un archivo (Excel o CSV). En el móvil abre el menú «Compartir» (Guardar en Archivos, WhatsApp, correo…);
 * en el ordenador, lo descarga.
 */
export async function guardarArchivo(datos: Blob, nombre: string, tipo: string): Promise<Resultado> {
  const archivo = new File([datos], nombre, { type: tipo });
  const tactil = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  if (tactil && navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); return 'compartido'; }
    catch (e) { if (cancelado(e)) return 'cancelado'; }
  }
  const url = URL.createObjectURL(archivo);
  const a = document.createElement('a');
  a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'descargado';
}

// Colores de la marca (siempre en claro, para que se lea bien en WhatsApp)
const VERDE = '#1D5842', FONDO = '#F2F0E9', TINTA = '#1B2420', SUAVE = '#5E6B64', LINEA = '#DAD6CA', FINDE = '#E4EDE7', AVISO = '#A4580B';

type Pieza = { tipo: 'dia' | 'linea' | 'aviso' | 'sep' | 'resumen-t' | 'resumen'; texto: string; finde?: boolean };

/** Imagen del cuadrante del mes (PNG de 1080 px de ancho). */
export async function imagenCuadrante(escuela: string, mes: string, dias: DiaCuadrante[], totales: TotalProfesor[]): Promise<Blob> {
  await document.fonts?.ready;
  const ANCHO = 1080, M = 56, COL = 250;
  const fuente = (peso: number, px: number) => `${peso} ${px}px Figtree, "Segoe UI", Roboto, Arial, sans-serif`;
  const titulo = (px: number) => `800 ${px}px Archivo, Figtree, "Segoe UI", Arial, sans-serif`;

  // 1. Contenido
  const piezas: Pieza[] = [];
  for (const x of dias) {
    if (x.sinClase || (!x.lineas.length && !x.faltan.length)) continue;
    const finde = diaSemana(x.fecha) >= 6;
    piezas.push({ tipo: 'dia', texto: diaLargo(x.fecha), finde });
    for (const l of x.lineas) piezas.push({ tipo: 'linea', texto: `${l.profesor?.nombre ?? '—'} · ${l.horas} · ${l.bloques.join(', ')}`, finde });
    for (const f of x.faltan) piezas.push({ tipo: 'aviso', texto: `Falta profesor: ${f.g.hora_inicio.slice(0, 5)} ${f.bloque}`, finde });
    piezas.push({ tipo: 'sep', texto: '' });
  }
  if (totales.length) {
    piezas.push({ tipo: 'resumen-t', texto: 'Resumen del mes' });
    for (const r of totales) piezas.push({ tipo: 'resumen', texto: `${r.profesor.nombre}: ${r.dias} ${r.dias === 1 ? 'día' : 'días'} (${r.fines} de fin de semana) · ${horasTxt(r.minutos)}` });
  }
  const sinClases = dias.filter(x => x.sinClase === 'Día sin clases').map(x => Number(x.fecha.slice(8)));

  // 2. Medidas (las líneas largas se parten en varias)
  const lienzo = document.createElement('canvas');
  let ctx = lienzo.getContext('2d')!;
  const partir = (texto: string, ancho: number, font: string) => {
    ctx.font = font;
    const palabras = texto.split(' '); const lineas: string[] = []; let actual = '';
    for (const p of palabras) {
      const prueba = actual ? `${actual} ${p}` : p;
      if (ctx.measureText(prueba).width > ancho && actual) { lineas.push(actual); actual = p; } else actual = prueba;
    }
    if (actual) lineas.push(actual);
    return lineas;
  };
  const anchoTexto = ANCHO - M * 2 - COL;
  type Bloque = { y: number; alto: number; p: Pieza; lineas: string[] };
  const bloques: Bloque[] = [];
  let y = 210 + (sinClases.length ? 44 : 0);
  let i = 0;
  while (i < piezas.length) {
    const p = piezas[i];
    if (p.tipo === 'dia') {
      // Un día: su nombre a la izquierda y sus líneas a la derecha
      const inicio = y; const lineasDia: Bloque[] = [];
      let yy = y + 16; i++;
      while (i < piezas.length && (piezas[i].tipo === 'linea' || piezas[i].tipo === 'aviso')) {
        const q = piezas[i];
        const ls = partir(q.texto, anchoTexto, fuente(q.tipo === 'aviso' ? 700 : 500, 28));
        lineasDia.push({ y: yy, alto: ls.length * 38, p: q, lineas: ls });
        yy += ls.length * 38 + 6; i++;
      }
      const alto = Math.max(yy - inicio + 10, 64);
      bloques.push({ y: inicio, alto, p, lineas: [p.texto] }, ...lineasDia);
      y = inicio + alto;
    } else if (p.tipo === 'sep') { bloques.push({ y, alto: 0, p, lineas: [] }); i++; }
    else if (p.tipo === 'resumen-t') { y += 34; bloques.push({ y, alto: 56, p, lineas: [p.texto] }); y += 56; i++; }
    else { const ls = partir(p.texto, ANCHO - M * 2, fuente(500, 28)); bloques.push({ y, alto: ls.length * 40, p, lineas: ls }); y += ls.length * 40; i++; }
  }
  const ALTO = Math.max(y + 110, 480);

  // 3. Dibujo (cambiar el tamaño del lienzo borra el estado del contexto)
  lienzo.width = ANCHO; lienzo.height = ALTO;
  ctx = lienzo.getContext('2d')!;
  ctx.fillStyle = FONDO; ctx.fillRect(0, 0, ANCHO, ALTO);
  ctx.fillStyle = VERDE; ctx.fillRect(0, 0, ANCHO, 168);
  ctx.fillStyle = '#FFFFFF'; ctx.textBaseline = 'top';
  ctx.font = fuente(700, 26); ctx.fillText(escuela.toUpperCase(), M, 40);
  ctx.font = titulo(54); const t = `Cuadrante de ${nombreMes(mes)}`;
  ctx.fillText(t.charAt(0).toUpperCase() + t.slice(1), M, 82);
  if (sinClases.length) {
    ctx.fillStyle = SUAVE; ctx.font = fuente(600, 26);
    ctx.fillText(`Sin clases: ${sinClases.length > 1 ? sinClases.slice(0, -1).join(', ') + ' y ' + sinClases[sinClases.length - 1] : sinClases[0]}`, M, 196);
  }
  for (const b of bloques) {
    if (b.p.tipo === 'dia') {
      if (b.p.finde) { ctx.fillStyle = FINDE; ctx.fillRect(M - 16, b.y, ANCHO - (M - 16) * 2, b.alto); }
      ctx.fillStyle = VERDE; ctx.font = titulo(30); ctx.fillText(b.lineas[0], M, b.y + 16);
      ctx.fillStyle = LINEA; ctx.fillRect(M - 16, b.y + b.alto - 1, ANCHO - (M - 16) * 2, 2);
    } else if (b.p.tipo === 'linea' || b.p.tipo === 'aviso') {
      ctx.fillStyle = b.p.tipo === 'aviso' ? AVISO : TINTA; ctx.font = fuente(b.p.tipo === 'aviso' ? 700 : 500, 28);
      b.lineas.forEach((l, k) => ctx.fillText(l, M + COL, b.y + k * 38));
    } else if (b.p.tipo === 'resumen-t') {
      ctx.fillStyle = VERDE; ctx.font = titulo(34); ctx.fillText(b.lineas[0], M, b.y + 8);
    } else if (b.p.tipo === 'resumen') {
      ctx.fillStyle = TINTA; ctx.font = fuente(500, 28);
      b.lineas.forEach((l, k) => ctx.fillText(l, M, b.y + k * 40));
    }
  }
  ctx.fillStyle = SUAVE; ctx.font = fuente(500, 22);
  ctx.fillText(`${escuela} · cuadrante de profesores`, M, ALTO - 64);

  return new Promise((ok, mal) => lienzo.toBlob(b => (b ? ok(b) : mal(new Error('No se ha podido crear la imagen'))), 'image/png'));
}
