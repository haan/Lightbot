import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'vite';

const endpoint = 'https://form.taxi/s/build-test';

async function bundle(web, url) {
  const result = await build({
    configFile: web ? 'vite.config.mjs' : 'vite.offline.config.mjs',
    mode: web ? 'web' : 'production',
    define: { 'import.meta.env.VITE_FEEDBACK_URL': JSON.stringify(url) },
    logLevel: 'silent',
    build: { write: false },
  });
  return [result].flat().flatMap(output => output.output)
    .map(file => file.type === 'chunk' ? file.code : file.source).join('\n');
}

test('only the configured web build includes the feedback form, CSS and endpoint', async () => {
  const configured = await bundle(true, endpoint);
  assert.ok(configured.includes(endpoint));
  assert.ok(configured.includes('feedbackDialog'));
  assert.ok(configured.includes('.feedback-link'));

  // Even a machine-wide environment variable must not enable feedback in the ZIP.
  for (const output of [await bundle(false, endpoint), await bundle(true, '')]) {
    assert.ok(output.includes('welcomeScreen'));
    assert.ok(!/form\.taxi|feedbackDialog|feedback-link|Teacher feedback/.test(output));
  }
});
