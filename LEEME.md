# Robi Escuela

Robi Escuela es un asistente con inteligencia artificial para aprender y evaluar, de prekínder a 4.º medio y en cualquier asignatura. Tiene tres modos de uso:

- **Profesores:** crean actividades (evaluar, practicar o tarea), las comparten con un QR y reciben los resultados en **su propio Google Sheets**.
- **Estudiantes:** abren la actividad con el QR o el enlace y conversan con Robi por voz, escribiendo o tocando opciones. No necesitan cuenta.
- **Apoderados:** practican en casa con sus hijos e hijas. Lo que hacen **queda en su dispositivo**.

La interfaz cambia según la edad:

| Tramo | Cómo se ve Robi |
|---|---|
| Prekínder y kínder | Robi grande, voz, opciones grandes con dibujos (emoji), pictogramas. Casi sin texto. |
| 1.º a 4.º básico | Robi grande, frases cortas con letra grande, voz y opciones. |
| 5.º a 8.º básico | Robi mediano, conversación escrita al lado, esquemas y gráficos. |
| 1.º a 4.º medio | Avatar pequeño e interfaz tipo chat, con esquemas, gráficos y tablas. |

### Ingresar con su correo (lo más fácil)

Los profesores ya no necesitan configurar Google Sheets: en **Soy profesor o profesora** escriben su correo, reciben un código de 6 números y entran. Robi Escuela les crea su planilla de resultados (en la carpeta «Robi Escuela - Profesores» del Drive que administra el servidor) y se la comparte a su correo. Pueden entrar desde cualquier dispositivo con el mismo correo y sus cursos y actividades se traen solos.

El servidor es el Apps Script de quien administra Robi Escuela en el colegio. Para aceptar solo correos del colegio, cambie en el código `DOMINIOS_PERMITIDOS = 'sucolegio.cl'`. La IA de todos los profesores usa la clave de Gemini de ese servidor: revise sus límites de uso.

**Novedades:** pestaña **Biblioteca** (actividades compartidas entre profesores), **👥 Compartir curso** con otro docente (por ejemplo PIE), **resumen semanal** y **aviso cuando todo el curso termina** por correo (se activan o desactivan en Ajustes), **cerrar sesión en todos los dispositivos**, y para el administrador una pestaña **Administración** con los profesores registrados, su uso de IA, límite diario por profesor, dominios permitidos y bloqueo de acceso. Después de actualizar el código, ejecute una vez la función `autorizar` en Apps Script para dar los permisos y programar el resumen semanal.

La opción de conectar una planilla propia sigue disponible en Ajustes → «Opción avanzada».

### Novedades de la versión 2

