import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { nexusFixtureAsset, nexusFixtureCatalogue } from '../prototypes/proposal-overview/nexus-fixture.mjs';

const title = 'Proposal overview';
const definition = 'certified-proposal-overview';
const id = 'certified-overview-fixture';
const dashboardTitle = 'Prepared proposal dashboard';
const origin = 'http://nexus.localhost:8690';
const policy = "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; ";
const measure = process.env.PREPARED_NEXUS_MEASURE === '1';
const accessibility = process.env.PREPARED_NEXUS_A11Y === '1';
const readingMode = process.env.PREPARED_READING === '1';
export async function showCoverage(scope) {
  const toggle = scope.locator('.catalogue-tools > summary');
  if (!await toggle.evaluate(node => node.parentElement.open)) await toggle.click();
}


export function preparedNexusFixture(root, widgetOrigin) {
  if (!root) throw new Error('Set PREPARED_NEXUS_ROOT to the Nexus checkout.');
  const foreign = [];
  const widgetPolicy = policy + "style-src-attr 'none'; frame-src 'none'; frame-ancestors " + origin;
  const headers = { 'content-security-policy': policy + "frame-ancestors 'none'; frame-src " + widgetOrigin, 'cache-control': 'no-store' };
  return {
    origin, foreign, widgetPolicy,
    async serve(fulfill, path) {
      if (path === '/catalogue.json') {
        const json = nexusFixtureCatalogue({ definition, title, origin: widgetOrigin, id, dashboardTitle, downloads: true });
        if (readingMode) json.readingView = 'overview';
        return fulfill({ headers, json });
      }
      const file = await nexusFixtureAsset(root, path);
      return file ? fulfill({ ...file, headers }) : fulfill({ status: 404 });
    },

  };
}

