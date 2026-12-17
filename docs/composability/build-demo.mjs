import { build } from '../../web/node_modules/esbuild/lib/main.js';
import { cp, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = resolve(process.argv[2] ?? '.local/composition-design/site');
const here = fileURLToPath(new URL('.', import.meta.url));
await mkdir(out, { recursive: true });
await Promise.all([
  build({ entryPoints: [join(here, 'demo.mjs')], outfile: join(out, 'demo.js'),
    bundle: true, target: 'es2022', format: 'esm', minify: true }),
  cp(join(here, 'demo.html'), join(out, 'index.html')),
  cp(join(here, 'demo.css'), join(out, 'demo.css')),
  cp(join(here, 'fixtures'), join(out, 'fixtures'), { recursive: true }),
  cp(join(here, '../../web/styles.css'), join(out, 'styles.css')),
]);
