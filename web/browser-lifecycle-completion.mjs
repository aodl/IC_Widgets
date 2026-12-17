import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { Cbor } from '@icp-sdk/core/agent';
const [origin,out] = process.argv.slice(2);
assert.match(origin, /^http:\/\/[a-z2-7-]+\.localhost:\d+$/);
assert.ok(out, 'Provide a local evidence directory');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
try {
  const context=await browser.newContext({viewport:{width:390,height:900}});
  const ingress=[];
  let fail=false;
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if (url.origin!==origin) return route.abort('blockedbyclient');
    if (url.pathname.endsWith('/call')) {
      const method=Cbor.decode(new Uint8Array(route.request().postDataBuffer())).content.method_name;
      ingress.push(method);
      if (fail && method==='subnet_activity_overview') return route.abort('failed');
    }
    return route.continue();
  });
  const page=await context.newPage();
  await page.goto(origin+'/proposals');
  await page.getByRole('button',{name:'Discover current proposals',exact:true}).waitFor();
  assert.equal(ingress.length,0);
  await page.getByRole('button',{name:'Discover current proposals',exact:true}).click();
  const link=page.getByRole('link',{name:'Open Membership review for #880000',exact:true});
  await link.waitFor({timeout:60_000});
  const popup=page.waitForEvent('popup');
  await link.click();
  const review=await popup;
  const complete=review.getByRole('button',{name:'Complete assignment check',exact:true});
  await complete.waitFor({timeout:60_000});
  assert.equal(ingress.includes('check_membership_incoming_assignments'),false);
  const capture = review.getByRole('button', { name: 'Capture accepted evidence', exact: true });
  const retainedCases = () => review.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('ic-widgets-review-cases-v1');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('rows', 'readonly');
      const read = tx.objectStore('rows').getAll();
      read.onerror = () => reject(read.error);
      tx.oncomplete = () => {
        db.close();
        resolve(read.result.filter(row => row.key.startsWith('case/')));
      };
    };
  }));
  await capture.click();
  await review.getByText('Accepted evidence saved in Saved reviews.', { exact: true }).waitFor();
  const [original] = await retainedCases();
  assert.ok(original);
  await complete.click();
  await review.getByText(/132\/132 listed subnets checked/).first().waitFor({timeout:60_000});
  assert.equal(ingress.filter(method=>method==='check_membership_incoming_assignments').length,1);
  await capture.click();
  await review.waitForFunction(async () => new Promise(resolve => {
    const open = indexedDB.open('ic-widgets-review-cases-v1');
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('rows', 'readonly');
      const read = tx.objectStore('rows').getAll();
      tx.oncomplete = () => {
        db.close();
        resolve(read.result.filter(row => row.key.startsWith('case/')).length === 2);
      };
    };
  }));
  const cases = await retainedCases();
  assert.equal(cases.find(row => row.id === original.id).body, original.body);
  assert.equal(cases.find(row => row.id !== original.id).registry, original.registry);
  await review.screenshot({path:out+'/membership-mobile.png', fullPage:true});
  fail=true;
  await page.getByRole('button',{name:'Discover current proposals',exact:true}).click();
  await page.getByText(/Discovery failed.*Showing the last observed inventory/).waitFor({timeout:60_000});
  assert.ok(await link.isVisible());
  await writeFile(out+'/lifecycle-browser.json',JSON.stringify({viewport:390,explicitDiscovery:true,explicitAssignment:true,
    failureRetainedInventory:true, originalCaseBytesPreserved:true, ingress},null,2)+'\n');
} finally { await browser.close(); }
