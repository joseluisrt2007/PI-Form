# Arquitectura de Py-Form-Manager Web

Aplicación web **estática** (HTML + CSS + JavaScript puro). No necesita servidor, ni
Node, ni compilación: se abre haciendo doble clic en `index.html` (protocolo `file://`).
Por eso **no se usan módulos ES** (`import/export`, que el navegador bloquea en `file://`):
cada archivo JS se carga con `<script>` clásico y se comunica mediante el objeto global `PFM`.

## Estructura

```
index.html … resultados.html   12 páginas (en la raíz: las URLs no cambian)
css/
  base.css                     estilos comunes a todas las páginas (variables, cabecera, botones…)
  pages/<pagina>.css           solo lo específico de cada página
  components/asistente.css     panel del asistente IA (necesidades, ideas, evaluacion)
i18n/
  es.js / en.js                textos de la interfaz (PFM.translations.es / .en) – 179 claves cada uno
  pdf.js                       textos del informe PDF (PFM.pdfStrings)
  resultados.js                textos propios de la página resultados (PFM.resultadosStrings)
js/
  core/                        infraestructura común
    i18n.js      PFM.i18n      t(), setLanguage(), applyTranslations() (atributos data-i18n)
    storage.js   PFM.storage   load()/save()/ensure() de localStorage['projectData']
    html.js      PFM.html      escape(): úsalo para todo texto de usuario que vaya en innerHTML/atributos
    theme.js     PFM.theme     tema claro/oscuro
    flow.js      PFM.flow      navegación dinámica (FLOW_STEPS)
    page.js      PFM.page      init(): idioma, tema, nombre de proyecto, Guardar/Continuar/Regreso
    file-io.js   PFM.fileIO    descargar/leer archivos .txt
  shared/                      lógica usada por varias páginas (elementos.js, scoring.js)
  pages/<pagina>.js            lógica de cada página (una IIFE que corre en DOMContentLoaded)
  features/assistant.js        asistente IA (lee data-page del <script>)
  pdf/                         generador del informe PDF (jsPDF)
    context.js  report.js  grupos.js  evaluacion-elementos.js
    sections/*.js              una sección del informe por archivo
api/assistant.js               función serverless (Vercel, Gemini). Solo el asistente la usa.
docs/                          esta documentación
```

## Orden de carga de scripts (importante)

Como no hay `import`, **el orden de los `<script>` es la gestión de dependencias**.
Todas las páginas siguen el mismo patrón (cada archivo asume que los anteriores ya cargaron):

1. `i18n/es.js`, `i18n/en.js`
2. `js/core/i18n.js`, `storage.js`, `html.js`, `theme.js`, `flow.js`, `page.js`
3. (si aplica) `js/core/file-io.js`, `js/shared/*.js`
4. `js/pages/<pagina>.js`
5. (si aplica) `js/features/assistant.js` con `data-page="<pagina>"`

`resultados.html` además carga jsPDF (CDN, en `<head>`), `i18n/pdf.js`, `i18n/resultados.js`,
`js/pdf/*` y todas las secciones **antes** de `js/pdf/report.js`.

Cada módulo tiene la forma:

```js
(function (PFM) {
  'use strict';
  PFM.miModulo = { ... };
})(window.PFM = window.PFM || {});
```

## Estado del proyecto (localStorage)

Todo vive en `localStorage['projectData']` (JSON plano). Fuera de él solo hay
preferencias: `theme` (`light`/`dark`) y `preferredLanguage` (`es`/`en`).
**No renombres estas claves**: rompería los proyectos ya guardados en los navegadores.

