import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--no-sandbox', '--disable-background-networking'],
});
const origin = process.argv[2];
const results = [];
try {
  for (const [width, grouping] of [[1280, 'proposal'], [390, 'proposal'], [390, 'subject']]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    const external = [];
    await page.route('**/*', route => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      external.push(route.request().url());
      return route.abort();
    });
    const start = performance.now();
    await page.goto(origin + '/' + (grouping === 'subject' ? '?order=subject' : ''));
    const merge = page.getByRole('link', { name: 'Merge routing from qj5wi into pae4o' });
    await merge.waitFor();
    const overviewMs = performance.now() - start;
    const filters = page.getByLabel('Show');
    await filters.selectOption('voting');
    assert.equal(await page.getByRole('link', { name: 'Split a prepared subnet into two' }).count(), 0);
    assert.match(await merge.locator('xpath=../..').innerText(), /Adopted · Accepting votes/);
    await merge.focus();
    const overviewScroll = await page.evaluate(() => scrollY);
    const detailStarted = performance.now();
    await page.keyboard.press('Enter');
    const heading = page.getByRole('heading', { level: 1, name: 'Merge routing from qj5wi into pae4o' });
    await heading.waitFor();
    assert.equal(await heading.evaluate(el => document.activeElement === el), true);
    const detailMs = performance.now() - detailStarted;
    assert.equal(await page.getByRole('heading', { name: 'pae4o projected hosting committee' }).count(), 1);
    assert.equal(await page.getByRole('heading', { name: 'qj5wi registered input committee' }).count(), 1);
    await page.getByText('Technical evidence', { exact: true }).focus();
    await page.keyboard.press('Enter');
    await page.getByText(/leaves the earlier findings unresolved/).waitFor();
    await page.getByRole('link', { name: 'Back to proposals' }).click();
    await merge.waitFor();
    assert.equal(await merge.evaluate(el => document.activeElement === el), true);
    assert.equal(await filters.inputValue(), 'voting');
    await page.waitForFunction(previous => scrollY === previous, overviewScroll);
    await filters.selectOption('open');
    const split = page.getByRole('link', { name: 'Split a prepared subnet into two' });
    assert.match(await split.locator('xpath=../..').innerText(), /Awaiting a decision · Voting closed/);
    await split.click();
    for (const label of ['Observed parent','Conditional parent after preparation','Projected remaining subnet','Projected new subnet']) {
      await page.getByRole('heading', { name: label, exact: true }).waitFor();
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.deepEqual(external, []);
    results.push({width,grouping,overviewMs:Math.round(overviewMs),detailMs:Math.round(detailMs),
      keyboardEvidenceAndFocus:true,independentVotingStates:true,noHorizontalOverflow:true,externalRequests:0});
    await page.close();
  }
  console.log(JSON.stringify(results,null,2));
} finally { await browser.close(); }
