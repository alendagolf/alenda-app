# Alenda Golf · App de gestión de la escuela

Proyecto para construir la aplicación de gestión de la escuela de golf Alenda Golf: alumnos, grupos y horario, pase de lista, notas técnicas, evaluaciones trimestrales con informe PDF para las familias y, más adelante, inscripción pública y portal de familias.

## Cómo trabajar con Juan Pedro
- Escribe siempre en español.
- Juan Pedro no es programador: explica cada paso en lenguaje sencillo, de uno en uno, y dile exactamente dónde pulsar cuando tenga que hacer algo él.
- Avisa antes de crear cuentas, contratar servicios o cualquier cosa con coste. Empieza siempre por los planes gratuitos.
- Antes de escribir código de una fase, propón el plan y espera su visto bueno.
- No cargues datos reales de alumnos hasta que la Fase 1 esté probada y los textos de protección de datos estén validados.

## Documentos del proyecto
- `docs/ESPECIFICACION.md`: qué hay que construir (roles, pantallas, modelo de datos, reglas, fases y criterios de aceptación). Es la referencia principal.
- `docs/prototipo.html`: prototipo validado. Ábrelo en el navegador para ver pantallas, textos y el diseño del informe PDF. Úsalo como guía visual y funcional; no hace falta reutilizar su código.
- `docs/config_actual.json`: niveles, indicadores, periodos, áreas de notas y profesores actuales.
- `public/logo-alenda.png`: logo de la escuela.

## Decisiones técnicas
- Web móvil primero e instalable (PWA), en español.
- Supabase (Postgres + Auth) en región UE, con políticas de seguridad por fila para cada rol (administrador, profesor, familia).
- Despliegue en Netlify (plan gratuito) desde GitHub. No usar Vercel: su plan gratuito no permite uso comercial.
- Diseño: verde #1D5842, fondo #F2F0E9, tipografías Archivo y Figtree, modo oscuro. Seguir el prototipo.
- Datos de menores: mínimos, con consentimiento y acceso restringido.

## Decisiones tomadas (diciembre de 2026)
Prevalecen sobre la especificación cuando no coincidan.
- Trabajo en la nube con Claude Code (claude.ai); código en GitHub, usuario `alendagolf`, almacén privado `alenda-app`.
- Inicio de sesión de profesores con email y contraseña (no enlace mágico).
- Supabase en región UE (Fráncfort o París), plan gratuito.
- Estreno en el 2.º trimestre (empieza el 07/01/2027). Los informes del 1.er trimestre ya se han resuelto por otra vía.
- Solo datos ficticios hasta validar la Fase 1 y los textos de protección de datos.

## Plan de la Fase 1 (aprobado)
0 Cuentas · 1 Esqueleto con diseño Alenda y PWA publicada · 2 Base de datos con permisos por rol y carga de `config_actual.json` · 3 Inicio de sesión · 4 Ajustes · 5 Grupos y horario semanal · 6 Alumnos y ficha · 7 Hoy, pase de lista y notas técnicas · 8 Importación/exportación Excel con columna Grupo · 9 Registro básico de cambios y prueba de los criterios de aceptación.

## Infraestructura (cuentas creadas el 06/12/2026)
- GitHub: `alendagolf/alenda-app` (privado), rama `main`.
- Supabase: organización «Alenda Golf» (Free), proyecto `alenda-app`, región West EU (París, eu-west-3), referencia `jqjowjwnscgyodjxpfss`. RLS automático activado en tablas nuevas; sin acceso automático de la API a tablas nuevas (se concede en cada migración).
- Netlify: proyecto `alenda-app` → https://alenda-app.netlify.app, publica automáticamente cada cambio en `main` (configuración en `netlify.toml`).
- La etiqueta «Powered by Netlify» (proyectos gratuitos creados desde el 19/08/2026) no se puede quitar en el plan gratuito y tapa parte de las pestañas inferiores. Decisión de Juan Pedro: contratar el plan Personal de Netlify (unos 9 $/mes) cuando la app esté terminada; avisarle antes del estreno.
- La red de las sesiones de Claude no llega a `*.netlify.app` ni a la API de Supabase: Juan Pedro comprueba en su móvil y aplica el SQL a mano.

