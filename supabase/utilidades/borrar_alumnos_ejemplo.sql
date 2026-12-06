-- =====================================================================
-- Alenda Golf · Borrar los alumnos de ejemplo
-- NO es una migración: ejecutar solo cuando la Fase 1 esté validada, antes de cargar los alumnos reales.
-- Borra los alumnos marcados como «ejemplo» con sus asistencias, notas técnicas y grupos asignados.
-- Los alumnos reales no se tocan.
-- =====================================================================
begin;
delete from public.alumnos where ejemplo;
commit;

-- Comprobación: debe salir 0
select count(*) as alumnos_de_ejemplo_que_quedan from public.alumnos where ejemplo;
