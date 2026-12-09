/**
 * Plan de acción: aspectos por escrito (Entradas / Funciones / Salidas) y tabla Entrada / Función /
 * Salida del diagrama (módulo diagrama: enabled si modulos.diagrama === true).
 * Contrato: { enabled(modulos), render(ctx) }.
 * Lee (todo lo escribe diagrama.html):
 *   data.diagramaEntradas / diagramaFunciones / diagramaSalidas   aspectos por escrito (se imprimen
 *                         primero, cada uno con su título y partido en líneas; los vacíos se omiten)
 *   data.persona1..50 (entrada), data.tarea1..50 (función), data.salida1..50 (salida)
 *   data.sin_entrada_<n>, sin_salida_<n>, sin_dependencia_<n>   opciones "no aplica" de la fila n:
 *                         en vez de la entrada/salida se imprime "Sin entrada"/"Sin salida" (en gris), y
 *                         bajo la función se añade una línea "Sin dependencia de la función anterior".
 * Textos (i18n/pdf.js): action_plan, diagram_inputs, diagram_functions, diagram_outputs, no_input,
 * no_output, no_dependency.
 * La tabla es SIN líneas ni encabezados: solo texto en 4 columnas de x fijas.
 */
(function (PFM) {
    'use strict';
    PFM.pdf = PFM.pdf || {};
    PFM.pdf.sections = PFM.pdf.sections || {};

    PFM.pdf.sections.planAccion = {
        enabled: modulos => modulos.diagrama === true,
        render(ctx) {
            const { doc, data, t, margen } = ctx;

            // 230 => exige 67 mm libres antes de abrir la sección
            ctx.ensureSpace(230);
            ctx.sectionTitle(t('action_plan'));

            // ----- Aspectos por escrito: Entradas, Funciones y Salidas del proceso -----
            // Cada uno: título en negrita y su texto partido en líneas con splitTextToSize (ancho útil
            // = página - 2 márgenes = 170 mm), porque doc.text no ajusta líneas por sí solo.
            const aspectos = [
                ['diagram_inputs', data.diagramaEntradas],
                ['diagram_functions', data.diagramaFunciones],
                ['diagram_outputs', data.diagramaSalidas]
            ];
            aspectos.forEach(([claveTitulo, texto]) => {
                const contenido = String(texto || '').trim();
                if (!contenido) return;

                // 260 => exige 37 mm libres para el título y las primeras líneas
                ctx.ensureSpace(260);
                // CONFIGURABLE: título de cada aspecto (12 pt, negrita, azul oscuro) y texto (11 pt)
                ctx.style({ size: 12, color: ctx.colores.subtitulo, font: 'bold' });
                doc.text(t(claveTitulo), margen, ctx.y);
                ctx.y += 7;

                ctx.style({ size: 11, color: ctx.colores.negro, font: 'normal' });
                doc.splitTextToSize(contenido, ctx.anchoPagina - 2 * margen).forEach(linea => {
                    ctx.ensureSpace(280);
                    doc.text(linea, margen, ctx.y);
                    // CONFIGURABLE: interlineado (mm) del texto de los aspectos
                    ctx.y += 6;
                });
                // CONFIGURABLE: espacio (mm) entre un aspecto y el siguiente
                ctx.y += 5;
            });

            // ----- Tabla Entrada / Función / Salida -----
            ctx.ensureSpace(260);
            // CONFIGURABLE: 11 pt (un punto menos que el texto base) para que quepan las 3 columnas
            ctx.style({ size: 11, font: 'normal', color: ctx.colores.negro });

            // Posición de cada columna (mm). CONFIGURABLE: espacioCol = ancho de cada columna de texto
            // (32 * 2 = 64 mm); con margen 20: números x=20, entrada x=30, función x=94, salida x=158.
            // CUIDADO: sin ajuste de línea, y la salida empieza en x=158 (quedan 52 mm hasta el borde):
            // un texto de más de ~25 caracteres a 11 pt se sale de la página.
            const espacioCol = 32 * 2;
            const col1 = margen;              // número
            const col2 = col1 + 10;           // entrada
            const col3 = col2 + espacioCol;   // función
            const col4 = col3 + espacioCol;   // salida

            // Texto tenue (gris cursiva) para lo que "no aplica"; vuelve al estilo normal después.
            const textoNoAplica = (texto, x, y) => {
                ctx.style({ size: 10, color: ctx.colores.gris, font: 'italic' });
                doc.text(texto, x, y);
                ctx.style({ size: 11, color: ctx.colores.negro, font: 'normal' });
            };

            // filaNum numera solo las filas impresas (las vacías no dejan hueco).
            // CONFIGURABLE: MAX_FILAS_DIAGRAMA debe coincidir con MAX_FILAS de js/pages/diagrama.js (50);
            // con un tope menor se perderían las filas del final del diagrama.
            const MAX_FILAS_DIAGRAMA = 50;
            let filaNum = 1;
            for (let i = 1; i <= MAX_FILAS_DIAGRAMA; i++) {
                const sinEntrada = data[`sin_entrada_${i}`] === true;
                const sinSalida = data[`sin_salida_${i}`] === true;
                // La primera fila no tiene función anterior: su "sin dependencia" no se imprime
                const sinDependencia = data[`sin_dependencia_${i}`] === true && i > 1;

                // El texto escrito se ignora si la opción "no aplica" está marcada (sigue guardado, pero no existe)
                const persona = sinEntrada ? '' : (data[`persona${i}`] || '');
                const tarea = data[`tarea${i}`] || '';
                const salida = sinSalida ? '' : (data[`salida${i}`] || '');

                if (persona.trim() || tarea.trim() || salida.trim() || sinEntrada || sinSalida || sinDependencia) {
                    // 270 => por fila; deja 27 mm libres al pie (la fila no se corta). Con la línea extra de
                    // "sin dependencia" se pide un poco más de espacio para que no se separe de su fila.
                    ctx.ensureSpace(sinDependencia ? 262 : 270);

                    doc.text(`${filaNum}.`, col1, ctx.y);
                    if (sinEntrada) textoNoAplica(t('no_input'), col2, ctx.y);
                    else doc.text(persona, col2, ctx.y);
                    doc.text(tarea, col3, ctx.y);
                    if (sinSalida) textoNoAplica(t('no_output'), col4, ctx.y);
                    else doc.text(salida, col4, ctx.y);

                    // CONFIGURABLE: altura de fila (mm) de la tabla
                    ctx.y += 8;

                    if (sinDependencia) {
                        // Línea extra bajo la función (columna 3) y un poco más de aire antes de la fila siguiente
                        ctx.y -= 3;
                        textoNoAplica(t('no_dependency'), col3, ctx.y);
                        ctx.y += 8;
                    }
                    filaNum++;
                }
            }
            // CONFIGURABLE: espacio (mm) al final de la sección
            ctx.y += 10;
        }
    };
})(window.PFM = window.PFM || {});
