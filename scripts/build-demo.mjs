// Allowlist only synthetic data and the same pure rendering and ranking modules.
// No private app HTML, proxy, browser storage, API, fonts or environment variables.
import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const hash = value => createHash('sha256').update(value).digest('base64');
const styles = ['demo/style.css', 'frontend/desk.css'].map(read).join('\n');
const code = ['frontend/facts.mjs', 'frontend/ranking.mjs', 'frontend/desk.mjs', 'demo/scenarios.mjs', 'demo/app.mjs']
  .map(file => read(file).replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n');
const script = "(() => {\n'use strict';\n" + code + '\n})();';
if (/<\/script|https?:\/\/|fetch\s*\(|XMLHttpRequest|sendBeacon|eval\s*\(|\b(?:localStorage|sessionStorage|indexedDB|WebSocket|import|export)\b/i.test(script)) throw Error('Disallowed demo dependency');
const html = read('demo/template.html').replace('__SCRIPT_HASH__',hash(script)).replace('__STYLE_HASH__',hash(styles))
  .replace('__STYLES__',() => styles).replace('__SCRIPT__',() => script);
if (process.argv.includes('--check')) {
  if (read('docs/demo.html') !== html) throw Error('Run node scripts/build-demo.mjs to refresh demo');
} else writeFileSync(new URL('../docs/demo.html', import.meta.url), html);
