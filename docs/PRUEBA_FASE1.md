# Prueba final de la Fase 1 · Alenda Golf

Versión de la app: **0.12 · registro de cambios** (diciembre de 2026). Para el estreno del 2.º trimestre, el **07/01/2027**.

Este documento tiene tres partes:

1. lo que ya se ha probado automáticamente con datos ficticios;
2. la lista para que Juan Pedro lo compruebe en su móvil;
3. lo que falta antes del 07/01/2027.

---

## 1. Pruebas automáticas (datos ficticios)

### 1.1 Pantallas (navegador de iPhone simulado)

| Batería | Comprobaciones | Resultado |
|---|---:|---|
| Ajustes | 40 | Correcto |
| Alumnos y ficha | 37 | Correcto |
| Grupos y horario semanal | 32 | Correcto |
| Hoy, pase de lista y notas técnicas | 61 | Correcto |
| Rotaciones (parejas y fines de semana) | 27 | Correcto |
| Programación semanal | 40 | Correcto |
| Calendario y cuadrante | 53 | Correcto |
| Cuadrante: nadie con el día en su rotación | 4 | Correcto |
| Cuadrante: máximo 4 h seguidas | 11 | Correcto |
| Cuadrante en borrador visto en «Hoy» | 5 | Correcto |
| Alumnos en Excel | 30 | Correcto |
| Registro de cambios | 17 | Correcto |

### 1.2 Permisos en la base de datos, por rol

Se probaron todas las migraciones en un PostgreSQL local. En cada tabla, cada rol intentó ver, crear, cambiar y borrar filas.

| Quién | Resultado |
|---|---|
| **Sin sesión** | No ve ni cambia ninguna tabla ni las vistas de asistencia. No puede ejecutar ninguna función. |
| **Cuenta sin ficha de profesor** (por ejemplo, alguien que consiguiera registrarse) | No ve nada. No crea, cambia ni borra nada. |
| **Profesor** | **Ve:** grupos, alumnos, horarios, programación, el cuadrante publicado (no el borrador) y sus propias ausencias. **Hace:** pasa lista (crea y corrige marcas), escribe notas técnicas y borra solo las suyas, y marca o quita sus ausencias. **No puede:** cambiar ajustes, grupos, alumnos ni fichas de sesión, borrar alumnos ni ver el registro de cambios. |
| **Castro** | Lo mismo que un profesor. **Además:** da de alta y edita alumnos, los apunta a grupos y edita la programación y las fichas de sesión. **No puede:** borrar alumnos, sacar a nadie de un grupo, cambiar ajustes ni ver el registro. |
| **Administrador** | Todo. **Protecciones:** no se puede quedar la escuela sin administrador, y no se borran niveles ni contenidos en uso. **El registro de cambios** lo ve, pero no puede escribirlo, cambiarlo ni borrarlo: lo escribe solo la base de datos. |

### 1.3 Criterios de aceptación de la especificación

| Criterio | Cómo se ha probado | Resultado |
|---|---|---|
| Un profesor entra con su email desde el móvil y ve primero sus grupos del día | Entra el profesor de prueba y «Hoy» se abre en «Mis grupos» porque ese día tiene grupo. El administrador, sin grupos propios, ve «Todos». | Correcto |
| Pasar lista a un grupo de 8 alumnos en menos de 30 segundos | Se necesitan 5 toques: abrir, F, J, «Marcar el resto como presentes» y «Guardar pase». | Correcto |
| La nota técnica rápida aparece al instante en la ficha, en su área | Nota de Putt desde el lápiz del pase. Al abrir la ficha sale en el área Putt, con la fecha y el profesor. | Correcto |
| El horario semanal muestra todos los grupos y las horas de cada profesor | Horario por días con el resumen de horas por profesor y el filtro por profesor. | Correcto |
| El Excel se importa con sus grupos y sin duplicados | Importación de .xlsx, CSV y celdas pegadas. Los repetidos se saltan, los grupos se asignan por día y hora y se respeta el aforo. | Correcto |
| Un profesor no puede cambiar ajustes ni borrar alumnos; el administrador sí | Comprobado en las pantallas (no le salen los botones) y en la base de datos (la base de datos lo rechaza aunque se intente). | Correcto |

---

## 2. Comprobación en el móvil (Juan Pedro)

Marca cada casilla al comprobarlo. Si algo no sale como se describe, haz una captura y envíamela.

### Antes de empezar
- [x] Aplicar en Supabase la migración `20261210100000_registro_cambios.sql` (hecho el 09/12/2026). El resultado final debe ser: `permisos_activados = t`, `reglas = 1`, `disparadores = 7`.
- [ ] Abrir https://alenda-app.netlify.app. En Ajustes, abajo del todo, debe poner «Versión 0.13 · ausencias del equipo». Si pone otra, cierra la app del todo y vuelve a abrirla.

### Criterio 1 · Entrar y ver sus grupos
- [ ] Con la cuenta del **Profesor de prueba**: entrar con email y contraseña.
- [ ] Un día en que ese profesor tenga grupo, «Hoy» se abre en «Mis grupos».
- [ ] Al tocar «Todos» salen los grupos de toda la escuela.

### Criterio 2 · Pase de lista en menos de 30 segundos
- [ ] Abrir un grupo de hoy y marcar dos faltas.
- [ ] Pulsar «Marcar el resto como presentes» y luego «Guardar pase».
- [ ] Cronometrarlo: debe llevar menos de 30 segundos.
- [ ] La tarjeta del grupo pasa a «Lista pasada».

