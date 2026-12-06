# Alenda Golf · App de gestión de la escuela

Especificación funcional para construir la versión definitiva. Versión 1.0, diciembre de 2026.

## 1. Contexto

- **Escuela:** Alenda Golf (provincia de Alicante). Unos 100 alumnos en grupos organizados por nivel y día de la semana.
- **Equipo:** 4 profesores: Juan Pedro (dirección de la escuela y responsable del proyecto), Castro, Gustavo y Kirstie.
- **Situación de partida:** el profesor anterior lo llevaba en Excel y Google Forms. Se ha construido y validado un prototipo (`docs/prototipo.html`) que define pantallas, flujos, textos y diseño de los informes.
- **Objetivo:** pasar del prototipo a una aplicación real con usuarios propios, base de datos en la UE, acceso para familias e inscripción pública.
- **Usuario principal:** Juan Pedro no es programador. Todo se le explica en español, paso a paso, y se le avisa antes de crear cuentas o de cualquier coste.

## 2. Principios

1. **Un dato, un sitio.** Cada alumno tiene una única ficha; nada se duplica.
2. **30 segundos por clase.** Pasar lista desde el móvil, en la pista, con una mano.
3. **Las familias reciben, no preguntan.** Avisos, horarios e informes salen de la app.
4. **Datos de menores protegidos desde el día 1.** Consentimientos, acceso por rol y datos mínimos.
5. **Móvil primero.** Todos los profesores la usan desde el teléfono; instalable como app (PWA).

## 3. Roles y permisos

| Rol | Qué ve | Qué puede hacer |
|---|---|---|
| Administrador (Juan Pedro y quien él designe) | Todo | Todo: ajustes, alumnos, grupos, profesores, informes, importación, exportación |
| Profesor | Todos los grupos y alumnos (por defecto se le muestran primero los suyos) | Pasar lista, notas técnicas, evaluaciones e informes. No borra alumnos ni cambia ajustes |
| Familia (Fase 3) | Solo a sus hijos | Ver horario, asistencia, informes publicados y avisos. Actualizar sus datos de contacto |
| Público | Formulario de inscripción | Enviar una solicitud de inscripción con sus consentimientos |

Los permisos se aplican en la base de datos (políticas de seguridad por fila), no solo en la interfaz.

## 4. Pantallas y funciones

Navegación inferior con 5 pestañas: **Hoy · Alumnos · Grupos · Evaluar · Ajustes**. El prototipo muestra el diseño y los textos de cada una.

### 4.1 Hoy
- Selector de fecha (día anterior / siguiente / volver a hoy).
- Indicadores: alumnos activos, ocupación de grupos (%), asistencia de los últimos 30 días (%), alumnos en lista de espera.
- **Avisos de asistencia:** alumnos activos cuyas dos últimas marcas son falta sin justificar, con el teléfono de la familia y acceso a la ficha.
- **Grupos del día** con hora, nivel (color), profesor, ocupación y estado del pase de lista (pendiente, presentes/total, cancelada). Filtro «Todos / Mis grupos».
- **Pase de lista** (hoja a pantalla completa):
  - Por alumno: P (presente), F (falta), J (falta justificada). Tocar otra vez desmarca.
  - «Marcar el resto como presentes».
  - «Cancelar clase» (por ejemplo, meteorología): no cuenta en la asistencia.
  - Nota de la sesión (opcional).
  - Botón lápiz por alumno para escribir una **nota técnica rápida** (área + texto) sin salir del pase de lista.
  - Si faltan alumnos por marcar, pedir confirmación antes de guardar.

### 4.2 Alumnos
- Lista con búsqueda (alumno o familia), filtros por estado (Activos, Lista de espera, Bajas, Todos) y por nivel. Cada fila: iniciales con el color del nivel, nombre, nivel, grupos y % de asistencia.
- **Ficha del alumno**, con dos pestañas:
  - **Seguimiento:** asistencia (% , clases registradas, faltas sin justificar), historial visual de las últimas 20 clases, acceso a la evaluación del trimestre en curso y **notas técnicas por área**: las 3 últimas de cada área con fecha y profesor, «ver todas», añadir y borrar.
  - **Datos y familia:** nombre, apellidos, fecha de nacimiento, nivel, estado (activo / lista de espera / baja), grupos (casillas con ocupación), tutor/a, teléfono, email, contacto de emergencia, autorización de imagen, observaciones (solo lo necesario para las clases).

