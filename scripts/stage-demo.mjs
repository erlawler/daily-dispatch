// Write only the three allowed static files. Refuse to reuse a directory that
// could contain a Function, project configuration or unrelated assets.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
if (!process.argv[2]) throw Error('Supply a new output directory outside the repository.');
const dest = resolve(process.argv[2]);
const root = fileURLToPath(new URL('../',import.meta.url));
if (dest.startsWith(root)) throw Error('Stage outside the private application tree.');
execFileSync(process.execPath,[join(root,'scripts/build-demo.mjs'),'--check']);
const html = readFileSync(join(root,'docs/demo.html'),'utf8');
const policy = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
mkdirSync(dest);
writeFileSync(join(dest,'index.html'),html);
writeFileSync(join(dest,'404.html'),'<!doctype html><title>Page unavailable</title><h1>Page unavailable</h1>');
writeFileSync(join(dest,'_headers'),[
  '/*',"  Content-Security-Policy: " + policy + "; frame-ancestors 'none'",
  '  X-Content-Type-Options: nosniff','  Referrer-Policy: no-referrer',
  '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
  '  X-Frame-Options: DENY','  Cache-Control: no-cache','',
].join('\n'));
