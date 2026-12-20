# Contexto de navegación del taller

Cada entrada de `history.state.workshop` pertenece a la clave de usuario de `workshopStore`. Al recargar se ignora una entrada ajena. No hay sincronización entre dispositivos ni recuperación de búsquedas abriendo una URL nueva.

- `changed()` agrupa cambios del mismo render. `destination()` decide si cambia el destino. El resto del contexto se reemplaza en la entrada actual.
- `resume(tab)` devuelve `true` si ya atendió una pestaña de Biblioteca. Usarlo para navegación explícita entre pestañas o desde la barra lateral. Las acciones con un objetivo concreto, como **Ver en tabla**, eligen su propio destino. Las marcas de selección siguen siendo comunes entre pestañas.
- `modern.position()` y `modern.restore()` intercambian identificadores de folio, hoja, página, versión y expansión de grupos. La restauración solo previsualiza la versión. El render valida las referencias contra los datos actuales.
- `workshopPanel.read()` expone `document: {key,id}`, `mode`, `focus`, `tab`, `settings` y `query`. Para Notas usar `tab: 'notes'` y emitir `workshop:panel`. El adaptador omite campos adicionales y vacía la consulta en Notas. `workshopPanel.restore()` debe leer el contenido desde su propio almacén. Los formularios abiertos solo se recuperan dentro del documento vivo.

## Evidencia

Las imágenes comparan la ruta real de Biblioteca local en 18279b6 y la rama de contexto, con sesión invitada simulada y poemas ficticios. Ejecutar `scripts/verify-navigation.mjs` con Playwright y Chrome disponible, `BROWSER_CHANNEL=chrome` y `CAPTURES` apuntando al directorio de capturas. El caso `contexto` vuelve de Formato a Tabla tras recargar. Los contornos se agregaron con annotate-screenshots después de la captura.
