import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { analyzeLine, findAutomaticTriphthongBreaks } from '../analyzer.js';

const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const publishedDate = '2026-11-27';

const poems = JSON.parse(await readFile(resolve(process.cwd(), 'scripts/classic-poems-verified.json'), 'utf8'));

function parseSyneresisMap(pairs = []) {
  const map = {};
  for (const key of pairs) {
    const [w, b] = String(key).split(':').map(Number);
    if (!Number.isInteger(w) || !Number.isInteger(b)) continue;
    map[w] ??= [];
    map[w].push(b);
  }
  return map;
}

function buildVerifiedRows(poem) {
  const rawLines = poem.text.split('\n');
  const rows = [];
  const exactSinalefaOverrides = { ...(poem.sinalefaOverrides || {}) };
  let verseNum = 0;

  rawLines.forEach((raw, lineIndex) => {
    if (!raw.trim()) return;
    verseNum += 1;
    const synPairs = poem.syneresisOverrides?.[lineIndex] || [];
    const synMap = parseSyneresisMap(synPairs);
    const analysis = Object.keys(synMap).length ? analyzeLine(raw, { syneresis: synMap }) : analyzeLine(raw);

    const active = analysis.boundaries.map((b) => {
      const key = `${lineIndex}:${b.index}`;
      if (Object.hasOwn(poem.sinalefaOverrides || {}, key)) {
        return { ...b, active: Boolean(poem.sinalefaOverrides[key]) };
      }
      return { ...b, active: b.candidate && !b.blockedByHemistich };
    });
    for (const bIdx of findAutomaticTriphthongBreaks(analysis, active)) {
      const key = `${lineIndex}:${bIdx}`;
      if (!Object.hasOwn(poem.sinalefaOverrides || {}, key)) {
        active[bIdx].active = false;
      }
    }

    const activeSinalefas = active.filter((b) => b.active);
    for (const b of activeSinalefas) {
      exactSinalefaOverrides[`${lineIndex}:${b.index}`] = true;
    }
    const brokenSinalefas = active.filter((b) => {
      const key = `${lineIndex}:${b.index}`;
      return Object.hasOwn(poem.sinalefaOverrides || {}, key) && poem.sinalefaOverrides[key] === false;
    });
    const metricCount = analysis.poeticCount - activeSinalefas.length;

    const synWords = Object.keys(synMap)
      .map((wIdx) => analysis.analyses[Number(wIdx)]?.original)
      .filter(Boolean);

    rows.push({
      verseNum,
      raw,
      gram: analysis.rawCount,
      sinalefas: activeSinalefas.map((b) => `${b.between[0]}‿${b.between[1]}`),
      hiatos: brokenSinalefas.map((b) => `${b.between[0]} / ${b.between[1]}`),
      syneresis: synWords,
      accentType: analysis.accentType,
      metricCount,
    });
  });

  if (rows.length !== poem.verseCount) {
    throw new Error(`Conteo de versos inconsistente en ${poem.slug}: ${rows.length} vs ${poem.verseCount}`);
  }
  return { rows, exactSinalefaOverrides };
}

function formatAdjustment(accentType) {
  if (accentType === 'aguda' || accentType === 'monosílaba') return `${accentType} (+1)`;
  if (accentType === 'esdrújula' || accentType === 'sobresdrújula') return `${accentType} (-1)`;
  return `${accentType || 'llana'} (±0)`;
}