- **Cursos:** cree cada curso una vez, con los códigos de sus estudiantes, y elíjalo al crear actividades.
- **Seguimiento:** la trayectoria de cada estudiante en todas las actividades, con gráfico y resumen opcional de la IA.
- **Resultados:** exportar a Excel, informe del curso con promedios por pregunta y gráfico, e informes individuales para imprimir o guardar en PDF.
- **En vivo:** durante la clase vea quién va respondiendo, quién terminó y quién está pidiendo muchos apoyos.
- **Dibujo o foto:** el estudiante puede responder dibujando en la pantalla o fotografiando su cuaderno. Las imágenes se guardan en su Google Drive.
- **Accesibilidad (botón «Aa»):** letra grande, alto contraste, voz más lenta, subtítulos, menos movimiento y voz silenciada.
- **Idiomas:** criollo haitiano, francés, inglés y portugués. Usted ve las respuestas traducidas al español.
- **Motivación para los más pequeños:** estrellas y un álbum de stickers, sin rankings ni comparaciones entre estudiantes.
- **Apoderados:** varios hijos o hijas en el mismo dispositivo, y un enlace del curso con los temas que usted sugiere.
- **Errores frecuentes (IA):** en Resultados, la IA agrupa las respuestas del curso (sin códigos ni nombres), muestra las ideas erróneas que se repiten y sugiere qué reforzar en la próxima clase. El análisis se incluye en el informe del curso.
- **Objetivos de Aprendizaje (OA):** cada actividad puede llevar su OA; «✨ Sugerir OA» propone OA del currículum nacional (verifíquelos en curriculumnacional.cl). Seguimiento muestra el avance del curso por OA.
- **Compartir con colegas:** en Compartir, «Enlace para colegas» entrega una copia de la actividad (sin estudiantes ni resultados) que el colega adapta y guarda en su propia planilla.
- **⚡ Ticket de salida:** 3 preguntas rápidas (recordar, comprender, aplicar) para el cierre de la clase, creadas por la IA con un clic.
- **📽️ Modo proyector:** Robi en grande en la pizarra conversando con todo el curso; el botón 🎲 elige al azar quién responde, sin repetir.
- **Explica tu proyecto:** modo nuevo para Tecnología y otras asignaturas. El estudiante fotografía su circuito, pieza 3D, programa o maqueta, y Robi le pide que explique cómo funciona y por qué tomó sus decisiones.
- **🧩 Informe PIE:** resultados solo de los estudiantes con perfil de apoyo, para trabajar con el equipo PIE.
- **📨 Enlace para la familia:** desde la revisión de cada estudiante, un enlace con lo que respondió, los niveles, lo que logró y su mensaje, en lenguaje simple. No muestra el código ni el perfil de apoyo.
- **¿Mejoró el curso?:** en Seguimiento, si un OA se trabajó en dos o más actividades, un gráfico compara el nivel del curso de la primera a la última.
- **Cambiar la clave docente** desde Ajustes, sin entrar a Apps Script.
- **🏫 Classroom:** en Compartir, publique el enlace de la actividad en Google Classroom.
- **Voz natural en criollo haitiano** generada con Gemini (si falla, Robi usa la voz del navegador).
- **Primeros pasos y 📘 Guía para colegas:** una lista que marca su avance y una guía imprimible para que otros profesores lo instalen solos.

- **🎬 Datos de demostración:** un curso y tres actividades de ejemplo con resultados ficticios, para presentar Robi Escuela sin usar datos reales (Actividades → Datos de demostración; se quitan con el mismo botón).
- **📄 Carta para familias:** en Cursos, una carta de información y autorización lista para imprimir, con el nombre de su colegio.
- **Privacidad y uso de datos:** explicación breve al pie de la página de inicio.
- **Tema Holograma:** botón «Tema» en el inicio y en el panel docente: interfaz oscura tipo HUD de ciencia ficción, con anillos animados alrededor de Robi. Se guarda en cada dispositivo y respeta la opción «Menos movimiento».
- **Más estable con muchos estudiantes:** si Gemini está ocupado o llega al límite por minuto, Robi espera y reintenta solo.

> Las funciones de clave docente y voz haitiana requieren el código de Apps Script de esta versión (actualícelo e implemente una **Nueva versión**).

> **Si ya tenía la versión 1:** copie el código nuevo (Ajustes y guía → Copiar el código), péguelo en Apps Script reemplazando el anterior, conserve sus claves y vaya a **Implementar → Gestionar implementaciones → Editar → Versión: Nueva versión**. Google le pedirá un permiso nuevo para Drive: sirve para guardar los dibujos y fotos de los estudiantes.

---

## 1. Publicar Robi Escuela (una vez por colegio)

Para que funcione con Google Sheets, Robi Escuela debe estar en un sitio web propio. Puede publicarse gratis en **GitHub Pages**:

1. Cree una cuenta en github.com (si no tiene).
2. Cree un repositorio nuevo, por ejemplo `robi-escuela`, de tipo **Public**.
3. Presione **Add file → Upload files** y suba **todos** los archivos de esta carpeta (`index.html`, `manifest.webmanifest`, `sw.js`, los íconos y este `LEEME.md`).
4. Vaya a **Settings → Pages**. En «Branch», elija **main** y la carpeta **/ (root)**, y guarde.
5. En un par de minutos su sitio estará en `https://SU-USUARIO.github.io/robi-escuela/`. Ese es el enlace que usarán profesores, estudiantes y apoderados.

> La vista previa dentro de Claude sirve para probar y crear actividades con la IA de Claude, pero **no puede conectarse a Google Sheets**. Para el uso real, utilice el sitio publicado.

## 2. Profesor: conectar su Google Sheets (5 minutos, una vez)

