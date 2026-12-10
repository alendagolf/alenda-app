/**
 * Alenda Golf · Crea el formulario de Google de inscripción para las familias.
 *
 * Cómo usarlo (una sola vez):
 *   1. Revisa los datos de abajo (ya están los del club; el enlace a la política es opcional).
 *   2. En https://script.google.com → «Nuevo proyecto», borra lo que haya, pega este texto y pulsa «Guardar».
 *   3. Pulsa «Ejecutar» y acepta los permisos (es tu propio programa).
 *   4. Abajo, en «Registro de ejecución», salen los enlaces: el del formulario para las familias,
 *      el de edición y el de la hoja de respuestas.
 *
 * Los títulos de las preguntas están elegidos para que la app reconozca sola cada columna
 * al importar el Excel de respuestas (Ajustes → Alumnos en Excel → Importar). No los cambies.
 */

// ── Datos del responsable del tratamiento (el club; Alenda Golf es su escuela) ─────────────
const RESPONSABLE = 'Alenda, S.A.';
const NIF = 'A03694098';
const DIRECCION = 'Avda. del Mediterráneo, n.º 52, 03670 Monforte del Cid (Alicante)';
const EMAIL_PROTECCION_DATOS = 'castro@alendagolf.com';
const ENLACE_POLITICA = '';  // Enlace a la política de privacidad publicada (web o documento); vacío = no se muestra
const TRIMESTRE = '2.º trimestre 2026-2027';

// Grupos tal como están en la app (Grupos → Horario semanal, 10/12/2026). Si creas o cambias un grupo,
// cambia también esta lista (o la pregunta en el formulario ya creado). Escribe día, hora, nivel y público
// igual que en la app: así cada respuesta cae en su grupo al importar.
const HORARIOS = [
  'Martes 17:30 · Competición plus · Niños',
  'Martes 18:30 · Competición plus · Niños',
  'Miércoles 17:30 · Competición · Niños',
  'Miércoles 18:30 · Competición · Niños',
  'Viernes 17:30 · Competición · Niños',
  'Viernes 17:30 · Intermedio · Niños',
  'Viernes 18:30 · Competición · Niños',
  'Viernes 18:30 · Intermedio · Niños',
  'Sábado 09:00 · Iniciación · Adultos',
  'Sábado 10:00 · Iniciación · Adultos',
  'Sábado 10:00 · Intermedio · Adultos',
  'Sábado 11:00 · Intermedio · Adultos',
  'Sábado 11:00 · Intermedio · Niños',
  'Sábado 12:00 · Intermedio · Adultos',
  'Sábado 12:00 · Intermedio · Niños',
  'Sábado 13:00 · Intermedio · Niños',
  'Domingo 10:00 · Iniciación · Niños',
  'Domingo 10:00 · Intermedio · Adultos',
  'Domingo 11:00 · Intermedio · Niños',
  'Domingo 11:00 · Intermedio · Adultos',
  'Domingo 11:00 · Iniciación · Adultos',
  'Domingo 12:00 · Intermedio · Niños',
  'Domingo 12:00 · Iniciación · Adultos',
];
// ─────────────────────────────────────────────────────────────────────────────────────────