function renderPoemPage(poem, rows, exactSinalefaOverrides, allPoems) {
  const url = `https://poesia.mimesa.dev/metrica/${poem.slug}`;
  const pageTitle = `Métrica de «${poem.title}» (${poem.author}): sílabas, sinalefas y rima | Mesa de Poesía`;
  const description = `Análisis métrico verificado de «${poem.title}» de ${poem.author} (${poem.country}): ${poem.verseCount} versos en ${poem.meterLabel.toLowerCase()}, sinalefas y rima en el Escandidor interactivo.`;
  const payload = {
    title: poem.title,
    text: poem.text,
    sinalefa: true,
    rhymeMode: poem.rhymeMode || 'consonante',
    rhymeScheme: poem.rhymeScheme || '',
    syllablePattern: poem.syllablePattern || '',
    sinalefaOverrides: exactSinalefaOverrides,
    syneresisOverrides: poem.syneresisOverrides || {},
  };
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        url,
        name: pageTitle,
        description,
        inLanguage: 'es',
        datePublished: publishedDate,
        dateModified: publishedDate,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Inicio', item: 'https://poesia.mimesa.dev/' },
          { '@type': 'ListItem', position: 2, name: 'Poemas escandidos', item: 'https://poesia.mimesa.dev/metrica/' },
          { '@type': 'ListItem', position: 3, name: poem.title, item: url },
        ],
      },
    ],
  };

  const rowsHtml = rows.map((r) => {
    const marks = [
      ...r.sinalefas,
      ...r.hiatos.map((h) => `hiato: ${h}`),
      ...r.syneresis.map((s) => `sinéresis: ${s}`),
    ].join(' · ') || '—';
    return `<tr><td>${r.verseNum}</td><td>${esc(r.raw)}</td><td>${r.gram}</td><td>${esc(marks)}</td><td>${esc(formatAdjustment(r.accentType))}</td><td><strong>${r.metricCount}</strong></td></tr>`;
  }).join('\n            ');

  // Related poems: same author first, then same region, up to 6 links
  const related = [
    ...allPoems.filter((p) => p.slug !== poem.slug && p.author === poem.author),
    ...allPoems.filter((p) => p.slug !== poem.slug && p.author !== poem.author && p.region === poem.region),
    ...allPoems.filter((p) => p.slug !== poem.slug && p.region !== poem.region),
  ].slice(0, 6);

  const relatedHtml = related
    .map((p) => `<li><a href="/metrica/${p.slug}">${esc(p.title)}</a> — ${esc(p.author)} (${esc(p.country)} · ${esc(p.formName)})</li>`)
    .join('\n        ');

  const initialHeight = Math.min(960, Math.max(420, rows.length * 42 + 120));

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(pageTitle)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${url}">
  <link rel="icon" href="/favicon.ico" sizes="64x64">
  <meta name="theme-color" content="#E6E4D9">
  <meta property="og:type" content="article">
  <meta property="og:locale" content="es_ES">
  <meta property="og:site_name" content="Mesa de Poesía">
  <meta property="og:title" content="${esc(pageTitle)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="https://poesia.mimesa.dev/assets/social-preview.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(pageTitle)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="https://poesia.mimesa.dev/assets/social-preview.png">
  <script src="/theme-init.js"></script>
  <link rel="stylesheet" href="/landing.css">
  <link rel="stylesheet" href="/identity.css">
  <link rel="stylesheet" href="/guides.css">
  <script src="/theme.js" defer></script>
  <script type="application/ld+json">${JSON.stringify(schema)}</script>
  <style>
    .poem-hero{padding-top:26px;padding-bottom:10px}
    .poem-hero h1{margin:8px 0 8px;font-family:var(--display-font);font-size:clamp(28px,3.6vw,42px);font-weight:400;line-height:1.12;letter-spacing:-.035em}

    .embed-stage{margin:8px auto 28px}
    .embed-frame{width:100%;height:${initialHeight}px;border:0;display:block;background:transparent}
    .handoff-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;margin-top:14px;padding:16px 18px;border:1px solid var(--line);border-radius:10px;background:color-mix(in srgb,var(--line) 12%,transparent)}
    .handoff-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
    .tool-btn{display:inline-flex;align-items:center;padding:10px 15px;border-radius:8px;border:1px solid var(--line);background:transparent;color:var(--text);font:500 13px/1.2 system-ui,sans-serif;cursor:pointer;text-decoration:none}
    .demo-table{width:100%;border-collapse:collapse;margin:16px 0;font-size:.92rem}
    .demo-table th,.demo-table td{padding:8px 7px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
  </style>
</head>
<body class="landing-page classics">
<a class="skip" href="#contenido">Saltar al contenido</a>
<header class="publication-header">
  <nav class="publication-nav" aria-label="Navegación principal">
    <a class="publication-brand" href="/">Mesa de Poesía<span aria-hidden="true">.</span></a>
    <div class="publication-links"><a href="/">Inicio</a><a href="/taller/">Abrir mi mesa</a><a href="/metrica/" aria-current="page">Poemas escandidos</a><a href="/separar-en-silabas-metricas">Sílabas métricas</a><a href="/separar-en-silabas">Sílabas gramaticales</a><button type="button" class="theme-toggle" data-theme-toggle aria-label="Cambiar a modo oscuro" aria-pressed="false">Modo oscuro</button></div>
  </nav>
</header>
<main id="contenido">
  <section class="container poem-hero">
    <p class="label"><a href="/metrica/">Poemas clásicos escandidos</a> · ${esc(poem.country)} · ${esc(poem.era)}</p>
    <h1>${esc(poem.title)}</h1>
    <p class="byline">${esc(poem.author)} · ${esc(poem.formName)} · ${esc(poem.meterLabel)}</p>
  </section>
  <section class="container embed-stage" aria-label="Escansión interactiva del poema">
    <p class="copy">Tocá una unión para separar o juntar sílabas y ver cómo cambia la medida.</p>
    <div id="readingHint" role="status" hidden></div>
    <iframe id="poemEmbedFrame" class="embed-frame" scrolling="no" title="Escandidor con ${esc(poem.title)}" src="/escandidor.html?taller=1&demo=poema"></iframe>

    <div id="handoffBar" class="handoff-bar">
      <div class="handoff-actions">
        <button id="resetPoemBtn" type="button" class="tool-btn">Restablecer análisis</button>
        <a id="openWorkshopLink" class="cta" href="/taller/">Abrir el taller ↗</a>
      </div>
    </div>
  </section>

  <section class="container guide">
    <article>
      <h2>Notas sobre la escansión</h2>
      <ul>
        ${(poem.notes || []).map((n) => `<li>${esc(n)}</li>`).join('\n        ')}
      </ul>

      <details><summary>Desglose verso a verso</summary>
      <div style="overflow-x:auto">
        <table class="demo-table" aria-label="Análisis métrico verso a verso">
          <thead>
            <tr>
              <th>#</th>
              <th>Verso</th>
              <th>Gram.</th>
              <th>Sinalefas / licencias</th>
              <th>Final</th>
              <th>Métricas</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div></details>

      <p class="hint">Fuente del texto (dominio público): <a href="${esc(poem.wikiUrl)}" target="_blank" rel="noopener noreferrer">Wikisource en español ↗</a>. Análisis silábico y métrico calculado de forma determinista con el motor de Mesa de Poesía, sin IA generativa.</p>

      <h2>Otros poemas verificados para explorar</h2>
      <ul>
        ${relatedHtml}
      </ul>
      <p><a class="secondary-link" href="/metrica/">← Ver los ${allPoems.length} poemas clásicos verificados</a></p>
    </article>
  </section>
</main>
<footer class="container footer"><a href="/">Mesa de Poesía</a><nav aria-label="Enlaces del pie"><a href="/taller/">Abrir mi mesa</a><a href="/metrica/">Poemas escandidos</a><a href="/separar-en-silabas-metricas">Sílabas métricas</a><a href="/separar-en-silabas">Sílabas gramaticales</a><a href="/apoyar">Donaciones</a><a href="/privacidad">Privacidad</a></nav></footer>
<script type="module">
  const PAYLOAD = ${JSON.stringify(payload)};
  const frame = document.getElementById('poemEmbedFrame');
  const hint = document.getElementById('readingHint');
  let hintTimer;
  function syncTheme() {
    const theme = document.documentElement.dataset.theme || 'light';
    frame.contentDocument.documentElement.dataset.paper = theme === 'dark' ? 'obsidiana' : 'lino';
    frame.contentWindow?.postMessage({ type: 'workshop:appearance', theme }, location.origin);
  }
  function loadPoem() {
    frame.contentWindow?.postMessage({ type: 'demo:load', ...PAYLOAD }, location.origin);
  }
  new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
    if (event.data?.type === 'workshop:toast') {
      clearTimeout(hintTimer);
      hint.textContent = event.data.message;
      hint.hidden = false;
      hintTimer = setTimeout(() => hint.hidden = true, 6000);
    }
    if (event.data?.type === 'workshop:resize' && Number.isFinite(event.data.height) && event.data.height > 120) {
      frame.style.height = \`\${Math.ceil(event.data.height)}px\`;
    }
    if (event.data?.type === 'workshop:ready' || event.data?.type === 'demo:ready') {
      syncTheme();
      loadPoem();
    }
  });
  document.getElementById('resetPoemBtn').addEventListener('click', loadPoem);
</script>
</body>
</html>
`;
}

function renderIndexPage(built) {
  const url = 'https://poesia.mimesa.dev/metrica/';
  const total = built.length;
  const uyCount = built.filter((b) => b.poem.region === 'uruguay').length;
  const latamTotal = built.filter((b) => b.poem.region === 'uruguay' || b.poem.region === 'latam').length;
  const esCount = built.filter((b) => b.poem.region === 'espana').length;

  const cards = built.map(({ poem, rows }) => {
    const searchBlob = `${poem.title} ${poem.author} ${poem.country} ${poem.formName} ${poem.meterLabel}`.toLowerCase();
    return `      <article class="poem-card-item" data-region="${esc(poem.region)}" data-search="${esc(searchBlob)}">
        <p class="label">${esc(poem.author)} · ${esc(poem.country)}</p>
        <h2><a href="/metrica/${poem.slug}">${esc(poem.title)}</a></h2>
        <p class="incipit">${esc(poem.text.trim().split('\n')[0])}</p>
        <p>${esc(poem.formName)} · ${esc(poem.meterLabel)} · ${rows.length} versos</p>
      </article>`;
  }).join('\n');

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${total} poemas clásicos con análisis métrico, sílabas y rima | Mesa de Poesía</title>
  <meta name="description" content="Explorá ${total} poemas clásicos en español con análisis métrico verificado verso a verso (sílabas, sinalefas y rima): Canción del pirata, ${uyCount} poemas uruguayos, ${latamTotal} latinoamericanos y ${esCount} españoles.">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${url}">
  <link rel="icon" href="/favicon.ico" sizes="64x64">
  <meta name="theme-color" content="#E6E4D9">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="es_ES">
  <meta property="og:site_name" content="Mesa de Poesía">
  <meta property="og:title" content="${total} poemas clásicos con análisis métrico, sílabas y rima | Mesa de Poesía">
  <meta property="og:description" content="Canción del pirata y ${total - 1} poemas famosos de Uruguay, Latinoamérica y España verificados verso a verso en el Escandidor.">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="https://poesia.mimesa.dev/assets/social-preview.png">
  <script src="/theme-init.js"></script>
  <link rel="stylesheet" href="/landing.css">
  <link rel="stylesheet" href="/identity.css">
  <link rel="stylesheet" href="/guides.css">
  <script src="/theme.js" defer></script>
  <style>
    .filter-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin:18px 0 22px;padding:14px;border:1px solid var(--line);border-radius:10px;background:color-mix(in srgb,var(--line) 10%,transparent)}
    .filter-pills{display:flex;flex-wrap:wrap;gap:8px}
    .filter-btn{padding:7px 14px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--text);font:500 13px/1.2 system-ui,sans-serif;cursor:pointer}
    .filter-btn:hover,.filter-btn.is-active{border-color:var(--accent);color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent)}
    .filter-search{flex:1 1 240px;max-width:360px;padding:9px 13px;border:1px solid var(--line);border-radius:8px;background:var(--surface,transparent);color:var(--text);font:400 14px/1.3 system-ui,sans-serif}
    .catalog-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:16px;margin:12px 0 36px}
    .poem-card-item{padding:18px;border:1px solid var(--line);border-top:3px solid var(--action);border-radius:10px;background:color-mix(in srgb,var(--line) 10%,transparent)}
    .poem-card-item h2{margin:6px 0 8px;font:400 20px/1.22 var(--display-font)}
    .poem-card-item p{font-size:13px;color:var(--muted);margin:0 0 12px}
    .poem-card-item[hidden]{display:none}
    .catalog-status{font-size:13px;color:var(--muted);margin:0 0 12px}
  </style>