1. Cree una planilla nueva en Google Sheets.
2. En la planilla, abra **Extensiones → Apps Script**, borre lo que aparece y pegue el código. Lo encuentra en Robi Escuela, en **Ajustes y guía → Copiar el código**, y también en el archivo `Codigo.gs` de esta carpeta.
3. En las primeras líneas del código, complete dos datos:
   - `CLAVE_GEMINI`: su clave gratuita de https://aistudio.google.com/apikey
   - `CLAVE_DOCENTE`: una clave que usted invente; protege sus resultados.
4. Guarde y luego vaya a **Implementar → Nueva implementación → Aplicación web**. Configure **Ejecutar como: Yo** y **Quién tiene acceso: Cualquier usuario**. Autorice los permisos.
5. Copie la **URL de la aplicación web** (termina en `/exec`) y péguela en Robi Escuela, en **Ajustes y guía**, junto con su clave docente. Presione **Probar conexión**.

Su planilla tendrá tres hojas que se crean solas:
- **Resultados:** una fila por cada estudiante que termina una actividad.
- **Actividades:** las actividades que usted crea.
- **Cursos:** sus cursos, con los códigos y los temas sugeridos para la casa.

Los dibujos y fotos de los estudiantes se guardan en la carpeta **Robi Escuela - imágenes** de su Google Drive.

**Su clave de Gemini queda guardada en su planilla**, no en los dispositivos de los estudiantes. El código además limita el uso (300 consultas cada 10 minutos) para cuidar su cuota.

## 3. Profesor: crear, compartir y revisar

1. **Nueva actividad:** escriba el título, la asignatura, el curso y el modo:
   - **Evaluar:** preguntas con un criterio de rúbrica cada una. Robi lee la pregunta, escucha, hace como máximo una repregunta y **nunca pone nota**.
   - **Practicar:** Robi funciona como tutor. Explica, pregunta, da pistas y muestra esquemas, gráficos o imágenes cuando ayudan.
   - **Tarea:** igual que las anteriores, pero para hacer en casa (con fecha de entrega opcional).
2. **✨ Generar con IA:** crea preguntas, criterios y apoyos visuales a partir del objetivo. **Revíselas y ajústelas: la IA propone, usted decide.**
3. **Curso o estudiantes:** elija uno de sus cursos (pestaña **Cursos**) o escriba los códigos. Un código por línea, **sin nombres**, y si corresponde el perfil de apoyo (`cea` = condición del espectro autista, `dislexia`, `tdah`, `tdl`) y el idioma (`ht` criollo haitiano, `fr`, `en`, `pt`). Ejemplo: `5A-07 tdl ht`. En prekínder y kínder, cada código recibe un animal para que el niño lo reconozca sin leer. El botón **Generar códigos** crea códigos a partir de su lista e imprime una hoja con la correspondencia para usted; los nombres no se guardan.
   - **Responder con dibujo o foto:** permitido o no, según la actividad.
4. **Compartir:** muestre el QR en la pizarra, imprímalo o envíe el enlace.
5. **En vivo:** en Resultados, presione **🟢 En vivo** mientras sus estudiantes responden.
6. **Resultados:** vea lo que respondió cada estudiante (con la traducción y el dibujo si corresponde) y qué apoyos usó, asigne el nivel de la rúbrica (4 a 1) y escriba una retroalimentación. Todo se guarda en su planilla. Exporte a Excel o CSV, o imprima el informe del curso y los informes individuales (también puede guardarlos como PDF desde la ventana de impresión).
7. **Seguimiento:** elija un curso para ver la trayectoria de cada estudiante en todas sus actividades.
8. **Enlace para apoderados:** en Cursos, cada curso tiene un enlace y un QR para las familias. Las conecta con la IA del colegio y les muestra sus temas sugeridos.

## 4. Apoderados

1. Abra el **enlace del curso** que le envió el profesor (o abra Robi Escuela y elija **Soy apoderado o apoderada**).
2. Escriba un apodo (no hace falta el nombre real), el curso y, si corresponde, el apoyo que necesita. Con **＋ Otro hijo o hija** puede agregar a más niños.
3. Si no usó el enlace del curso, para la IA use el **enlace de IA del colegio** (la URL `/exec` que comparta el profesor) o su propia clave de Gemini.
4. Escriba el tema que están viendo en clases y presione **Empezar con Robi**.
5. Al terminar verá qué logró, qué conviene reforzar y una idea para practicar en casa. **Esto queda solo en su dispositivo.**
6. Si el profesor envió una **tarea**, pegue el enlace en «Tarea del profesor». Esa sí llega al profesor, porque es una actividad suya.

