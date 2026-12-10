import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const hostFiles = pathToFileURL(resolve(process.argv[2], 'web') + '/');
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const servers = [];
let host;
let widget;
const definition = 'recorded-proposal-overview';
const title = 'Proposal overview';

async function listen(serve) {
  const server = createServer((req, res) => {
    serve(new URL(req.url, 'http://127.0.0.1').pathname, res)
      .catch(error => {
        console.error(error);
        res.writeHead(500).end();
      });
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  servers.push(server);
  return 'http://127.0.0.1:' + server.address().port;
}

function reply(res, type, body, csp) {
  res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': csp, 'Cache-Control': 'no-store' });
  res.end(body);
}

function catalogue() {
  const entry = { definition, title, configuration: { version: 1, value: {} }, inputs: [], outputs: [] };
  const main = {
    id: 'overview', title, layout: 'stack', inputs: [], bindings: [],
    widgets: [{ ...entry, id: 'overview-widget' }],
  };
  const workspace = { ...main, id: 'independent', title: 'Other workspace', widgets: [] };
  return {
    widgets: [{ ...entry, origin: widget, path: '/embed' }],
    dashboard: { id: 'recorded-prototype', title: 'Recorded prototype', version: 1, revision: 0, views: [main, workspace] },
  };
}

const policy = "default-src 'self'; object-src 'none'; base-uri 'none'; ";
let browser;
try {
  widget = await listen(async (path, res) => {
    const csp = policy + 'frame-ancestors ' + host + "; frame-src 'none'";
    if (path === '/embed') {
      const html = await readFile(new URL('./index.html', import.meta.url), 'utf8');
      return reply(res, 'text/html', html.replace('</head>', '<script type="module" src="./embed-handshake.js"></script></head>'), csp);
    }
    if (path === '/embed-handshake.js') {
      return reply(res, 'text/javascript', 'import { acceptHost } from "./widget-entry.js"; acceptHost(' + JSON.stringify(host) + ', () => {});', csp);
    }
    if (['/widget-entry.js','/bridge.js','/composition.js'].includes(path)) {
      return reply(res, 'text/javascript', await readFile(new URL(path.slice(1), hostFiles)), csp);
    }
    if (['/overview.js','/cases.js','/committee.js','/style.css'].includes(path)) {
      return reply(res, path.endsWith('.js') ? 'text/javascript' : 'text/css',
        await readFile(new URL('.' + path, import.meta.url)), csp);
    }
    res.writeHead(404).end();
  });
  host = await listen(async (path, res) => {
    const csp = policy + "frame-ancestors 'none'; frame-src " + widget;
    if (path === '/catalogue.json') return reply(res, 'application/json', JSON.stringify(catalogue()), csp);
    const file = path === '/' ? 'index.html' : path.slice(1);
    if (!['index.html','app.js','storage.js','composition.js','presentation.js','bridge.js','styles.css'].includes(file)) {
      res.writeHead(404).end();
      return;
    }
    const types = {html:'text/html',js:'text/javascript',css:'text/css'};
    reply(res, types[file.split('.').at(-1)], await readFile(new URL(file, hostFiles)), csp);
  });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--no-sandbox', '--disable-background-networking'] });
  const page = await browser.newPage({viewport:{width:390,height:860}});
  const foreign = [];
  await page.route('**/*', route => {
    const origin = new URL(route.request().url()).origin;
    if ([host, widget].includes(origin)) return route.continue();
    foreign.push(origin);
    return route.abort();
  });
  await page.goto(host);
  const frame = page.frameLocator('iframe[title="' + title + '"]');
  await frame.getByRole('heading',{name:'NNS proposals'}).waitFor();
  await page.getByRole('button',{name:'Focus ' + title}).click();
  const detail = frame.getByRole('link',{name:'Merge routing from qj5wi into pae4o'});
  await detail.click();
  await frame.getByRole('heading',{name:'pae4o projected hosting committee'}).waitFor();
  await page.getByRole('button',{name:'Return to dashboard',exact:true}).click();
  await frame.getByRole('heading',{name:'pae4o projected hosting committee'}).waitFor();
  await frame.getByRole('link',{name:'Back to proposals'}).click();
  assert.equal(await detail.evaluate(link => link===link.ownerDocument.activeElement),true);
  const other = page.getByRole('button',{name:'Other workspace',exact:true});
  await other.click();
  await page.getByRole('button',{name:title,exact:true}).click();
  await frame.getByRole('heading',{name:'NNS proposals'}).waitFor();
  assert.deepEqual(foreign,[]);
  console.log('Separate exact origins, active default, focused review, preserved frame and keyboard return at 390 pixels.');
} finally {
  await browser?.close();
  await Promise.all(servers.map(server=>new Promise(done=>{
    server.close(done);
    server.closeAllConnections();
  })));
}