</head>
<body class="landing-page classics">
<a class="skip" href="#contenido">Saltar al contenido</a>
<header class="publication-header">
  <nav class="publication-nav" aria-label="Navegación principal">
    <a class="publication-brand" href="/">Mesa de Poesía<span aria-hidden="true">.</span></a>
    <div class="publication-links"><a href="/">Inicio</a><a href="/taller/">Abrir mi mesa</a><a href="/metrica/" aria-current="page">Poemas escandidos</a><a href="/separar-en-silabas-metricas">Sílabas métricas</a><a href="/separar-en-silabas">Sílabas gramaticales</a><button type="button" class="theme-toggle" data-theme-toggle aria-label="Cambiar a modo oscuro" aria-pressed="false">Modo oscuro</button></div>
  </nav>
</header>
<main id="contenido" class="container" style="padding-top:28px;padding-bottom:40px">
  <p class="label">Biblioteca de dominio público · Verificados verso a verso</p>
  <h1 style="font:400 clamp(32px,4vw,46px)/1.1 var(--display-font);margin:8px 0 12px;letter-spacing:-.035em">Poemas clásicos escandidos</h1>
  <p class="copy">Elegí un poema para explorar su medida, sus acentos y sus rimas verso a verso.</p>
  <div class="filter-bar" role="region" aria-label="Filtrar poemas escandidos">
    <div class="filter-pills" role="group" aria-label="Filtrar por región">
      <button type="button" class="filter-btn is-active" data-filter="all">Todos (${total})</button>
      <button type="button" class="filter-btn" data-filter="uruguay">Uruguay (${uyCount})</button>
      <button type="button" class="filter-btn" data-filter="latino">Latinoamérica (${latamTotal})</button>
      <button type="button" class="filter-btn" data-filter="espana">España (${esCount})</button>
    </div>
    <input id="catalogSearch" class="filter-search" type="search" placeholder="Buscar por título, autor o metro…" aria-label="Buscar poemas">
  </div>

  <p id="catalogStatus" class="catalog-status">Mostrando ${total} de ${total} poemas verificados.</p>

  <section class="catalog-grid" id="catalogGrid" aria-label="Listado de poemas escandidos">