export async function checkPreparedNexusZoom(page, setZoom) {
  const frame = page.frameLocator('iframe[title="Proposal overview"]');
  const focus = page.getByRole('button', { name: 'Focus Proposal overview', exact: true });
  const dashboard = page.getByRole('button', { name: 'Return to dashboard', exact: true });
  const open = frame.getByRole('button', { name: 'Open Membership proposal #90', exact: true });
  const ownsFocus = control => control.evaluate(el => el === el.ownerDocument.activeElement);
  const noHorizontalOverflow = async html => {
    assert.equal(await html.evaluate(el => el.scrollWidth > el.clientWidth), false);
  };
  await open.waitFor();
  const initialWidth = await page.evaluate(() => innerWidth);
  assert.equal(await setZoom(2), 2);
  await page.waitForFunction(width => innerWidth <= width / 2 + 1, initialWidth);
  await showCoverage(frame);
  const scope = await frame.locator('#overview').ariaSnapshot();
  assert.match(scope, /heading "NNS proposals"[\s\S]*Governance scan[\s\S]*Public proposals awaiting a decision/);
  await noHorizontalOverflow(page.locator('html'));
  await noHorizontalOverflow(frame.locator('html'));
  await focus.focus();
  await page.keyboard.press('Enter');
  await dashboard.waitFor();
  await open.focus();
  await page.keyboard.press('Enter');
  await frame.getByRole('heading', { name: /^#90 ·/ }).waitFor();
  const evidence = frame.getByText('Technical evidence', { exact: true });
  await evidence.focus();
  await page.keyboard.press('Enter');
  await frame.getByRole('button', { name: 'Download source evidence', exact: true }).waitFor();
  await noHorizontalOverflow(frame.locator('html'));
  await frame.getByRole('button', { name: 'Back to proposals', exact: true }).focus();
  await page.keyboard.press('Enter');
  assert.ok(await ownsFocus(open));
  await dashboard.focus();
  await page.keyboard.press('Enter');
  assert.ok(await ownsFocus(focus));
  await noHorizontalOverflow(page.locator('html'));
  console.log(`Chromium browser zoom 200% (${initialWidth} → ${await page.evaluate(() => innerWidth)} CSS pixels). Scope, keyboard evidence, focus return and horizontal reflow verified.`);
}

export async function checkPreparedNexus(page, replica, queryPaths, widgetDocuments, start) {
  const visuals = process.env.PREPARED_VISUAL_DIR;
  const snapshot = name => visuals && page.screenshot({ path: join(visuals, name + '.png'), animations: 'disabled' });
  const iframe = page.locator('iframe[title="' + title + '"]');
  const frame = page.frameLocator('iframe[title="' + title + '"]');
  const open = frame.getByRole('button', { name: 'Open Membership proposal #90' });
  const registry = frame.locator('#review > p').filter({ hasText: /^Registry \d+ · Checked/ });
  const resultSummary = frame.getByText('The proposed result has 50 nodes. 1 join and 1 leave.', { exact: true });
  const focus = page.getByRole('button', { name: 'Focus ' + title });
  const returnDashboard = page.getByRole('button', { name: 'Return to dashboard', exact: true });
  await open.waitFor();
  if (process.env.PREPARED_NEXUS_FRESHNESS === '1') {
    const card = frame.getByRole('listitem').filter({ has: frame.getByRole('heading', { name: /^#90 ·/ }) });
    const accepting = 'Accepting votes at the last Governance observation.';
    const expired = 'The last observed deadline has passed. Voting status is unverified.';
    const aging = 'Voting information needs a fresh Governance observation.';
    await card.getByText(accepting, { exact: true }).waitFor();
    const observed = Date.parse(await card.getByText(/ · Observed /).locator('time').getAttribute('datetime'));
    await open.click();
    const detail = frame.locator('#review');
    await detail.getByText(accepting, { exact: true }).waitFor();
    await registry.waitFor();
    const pin = await registry.textContent();
    const before = queryPaths.length;
    const now = await page.evaluate(() => Date.now());
    await page.clock.fastForward(observed + 24_000 - now);
    assert.equal(await detail.getByText(expired, { exact: true }).count(), 1,
      'a local deadline prompts fresh verification without claiming voting closure');
    await page.clock.fastForward(7_000);
    assert.equal(await detail.getByText(aging, { exact: true }).count(), 1, 'an open review ages its voting label');
    assert.equal(await detail.getByText(accepting, { exact: true }).count(), 0);
    assert.equal(await registry.textContent(), pin);
    await detail.getByRole('button', { name: 'Back to proposals', exact: true }).click();
    await card.getByText(aging, { exact: true }).waitFor();
    assert.equal(await open.evaluate(control => control === control.ownerDocument.activeElement), true);
    assert.equal(queryPaths.length, before);
    console.log('The elapsed deadline and old observation updated the overview and result without fetching or changing pinned evidence.');
    return;
  }
  const overviewMs = start === undefined ? undefined : Math.round(performance.now() - start);
  await page.getByText('Connected', { exact: true }).waitFor({ state: 'attached' });
  assert.equal(await page.locator('nav[aria-label="Jump to widget"] button').count(), 0);
  assert.equal(await iframe.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-downloads');
  if (readingMode) {
    const workspace = page.getByRole('button', { name: 'Workspace', exact: true });
    await workspace.waitFor();
    assert.equal(await page.getByRole('button', { name: 'Edit dashboard' }).isVisible(), false);
    await frame.locator('#overview').evaluate(node => node.ownerDocument.defaultView.scrollTo(0, 0));
    const actions = frame.locator('#results button[data-proposal]');
    const count = await actions.count();
    assert.equal(await frame.locator('#prepared-count').textContent(), String(count));
    const first = frame.locator('#results h2').first();
    const firstY = Math.round((await first.boundingBox()).y);
    assert.ok(firstY < 390, 'The first proposal starts in the upper portion of the viewport');
    await frame.locator('.prepared-preview:not([hidden])').first().waitFor();
    const openY = Math.round((await actions.first().boundingBox()).y);
    assert.ok(openY < 550, 'The first prepared result is directly actionable in the opening viewport');
    await snapshot('overview');
    const requests = queryPaths.length;
    await open.click();
    await resultSummary.waitFor();
    if (count === 1) assert.equal(queryPaths.length, requests, 'Opening the previewed revision reuses its certified reply');
    const comparison = frame.getByText('Registered topology comparison', { exact: true });
    await comparison.click();
    assert.equal(await frame.locator('.topology-dimension h4').first().innerText(), 'Providers');
    await frame.getByText('Groups over one third', { exact: true }).first().waitFor();
    await snapshot('membership-comparison');
    if (visuals) {
      const group = frame.getByText('Continent distribution', { exact: true });
      await group.click();
      await group.locator('..').getByText('Groups at fault-budget threshold', { exact: true }).waitFor();
      await frame.locator('.topology-dimension').first().scrollIntoViewIfNeeded();
      await snapshot('membership-distribution');
    }
    await frame.getByText('Technical evidence', { exact: true }).click();
    await frame.getByRole('button', { name: 'Download source evidence', exact: true }).waitFor();
    await snapshot('membership-evidence');
    await frame.getByRole('button', { name: 'Back to proposals', exact: true }).click();
    assert.equal(await open.evaluate(control => control === control.ownerDocument.activeElement), true);
    await workspace.click();
    await page.getByRole('button', { name: 'Edit dashboard' }).waitFor();
    console.log('Reading mode showed the first prepared proposal at ' + firstY + ' px and its open action at ' + openY + ' px. Workspace restored the existing controls.');
  } else {
    await snapshot('overview');
  }
  assert.equal(await frame.locator('html').evaluate(html => html.scrollWidth > html.clientWidth), false);
  if (process.env.PREPARED_NEXUS_SPEECH_LOG || accessibility || measure) await showCoverage(frame);
  if (process.env.PREPARED_NEXUS_SPEECH_LOG) {
    await checkPreparedNexusSpeech(page, frame, replica, { focus, open, returnDashboard });
    return;
  }
  if (accessibility) {
    await checkOverviewAccessibility(page, frame, replica, queryPaths);
  }
  if (measure) {
    await measureTwenty('Warm certified catalogue', async () => {
      const previous = queryPaths.length;
      const started = performance.now();
      await frame.getByRole('button', { name: 'Refresh proposal list' }).click();
      await frame.locator('#status').filter({ hasText: /Governance scan (?:complete|incomplete)/ }).waitFor();
      assert.ok(queryPaths.slice(previous).some(path => path.endsWith('/query')));
      return performance.now() - started;
    });
  }

  await focus.focus();
  await page.keyboard.press('Enter');
  await returnDashboard.waitFor();
  if (accessibility) {
    const dialog = page.getByRole('dialog', { name: title });
    assert.match(await dialog.ariaSnapshot(), /dialog "Proposal overview"[\s\S]*iframe/);
    const ax = await page.context().newCDPSession(page);
    try {
      const { root } = await ax.send('DOM.getDocument');
      const { nodeId } = await ax.send('DOM.querySelector', { nodeId: root.nodeId, selector: 'iframe[title="Proposal overview"]' });
      const { nodes } = await ax.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
      assert.ok(nodes.some(node => !node.ignored && node.name?.value === title), 'Chromium exposes the frame title');
    } finally {
      await ax.detach();
    }
    assert.equal(await returnDashboard.evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Tab');
    assert.equal(await iframe.evaluate(el => el === document.activeElement), true);
    assert.equal(await frame.locator('.catalogue-tools > summary')
      .evaluate(el => el === el.ownerDocument.activeElement), true);
  }
  await open.focus();
  const detailStart = performance.now();
  await page.keyboard.press('Enter');
  await resultSummary.waitFor();
  const detailMs = Math.round(performance.now() - detailStart);
  if (visuals) {
    await frame.getByRole('group', { name: 'Resulting committee registered locations' }).waitFor();
    await snapshot('membership-result');
  }
  const pin = await registry.textContent();
  const activeQueries = queryPaths.length;
  const activeDocuments = widgetDocuments.length;
  if (accessibility) {
    await page.keyboard.press('Shift+Tab');
    const backToProposals = frame.getByRole('button', { name: 'Back to proposals' });
    assert.equal(await backToProposals.evaluate(el => el === el.ownerDocument.activeElement), true);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await returnDashboard.evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Enter');
  } else {
    await returnDashboard.click();
  }
  assert.equal(await focus.evaluate(button => button === document.activeElement), true);
  assert.equal(await registry.textContent(), pin);
  assert.equal(queryPaths.length, activeQueries);
  assert.equal(widgetDocuments.length, activeDocuments);

  await frame.getByRole('button', { name: 'Retain evidence' }).click();
  await frame.getByText('Evidence saved in this browser.', { exact: true }).waitFor();
  await frame.getByRole('button', { name: 'Back to proposals' }).click();
  assert.equal(await open.evaluate(button => button === button.ownerDocument.activeElement), true);
  await frame.getByText('Saved reviews', { exact: true }).click();
  const reopen = frame.getByRole('button', { name: 'Open saved Membership evidence #90' });
  await reopen.click();
  const summary = frame.getByRole('textbox', { name: 'Reviewer summary', exact: true });
  const note = 'Confirm the registered committee changes before proceeding.';
  await summary.fill(note);
  assert.match(await frame.locator('.markdown-preview').innerText(), /VOTE: Pending/);
  await frame.getByRole('button', { name: 'Copy review Markdown', exact: true }).click();
  await frame.getByText(/^Review Markdown selected for manual copying\./).waitFor();
  const generated = frame.getByRole('textbox', { name: 'Generated Markdown', exact: true });
  assert.equal(await generated.evaluate(input => input.readOnly && input === input.ownerDocument.activeElement
    && input.selectionStart === 0 && input.selectionEnd === input.value.length), true);
  const copied = await generated.inputValue();
  assert.match(copied, /\*\*VOTE\*\*: Pending/);
  assert.ok(copied.includes(note));
  assert.match(copied, /would stay at 50 members\. 1 node would join and 1 node would leave\./);
  assert.match(copied, /the check covered 1 of 24 listed subnets/);
  assert.match(copied, /## Node changes[\s\S]*Registered decentralisation and geographic comparison/);
  assert.match(copied, /Country distribution/);
  console.log('The embedded manual-copy fallback selected the full current review, including its summary and Pending vote.');
  await frame.getByRole('button', { name: 'Prepare and retain review ZIP' }).click();
  await frame.getByText(/Review ZIP prepared and retained/).waitFor();
  async function download(button) {
    const pending = page.waitForEvent('download');
    await button.click();
    return (await pending).path();
  }
  const reviewZip = frame.getByRole('button', { name: /^Download review ZIP / });
  async function downloadReviewZip() {
    if (process.env.PREPARED_BROWSER !== 'firefox') return download(reviewZip);
    let started = false;
    const pending = page.waitForEvent('download').then(download => { started = true; return download; });
    await reviewZip.click();
    await frame.getByText('Choose Save file above this widget in Nexus.', { exact: true }).waitFor();
    const save = page.getByRole('button', { name: 'Save file', exact: true });
    await save.waitFor();
    assert.equal(started, false, 'A file offer requires a separate host action.');
    await snapshot('firefox-save');
    await save.click();
    await save.waitFor({ state: 'hidden' });
    return (await pending).path();
  }
  const beforeZip = await downloadReviewZip();
  assert.equal(execFileSync('unzip', ['-p', beforeZip, 'review.md']).toString(), copied);
  if (visuals) {
    await writeFile(join(visuals, 'membership-review.md'), copied);
    await snapshot('membership-publication');
  }

  await page.getByRole('button', { name: 'Other workspace', exact: true }).click();
  await page.getByRole('button', { name: title, exact: true }).click();
  assert.equal(await summary.inputValue(), note);
  assert.equal(widgetDocuments.length, activeDocuments);
  await page.getByRole('button', { name: 'Edit dashboard' }).click();
  await page.getByRole('button', { name: 'Save dashboard' }).click();
  await page.getByText('Dashboard saved in this browser.', { exact: true }).waitFor();
  const exported = await download(page.getByRole('button', { name: 'Export dashboard' }));
  const bytes = await readFile(exported, 'utf8');
  const saved = JSON.parse(bytes);
  assert.equal(saved.id, id);
  assert.equal(saved.revision, 1);
  assert.deepEqual(saved.views.map(view => view.id), ['overview', 'independent']);
  assert.deepEqual(saved.views[0].widgets[0].configuration, { version: 1, value: {} });
  assert.ok(!bytes.includes(note));

  replica.unavailable = true;
  await page.reload();
  await page.getByText('Connected', { exact: true }).waitFor({ state: 'attached' });
  await frame.getByText('The proposal list could not be verified.', { exact: true }).waitFor();
  await frame.getByText('Saved reviews', { exact: true }).click();
  await reopen.click();
  assert.equal(await registry.textContent(), pin);
  assert.equal(await summary.inputValue(), note);
  assert.deepEqual(await readFile(await downloadReviewZip()), await readFile(beforeZip));
  if (measure) {
    const previous = queryPaths.length;
    await measureTwenty('Locally held certified review', async () => {
      await frame.getByRole('button', { name: 'Back to proposals' }).click();
      const started = performance.now();
      await reopen.click();
      await resultSummary.waitFor();
      await registry.waitFor();
      await summary.waitFor();
      return performance.now() - started;
    });
    assert.equal(queryPaths.length, previous);
  }
  const timing = overviewMs === undefined ? '' : ` ${overviewMs} ms to the overview, ${detailMs} ms to the cached network result.`;
  console.log('Certified Nexus composition at ' + page.viewportSize().width + ' px.' + timing + ' Focus, saved dashboard and offline ZIP verified.');
}

async function checkPreparedNexusSpeech(page, frame, replica, { focus, open, returnDashboard }) {
  const log = process.env.PREPARED_NEXUS_SPEECH_LOG;
  // Speech Dispatcher logs actual SSIP requests. Remove its word-boundary
  // marks without accepting unrelated lines from the screen reader debug log.
  const announced = async (pattern, action) => {
    const offset = (await readFile(log)).length;
    await action();
    for (let attempt = 0; attempt < 60; attempt++) {
      const messages = (await readFile(log)).subarray(offset).toString()
        .split('\n').filter(line => line.includes('DATA:|<speak'))
        .map(line => line.slice(line.indexOf('<speak')).replace(/<[^>]+>/g, '').trim());
      const match = messages.find(text => pattern.test(text));
      if (match) {
        console.log('Orca speech request: ' + match);
        return;
      }
      if (attempt === 59) assert.fail('Missing speech matching ' + pattern + '. Received ' + JSON.stringify(messages));
      await delay(100);
    }
  };

  await announced(/Focus Proposal overview/i, () => focus.focus());
  await announced(/Return to dashboard/i, async () => {
    await page.keyboard.press('Enter');
    await returnDashboard.waitFor();
  });
  const refresh = frame.getByRole('button', { name: 'Refresh proposal list' });
  await announced(/Coverage and refresh/i, () => page.keyboard.press('Tab'));
  await announced(/Refresh proposal list/i, () => page.keyboard.press('Tab'));
  assert.ok(await refresh.evaluate(el => el.ownerDocument.activeElement === el));
  await announced(/Open Membership proposal/i, () => open.focus());
  await announced(/Disposable pilot proposal/i, async () => {
    await page.keyboard.press('Enter');
    await frame.getByText('The proposed result has 50 nodes. 1 join and 1 leave.', { exact: true }).waitFor();
  });
  await announced(/Back to proposals/i, () => page.keyboard.press('Shift+Tab'));
  await announced(/Return to dashboard/i, () => page.keyboard.press('Shift+Tab'));
  await announced(/Focus Proposal overview/i, () => page.keyboard.press('Enter'));
  assert.ok(await focus.evaluate(el => document.activeElement === el));
  await frame.getByRole('button', { name: 'Back to proposals' }).press('Enter');
  replica.unavailable = true;
  await refresh.focus();
  await announced(/proposal list could not be verified/i, async () => {
    await page.keyboard.press('Enter');
    await frame.getByText('The proposal list could not be verified.', { exact: true }).waitFor();
  });
}

async function checkOverviewAccessibility(page, frame, replica, queryPaths) {
  const refresh = frame.getByRole('button', { name: 'Refresh proposal list' });
  const review = frame.getByRole('button', { name: 'Open Membership proposal #90' });
  function holdQuery() {
    const held = { started: Promise.withResolvers(), release: Promise.withResolvers(), completed: Promise.withResolvers() };
    replica.holdNextQuery = held;
    return held;
  }
  function ownsFocus(control) {
    return control.evaluate(element => element.ownerDocument.activeElement === element);
  }
  let held = holdQuery();
  await refresh.focus();
  await page.keyboard.press('Enter');
  await held.started.promise;
  assert.equal(await ownsFocus(refresh), true, 'Refresh keeps keyboard focus while its query is pending');
  const pendingCount = queryPaths.length;
  await page.keyboard.press('Enter');
  assert.equal(queryPaths.length, pendingCount);
  assert.match(await frame.locator('#status').ariaSnapshot(), /status:[\s\S]*Checking the prepared proposal list/);
  held.release.resolve();
  await held.completed.promise;
  await frame.locator('#status').filter({ hasText: /Governance scan/ }).waitFor();
  assert.equal(await ownsFocus(refresh), true);

  held = holdQuery();
  await refresh.focus();
  await page.keyboard.press('Enter');
  await held.started.promise;
  const firstResult = frame.locator('#results button').first();
  await page.keyboard.press('Tab');
  assert.equal(await ownsFocus(firstResult), true);
  const refreshPosition = await firstResult.evaluate(control => control.getBoundingClientRect().top);
  held.release.resolve();
  await held.completed.promise;
  await frame.locator('#status').filter({ hasText: /Governance scan/ }).waitFor();
  assert.equal(await ownsFocus(firstResult), true, 'Refreshing restores focus to the corresponding result');
  const refreshedPosition = await firstResult.evaluate(control => control.getBoundingClientRect().top);

  held = holdQuery();
  await review.focus();
  const overviewScroll = await review.evaluate(control => {
    const document = control.ownerDocument;
    const view = document.defaultView;
    const upper = Math.min(control.getBoundingClientRect().top + view.scrollY,
      document.scrollingElement.scrollHeight - view.innerHeight);
    view.scrollTo({ top: upper - 37, behavior: 'instant' });
    return view.scrollY;
  });
  assert.ok(overviewScroll > 0, 'the selected proposal starts below the overview top');
  await page.keyboard.press('Enter');
  await held.started.promise;
  assert.equal(await ownsFocus(review), true, 'Opening a result keeps its trigger focused until the result is ready');
  assert.match(await review.evaluate(el => el.getAttribute('aria-disabled')), /^true$/);
  const pendingOpen = queryPaths.length;
  await page.keyboard.press('Enter');
  assert.equal(queryPaths.length, pendingOpen);
  assert.match(await frame.getByRole('list', { name: 'Prepared proposals' }).ariaSnapshot(),
    /status:[\s\S]*Checking the prepared evidence/);
  held.release.resolve();
  await held.completed.promise;
  const heading = frame.locator('#review h1');
  await heading.waitFor();
  assert.equal(await ownsFocus(heading), true);
  const tree = await frame.locator('#review').ariaSnapshot();
  assert.match(tree, /heading "#90 · Synthetic 50-member replacement"/);
  assert.match(tree, /group "Resulting committee registered locations"/);
  assert.match(tree, /Unmapped nodes \(1\)/);
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: viewport.height });
  const topology = frame.getByText('Registered topology comparison', { exact: true });
  await topology.focus();
  await page.keyboard.press('Enter');
  await frame.getByText('Nodes with missing grouping', { exact: true }).first().waitFor();
  assert.equal(await page.locator('html').evaluate(html => html.scrollWidth > html.clientWidth), false);
  const reflow = await frame.locator('html').evaluate(html => ({
    width: html.clientWidth, total: html.scrollWidth,
    outside: [...html.querySelectorAll('#review *')].filter(el => el.getBoundingClientRect().right > html.clientWidth
      && !el.parentElement.closest('.table-wrap, .map-frame')).slice(0, 15).map(el => ({
      element: el.tagName + '.' + el.className, text: el.textContent.slice(0, 100), width: Math.round(el.getBoundingClientRect().width),
    })),
  }));
  assert.equal(reflow.total, reflow.width, JSON.stringify(reflow));
  await page.setViewportSize(viewport);
  const back = frame.getByRole('button', { name: 'Back to proposals' });
  await back.focus();
  await page.keyboard.press('Enter');
  assert.equal(await ownsFocus(review), true);
  const returnedScroll = await review.evaluate(control => control.ownerDocument.defaultView.scrollY);
  assert.ok(Math.abs(returnedScroll - overviewScroll) <= 1,
    `the overview returned to scroll position ${returnedScroll}, expected ${overviewScroll}`);
  assert.ok(Math.abs(refreshedPosition - refreshPosition) <= 1,
    `the refreshed proposal moved from ${refreshPosition} to ${refreshedPosition} in the viewport`);

  replica.unavailable = true;
  await page.keyboard.press('Enter');
  await frame.getByText('This result could not be opened. Refresh the proposal list and try again.').waitFor();
  assert.equal(await ownsFocus(review), true);
  assert.match(await frame.getByRole('list', { name: 'Prepared proposals' }).ariaSnapshot(),
    /status:[\s\S]*This result could not be opened/);
  replica.unavailable = false;
  await refresh.focus();
  await page.keyboard.press('Enter');
  await frame.locator('#status').filter({ hasText: /Governance scan/ }).waitFor();

  for (const target of [frame.locator('#status'), refresh, review]) {
    const ratio = await target.evaluate(element => {
      const rgb = value => value.match(/\d+(?:\.\d+)?/g).map(Number);
      const foreground = rgb(getComputedStyle(element).color);
      let background;
      for (let node = element; node; node = node.parentElement) {
        const color = rgb(getComputedStyle(node).backgroundColor);
        if (color.length === 3 || color[3] === 1) {
          background = color;
          break;
        }
      }
      const luminance = color => color.slice(0, 3).map(value => value / 255)
        .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
        .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
      const values = [foreground, background ?? [255, 255, 255]].map(luminance).sort((a, b) => b - a);
      return (values[0] + 0.05) / (values[1] + 0.05);
    });
    assert.ok(ratio >= 4.5, 'Overview text and controls meet 4.5:1 in the default theme');
  }

  await page.setViewportSize({ width: 320, height: viewport.height });
  assert.equal(await page.locator('html').evaluate(html => html.scrollWidth > html.clientWidth), false);
  assert.equal(await frame.locator('html').evaluate(html => html.scrollWidth > html.clientWidth), false);
  await page.setViewportSize(viewport);
  console.log('Prepared Nexus accessibility: named frame and proposal list, live status, retained focus through delayed queries, named map, overview text contrast and 320 px reflow.');
}

async function measureTwenty(label, run) {
  const values = [];
  for (let count = 0; count < 20; count++) values.push(await run());
  values.sort((a, b) => a - b);
  console.log(`${label} at 390 px (n=20): p50 ${Math.round(values[9])} ms, p95 ${Math.round(values[18])} ms, range ${Math.round(values[0])}–${Math.round(values[19])} ms.`);
}
