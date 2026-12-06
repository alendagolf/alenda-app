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

## Orden de trabajo
Fase 1 (equipo) → Fase 2 (evaluación e informes) → Fase 3 (familias e inscripción) → Fase 4 (mejoras). Detalle en la especificación.