${cards}
  </section>

  <p><a class="cta" href="/taller/">Escandir mi propio poema en el Taller ↗</a></p>
</main>
<footer class="container footer"><a href="/">Mesa de Poesía</a><nav aria-label="Enlaces del pie"><a href="/taller/">Abrir mi mesa</a><a href="/metrica/">Poemas escandidos</a><a href="/separar-en-silabas-metricas">Sílabas métricas</a><a href="/separar-en-silabas">Sílabas gramaticales</a><a href="/apoyar">Donaciones</a><a href="/privacidad">Privacidad</a></nav></footer>
<script type="module">
  const buttons = [...document.querySelectorAll('.filter-btn')];
  const search = document.getElementById('catalogSearch');
  const cards = [...document.querySelectorAll('.poem-card-item')];
  const status = document.getElementById('catalogStatus');
  let activeRegion = 'all';

  function applyFilters() {
    const q = search.value.trim().toLowerCase();
    let visible = 0;
    for (const card of cards) {
      const reg = card.dataset.region;
      const matchesRegion = activeRegion === 'all'
        || (activeRegion === 'latino' ? (reg === 'uruguay' || reg === 'latam') : reg === activeRegion);
      const matchesQuery = !q || (card.dataset.search || '').includes(q);
      const show = matchesRegion && matchesQuery;
      card.hidden = !show;
      if (show) visible += 1;
    }
    status.textContent = \`Mostrando \${visible} de \${cards.length} poemas verificados.\`;
  }

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeRegion = btn.dataset.filter || 'all';
      buttons.forEach((b) => b.classList.toggle('is-active', b === btn));
      applyFilters();
    });
  });
  search.addEventListener('input', applyFilters);
</script>
</body>
</html>
`;
}

