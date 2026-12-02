# Glosario

Kora usa el vocabulario de los colegios de Colombia. Este glosario traduce cada término a su nombre en el código.

| Término | Qué es | En el código |
|---|---|---|
| **Institución educativa / colegio** | Cada cliente de Kora. | `institutions`, `session.institutionId` |
| **Código DANE** | Identificador oficial del colegio (12 dígitos). | `institutions.codigo_dane` |
| **SIEE** | Sistema Institucional de Evaluación de Estudiantes: la escala y las reglas de evaluación que fija cada colegio. | `institutions.escala_*`, `performance_levels` |
| **Decreto 1290 de 2009** | Norma nacional de evaluación: escala de desempeños y comisión de promoción. | `lib/notas/calc.ts`, `features/comision` |
| **Desempeño** | Superior, alto, básico o bajo, según la nota. «Bajo» = perdió. | `desempeno`, `DESEMPENO_LABEL`, `reprueba()` |
| **Año lectivo** | El año escolar (en Colombia, de enero/febrero a noviembre). | `academic_years` |
| **Periodo** | Cada parte del año (3 o 4), con un porcentaje del año. | `periods` |
| **Cierre de periodo** | Coordinación bloquea las notas y publica el boletín. | `periods.cerrado`, `features/periodos` |
| **Grado** | Nivel: prejardín, jardín, transición, 1° a 11° (12° y 13° en ciclos complementarios). | `grade_levels` (código −2 a 13) |
| **Grupo / curso / salón** | Un grado dividido en grupos: 9-A, 9-B. | `groups` |
| **Jornada** | Mañana, tarde, noche, única, fin de semana. | `lib/etiquetas.ts` |
| **Área / asignatura** | Áreas obligatorias (Matemáticas, Humanidades…) y sus asignaturas. | `areas`, `subjects` |
| **Carga académica** | Qué docente dicta qué asignatura en qué grupo y cuántas horas (intensidad horaria). | `teacher_assignments`, `features/carga-academica` |
| **Director(a) de grupo** | Docente responsable de un grupo. | `groups.director_id` |
| **Matrícula** | Inscripción de un estudiante en un grupo de un año. | `enrollments` |
| **Acudiente** | Padre, madre o responsable del estudiante. | `GUARDIAN`, `student_guardians` |
| **Planilla** | Hoja donde el docente califica a un grupo en una asignatura y periodo. | `features/planilla` |
| **Actividades / logros** | Actividades calificables con porcentaje; los logros son las metas del periodo que aparecen en el boletín. | `activities`, `achievements` |
| **Definitiva** | Nota del periodo en una asignatura. | `grades.nota`, `calcularDefinitiva()` |
| **Recuperación** | Nota que reemplaza una perdida, con tope (normalmente 3.0). | `grades.nota_recuperacion` |
| **Fallas** | Horas de inasistencia (justificadas o no). | `grades.fallas`, `attendance_records` |
| **Boletín / informe académico** | Reporte de notas del periodo para la familia. | `features/portal`, `boletin-pdf.tsx` |
| **Corte preventivo** | Foto de las notas a mitad de periodo para alertar a tiempo. | `features/corte` |
| **Consolidado / sábana** | Tabla estudiantes × asignaturas de un curso. | `features/consolidado` |
| **Observador del estudiante** | Registro de anotaciones de convivencia o académicas. | `student_observer` |
| **Situación tipo I, II, III** | Gravedad de una situación de convivencia según la Ley 1620 de 2013. | `situacion_ley1620`, `SITUACION` |
| **Descargos** | Versión del estudiante sobre una anotación. | `student_observer.descargos` |
| **Plan de mejoramiento** | Actividades de recuperación con fecha para quien perdió. | `improvement_plans` |
| **Comisión de evaluación y promoción** | Reunión de fin de año que decide si el estudiante pasa: promovido, promovido con plan o no promovido. | `features/comision` |
| **Promoción** | Pasar al grado siguiente en el año nuevo. | `features/promocion` |
| **Constancia / certificado de estudios** | Documentos que expide la secretaría (matrícula vigente o notas de un año). | `features/certificados` |
| **Membrete / hoja membreteada** | Papel oficial del colegio con su encabezado y pie. | `institution_files` (`MEMBRETE`) |
| **SIMAT** | Sistema de matrícula del Ministerio de Educación. | `features/exportar` |
| **Secretaría** | La secretaría académica del colegio. | rol `ADMIN` |
| **Coordinación** | Coordinación académica: gestiona el año, las notas y la convivencia. | rol `COORDINATOR` |
| **Ley 1581 de 2012** | Protección de datos personales. | `features/privacidad`, `data_consents` |
| **Plan (de Kora)** | Lo que contrató el colegio: módulos, tope de estudiantes, vigencia. | `lib/modulos.ts`, `institutions.modulos` |
| **Operador** | Persona del equipo de Kora con acceso a la consola. | `operators`, `consola/` |
