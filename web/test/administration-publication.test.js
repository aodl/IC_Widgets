import assert from 'node:assert/strict';
import test from 'node:test';
import { administrationPublicationOptions, relatedSummary } from '../src/administration-review.js';

const saved = { attribution: 'Saved attribution', neuronLinks: 'Saved link | https://dashboard.internetcomputer.org/neuron/123', footer: 'Saved footer' };

test('administration preserves legacy inheritance and explicitly empty legacy footers', () => {
  const inherited = administrationPublicationOptions({ attribution: '', footer: '' }, saved);
  assert.equal(inherited.template.attribution, saved.attribution);
  assert.equal(inherited.template.neuronLinks, saved.neuronLinks);
  assert.equal(inherited.template.footer, '');
  assert.equal(administrationPublicationOptions({ attribution: 'Authored' }, saved).template.neuronLinks, saved.neuronLinks);
  assert.equal(administrationPublicationOptions({}, {}).template.attribution, '');
});

test('explicit omission and empty custom values remove optional publication blocks', () => {
  for (const mode of ['omit', 'custom']) {
    const { template } = administrationPublicationOptions({ attributionMode: mode, footerMode: mode }, saved);
    assert.deepEqual([template.attribution, template.neuronLinks, template.footer], ['', '', '']);
  }
  const { template } = administrationPublicationOptions({ attributionMode: 'custom', attribution: 'Authored',
    attributionLinks: 'Own link | https://dashboard.internetcomputer.org/neuron/456', footerMode: 'custom', footer: 'Own footer' }, saved);
  assert.equal(template.attribution, 'Authored');
  assert.match(template.neuronLinks, /456/);
  assert.equal(template.footer, 'Own footer');
});

test('text-only coverage cannot imply an exhaustive executable search', () => {
  const text = relatedSummary({ proposals: [], issues: [], pagination_complete: true, textual_checked: 27,
    executable_unchecked: 27 }).join(' ');
  assert.match(text, /27 full proposal texts checked/);
  assert.match(text, /executable actions were unsupported/);
  assert.doesNotMatch(text, /No supported executable relationship/);
});