## Base de datos
- Migraciones en `supabase/migrations/`, en orden. Se aplican a mano en Supabase → SQL Editor (cada archivo va en una transacción).
- `..._configuracion_inicial.sql` se genera con `node scripts/generar-semilla.mjs` desde `docs/config_actual.json`; no editarlo a mano. Se puede ejecutar más de una vez.
- Permisos (RLS): sin sesión no se ve nada. Equipo = fila activa en `profesores` enlazada por `user_id`. Ajustes y grupos: los ve el equipo y solo el administrador los cambia. Alumnos y su asignación a grupos: el equipo solo consulta las fichas; el administrador las crea, edita y borra. Excepción fija para Castro (columna `profesores.gestiona_alumnos`, función `app_priv.gestiona_alumnos()`): da de alta alumnos, edita cualquier ficha y los apunta a grupos, pero no borra nada ni saca a nadie de un grupo; el permiso no se cambia desde la app, solo con una migración (decisiones de Juan Pedro, 06/12/2026). Pase de lista: el equipo. Notas técnicas: el equipo las escribe (se firman solas con el profesor que ha iniciado sesión); cada uno borra las suyas y el administrador, cualquiera.
- Acceso: email y contraseña, sin registro público. Juan Pedro crea las cuentas en Supabase (Authentication → Users → Add user, con «Auto Confirm User»). Un trigger enlaza cada cuenta con su fila de `profesores` por email (en los dos sentidos). Sin SMTP propio, Supabase solo envía correos a miembros del equipo de Supabase: las contraseñas olvidadas las restablece el administrador.
- Cuentas actuales: Juan Pedro (admin, su Gmail), Castro (profesor que gestiona alumnos, cuenta creada el 06/12/2026) y «Profesor de prueba» (rol profesor, su Gmail con +profe), ficticio para pruebas; borrarlo al validar la Fase 1.
- Protecciones en la base de datos: siempre queda al menos un administrador activo con cuenta (error `AL001`); un profesor con notas o pases de lista firmados no se borra, se da de baja (`AL002`); niveles y profesores con grupos o alumnos no se borran (claves ajenas).
- Funciones de permisos en el esquema privado `app_priv` (no expuesto en la API).
- Antes de entregar una migración, probarla en un PostgreSQL local con una imitación de `auth` (roles anon/authenticated y `auth.uid()`).

## Estado de la Fase 1
- Pasos 0 a 3 terminados y comprobados por Juan Pedro en su móvil (06/12/2026): registro público desactivado en Supabase y cuentas del administrador y del profesor de prueba creadas.
- Paso 4 (Ajustes) terminado y comprobado en el móvil (06/12/2026): escuela, niveles con indicadores, profesores, periodos y áreas; cada sección se guarda por separado y avisa si sales con cambios sin guardar. Solo el administrador ve la configuración. El cambio de logo desde la app queda para la Fase 2.
- Paso 5 (Grupos) terminado y comprobado en el móvil (06/12/2026): vista por día y horario semanal con horas por profesor; crear, editar y eliminar grupos (solo admin); apuntar alumnos (admin y Castro) y quitarlos (solo admin). Reglas en la app: no se supera el aforo (cuentan solo los alumnos activos), aviso con confirmación si un profesor tiene dos grupos solapados, los profesores de baja no se ofrecen para grupos y sus grupos llevan la etiqueta «Profesor de baja». Sin migración. Los grupos sí pueden ser reales (no son datos de alumnos).
- Paso 6 (Alumnos y ficha) terminado y comprobado en el móvil (06/12/2026), con los 12 alumnos de ejemplo cargados: lista con búsqueda (alumno o tutor, sin tildes), filtros por estado y nivel; ficha con «Datos y familia» (editan admin y Castro; Castro no saca de grupos; solo el admin elimina) y «Seguimiento» (asistencia calculada de los pases de lista, hueco para la evaluación de la Fase 2 y notas técnicas por área). El % de asistencia en la lista queda para el paso 7 (hará falta una vista o función en la base de datos para no descargar todas las asistencias). Migración `..._alumnos_ejemplo.sql`: columna `alumnos.ejemplo` y 12 alumnos inventados; se borran con `supabase/utilidades/borrar_alumnos_ejemplo.sql` (no es una migración) antes de cargar los reales.
- Paso 7 (Hoy, pase de lista y notas técnicas) terminado y comprobado por Juan Pedro en el móvil (06/12/2026), con la migración `..._asistencia.sql` aplicada. «Hoy»: navegación por días, indicadores reales (alumnos activos, ocupación, asistencia de 30 días, lista de espera), «Grupos del día» con estado del pase y filtro «Mis grupos / Todos» (por defecto, los suyos si tiene ese día), y avisos de asistencia (alumnos activos cuyas dos últimas marcas son falta sin justificar, con botón de llamar y enlace a la ficha). Pase de lista en hoja inferior: P/F/J (tocar otra vez quita la marca), «Marcar el resto como presentes», «Clase cancelada» (no cuenta para la asistencia), nota de la sesión, lápiz para nota técnica rápida y confirmación si quedan alumnos sin marcar. Cualquier profesor pasa lista a cualquier grupo; se firma solo. Se puede pasar lista hoy y días pasados, no días futuros. Salen los alumnos activos del grupo y los que ya tengan marca en ese pase. Un pase de 8 alumnos son 5 toques. Migración `..._asistencia.sql`: vistas `asistencia_alumnos` (%, faltas, aviso) y `asistencia_resumen` (30 días), con `security_invoker` (respetan los permisos). La lista de alumnos muestra el % (en rojo si hay aviso).
- Paso 5b.1 (configuración de rotaciones) programado y probado con datos simulados (06/12/2026); Juan Pedro aplicó `..._rotaciones.sql` el 08/12/2026 (profesores con sus días correctos); falta que lo compruebe en el móvil. Cada grupo indica Niños o Adultos (obligatorio al guardar; aviso «Indica niños o adultos» en los que no lo tienen). Ajustes → Profesores: «Rotación de fin de semana» (No / Sáb / Dom / Sáb y dom). Grupos → Horario semanal → «Parejas de rotación semanal» (solo admin crea, intercambia y deshace; función `crear_pareja_rotacion`, todo o nada). El profesor de cada grupo en pareja se calcula por semanas desde `semana_referencia`; «Hoy», «Mis grupos», el pase de lista y las horas por profesor lo usan. Un grupo en pareja no cambia de día ni de hora sin deshacer antes la pareja; si se elimina uno de los dos grupos, la pareja desaparece.