| Clave(s) | Contenido | Página que la escribe |
|---|---|---|
| `projectName`, `projectDescription`, `modulosSeleccionados` | datos generales y módulos elegidos | descripcion |
| `criterioN`, `pesoN`, `numCriterios` | criterios y pesos | necesidades |
| `conceptoN` | ideas | ideas |
| `eval_<tipo>_<idx>_crit<n>`, `eval_resultado_<tipo>_<idx>` | calificaciones y resultado de cada idea | evaluacion |
| `personaN`, `salidaN`, `tareaN` | diagrama de entradas/salidas y funciones | diagrama |
| `diagramaEntradas`, `diagramaFunciones`, `diagramaSalidas` | aspectos por escrito (máx. 300 caracteres) que se llenan ANTES de la tabla; mientras falte alguno la tabla está bloqueada; salen en el PDF | diagrama |
| `sin_entrada_<n>`, `sin_salida_<n>`, `sin_dependencia_<n>` | `true` si en la fila n no aplica la entrada, la salida o la dependencia de la función anterior (no borran el texto escrito; el PDF y el diagrama las muestran como "Sin ...") | diagrama |
| `elementosAEvaluar` | ideas/funciones elegidas para explorar (`[{idx,nombre,tipo}]`) | seleccionEvaluar |
| `pos_<tipo>_<idx>_<fila>` | opciones de morfología | morfologia |
| `fila_grupo_<tipo>_<idx>_colK` | NÚMERO de fila (1..3) elegida por concepto formado; leer con `PFM.elementos.getOpcionElegida` (formato antiguo `pastel_grupo_*` = texto, se migra solo) | gc1 |
| `ca1..ca15` (concepto n, criterio k → `ca{(n-1)*5+k}`), `resultado4..6` (conceptos formados 1..3), `calculadoFormado1..3` | evaluación de conceptos formados | evalConceptos |
| `sevN`, `ocuN`, `riesgoN`, `fallaPotencialN`, `efectoN`, `accionTomN`, `accionRealN`, `responsableN`, `fechaN`, `fechaCellN`, `numeroPrevenciones`, `numeroTareas` | prevención de riesgos | prevenir |

## Cómo se hace…

**Agregar una página al flujo:** crea `nueva.html` (copia una existente), `css/pages/nueva.css`,
`js/pages/nueva.js` (usa `PFM.page.init({...})`) y añade una fila a `FLOW_STEPS` en `js/core/flow.js`.

**Agregar una sección al PDF:** crea `js/pdf/sections/<nombre>.js` con
`PFM.pdf.sections.<nombre> = { enabled(modulos), render(ctx) }`, cárgalo en `resultados.html`
antes de `report.js` y añade `'<nombre>'` a `ORDEN` en `js/pdf/report.js`.

**Agregar un texto de ayuda a una página:** copia el bloque `<p class="ayuda-pagina">` de cualquier página (justo bajo el `<h1>`), con dos líneas: «¿Qué estás haciendo?» y «¿Qué debes hacer?». Los textos van en `i18n/es.js` y `i18n/en.js` como `help_<pagina>_what` y `help_<pagina>_do` (las etiquetas son `help_what_label` y `help_do_label`). Usa los mismos nombres que muestra la interfaz (Necesidad, Prioridad, Concepto N…). El estilo está en `css/base.css` (`.ayuda-pagina`).

**Agregar/cambiar un texto:** añade la clave en `i18n/es.js` **y** `i18n/en.js`; en HTML usa
`data-i18n="clave"`, en JS `PFM.i18n.t('clave')`. Para el PDF: `i18n/pdf.js`.

**Cambiar estilos comunes:** `css/base.css`. Estilos de una sola página: `css/pages/<pagina>.css`.
(Nota: `base.css` se carga primero; las páginas pueden sobrescribirlo. Desde esta versión incluye también los componentes compartidos de la cabecera y los botones: `.language-selector`, `.theme-toggle`, `.btn-primary`, `.btn-secondary`, `.btn-file-action`, `.btn-calc`, con sus variantes oscuras y responsive. CUIDADO: cambiar un valor ahí afecta a todas las páginas que no lo sobrescriban.)

**Asistente IA:** ver `ASISTENTE_IA_SETUP.md`. Solo funciona desplegado en Vercel; el resto de la
app funciona sin servidor.

**Dictado por voz (asistente):** el botón 🎤 de `js/features/assistant.js` usa el reconocimiento de voz del navegador (Web Speech API). Solo Chrome/Edge (no Firefox) y con la página en HTTPS (Vercel) o `localhost`; el texto dictado se escribe en el cuadro para revisarlo y enviarlo. El idioma de reconocimiento sale de `VOZ_LOCALES` (es-MX / en-US). Textos en `i18n/es.js` y `en.js` (claves `assistant_mic*`, `assistant_voice_*`); estilo en `css/components/asistente.css` (`.asistente-mic`). `api/assistant.js` añade a cada prompt una nota (`TEXTOS[lang].notaVoz`) para tolerar dictado sin puntuación.

**Audio adjunto (asistente):** el botón 📎 de `js/features/assistant.js` adjunta una grabación (mp3, wav, aac/m4a, ogg/opus, flac, aiff; máximo 3 MB, `MAX_AUDIO_BYTES`). Se envía en base64 como `audio: { mimeType, data }` en la petición; `api/assistant.js` lo valida (`TIPOS_AUDIO`, `MAX_AUDIO_BASE64`, HTTP 400 si no cuadra) y lo añade como `inline_data` al último mensaje del usuario para que Gemini lo escuche. El historial guarda solo el texto y el nombre del archivo; el audio viaja una sola vez. El audio se envía a Google (Gemini) y el chat lo avisa. Límite práctico por el tope de ~4.5 MB que Vercel pone al cuerpo de la petición. Textos: claves `assistant_attach` y `assistant_audio_*` en `i18n/es.js` y `en.js`.

