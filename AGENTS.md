# escandador (Mesa de Poesía)

Escandidor de poesía en español, taller de escritura y biblioteca en Cloudflare Pages (`mesa-de-poesia`) + Pages Functions (`functions/api/*`) + D1 (`escandidor-db` / binding `escandidor_db`), sin bundler.

## Glosario del dominio

- **`application-state.js`:** único dueño del estado mutable en frontend (`editor`, `library`, `auth`, `sync`, `runtime`); no agregar globals mutables en otros módulos.
- **Folios / Biblioteca / Papelera:** gestión de libros/folios y borrado suave (`deleted_poems`, `trash-policy.js`, worker `workers/trash-cleanup.js`).
- **Plica (`user_plica_profiles`):** datos de autoría para concursos (campos personales cifrados; la exportación anónima nunca incluye identidad).

## Errores comunes (evitar)

- **La raíz es contrato público:** `wrangler.jsonc` sirve `.` sin bundler; no mover archivos JS/CSS/HTML de raíz a `src/` o `public/` sin migrar el despliegue.
- **Migraciones D1:** empiezan en `0002` (histórico) y no deben renumerarse ni reescribirse; revisar `wrangler d1 migrations list escandidor-db --remote` antes de aplicar en remoto.
- **Validar antes de publicar:** correr `npm test` y `npm run check`; los comandos remotos de Wrangler modifican producción.
- **Worktrees nuevos:** Wrangler crea estado local en `.wrangler/` (ignorado por Git); nunca commitear secretos ni `.dev.vars`.

## Comandos reales

- Dev local: `npm run dev` (Pages + Functions) o `npm run dev:local`
- Tests y checks: `npm test` y `npm run check`
- Build / deploy: `npm run build` / `npm run deploy` (`deploy:trash-cleanup` para el worker)

## Notas del proyecto

- Leer [ARCHITECTURE.md](./ARCHITECTURE.md) y [OPERATIONS.md](./OPERATIONS.md) antes de tocar estado, D1 o despliegue.
