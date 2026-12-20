# Identidad de poemas y títulos

La clave de almacenamiento de la obra (local o de servidor) y los identificadores de sus versiones son estables. Biblioteca usa el identificador de presentación y traduce a sourceKey para el editor. Las notas, los folios, la posición y los marcadores deben referirse a identificadores. Renombrar actualiza poemTitle en las versiones sin recrearlas. Los colores heredados por título siguen su ruta de actualización existente.

El editor solo escribe sobre una obra si la clave y la versión cargada siguen juntas. Un borrador nuevo o recuperado sin ese par debe conservar su texto y elegir un título libre antes de guardarse. El rechazo no cambia la clave ni selecciona otra obra. Si se recupera un borrador vinculado, hay que restaurar el par original. La recuperación del borrador corresponde a 03.

La comparación usa poemTitleKey (NFC, minúsculas en español, sin espacios extremos y con espacios internos consecutivos reducidos a uno). Se mantienen las tildes. Los títulos vacíos y las variantes de «Sin título» se rechazan.

En la importación revisada, una coincidencia se muestra como destino y varias requieren elegirlo. Se vuelve a comprobar la clave y el título antes de escribir. Las entradas repetidas para un título nuevo comparten la clave creada en esa importación.

El evento escandidor:poem-renamed usa la última versión manual para actualizar la obra vinculada sin activar compresión. Si el servidor devuelve 404, la actualización queda pendiente y no se reintenta como creación. Las obras locales sin vínculo usan el título vigente al sincronizarse por primera vez.

## Verificación

Con Playwright disponible y Chromium instalado, ejecutar node scripts/verify-identity-rename.mjs. BROWSER_CHANNEL permite elegir chrome y CAPTURES indica una carpeta opcional para los PNG. La prueba usa la interfaz del Taller con API anónima simulada y datos ficticios locales, compara los historiales completos y recorre Atrás, Adelante y recarga en dos tamaños.