**Asistente en todas las páginas de captura:** el widget (`js/features/assistant.js`, `data-page="<página>"`) está en necesidades, ideas, evaluacion, descripcion, seleccionEvaluar, diagrama, morfologia, gc1, evalConceptos y prevenir. La idea: la persona puede contar todo su negocio (texto, micrófono o audio) en cualquier página, y el prompt de esa página (`api/assistant.js`, `PROMPTS_PAGINAS_ES/EN`) le ordena al modelo extraer SOLO lo que la página pide e ignorar el resto. El modelo responde con un bloque `[ARCHIVO_TXT]` con cabecera propia (`DESCRIPCION_V1`, `SELECCION_EVALUAR_V1`, `DIAGRAMA_V1`, `MORFOLOGIA_V1`, `GC1_V1`, `EVAL_CONCEPTOS_V1`, `PREVENIR_V1`) que el `aplicarContenidoTXT` de `js/pages/<página>.js` valida (solo claves y rangos que existen en la página), vuelca al formulario, vuelve a dibujar y guarda; se registra como `PFM.page.importText`. Los datos reales que el modelo necesita (ideas, opciones, criterios, mejor concepto, fecha de hoy) viajan en `context.lineas` (`CONTEXTOS_POR_LINEAS` en el widget; el servidor los pone donde el prompt tiene `{contextoGeneral}`, con tope `MAX_LINEAS_CONTEXTO`). Comportamiento de cada importador: descripcion y seleccionEvaluar cambian solo lo que viene; diagrama REEMPLAZA todas las filas; morfologia, gc1 y evalConceptos escriben solo las celdas indicadas; prevenir sobrescribe la tabla n con los campos con valor (y crea las que falten). Para añadir una página: prompt es/en, entrada en `CONTEXTOS_POR_LINEAS` si necesita datos, `assistant_greeting_<página>` en es.js/en.js, `PFM.page.importText` en la página, y en el HTML `css/components/asistente.css`, `js/core/file-io.js` y `<script src="js/features/assistant.js" data-page="...">` después del script de la página.

## Convención de comentarios (cómo leer el código)

Todo el código (JS, CSS y HTML) está comentado en español. Cada archivo empieza con una cabecera
que dice qué hace, qué expone, de qué depende y qué claves de `projectData` usa. Dos etiquetas
permiten encontrar rápido lo importante (búscalas con el buscador del editor o `grep -rn`):

- `CONFIGURABLE:` valor que se puede cambiar a propósito (límites, colores, tamaños, claves, URLs,
  modelo de IA…), con el efecto y los otros archivos que hay que cambiar a la vez.
- `CUIDADO:` algo frágil (ids que usa JS, orden de scripts, dependencias entre archivos) o un
  problema conocido que no se corrigió.

Ejemplos: `grep -rn "CONFIGURABLE" js/` · `grep -rn "CUIDADO (problema conocido)" .`
Al agregar código nuevo, mantén esta convención. Todo texto escrito por el usuario que se inserte en
`innerHTML` o en un atributo debe pasar por `PFM.html.escape()`.

## Cómo probar

Abrir `index.html` en el navegador y recorrer el flujo. No hay suite de pruebas automáticas;
esta reorganización se verificó con Playwright comparando capturas, `localStorage`, PDF
generado y estilos computados contra la versión original.

**Tema corporativo:** `css/corporate.css` es una capa que se carga como ÚLTIMA hoja de estilos en las 12 páginas y sobrescribe a `base.css`, `css/pages/*.css` y `css/components/asistente.css`: paleta (variables de tema claro y oscuro), tipografía IBM Plex Sans (enlace a Google Fonts en cada HTML), cabecera baja con el título a la izquierda, títulos alineados a la izquierda con línea fina, esquinas de 4 a 6 px, tablas con encabezado en mayúsculas pequeñas y botones planos. Los iconos son SVG en el código (`js/core/theme.js`, `js/features/assistant.js`, `diagrama.js`, `prevenir.js`, `seleccionEvaluar.js`), sin emojis ni banderas. Para volver al aspecto anterior basta quitar el `<link>` de `corporate.css`. Para cambiar colores o el radio de esquina, editar solo las variables del principio de ese archivo.