function crearFormulario() {
  const form = FormApp.create(`Alenda Golf · Inscripción ${TRIMESTRE}`);
  form.setDescription(
    'Rellena un formulario por cada alumno o alumna. Lleva unos 3 minutos.\n\n' +
    'Con estos datos organizamos los grupos, el seguimiento de cada alumno y los avisos a las familias. ' +
    'Si tienes varios hijos en la escuela, envía un formulario por cada uno.'
  );
  form.setConfirmationMessage('¡Gracias! Hemos recibido la inscripción. Si necesitas cambiar algo, escríbenos a ' + EMAIL_PROTECCION_DATOS + '.');
  form.setAllowResponseEdits(false);
  form.setShowLinkToRespondAgain(true);   // para inscribir a otro hermano

  // ── Alumno ──
  form.addSectionHeaderItem().setTitle('Alumno o alumna');
  form.addTextItem().setTitle('Nombre').setHelpText('Nombre del alumno o alumna').setRequired(true);
  form.addTextItem().setTitle('Apellidos').setRequired(true);
  form.addDateItem().setTitle('Fecha de nacimiento').setRequired(true);
  form.addCheckboxItem().setTitle('Día y hora de clase')
    .setHelpText('Marca todas las clases a las que va. Si tu clase no aparece o no sabes cuál es, escríbelo en «Otro» (por ejemplo, «Jueves 18:00» o «No lo sé») y la escuela te la confirmará.')
    .setChoiceValues(HORARIOS).showOtherOption(true).setRequired(true);

  // ── Familia ──
  form.addSectionHeaderItem().setTitle('Familia y contacto')
    .setHelpText('Si el alumno es mayor de edad, pon sus propios datos y deja en blanco «Padre, madre o tutor legal».');
  form.addTextItem().setTitle('Padre, madre o tutor legal').setHelpText('Nombre y apellidos');
  form.addTextItem().setTitle('Teléfono de contacto').setRequired(true)
    .setValidation(FormApp.createTextValidation().requireTextMatchesPattern('^\\+?[0-9 ]{9,16}$')
      .setHelpText('Escribe un teléfono válido, por ejemplo 600 123 456').build());
  form.addTextItem().setTitle('Correo electrónico').setRequired(true)
    .setValidation(FormApp.createTextValidation().requireTextIsEmail().setHelpText('Escribe un correo válido').build());
  form.addTextItem().setTitle('Contacto de emergencia')
    .setHelpText('Nombre y teléfono de otra persona a la que llamar si no os localizamos (opcional)');

  // ── Salud ──
  form.addSectionHeaderItem().setTitle('Información médica (solo lo imprescindible)')
    .setHelpText('Indica solo lo que el profesor necesita saber para actuar en clase: alergias graves (por ejemplo, a picaduras), ' +
      'asma con inhalador, diabetes, epilepsia, problemas de corazón, medicación de rescate o lesiones que obliguen a adaptar el entrenamiento. ' +
      'No hace falta enviar diagnósticos ni informes.');
  form.addParagraphTextItem().setTitle('Alergias o información médica relevante');
  form.addCheckboxItem().setTitle('Consentimiento para la información médica')
    .setHelpText('Márcalo solo si has escrito algo en la pregunta anterior.')
    .setChoiceValues(['Autorizo a la escuela a registrar esta información médica, solo para atender al alumno en clase y en caso de urgencia']);

  // ── Imagen ──
  form.addMultipleChoiceItem().setTitle('Autorización de imagen')
    .setHelpText('¿Autorizas a la escuela a hacer fotos y vídeos del alumno para el análisis técnico del swing, ' +
      'el grupo privado de las familias, la web y las redes sociales de la escuela? Nunca se publica el nombre completo de un menor junto a su imagen. ' +
      'Puedes retirar la autorización cuando quieras. No autorizar no afecta a la plaza.')
    .setChoiceValues(['Sí, autorizo', 'No autorizo']).setRequired(true);

  form.addParagraphTextItem().setTitle('Observaciones para el profesor')
    .setHelpText('Solo lo necesario para las clases (por ejemplo, si juega con palos de zurdo). Opcional.');

  // ── Protección de datos (primera capa) ──
  form.addSectionHeaderItem().setTitle('Protección de datos')
    .setHelpText(
      `Responsable: ${RESPONSABLE}, NIF ${NIF}, ${DIRECCION}.\n` +
      'Finalidad: gestionar la inscripción y las clases de golf, el seguimiento deportivo del alumno (asistencia, notas técnicas, evaluaciones e informes) y las comunicaciones con la familia.\n' +
      'Legitimación: ejecución del contrato de enseñanza; consentimiento para la imagen y la información médica.\n' +
      'Destinatarios: no se ceden datos a terceros, salvo obligación legal. Proveedores tecnológicos con contrato de encargo del tratamiento (entre ellos, Google para este formulario).\n' +
      `Derechos: acceso, rectificación, supresión, oposición, limitación y portabilidad, en ${EMAIL_PROTECCION_DATOS}.` +
      (ENLACE_POLITICA ? `\nInformación adicional: ${ENLACE_POLITICA}` : `\nInformación adicional: pídela en ${EMAIL_PROTECCION_DATOS}.`)
    );
  form.addCheckboxItem().setTitle('Declaración y protección de datos').setRequired(true)
    .setChoiceValues(['He leído la información sobre protección de datos. Declaro que soy el padre, la madre o el tutor legal del alumno, o el propio alumno si es mayor de edad, y que los datos son ciertos.']);

  // ── Hoja de respuestas ──
  const hoja = SpreadsheetApp.create(`Alenda Golf · Respuestas inscripción ${TRIMESTRE}`);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, hoja.getId());

  Logger.log('ENLACE PARA LAS FAMILIAS (el que envía Castro): ' + form.getPublishedUrl());
  Logger.log('Editar el formulario: ' + form.getEditUrl());
  Logger.log('Hoja de respuestas: ' + hoja.getUrl());
}