### Criterio 3 · Nota técnica rápida
- [ ] En el pase, tocar el lápiz de un alumno, elegir el área, escribir y pulsar «Guardar nota».
- [ ] Abrir la ficha del alumno → «Seguimiento». La nota está en su área, con la fecha y tu nombre.

### Criterio 4 · Horario semanal
- [ ] Grupos → «Horario semanal»: salen todos los grupos.
- [ ] Salen las horas de cada profesor.
- [ ] El filtro por profesor muestra sus grupos y sus horas.

### Criterio 5 · Excel con grupos y sin duplicados
- [ ] Ajustes → «Alumnos en Excel» → «Descargar plantilla».
- [ ] Rellenar 3 alumnos **inventados**, con la columna Grupo (por ejemplo «Sábado 10:00»).
- [ ] Importar: la revisión muestra 3 nuevos. Al guardar, aparecen en sus grupos.
- [ ] Importar el **mismo** archivo otra vez: salen como «repetidos» y no se crean de nuevo.
- [ ] Borrar a mano esos 3 alumnos de prueba (ficha → «Eliminar alumno»).

### Criterio 6 · Permisos
- [ ] Con el **Profesor de prueba**: en Ajustes no sale la configuración de la escuela.
- [ ] Con el **Profesor de prueba**: en la ficha de un alumno no sale «Eliminar alumno».
- [ ] Con el **Profesor de prueba**: no sale el «Registro de cambios».
- [ ] Con **tu cuenta de administrador**: sale todo.

### Paso 9 · Registro de cambios (solo administrador)
- [ ] Ajustes → «Registro de cambios»: aparece el pase que acabas de hacer («pasó lista a …») y la nota técnica no, porque las notas solo se apuntan si se borran.
- [ ] Corregir una marca de ese pase (por ejemplo, de falta a presente) y guardar. En el registro aparece «cambió la asistencia de … : falta → presente».
- [ ] Pulsar los filtros «Asistencia» y «Fichas y grupos», y elegir un profesor en el desplegable.
- [ ] Al abrir el pase de lista sale «Último guardado: nombre, fecha a las hora» y, debajo, «Cambios de este pase».
- [ ] En la ficha de un alumno editado → «Seguimiento» → «Historial de cambios». Si cambiaste el teléfono, pone «teléfono», pero no el número.

### Pendiente de comprobar de pasos anteriores
- [ ] **5b.2 Programación:** Grupos → «Programación» (calendario de 8 semanas y fichas de sesión).
- [ ] **5b.3 Calendario:** marcar una ausencia en «Mis días».
- [ ] **0.13 Ausencias del equipo:** con el Profesor de prueba, marcar una ausencia; con tu cuenta, en «Mis días» sale el número en ese día, la lista «Ausencias del equipo» y, al tocar el día, «Ese día también falta: …», sin el motivo para los demás.
- [ ] **5b.3 Calendario:** generar la propuesta de enero. Comprobar que nadie tiene más de 4 h seguidas, publicarla y compartirla por WhatsApp.
- [ ] **Paso 8 Excel:** descargar el Excel y el CSV de alumnos y abrirlos en el móvil.

---

## 3. Pendiente antes del 07/01/2027

### Cuentas y equipo
1. ~~**Cuentas de Gustavo y Kirstie**~~: creadas y enlazadas el 10/12/2026.
2. Que cada profesor **instale la app** en su móvil: en el iPhone, Compartir → «Añadir a pantalla de inicio»; en Android, el menú → «Instalar aplicación».

### Protección de datos (obligatorio antes de cargar alumnos reales)
3. ~~Validar los textos con el **responsable del tratamiento**~~: aprobados por el club (Alenda, S.A.) el 10/12/2026. El formulario de inscripción está creado y lo envía Castro a las familias.
   - Falta: que Castro, Gustavo y Kirstie firmen el compromiso de confidencialidad y guardar las hojas firmadas en un sitio cerrado.

### Limpieza de los datos de prueba
4. Borrar los **alumnos de ejemplo** con `supabase/utilidades/borrar_alumnos_ejemplo.sql`, en Supabase → SQL Editor. Vacía también el registro de cambios de las pruebas.
5. Quitar el **Profesor de prueba**:
   - si tiene pases o notas firmados, darlo de baja en Ajustes → Profesores; si no, borrarlo;
   - borrar su cuenta en Supabase → Authentication → Users.

### Datos reales
6. **Cargar el Excel real** de alumnos desde la app: Ajustes → «Alumnos en Excel» → Importar.
   - Revisar los avisos antes de guardar.
   - Los datos reales no pasan por Claude.
7. Comprobar que los grupos y profesores reales están bien:
   - Niños o Adultos en cada grupo;
   - las parejas del martes y el viernes;
   - los días de rotación de cada profesor.
8. **Cuadrante de enero:**
   - regenerarlo con la regla de 4 h;
   - revisar los avisos;
   - publicarlo y enviarlo al grupo de profesores.
9. **Fichas de sesión:**
   - rellenarlas con los PDF de los programas y el material de US Kids;
   - si no da tiempo, la programación funciona igual con los contenidos y las zonas.

### Después del estreno
- Fase 2: evaluaciones trimestrales e informes PDF. Los informes del 2.º trimestre se necesitan a final de marzo.
- El registro de cambios se conserva 12 meses; lo más antiguo se borra solo.