### 4.3 Grupos
- **Por día:** grupos del día con hora, nivel, profesor, barra de ocupación, plazas libres y primeros nombres.
- **Horario semanal:** columnas por día con todos los bloques; filtro por profesor que muestra número de grupos y horas semanales.
- Crear / editar grupo: día, hora de inicio y fin (fin posterior a inicio), nivel, profesor, aforo. Asignar y quitar alumnos (primero los del mismo nivel). Al borrar un grupo se quita de las fichas de sus alumnos; el histórico de asistencia se conserva.

### 4.4 Evaluar
- Filtros por periodo y por grupo. Resumen: informes listos, en borrador y pendientes, con barra de progreso.
- **Evaluación de un alumno:**
  - Asistencia del periodo calculada automáticamente.
  - Cada indicador del nivel del alumno con escala de 4 grados: **1 En inicio · 2 En progreso · 3 Conseguido · 4 Destacado**.
  - Comentario para la familia (obligatorio para marcar como listo), hasta 3 objetivos para el próximo trimestre y propuesta de nivel (mantener o pasar a otro).
  - Estados: pendiente → borrador → listo. «Listo» exige todos los indicadores valorados y el comentario.
- **Informe para la familia** (vista previa y PDF A4), con el diseño del prototipo:
  cabecera verde con logo en recuadro blanco, nombre de la escuela, periodo y nivel; nombre del alumno, grupos y profesores; 3 cifras (asistencia, clases asistidas, aspectos conseguidos); tabla de indicadores con 4 puntos y etiqueta; comentario; objetivos; propuesta de nivel; pie con fecha de emisión.
- Descarga individual y de todos los informes listos de un grupo en un único PDF.

### 4.5 Ajustes (solo administrador, salvo «mi perfil»)
- Nombre de la escuela, logo (PNG/JPG, se reduce automáticamente), aforo por defecto.
- Niveles: nombre, color, orden; no se puede borrar un nivel en uso.
- Profesores: nombre, email y rol; no se puede borrar un profesor con grupos.
- Periodos de evaluación: nombre, inicio y fin.
- Indicadores de evaluación por nivel (lista editable).
- Áreas de las notas técnicas (lista editable).
- **Importación de alumnos** desde Excel o CSV (o celdas pegadas): detección automática de columnas, mapeo manual, vista previa, salto de duplicados (mismo nombre y apellidos). **Debe incluir la columna Grupo** para asignar a cada alumno a su grupo al importar (por día y hora, por ejemplo «Sábado 10:00»).
- Exportación de alumnos a CSV / Excel.

### 4.6 Nuevo en la versión definitiva
- **Inicio de sesión** de profesores y administrador con email (enlace mágico o contraseña). Sustituye al selector «¿Quién usa este móvil?» del prototipo.
- **Formulario público de inscripción** (Fase 3): datos del alumno y tutores, experiencia previa, disponibilidad, autorizaciones (imagen, recogida, información médica relevante) y consentimiento de protección de datos con el texto y la versión aceptada. Las solicitudes entran como «lista de espera» para que el administrador las asigne.
- **Portal de familias** (Fase 3): cada familia ve solo a sus hijos.
- **Avisos a familias** (Fase 3): por grupo, nivel o toda la escuela, con plantillas (bienvenida, cancelación por lluvia, cambio de horario, informe disponible, renovación). Canal a decidir: email y/o WhatsApp.
- **Registro de cambios** básico: quién y cuándo modificó asistencia, evaluaciones y fichas.

## 5. Modelo de datos

