/**
 * diagrama.html — Diagrama de funciones: filas "Entrada → Función → Salida".
 * Las celdas y las flechas se pueden ocultar con un clic (para presentar el
 * diagrama con partes en blanco).
 *
 * PASO PREVIO: antes de llenar la tabla hay que describir POR ESCRITO tres aspectos generales del
 * proceso: las Entradas, las Funciones y las Salidas (tres textareas). Mientras falte alguno la
 * tabla queda bloqueada (clase .bloqueada + atributo inert + botón "Agregar fila" deshabilitado) y
 * se muestra un aviso. Los tres textos también salen en el PDF (plan-accion.js).
 *
 * OPCIONES POR FILA: bajo cada fila hay tres casillas para los casos en que algo no aplica:
 *   Sin entrada                       la función no tiene entrada (se quita la celda y la flecha de entrada)
 *   Sin salida                        la función no tiene salida (se quita la celda y la flecha de salida)
 *   No depende de la función anterior se quita la flecha vertical que une esta fila con la de arriba
 *                                     (en la fila 1 está deshabilitada: no hay función anterior)
 * Esto NO es lo mismo que ocultar una celda con un clic: ocultar es solo para presentar con huecos y
 * se puede volver a mostrar; "no aplica" significa que ese elemento no existe en el proceso, y así
 * sale en el PDF. Marcar una opción no borra el texto escrito: queda guardado y reaparece si se
 * desmarca.
 *
 * Guarda en projectData:
 *   diagramaEntradas / diagramaFunciones / diagramaSalidas   aspectos por escrito (máx. 300 caracteres)
 *   persona{n}, tarea{n}, salida{n}        entrada, función y salida de la fila n
 *   numeroTareas                           cantidad de filas
 *   sin_entrada_{n} / sin_salida_{n} / sin_dependencia_{n}   true si esa opción está marcada en la fila n
 *   celda_oculta_{tipo}_{n}                true si esa celda está oculta
 *   flecha_vertical_oculta_{n}             true si la flecha entre la fila n y n+1 está oculta
 * Las funciones (tarea{n}) también pueden pasar a seleccionEvaluar.html.
 *
 * DOM que usa (diagrama.html):
 *   #aspectoEntradas / #aspectoFunciones / #aspectoSalidas   textareas de los aspectos por escrito
 *   #aspectosAviso      aviso mientras falte alguno de los tres
 *   #tablaTareas        envoltorio de la tabla (se bloquea / desbloquea)
 *   #tareasBody         <tbody> donde se generan las filas, sus opciones y las flechas verticales
 *   #agregarTareaBtn    botón "+ Agregar fila" (texto traducido por traducirBotonAgregar)
 *   #guardarBtn / #continuarBtn / #anteriorBtn   los conecta PFM.page.init
 *   Clases generadas aquí: tr.fila-principal[data-fila-id], tr.fila-opciones[data-opciones-id],
 *   tr.flecha-vertical-row[data-flecha-id], td.celda-clickable[data-tipo][data-fila],
 *   td.celda-no-aplica, td.flecha-vertical-sin, input.opcion-chk[data-fila][data-opcion],
 *   input.{persona|tarea|salida}-input[data-key], button.btn-eliminar-fila; estados .celda-oculta,
 *   .flecha-vertical-oculta (css/pages/diagrama.css).
 *
 * Claves de projectData: la fila n (1..numeroTareas) usa persona{n}, tarea{n}, salida{n}
 *   (texto SIN trim, máx. 30 caracteres). Las claves celda_oculta_*, flecha_vertical_oculta_* y
 *   sin_* guardan booleanos; ausente/false = normal. tipo puede ser: numero, persona, flecha1,
 *   tarea, flecha2, salida, eliminar (ver TIPOS_CELDA). Ejemplo: celda_oculta_tarea_2 = true.
 *   Las leen seleccionEvaluar.js (tarea{n}, numeroTareas) y js/pdf/sections/plan-accion.js.
 *
 * Flujo: al cargar rellena los aspectos y dibuja numeroTareas filas (mínimo 1) -> cada input guarda al
 * cambiar ('change', al perder foco) y cada clic en celda/flecha/casilla guarda en el momento ->
 * "Agregar fila" añade una fila vacía -> eliminar una fila renumera las siguientes (conservando sus
 * datos y opciones). Guardar/Continuar (guardar) solo vuelcan `data` a localStorage; no hay
 * validación que impida avanzar.
 *
 * Seguridad: el texto del usuario se escapa (escaparHTML) antes de ir a innerHTML al ocultar una celda;
 * los aspectos y el texto de las celdas "no aplica" se escriben con textContent/value.
 * Textos: '👆 Click para mostrar...' y el resto salen de i18n (click_to_show, click_to_show_arrow,
 * diagram_aspects_*, no_input_option, ...).
 * Límite: agregarNuevaFila() no crea más de MAX_FILAS filas.
 */
