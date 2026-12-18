import { createHash } from 'node:crypto';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const maps = [
  ['Download resulting committee PNG', /^result-[a-z0-9-]+$/],
  ['Download map PNG', /^(subnet|boundary)$/],
  ['Download proposed roster map PNG', /^proposed-roster$/],
  ['Download remaining subnet PNG', /^remaining$/],
  ['Download new subnet PNG', /^destination$/],
  ['Download projected hosting committee PNG', /^projected-hosting-committee$/],
  ['Download source subnet registered roster PNG', /^source-registered-roster$/],
  ['Download destination subnet registered roster PNG', /^destination-registered-roster$/],
];
const maxBytes = 4 * 1024 * 1024;
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');

export async function retainReviewMaps(page, view, origin, proposal, directory, budgetMs) {
  const deadline = performance.now() + Math.min(budgetMs, 16000);
  const remaining = () => Math.max(0, deadline - performance.now());
  const records = [];
  const disclosures = ['Proposed roster map'];
  const projected = view.getByRole('button', { name: 'Download projected hosting committee PNG', exact: true });
  if (await projected.count() === 0) disclosures.push('Registered input roster maps');
  for (const caption of disclosures) {
    const disclosure = view.locator('details:not([open]) > summary').filter({ hasText: new RegExp(`^${caption}$`) });
    if (remaining() > 1000 && await disclosure.count() === 1 && await disclosure.isVisible()) {
      await disclosure.click({ timeout: 1000 }).catch(() => {});
    }
  }

  const filename = new RegExp(`^proposal-${proposal}-([a-z0-9-]+)-registry-([0-9]+)(?:-(?:observed|projected))?\\.png$`);
  for (const [label, role] of maps) {
    if (records.length === 2 || remaining() < 1000) break;
    const button = view.getByRole('button', { name: label, exact: true });
    if (await button.count() !== 1 || !await button.isEnabled()) continue;
    try {
      const timeout = Math.min(6500, remaining());
      const [download] = await Promise.all([page.waitForEvent('download', { timeout }), button.click({ timeout })]);
      const name = download.suggestedFilename();
      const matched = filename.exec(name);
      const url = new URL(download.url());
      if (url.protocol !== 'blob:' || url.origin !== origin || !matched || !role.test(matched[1])) {
        throw new Error('unexpected download identity');
      }
      const path = await download.path();
      const { size } = await stat(path);
      if (size <= pngSignature.length || size > maxBytes) throw new Error('unexpected image size');
      const bytes = await readFile(path);
      if (!bytes.subarray(0, pngSignature.length).equals(pngSignature)) throw new Error('expected a PNG');
      const file = `map-${records.length + 1}.png`;
      await writeFile(join(directory, file), bytes, { flag: 'wx' });
      records.push({ label, file, name, pin: matched[2], bytes: size, sha256: createHash('sha256').update(bytes).digest('hex') });
    } catch {
      records.push({ label, error: 'Native PNG export was unavailable or could not be verified.' });
    }
  }
  return records;
}