const outDir = resolve(process.cwd(), 'metrica');
await mkdir(outDir, { recursive: true });
for (const existing of await readdir(outDir)) {
  if (existing.endsWith('.html')) await rm(resolve(outDir, existing));
}

const built = [];
for (const poem of poems) {
  const { rows, exactSinalefaOverrides } = buildVerifiedRows(poem);
  built.push({ poem, rows, exactSinalefaOverrides });
}

for (const { poem, rows, exactSinalefaOverrides } of built) {
  const html = renderPoemPage(poem, rows, exactSinalefaOverrides, poems);
  await writeFile(resolve(outDir, `${poem.slug}.html`), html, 'utf8');
}

await writeFile(resolve(outDir, 'index.html'), renderIndexPage(built), 'utf8');

// Export slugs for dynamic sitemap.xml.js and update static sitemap.xml.
// Keep sitemap.xml curated to flagship poems while all generated pages remain live and linked from /metrica/.
const slugs = poems.map((p) => p.slug);
const preferredSitemapSlugs = [
  'cancion-del-pirata',
  'versos-sencillos-v-marti',
  'versos-sencillos-i-marti',
  'versos-sencillos-xxxix-marti',
  'intima-agustini',
  'la-estatua-agustini',
  'nocturno-agustini',
  'la-sombra-dolorosa-reissig',
  'a-cervantes-dario',
  'al-oido-storni',
  'detente-sombra-cruz',
  'esta-tarde-mi-bien-cruz',
  'el-renacuajo-paseador-pombo',
  'la-pobre-viejecita-pombo',
  'en-tanto-que-de-rosa-y-azucena-vega',
  'la-dulce-boca-que-a-gustar-convida-gongora',
  'amor-constante-mas-alla-de-la-muerte-quevedo',
  'anoche-cuando-dormia-machado',
  'caminos-machado',
  'al-salir-de-la-carcel-leon',
];
const slugSet = new Set(slugs);
const sitemapSlugs = preferredSitemapSlugs.filter((s) => slugSet.has(s));