## Paso 5b · Calendario y rotación de fines de semana (acordado el 06/12/2026, va después del paso 5)
- Entre semana Juan Pedro asigna un profesor fijo a cada grupo. Sábado y domingo los grupos rotan de profesor **cada fin de semana**; en la app esos grupos pueden quedar «Sin profesor fijo (rotación)».
- Trabajan solo los profesores necesarios cada día, repartiendo los días de forma equilibrada. Quien trabaja un día, preferiblemente 3 o 4 horas seguidas (lleva varios grupos consecutivos).
- Entran en la rotación Juan Pedro, Castro, Gustavo y Kirstie (Kirstie solo los domingos).
- Cada clase de fin de semana lleva **zona** y **contenido técnico**. Zonas: Campo de prácticas · Zona de approach y putt (hoyo 10) · Zona de putt (putting green grande) · Hoyo 19 (campo corto para jugar). Contenidos: las áreas técnicas salvo «Físico y mental», que es para otro tipo de clases (quizá Competición Plus). Zona de cada contenido (confirmado por Juan Pedro): Swing completo → Campo de prácticas; Juego corto → Zona de approach y putt (hoyo 10); Putt → Zona de putt; Juego en el campo → Hoyo 19; Bunker → Hoyo 19. Dos grupos pueden coincidir en la misma zona a la vez, pero conviene evitarlo (regla flexible).
- Rotación entre semana (aclarada por Juan Pedro, 06/12/2026): martes y viernes hay **dos grupos a la vez** de 17:30 a 18:30 y otros dos de 18:30 a 19:30. Juan Pedro y Castro dan uno cada uno y **cada semana se intercambian los grupos** de esa hora. Idea a proponer en el paso 5b: «parejas de rotación» (dos grupos del mismo día y hora + dos profesores + quién empieza), alternando por semana. Como los grupos son simultáneos, si uno falta el otro no puede cubrirlo: la app debe avisar para buscar sustituto.
- Programación y reparto (decisiones del 06/12/2026): contenidos de la rotación = Swing completo, Juego corto (incluye bunker), Putt y Juego en el campo. Cada grupo es de **Adultos** o de **Niños**; «bloque» = nivel + público (p. ej. Iniciación adultos). Cada semana, todos los grupos de un mismo bloque trabajan el **mismo contenido**, según la **programación** (contenido + metodología/sistema de esa semana; saldrá de los PDF de programas y de US Kids que enviará Juan Pedro). La programación vale para **todos los grupos** (también entre semana); Juan Pedro o Castro pueden quitar un grupo concreto de la programación. En fin de semana, el profesor que lleva un bloque ese día da esa misma clase a todos los grupos del bloque, hora tras hora; los profesores cambian de bloque cada fin de semana. Si (rara vez) hay dos grupos del mismo bloque a la misma hora, hace falta un segundo profesor con el mismo contenido.
- Paso 5b en tres partes: 5b.1 configuración (Adultos/Niños en grupos, días de rotación de cada profesor, parejas de martes y viernes); 5b.2 programación semanal por bloque; 5b.3 calendario, ausencias y cuadrante mensual (compartir por WhatsApp, sin correo).
- Apartado «Calendario» para el equipo: cada profesor ve sus días y marca ausencias del mes siguiente hasta el día 20. El 21 se genera la propuesta, Juan Pedro la revisa hasta el 25 y ese día se le envía a él el cuadrante del mes (él lo reenvía al grupo de profesores). No hace falta enviar correos a cada profesor.

## Orden de trabajo
Fase 1 (equipo) → Fase 2 (evaluación e informes) → Fase 3 (familias e inscripción) → Fase 4 (mejoras). Detalle en la especificación.