(function () {
    'use strict';

    const t = PFM.i18n.t;
    const data = PFM.storage.load();
    const tareasBody = document.getElementById('tareasBody');
    const agregarTareaBtn = document.getElementById('agregarTareaBtn');
    const tablaTareas = document.getElementById('tablaTareas');
    const avisoAspectos = document.getElementById('aspectosAviso');

    // CONFIGURABLE: máximo de filas de la tabla. agregarNuevaFila() no crea más, y los bucles de
    // limpieza/renumeración (reconstruirTabla) recorren hasta este número, así que
    // ninguna clave queda sin mover ni borrar. Subirlo no requiere tocar otro archivo
    // (excepto MAX_FILAS_DIAGRAMA en js/pdf/sections/plan-accion.js, que debe coincidir).
    const MAX_FILAS = 50;

    // CONFIGURABLE: longitud máxima de cada aspecto por escrito. El PDF los parte en líneas
    // (splitTextToSize), así que un texto largo solo ocupa más renglones.
    const MAX_ASPECTO = 300;

    // Aspectos por escrito: clave de projectData y id del textarea. CUIDADO: las claves las lee
    // js/pdf/sections/plan-accion.js; renombrarlas dejaría sin esos textos los proyectos ya guardados.
    const ASPECTOS = [
        { clave: 'diagramaEntradas', campo: 'aspectoEntradas' },
        { clave: 'diagramaFunciones', campo: 'aspectoFunciones' },
        { clave: 'diagramaSalidas', campo: 'aspectoSalidas' }
    ];

    // Opciones "no aplica" de cada fila: clave base y texto i18n de su casilla. La clave completa es
    // `${opcion}_${fila}` (ver claveOpcion). CUIDADO: formato leído por plan-accion.js.
    const OPCIONES_FILA = [
        { opcion: 'sin_entrada', texto: 'no_input_option' },
        { opcion: 'sin_salida', texto: 'no_output_option' },
        { opcion: 'sin_dependencia', texto: 'no_dependency_option' }
    ];

    /**
     * Escapa & < > " ' para insertar texto del usuario dentro de innerHTML sin que se interprete como HTML.
     * @param {*} texto  Valor a escapar (se convierte a texto).
     * @returns {string}
     */
    function escaparHTML(texto) {
        return String(texto).replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    }
    /** Columnas de cada fila, en orden. */
    const TIPOS_CELDA = ['numero', 'persona', 'flecha1', 'tarea', 'flecha2', 'salida', 'eliminar'];
    // Nº de columnas de la tabla (= TIPOS_CELDA.length y los <th> de diagrama.html); la fila de
    // flecha vertical y la de opciones ocupan todo el ancho con este colspan. Cambiar columnas implica cambiar ambos.
    const COLSPAN = '7';

    // Nº de filas actuales (también el id de la última fila); se sincroniza con data.numeroTareas
    let contadorFilas = 0;

    // Guarda `data` completo en localStorage (también es la función `save` de PFM.page.init)
    const guardar = () => PFM.storage.save(data);
    // Constructores de claves. CUIDADO: formato leído al repintar; renombrar
    // dejaría ocultos/visibles u opciones de forma inconsistente los proyectos ya guardados.
    const claveOculta = (tipo, fila) => `celda_oculta_${tipo}_${fila}`;
    const claveFlechaOculta = fila => `flecha_vertical_oculta_${fila}`;
    const claveOpcion = (opcion, fila) => `${opcion}_${fila}`;
    /** true si la opción (sin_entrada | sin_salida | sin_dependencia) está marcada en la fila. */
    const opcionMarcada = (opcion, fila) => data[claveOpcion(opcion, fila)] === true;

    // ---------- Aspectos por escrito (Entradas / Funciones / Salidas) ----------

    /** true si los tres aspectos tienen texto (los espacios solos no cuentan). */
    function aspectosCompletos() {
        return ASPECTOS.every(a => String(data[a.clave] || '').trim() !== '');
    }

    /**
     * Bloquea o desbloquea la tabla según los aspectos por escrito. Se llama al cargar, al escribir
     * en cualquiera de los tres campos, al cambiar de idioma (el aviso se traduce) y al importar.
     */
    function actualizarBloqueo() {
        const completos = aspectosCompletos();
        tablaTareas.classList.toggle('bloqueada', !completos);
        // inert: nada dentro de la tabla recibe clic ni foco (el CSS solo atenúa el aspecto)
        if (completos) tablaTareas.removeAttribute('inert');
        else tablaTareas.setAttribute('inert', '');
        agregarTareaBtn.disabled = !completos;
        avisoAspectos.textContent = completos ? '' : t('diagram_aspects_locked');
        avisoAspectos.hidden = completos;
    }

    /** Vuelca a los textareas lo guardado en projectData. */
    function cargarAspectos() {
        ASPECTOS.forEach(({ clave, campo }) => {
            document.getElementById(campo).value = data[clave] || '';
        });
    }

    /** Conecta los textareas: actualizan `data` y el bloqueo al escribir, y guardan al salir del campo. */
    function conectarAspectos() {
        ASPECTOS.forEach(({ clave, campo }) => {
            const campoEl = document.getElementById(campo);
            campoEl.maxLength = MAX_ASPECTO;
            campoEl.addEventListener('input', () => {
                data[clave] = campoEl.value;
                actualizarBloqueo();
            });
            campoEl.addEventListener('change', guardar);
        });
    }

    // ---------- Flechas verticales (entre filas) ----------

    /**
     * Dibuja la flecha vertical según esté oculta o visible (la clase CSS cambia el aspecto).
     * @param {HTMLTableCellElement} celda  td de la flecha.
     * @param {number} fila  Fila de origen (la flecha va entre `fila` y `fila + 1`).
     */
    function pintarFlechaVertical(celda, fila) {
        if (data[claveFlechaOculta(fila)]) {
            celda.className = 'flecha-vertical-oculta';
            celda.innerHTML = `<div class="mensaje-oculto">${escaparHTML(t('click_to_show_arrow'))}</div>`;
        } else {
            celda.className = 'flecha-vertical-clickable';
            celda.innerHTML = '↓';
        }
    }

    /**
     * Añade al final de #tareasBody una fila-separador con la flecha ↓ clicable. Si la fila de abajo
     * tiene marcada "No depende de la función anterior" no hay flecha: solo un aviso tenue.
     * @param {number} filaOrigen  Número de la fila superior; también es el data-flecha-id y el
     *   N de flecha_vertical_oculta_N.
     */
    function agregarFlechaVertical(filaOrigen) {
        const tr = document.createElement('tr');
        tr.className = 'flecha-vertical-row';
        tr.setAttribute('data-flecha-id', filaOrigen);

        const celda = document.createElement('td');
        celda.setAttribute('colspan', COLSPAN);
        celda.setAttribute('data-flecha-id', filaOrigen);

        if (opcionMarcada('sin_dependencia', filaOrigen + 1)) {
            tr.classList.add('flecha-sin-dependencia');
            celda.className = 'flecha-vertical-sin';
            celda.textContent = t('no_dependency_cell');
            tr.appendChild(celda);
            tareasBody.appendChild(tr);
            return;
        }

        pintarFlechaVertical(celda, filaOrigen);

        // Un clic alterna oculta/visible y guarda al instante (no espera al botón Guardar)
        celda.addEventListener('click', function (e) {
            e.stopPropagation();
            data[claveFlechaOculta(filaOrigen)] = !data[claveFlechaOculta(filaOrigen)];
            pintarFlechaVertical(celda, filaOrigen);
            guardar();
        });

        tr.appendChild(celda);
        tareasBody.appendChild(tr);
    }

    // ---------- Celdas ocultables ----------

    /**
     * Texto guía (traducido) del input de cada tipo de celda.
     * @param {string} tipo  'persona' | 'tarea' | 'salida'.
     * @returns {string|undefined} claves i18n enter_responsible / enter_task / enter_salida.
     */
    function placeholderDe(tipo) {
        return { persona: t('enter_responsible'), tarea: t('enter_task'), salida: t('enter_salida') }[tipo];
    }

    /**
     * Crea el <input> de una celda editable y lo conecta para guardar.
     * @param {string} tipo  'persona' | 'tarea' | 'salida'.
     * @param {number} fila  Número de fila.
     * @param {string} valor  Texto inicial.
     * @param {string} placeholder  Texto guía.
     * @returns {HTMLInputElement}
     */
    function crearInput(tipo, fila, valor, placeholder) {
        const input = document.createElement('input');
        input.type = 'text';
        input.value = valor;
        input.placeholder = placeholder;
        // CONFIGURABLE: longitud máxima del texto de cada celda (el diagrama y el PDF
        // plan-accion.js tienen poco ancho; subirla puede desbordar el diseño).
        input.maxLength = 30;
        // data-key = clave de projectData donde se guarda: persona{n} / tarea{n} / salida{n}
        input.setAttribute('data-key', `${tipo}${fila}`);
        input.classList.add(`${tipo}-input`);
        // El aspecto (medidas, colores, hover/foco y el resaltado de la columna Función)
        // lo da css/pages/diagrama.css: `td input[type="text"]` y `.tarea-input`.
        // 'change' se dispara al salir del campo, no en cada tecla
        input.addEventListener('change', function () {
            data[this.getAttribute('data-key')] = this.value;
            guardar();
        });
        return input;
    }

    /**
     * Dibuja el contenido de una celda: oculto (mensaje) o visible (input / texto).
     * @param {HTMLTableCellElement} celda  td a (re)pintar.
     * @param {{tipo:string, fila:number, contenido:string, esInput:boolean, placeholder?:string}} spec
     *   Descripción de la celda; `contenido` es el texto/valor inicial (se captura al crearla).
     * @param {boolean} oculta  true para mostrar solo el aviso "Click para mostrar".
     */
    function pintarCelda(celda, spec, oculta) {
        const { tipo, fila, contenido, esInput, placeholder } = spec;
        celda.classList.toggle('celda-oculta', oculta);

        if (oculta) {
            // HTML por plantilla: el contenido real queda en .contenido-oculto (el CSS lo difumina/
            // oculta) y se añade el aviso. CUIDADO: `contenido` es el valor de cuando se creó la
            // celda, no lo escrito después en el input.
            celda.innerHTML = `
                <div class="contenido-oculto">${escaparHTML(contenido)}</div>
                <div class="mensaje-oculto">${escaparHTML(t('click_to_show'))}</div>
            `;
        } else if (esInput) {
            celda.innerHTML = '';
            celda.appendChild(crearInput(tipo, fila, contenido, placeholder));
        } else {
            celda.innerHTML = escaparHTML(contenido);
            // Flechas horizontales y número de fila: su aspecto está en diagrama.css (.flecha y .celda-numero)
            if (tipo === 'flecha1' || tipo === 'flecha2') {
                celda.classList.add('flecha');
            }
            if (tipo === 'numero') {
                celda.classList.add('celda-numero');
            }
        }
    }

    /**
     * Crea un <td> que alterna entre visible y oculto al hacer clic (para presentar el
     * diagrama con huecos). Estado inicial leído de celda_oculta_{tipo}_{fila}.
     * @param {{tipo:string, fila:number, contenido:string, esInput:boolean, placeholder?:string}} spec
     * @returns {HTMLTableCellElement}
     */
    function crearCeldaOcultable(spec) {
        const { tipo, fila } = spec;
        const celda = document.createElement('td');
        celda.className = 'celda-clickable';
        celda.setAttribute('data-tipo', tipo);
        celda.setAttribute('data-fila', fila);

        pintarCelda(celda, spec, data[claveOculta(tipo, fila)] || false);

        celda.addEventListener('click', function (e) {
            // Clic dentro del input = editar, no alternar ocultación
            if (e.target.tagName === 'INPUT') return;
            const nuevoEstado = !(data[claveOculta(tipo, fila)] || false);
            data[claveOculta(tipo, fila)] = nuevoEstado;
            pintarCelda(celda, spec, nuevoEstado);
            guardar();
        });
        return celda;
    }

    /**
     * Crea la celda de un elemento que "no aplica" (Sin entrada / Sin salida): sin input y sin
     * alternar ocultación. Las celdas de flecha quedan vacías; la de entrada/salida muestra el aviso.
     * @param {string} tipo  'persona' | 'flecha1' | 'flecha2' | 'salida'.
     * @param {number} fila  Número de fila.
     * @param {string} texto  Aviso a mostrar ('' en las flechas).
     * @returns {HTMLTableCellElement}
     */
    function crearCeldaNoAplica(tipo, fila, texto) {
        const celda = document.createElement('td');
        celda.className = 'celda-no-aplica';
        celda.setAttribute('data-tipo', tipo);
        celda.setAttribute('data-fila', fila);
        if (texto) celda.textContent = texto;
        return celda;
    }

    // ---------- Filas ----------

    /**
     * Añade al final de #tareasBody la fila n: número, entrada, →, función, →, salida y el botón de eliminar.
     * Si la fila tiene "Sin entrada" / "Sin salida", esas celdas (y su flecha) se dibujan como "no aplica".
     * @param {number} fila  Número de fila (1..).
     * @param {boolean} esNueva  true = campos vacíos; false = rellena desde projectData.
     */
    function agregarFilaPrincipal(fila, esNueva) {
        const valor = tipo => (esNueva ? '' : (data[`${tipo}${fila}`] || ''));
        const sinEntrada = opcionMarcada('sin_entrada', fila);
        const sinSalida = opcionMarcada('sin_salida', fila);

        const row = document.createElement('tr');
        row.setAttribute('data-fila-id', fila);
        row.className = 'fila-principal';

        // Orden de columnas = TIPOS_CELDA y los <th> de diagrama.html. Solo persona/tarea/salida
        // son editables; las flechas '→' son texto fijo.
        row.appendChild(crearCeldaOcultable({ tipo: 'numero', fila, contenido: fila.toString(), esInput: false }));
        ['persona', 'flecha1', 'tarea', 'flecha2', 'salida'].forEach(tipo => {
            if (sinEntrada && (tipo === 'persona' || tipo === 'flecha1')) {
                row.appendChild(crearCeldaNoAplica(tipo, fila, tipo === 'persona' ? t('no_input_option') : ''));
                return;
            }
            if (sinSalida && (tipo === 'flecha2' || tipo === 'salida')) {
                row.appendChild(crearCeldaNoAplica(tipo, fila, tipo === 'salida' ? t('no_output_option') : ''));
                return;
            }
            const esInput = ['persona', 'tarea', 'salida'].includes(tipo);
            row.appendChild(crearCeldaOcultable({
                tipo,
                fila,
                contenido: esInput ? valor(tipo) : '→',
                esInput,
                placeholder: esInput ? placeholderDe(tipo) : ''
            }));
        });

        const celdaEliminar = document.createElement('td');
        celdaEliminar.setAttribute('data-tipo', 'eliminar');
        celdaEliminar.setAttribute('data-fila', fila);
        const btnEliminar = document.createElement('button');
        btnEliminar.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>';
        btnEliminar.className = 'btn-eliminar-fila';
        btnEliminar.setAttribute('data-id', fila);
        btnEliminar.addEventListener('click', function (e) {
            // La celda 'eliminar' no es ocultable, pero se evita burbujear por si acaso.
            e.stopPropagation();
            eliminarFila(fila);
        });
        celdaEliminar.appendChild(btnEliminar);
        row.appendChild(celdaEliminar);

        tareasBody.appendChild(row);
    }

    /**
     * Añade bajo la fila `fila` su fila de opciones: tres casillas (Sin entrada, Sin salida, No depende
     * de la función anterior). Al marcar/desmarcar una se guarda al instante y se redibuja la tabla
     * (las celdas afectadas cambian); el foco vuelve a la casilla pulsada.
     * @param {number} fila  Número de fila (1..).
     */
    function agregarFilaOpciones(fila) {
        const tr = document.createElement('tr');
        tr.className = 'fila-opciones';
        tr.setAttribute('data-opciones-id', fila);

        const td = document.createElement('td');
        td.setAttribute('colspan', COLSPAN);
        const contenedor = document.createElement('div');
        contenedor.className = 'opciones-fila';

        OPCIONES_FILA.forEach(({ opcion, texto }) => {
            // La primera fila no tiene función anterior: su casilla de dependencia no se puede marcar.
            const deshabilitada = opcion === 'sin_dependencia' && fila === 1;

            const etiqueta = document.createElement('label');
            etiqueta.className = 'opcion-fila' + (deshabilitada ? ' deshabilitada' : '');
            if (deshabilitada) etiqueta.title = t('no_dependency_first');

            const chk = document.createElement('input');
            chk.type = 'checkbox';
            chk.className = 'opcion-chk';
            chk.setAttribute('data-fila', fila);
            chk.setAttribute('data-opcion', opcion);
            chk.checked = !deshabilitada && opcionMarcada(opcion, fila);
            chk.disabled = deshabilitada;
            chk.addEventListener('change', () => alCambiarOpcion(opcion, fila, chk.checked));

            const span = document.createElement('span');
            span.textContent = t(texto);

            etiqueta.appendChild(chk);
            etiqueta.appendChild(span);
            contenedor.appendChild(etiqueta);
        });

        td.appendChild(contenedor);
        tr.appendChild(td);
        tareasBody.appendChild(tr);
    }

    /**
     * Marca o desmarca una opción de fila, guarda y redibuja. No se borra el texto escrito en la celda
     * (persona{n} / salida{n}): reaparece si la opción se desmarca.
     * @param {string} opcion  'sin_entrada' | 'sin_salida' | 'sin_dependencia'.
     * @param {number} fila  Fila donde se cambió.
     * @param {boolean} marcada  Nuevo estado.
     */
    function alCambiarOpcion(opcion, fila, marcada) {
        if (marcada) data[claveOpcion(opcion, fila)] = true;
        else delete data[claveOpcion(opcion, fila)];
        guardar();
        cargarFilasGuardadas();
        const casilla = document.querySelector(`.opcion-chk[data-fila="${fila}"][data-opcion="${opcion}"]`);
        if (casilla) casilla.focus();
    }

    /**
     * Añade una fila completa al final: flecha vertical de enlace con la anterior (si no es la
     * primera), la fila principal y su fila de opciones.
     * @param {number} fila  Número de fila (1..).
     * @param {boolean} esNueva  true = campos vacíos; false = rellena desde projectData.
     */
    function agregarFila(fila, esNueva) {
        if (fila > 1) agregarFlechaVertical(fila - 1);
        agregarFilaPrincipal(fila, esNueva);
        agregarFilaOpciones(fila);
    }

    /** Dibuja todas las filas guardadas (al menos una). */
    function cargarFilasGuardadas() {
        tareasBody.innerHTML = '';
        // CONFIGURABLE: nº de filas inicial si no hay datos guardados (1 = una fila vacía).
        const numFilas = data.numeroTareas || 1;
        contadorFilas = numFilas;

        for (let i = 1; i <= numFilas; i++) agregarFila(i, false);
    }

    /** Botón "+ Agregar fila": añade una fila vacía al final y guarda numeroTareas. */
    function agregarNuevaFila() {
        // Tope de filas (MAX_FILAS): evita crear filas cuyas claves los bucles de borrado no alcanzan
        if (contadorFilas >= MAX_FILAS) return;
        contadorFilas++;
        agregarFila(contadorFilas, true);
        data.numeroTareas = contadorFilas;
        guardar();
    }

    // ---------- Eliminar y renumerar ----------

    /** Borra todos los datos guardados de la fila n (textos, celdas ocultas, opciones y flecha vertical). */
    function borrarDatosDeFila(n) {
        delete data[`persona${n}`];
        delete data[`tarea${n}`];
        delete data[`salida${n}`];
        TIPOS_CELDA.forEach(tipo => delete data[claveOculta(tipo, n)]);
        OPCIONES_FILA.forEach(({ opcion }) => delete data[claveOpcion(opcion, n)]);
        delete data[claveFlechaOculta(n)];
    }

    /**
     * Elimina la fila n y renumera las siguientes conservando sus datos.
     * CUIDADO: aquí NO se mueven los datos de las filas de abajo; reconstruirTabla los lee por el id
     * VIEJO de cada fila que queda en pantalla (data-fila-id) y los reescribe ya renumerados. Moverlos
     * antes (como hacía la versión anterior) hacía que las filas siguientes se leyeran vacías y se
     * perdieran al borrar una fila intermedia.
     * @param {number} fila  Número de la fila a borrar.
     */
    function eliminarFila(fila) {
        const row = document.querySelector(`tr.fila-principal[data-fila-id="${fila}"]`);
        if (!row) return;

        row.remove();
        // Su fila de opciones también sale; las flechas se redibujan completas en reconstruirTabla
        const opciones = document.querySelector(`tr.fila-opciones[data-opciones-id="${fila}"]`);
        if (opciones) opciones.remove();

        reconstruirTabla();
        guardar();
    }

    /** Vuelve a numerar y a dibujar las filas que quedan en pantalla. */
    function reconstruirTabla() {
        const filasRestantes = document.querySelectorAll('tr.fila-principal');

        // Si se borró la última fila, se reinicia a una fila vacía (nunca queda la tabla sin filas)
        if (filasRestantes.length === 0) {
            contadorFilas = 1;
            data.numeroTareas = 1;
            for (let i = 1; i <= MAX_FILAS; i++) borrarDatosDeFila(i);
            guardar();
            cargarFilasGuardadas();
            return;
        }

        // 1) Copia en memoria el contenido de cada fila restante según su id viejo (en orden de pantalla)
        const filasData = [];
        filasRestantes.forEach(fila => {
            const oldId = parseInt(fila.getAttribute('data-fila-id'), 10);
            const info = {
                persona: data[`persona${oldId}`] || '',
                tarea: data[`tarea${oldId}`] || '',
                salida: data[`salida${oldId}`] || '',
                celdasOcultas: {},
                opciones: {},
                // La flecha vertical que une esta fila con la de arriba es la de id (oldId - 1)
                flechaOculta: data[claveFlechaOculta(oldId - 1)] === true
            };
            TIPOS_CELDA.forEach(tipo => {
                if (data[claveOculta(tipo, oldId)]) info.celdasOcultas[tipo] = true;
            });
            OPCIONES_FILA.forEach(({ opcion }) => {
                if (opcionMarcada(opcion, oldId)) info.opciones[opcion] = true;
            });
            filasData.push(info);
        });

        // 2) Limpia tabla y claves, 3) reescribe todo con ids consecutivos 1..N y redibuja
        tareasBody.innerHTML = '';
        for (let i = 1; i <= MAX_FILAS; i++) borrarDatosDeFila(i);

        contadorFilas = filasData.length;
        data.numeroTareas = contadorFilas;

        filasData.forEach((info, i) => {
            const nuevoId = i + 1;
            // Los textos vacíos no se guardan (así no quedan claves '' en projectData)
            if (info.persona) data[`persona${nuevoId}`] = info.persona;
            if (info.tarea) data[`tarea${nuevoId}`] = info.tarea;
            if (info.salida) data[`salida${nuevoId}`] = info.salida;
            Object.keys(info.celdasOcultas).forEach(tipo => {
                data[claveOculta(tipo, nuevoId)] = true;
            });
            Object.keys(info.opciones).forEach(opcion => {
                // La fila 1 no tiene función anterior: su "sin dependencia" ya no tiene sentido
                if (opcion === 'sin_dependencia' && nuevoId === 1) return;
                data[claveOpcion(opcion, nuevoId)] = true;
            });
            if (info.flechaOculta && nuevoId > 1) data[claveFlechaOculta(nuevoId - 1)] = true;
        });

        for (let nuevoId = 1; nuevoId <= filasData.length; nuevoId++) agregarFila(nuevoId, false);

        guardar();
    }

    // ---------- Textos dependientes del idioma ----------

    /** Escribe el texto traducido del botón "+ Agregar fila" (clave i18n add_row). */
    function traducirBotonAgregar() {
        agregarTareaBtn.innerHTML = `+ ${t('add_row')}`;
    }

    /**
     * Reemplaza el diagrama por el proceso que dictó el asistente de IA (PFM.page.importText).
     * Formato (TABULADOR):
     *   DIAGRAMA_V1
     *   entradas<TAB><texto>          (opcional) aspecto por escrito: Entradas del proceso
     *   funciones<TAB><texto>         (opcional) aspecto por escrito: Funciones del proceso
     *   salidas<TAB><texto>           (opcional) aspecto por escrito: Salidas del proceso
     *   fila<TAB><entrada><TAB><función><TAB><salida>[<TAB><opciones>]   una línea por paso, en orden
     * `opciones` (opcional) es una lista separada por comas con sin_entrada, sin_salida y/o
     * sin_dependencia (esta última se ignora en el primer paso). Cada texto de paso se recorta a 30
     * caracteres (maxLength de los campos) y los aspectos a MAX_ASPECTO; se admiten hasta MAX_FILAS
     * pasos. Las líneas de aspectos que no vengan conservan lo que ya había escrito. Sustituye TODAS
     * las filas actuales (y sus celdas ocultas). Guarda de inmediato.
     * @param {string} texto contenido del bloque [ARCHIVO_TXT].
     */
    function aplicarContenidoTXT(texto) {
        const pasos = [];
        const aspectos = {};
        const claveDeAspecto = { entradas: 'diagramaEntradas', funciones: 'diagramaFunciones', salidas: 'diagramaSalidas' };
        PFM.fileIO.contentLines(texto, 'DIAGRAMA').forEach(linea => {
            const campos = linea.split('\t');
            const clave = (campos[0] || '').trim().toLowerCase();

            if (Object.prototype.hasOwnProperty.call(claveDeAspecto, clave)) {
                const valor = (campos[1] || '').trim().slice(0, MAX_ASPECTO);
                if (valor) aspectos[claveDeAspecto[clave]] = valor;
                return;
            }
            if (clave !== 'fila') return;

            const cortar = v => (v || '').trim().slice(0, 30);
            const paso = { persona: cortar(campos[1]), tarea: cortar(campos[2]), salida: cortar(campos[3]), opciones: [] };
            // Solo se aceptan las tres opciones conocidas; cualquier otra palabra se ignora
            (campos[4] || '').split(',').map(o => o.trim().toLowerCase()).forEach(o => {
                if (OPCIONES_FILA.some(def => def.opcion === o) && !paso.opciones.includes(o)) paso.opciones.push(o);
            });
            if (paso.persona || paso.tarea || paso.salida || paso.opciones.length) pasos.push(paso);
        });
        if (pasos.length === 0 && Object.keys(aspectos).length === 0) return;

        Object.assign(data, aspectos);
        cargarAspectos();
        actualizarBloqueo();

        if (pasos.length > 0) {
            for (let i = 1; i <= MAX_FILAS; i++) borrarDatosDeFila(i);
            pasos.slice(0, MAX_FILAS).forEach((paso, i) => {
                const n = i + 1;
                if (paso.persona) data[`persona${n}`] = paso.persona;
                if (paso.tarea) data[`tarea${n}`] = paso.tarea;
                if (paso.salida) data[`salida${n}`] = paso.salida;
                paso.opciones.forEach(opcion => {
                    if (opcion === 'sin_dependencia' && n === 1) return;
                    data[claveOpcion(opcion, n)] = true;
                });
            });
            data.numeroTareas = Math.min(pasos.length, MAX_FILAS);
            cargarFilasGuardadas();
        }
        guardar();
    }

    document.addEventListener('DOMContentLoaded', function () {
        PFM.page.init({
            page: 'diagrama.html',
            save: guardar,
            // Tras cambiar de idioma se redibuja todo para actualizar los placeholders y avisos
            onLanguageChange: function () {
                traducirBotonAgregar();
                actualizarBloqueo();
                cargarFilasGuardadas();
            }
        });

        cargarAspectos();
        conectarAspectos();
        cargarFilasGuardadas();
        traducirBotonAgregar();
        actualizarBloqueo();
        agregarTareaBtn.addEventListener('click', agregarNuevaFila);

        PFM.page.importText = aplicarContenidoTXT; // lo usa el asistente de IA
    });
})();