## Privacidad

- Se usan **códigos**, no nombres.
- A la IA nunca se le envía el código del estudiante ni su diagnóstico, solo los apoyos que necesita.
- No se guardan audios. Los dibujos y fotos van solo a la carpeta de Drive del profesor; pida a los estudiantes que no fotografíen rostros.
- Las estrellas y stickers quedan en el dispositivo y no se comparan entre estudiantes.
- Las imágenes generadas siguen una instrucción fija: dibujos educativos aptos para niños, sin personas reales ni texto.
- Los resultados quedan en la planilla de cada profesor; el colegio decide quién tiene acceso.
- Pida el consentimiento de las familias antes de usar Robi con estudiantes.

## Si algo no funciona

- **«No se pudo conectar»:** revise que la implementación diga «Cualquier usuario» y que la URL termine en `/exec`. Si cambia el código, use **Implementar → Gestionar implementaciones → Editar → Nueva versión**.
- **No aparecen imágenes:** su clave de Gemini puede no tener acceso al modelo de imágenes (`gemini-3.1-flash-image`). En ese caso Robi muestra la descripción del dibujo. También puede desactivar las imágenes en la actividad.
- **Robi no escucha:** el reconocimiento de voz funciona mejor en Chrome o Edge. El estudiante siempre puede escribir o tocar opciones.
- **Sin internet al terminar:** las respuestas quedan guardadas en el dispositivo y se envían solas cuando vuelve la conexión.

## Respaldo de IA gratuito (opcional)

Si la cuota diaria de Gemini se agota, Robi pasa solo a Groq, luego a Cerebras y luego a Mistral (solo texto; las imágenes y la voz siguen con Gemini).

1. Cree una clave gratuita en cada servicio que quiera usar:
   - Groq: https://console.groq.com/keys
   - Cerebras: https://cloud.cerebras.ai (sección API Keys)
   - Mistral: https://console.mistral.ai/api-keys
2. En Apps Script, pegue cada clave en `CLAVE_GROQ`, `CLAVE_CEREBRAS` y `CLAVE_MISTRAL`. Las que deje sin completar se saltan.
3. Guarde y ejecute la función `probarIA` para comprobar cuáles responden (resultado en «Registro de ejecución»).
4. Implementar → Gestionar implementaciones → Editar → Versión nueva → Implementar.

Los estudiantes ven el aviso de no escribir datos personales bajo el cuadro de respuesta.

## Versión 11: más motivación y más herramientas

**Estudiantes**
- **Mi Robi:** monedas al terminar actividades (máximo 4 premiadas al día), racha de días de clases seguidos (sábados y domingos no la cortan) y tienda con colores, accesorios, ojos y fondos. Algunos objetos solo se desbloquean con racha.
- **Insignias:** primera actividad, rachas, dibujos, idiomas, juego en vivo y una por cada OA logrado (cuando el docente revisa y el nivel promedio es 3 o más).
- **Repaso inteligente:** lo que costó (pistas, respuesta incorrecta o nivel 1-2) vuelve a los 3 días hábiles.
- **Practicar otra vez** al terminar. Se registra como «práctica extra» y no cuenta para la nota.
- **Sin internet:** la actividad abierta antes queda guardada y las respuestas se envían al volver la conexión.

**Profesores**
- **Notas de 1,0 a 7,0** con exigencia de 50, 60 o 70 % y Excel para el libro de clases.
- **📝 Word:** prueba imprimible con pauta de corrección.
- **🎚️ 3 niveles** (base, apoyo, desafío). En el curso, escriba `apoyo` o `desafio` junto al código.
- **📄 Desde PDF o foto:** Robi crea las preguntas a partir del material.
- **🎮 Juego en vivo** con alternativas, PIN y QR para el proyector.
- **Alertas tempranas** y racha de cada estudiante en Seguimiento.