await writeFile(
  resolve(process.cwd(), 'functions/_lib/classic-poem-slugs.js'),
  `export const CLASSIC_POEM_LASTMOD = '${publishedDate}';\nexport const SITEMAP_CLASSIC_POEM_SLUGS = ${JSON.stringify(sitemapSlugs, null, 2)};\nexport const CLASSIC_POEM_SLUGS = ${JSON.stringify(slugs, null, 2)};\n`,
  'utf8'
);

const coreLastmod = '2026-12-30';
const staticUrls = [
  { loc: 'https://poesia.mimesa.dev/', lastmod: coreLastmod },
  { loc: 'https://poesia.mimesa.dev/taller/', lastmod: coreLastmod },
  { loc: 'https://poesia.mimesa.dev/separar-en-silabas-metricas', lastmod: coreLastmod },
  { loc: 'https://poesia.mimesa.dev/separar-en-silabas', lastmod: coreLastmod },
  { loc: 'https://poesia.mimesa.dev/metrica/', lastmod: publishedDate },
  ...sitemapSlugs.map((s) => ({ loc: `https://poesia.mimesa.dev/metrica/${s}`, lastmod: publishedDate })),
  { loc: 'https://poesia.mimesa.dev/recursos', lastmod: '2026-11-22' },
  { loc: 'https://poesia.mimesa.dev/formas-poeticas', lastmod: '2026-11-22' },
  { loc: 'https://poesia.mimesa.dev/apoyar', lastmod: '2026-11-22' },
  { loc: 'https://poesia.mimesa.dev/agradecimientos', lastmod: '2026-11-22' },
  { loc: 'https://poesia.mimesa.dev/privacidad', lastmod: '2026-11-22' },
];
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${staticUrls
  .map((u) => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n  </url>`)
  .join('\n')}\n</urlset>\n`;
await writeFile(resolve(process.cwd(), 'sitemap.xml'), xml, 'utf8');

console.log(`Generadas ${built.length} páginas verificadas en metrica/ + metrica/index.html + sitemap.xml (${staticUrls.length} URLs).`);