| Tabla | Campos principales |
|---|---|
| `escuela` | nombre, logo, aforo_defecto |
| `niveles` | id, nombre, color, orden, indicadores (lista de textos) |
| `profesores` | id, nombre, email, rol (admin / profesor), user_id |
| `periodos` | id, nombre, inicio, fin |
| `areas_notas` | id, nombre, orden |
| `grupos` | id, dia_semana (1 = lunes … 7 = domingo), hora_inicio, hora_fin, nivel_id, profesor_id, aforo |
| `alumnos` | id, nombre, apellidos, fecha_nacimiento, nivel_id, estado (activo / espera / baja), tutor, telefono, email, contacto_emergencia, autoriza_imagen, observaciones, fecha_alta |
| `alumno_grupo` | alumno_id, grupo_id |
| `sesiones` | id, fecha, grupo_id, cancelada, nota, registrada_por, actualizada |
| `asistencias` | sesion_id, alumno_id, marca (P / F / J) |
| `notas_tecnicas` | id, alumno_id, area, texto, fecha, profesor_id |
| `evaluaciones` | id, periodo_id, alumno_id, nivel_id, items (indicador + valor 0–4), comentario, objetivos (hasta 3), propuesta_nivel_id, estado (borrador / listo), profesor_id, actualizada |
| `familias` (Fase 3) | user_id ↔ alumno_id |
| `consentimientos` (Fase 3) | alumno_id, tipo, aceptado, fecha, version_texto |
| `solicitudes_inscripcion` (Fase 3) | datos del formulario, estado (nueva / aceptada / descartada) |

## 6. Reglas de negocio

- **Ocupación de un grupo** = alumnos activos asignados / aforo. Ocupación global = suma de mín(asignados, aforo) / suma de aforos.
- **Asistencia %** = P / (P + F + J) en sesiones no canceladas. Asistencia de 30 días y del periodo, con la misma fórmula.
- **Aviso de asistencia:** las dos marcas más recientes del alumno son F.
- **Evaluaciones:** los indicadores se copian dentro de la evaluación; si después se cambian los del nivel, los informes ya hechos no cambian.
- **Periodo actual:** el que contiene la fecha de hoy; si no hay ninguno, el último ya empezado.
- **Lista de espera:** alumnos en estado «espera» (incluidas las nuevas inscripciones).
- **Fechas** en formato español (dd/mm/aaaa) y zona horaria Europe/Madrid.

## 7. Requisitos técnicos propuestos

- **Interfaz:** aplicación web móvil primero, instalable (PWA), en español. Diseño del prototipo: verde Alenda #1D5842, fondo arena #F2F0E9, tipografías Archivo (títulos) y Figtree (texto), modo oscuro.
- **Base de datos y acceso:** Supabase (Postgres + Auth), **región UE**, con políticas de seguridad por fila para cada rol.
- **Alojamiento:** Vercel (o similar), con despliegue automático desde GitHub.
- **PDF de informes:** generados en el navegador o en el servidor con el diseño del prototipo.
- **Copias de seguridad:** las del proveedor + exportación CSV desde Ajustes.
- **Costes:** empezar en planes gratuitos; avisar antes de cualquier servicio de pago.
- **Protección de datos:** datos médicos mínimos y de acceso restringido; consentimiento de padres o tutores para menores de 14 años; autorización de imagen separada; política de privacidad visible; plazo de conservación para antiguos alumnos. El responsable del tratamiento (escuela o club) valida los textos legales antes de cargar datos reales.

## 8. Plan por fases

| Fase | Contenido | Hito |
|---|---|---|
| **1 · Equipo** | Login de profesores, ajustes, niveles, profesores, grupos y horario semanal, alumnos con ficha, importación con grupos, pase de lista, notas técnicas | Cargar el listado real de alumnos y usarla en clase |
| **2 · Evaluación** | Evaluaciones trimestrales, informes PDF individuales y por grupo | Informes del 1.er trimestre antes del 22/12 |
| **3 · Familias** | Formulario de inscripción con consentimientos, portal de familias, avisos | Abrir inscripciones con el nuevo sistema |
| **4 · Mejoras** | Cobros (si la escuela los gestiona), estadísticas, registro de cambios ampliado | Según necesidades |

## 9. Criterios de aceptación de la Fase 1

- Un profesor entra con su email desde el móvil y ve primero sus grupos del día.
- Pasar lista a un grupo de 8 alumnos lleva menos de 30 segundos.
- Una nota técnica rápida desde el pase de lista aparece al instante en la ficha del alumno, en su área.
- El horario semanal muestra todos los grupos y las horas de cada profesor.
- El Excel de alumnos se importa con sus grupos asignados y sin duplicados.
- Un profesor no puede cambiar ajustes ni borrar alumnos; el administrador sí.

## 10. Configuración actual

La configuración del prototipo está en `docs/config_actual.json` (niveles con colores e indicadores, periodos, áreas y profesores) y el logo en `public/logo-alenda.png`. Hay que cargarla tal cual en la base de datos al montar la Fase 1.
