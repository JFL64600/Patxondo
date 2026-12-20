import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { test } from 'node:test';
import { stripVTControlCharacters } from 'node:util';
import { chromium } from 'playwright-core';

async function startApp(t) {
  const server = spawn(process.execPath, [
    'node_modules/@angular/cli/bin/ng.js',
    'serve',
    '--configuration',
    'mobile-test',
    '--host',
    '127.0.0.1',
    '--port',
    '0',
    '--no-live-reload',
    '--watch=false',
  ]);
  const closed = new Promise((resolve) => server.once('close', resolve));
  t.after(async () => {
    server.kill();
    await closed;
  });

  let output = '';
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error(`Angular server did not start:\n${output}`)),
      60_000,
    );
    const append = (chunk) => {
      output += chunk;
      const url = stripVTControlCharacters(output).match(/http:\/\/127\.0\.0\.1:[1-9]\d*\/?/)?.[0];
      if (url) {
        clearTimeout(timeout);
        resolve(url);
      }
    };
    server.stdout.on('data', append);
    server.stderr.on('data', append);
    server.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    server.once('close', (code) => {
      clearTimeout(timeout);
      reject(new Error(`Angular server exited (${code}):\n${output}`));
    });
  });
}

test('saves a final match from the mobile score pad and restores it after reload', async (t) => {
  const url = await startApp(t);
  const browser = await chromium.launch({ channel: process.env.MOBILE_TEST_BROWSER ?? 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(5_000);
  const panel = page.getByRole('tabpanel', { name: 'Phases finales' });
  const round = panel.getByRole('combobox', { name: 'Tour', exact: true });
  const previous = panel.getByRole('button', { name: 'Tour précédent' });
  const next = panel.getByRole('button', { name: 'Tour suivant' });
  const match = panel.getByRole('listitem').filter({
    has: page.getByText('Partie 1', { exact: true }),
  });
  const triggers = match.getByRole('button', { name: /Score de/ });
  const openFinals = async () => {
    await page.getByRole('tab', { name: 'Phases finales' }).tap();
    await round.waitFor();
  };

  await page.goto(new URL('plakondo/events/mobile-finals', url).href);
  await openFinals();
  assert.equal(await panel.getByRole('button', { name: /plein écran/i }).count(), 0);
  assert.equal(
    await round.evaluate((select) => getComputedStyle(select.parentElement).display),
    'grid',
  );
  assert.equal(await round.inputValue(), '0');
  assert.equal(await previous.isDisabled(), true);
  await next.tap();
  await panel.getByText('Partie 5', { exact: true }).waitFor();
  assert.equal(await round.inputValue(), '1');
  await round.selectOption('2');
  await panel.getByText('Partie 7', { exact: true }).waitFor();
  assert.equal(await next.isDisabled(), true);
  await previous.tap();
  await panel.getByText('Partie 5', { exact: true }).waitFor();
  assert.equal(await round.inputValue(), '1');
  await round.selectOption('0');

  await triggers.nth(0).tap();
  const dialog = panel.getByRole('dialog');
  await dialog.waitFor();
  assert.equal(await dialog.evaluate((element) => element.matches(':modal')), true);
  await dialog.getByRole('button', { name: '13', exact: true }).tap();
  await triggers.nth(1).tap();
  assert.equal(await dialog.getByRole('button', { name: '13', exact: true }).isDisabled(), true);
  await dialog.getByRole('button', { name: '3', exact: true }).tap();

  await page.waitForFunction(
    () => {
      const setup = JSON.parse(localStorage.getItem('mobile-finals') ?? 'null');
      return setup?.finalScores?.some(
        ({ bracket, match, scoreA, scoreB }) =>
          bracket === 0 && match === 1 && scoreA === 13 && scoreB === 3,
      );
    },
    undefined,
    { timeout: 5_000 },
  );
  await page.getByText('Enregistrement…', { exact: true }).waitFor({ state: 'hidden' });
  await page.reload();
  await openFinals();
  await round.selectOption('0');
  assert.deepEqual(
    (await triggers.allTextContents()).map((value) => value.trim()),
    ['13', '3'],
  );
});