**Familias, dirección y UTP**
- **📣 Comunicados** con traducción y confirmación de lectura (por código del estudiante).
- **📅 Entrevistas:** el docente define su horario; la familia reserva con el enlace del curso y ambos reciben un correo.
- **Cobertura curricular:** plan anual de OA por curso y vista del colegio en Administración.

## Versión 13: actividades listas

- **172 actividades de práctica** de prekínder a 4.º medio, 2 por asignatura y nivel, alineadas con las Bases Curriculares. Cada una trae su objetivo y 3 preguntas con lo que se espera.
- **Estudiantes:** *Soy estudiante → Practicar por mi cuenta*. Eligen curso y asignatura y entran con un apodo. Ganan monedas y racha en su dispositivo, y no necesitan el enlace del profesor. Estas prácticas no llegan al profesor.
- **Familias:** ya no necesitan enlace ni clave. Por defecto usan «Robi del colegio» y ven *Actividades listas* según el curso de su hijo o hija.
- **Profesores:** en *Biblioteca → Actividades listas de Robi* pueden probarlas o copiarlas para adaptarlas y ver los resultados.
- **Límite de la práctica libre:** 3000 usos de IA al día en total para todo el colegio (`LIMITE_IA_LIBRE_DIA`, o la propiedad `limiteLibre`), para que no se agote la cuota de los profesores.

## Versión 14: más tiempo para enseñar

- **Revisión asistida con IA:** en *Revisar*, el botón «✨ Sugerir niveles con IA» propone el nivel de cada respuesta con una justificación. En Resultados, «✨ Revisar pendientes con IA» lo hace con todas las pendientes; usted elige qué guardar.
- **Corregir la prueba impresa con una foto:** al crear la prueba en Word, Robi guarda la pauta. Luego, en «📷 Corregir prueba», se fotografía la hoja de respuesta: Robi lee las marcas, usted agrega los puntajes de los demás ítems y se guardan la nota y el puntaje.
- **Informe de avance (Word, formato del colegio):** en Seguimiento, con el porcentaje de Logrado, En proceso e Inicial por actividad, el análisis cualitativo y las decisiones pedagógicas.
- **🗓️ Planificar clase:** planificación con inicio, desarrollo, cierre y DUA en Word, más un ticket de salida listo en Robi.
- **📖 Lectura en voz alta:** mide palabras por minuto, precisión y palabras difíciles. Usa micrófono en Chrome o Edge; si no hay micrófono, un adulto marca los errores.
- **📝 Ensayos tipo SIMCE y PAES:** preguntas originales por eje, con corrección automática y explicaciones. También hay un ensayo rápido en la práctica libre.
- **🔗 Práctica libre del curso:** con el enlace del curso, la práctica del estudiante llega al profesor y sus monedas lo siguen en cualquier dispositivo.
- **Pictogramas ARASAAC:** apoyo visual y agenda visual. Se activan solos con el perfil CEA y en prekínder y kínder, o en el panel de accesibilidad.

## Versión 15: piloto seguro

- **💬 Reportar un problema o sugerencia:** botón flotante. Llega al correo del dueño y a la hoja «Comentarios» de la planilla principal, con la pantalla y el tipo de dispositivo. Sin datos de estudiantes.
- **💾 Respaldo:** en Ajustes, descargar todo (actividades, cursos y resultados) o restaurar desde un archivo. Las claves no se incluyen.
- **🔒 Privacidad y familias** (en cada curso):
  - Borrar los datos de un estudiante: resultados, dibujos y fotos, monedas, reservas y autorización. Queda anotado en «Registro de borrados».
  - Ver y registrar autorizaciones, en línea o en papel.
- **🗓️ Borrado automático al cierre del año:** en Administración. Borra los resultados de años anteriores de todos los profesores en la fecha que se elija.
- **🎯 Reto semanal del curso:** meta colectiva configurable al editar el curso. Si el curso la cumple, todos ganan 20 monedas y una insignia.
- **🤔 Pregúntale a Robi:** ayuda con tareas (también con foto) que guía con pistas sin dar la respuesta. Está en la práctica libre y en la vista de apoderados.
- **🔔 Avisos al correo:** las familias se suscriben con el enlace del curso. Les llegan los comunicados y los avisos de actividades («📣 Avisar a familias»). Gmail permite cerca de 100 correos al día.
