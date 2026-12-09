/**
 * Lista de ideas/conceptos iniciales (módulo definicionIdeas: enabled si modulos.definicionIdeas === true).
 * Contrato: { enabled(modulos), render(ctx) }.
 * Lee: data.elementosAEvaluar = [{ tipo, idx, nombre }] (lo escribe seleccionEvaluar.html) e imprime TODOS
 * sus elementos (ideas y funciones), con su tipo entre corchetes. Si esa lista no existe o está vacía
 * (p. ej. se usó definicionIdeas SIN exploracionConceptos, flujo que no pasa por seleccionEvaluar), se
 * imprimen las ideas con texto (concepto1..5, vía PFM.elementos.getIdeas) para que la sección no salga vacía.
 * Requiere js/shared/elementos.js cargado antes (ver resultados.html).
 * Textos (i18n/pdf.js): ideas_concepts.
 */
(function (PFM) {
    'use strict';
    PFM.pdf = PFM.pdf || {};
    PFM.pdf.sections = PFM.pdf.sections || {};

    PFM.pdf.sections.ideas = {
        enabled: modulos => modulos.definicionIdeas === true,
        render(ctx) {
            const { doc, data, t, margen } = ctx;

            // 250 => exige 47 mm libres para empezar la sección (título + primeras líneas)
            ctx.ensureSpace(250);
            ctx.sectionTitle(t('ideas_concepts'));

            // Respaldo: sin selección guardada se usan todas las ideas definidas en ideas.html.
            const elementos = (data.elementosAEvaluar && data.elementosAEvaluar.length > 0)
                ? data.elementosAEvaluar
                : PFM.elementos.getIdeas(data);

            elementos.forEach((elem, index) => {
                // Línea "1. [concepto] nombre" en x = margen. El tipo ('concepto' | 'tarea') sale tal cual,
                // sin traducir (no pasa por i18n/pdf.js). CUIDADO: sin ajuste de línea.
                doc.text(`${index + 1}. [${elem.tipo}] ${elem.nombre}`, margen, ctx.y);
                // CONFIGURABLE: interlineado (mm) de la lista
                ctx.y += 10;
                ctx.ensureSpace(280);
            });
            // CONFIGURABLE: espacio (mm) al final de la sección
            ctx.y += 10;
        }
    };
})(window.PFM = window.PFM || {});
