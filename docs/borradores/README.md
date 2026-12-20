# Borradores de texto del Taller

Cada biblioteca tiene una copia de recuperación en localStorage, con clave
`escandador.textDraft.v1.<encodeURIComponent(owner)>`. El dueño sale de
`escandador.poemMemory.activeOwner.v1` cuando se activa la biblioteca.
Sin cuenta se usa `anonymous`. Es texto local sin cifrar, compartido por las
pestañas de ese origen y perfil. No usar este espacio para notas, adjuntos,
preferencias, exportaciones ni sincronización.

- Al editar, `checkpointText` escribe solo `poemKey`, `versionId`, `title` y
  `text`. La obra nueva empieza con identificadores vacíos. El respaldo se
  actualiza con la identidad asignada al guardar por primera vez. Un fallo
  conserva la última copia y el aviso de salida.
- `activateTextDraft` cancela el temporizador al cambiar de dueño, limpia
  el editor y restaura el texto correspondiente sin crear versiones.
- `prepareTextChange` protege Nuevo y el comando prepare-open del puente.
  Espera el guardado y el vaciado de IndexedDB antes de reemplazar el texto.
  La navegación entre paneles conserva el editor montado.
- `confirmTextVersion` retira la copia tras confirmar IndexedDB si sigue
  siendo la misma revisión. El módulo también compara el valor leído para
  evitar borrar cambios de otra pestaña. No hay edición colaborativa.
- Al integrar identidad, conservar la validación de títulos de obras nuevas
  en un único lugar. El nombre automático distingue Nuevo poema, Nuevo poema 2
  y los siguientes según los títulos ya ocupados.
