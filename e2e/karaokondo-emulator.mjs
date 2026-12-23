import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright-core';

test('manages a public Karaokondo event through Firestore and keeps local videos untouched', async (t) => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8085');
  const server = createServer(async (request, response) => {
    const name = request.url.split('?')[0].slice(1);
    const asset = /^[\w.-]+\.(js|css)$/.test(name) ? name : 'index.html';
    try {
      const body = await readFile(join('dist', 'patxondo', 'browser', asset));
      const mime = asset.endsWith('.js')
        ? 'text/javascript'
        : asset.endsWith('.css')
          ? 'text/css'
          : 'text/html';
      response.writeHead(200, { 'Content-Type': mime }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const folder = await mkdtemp(join(tmpdir(), 'karaokondo-'));
  t.after(() => rm(folder, { recursive: true }));
  const nested = join(folder, 'clips');
  await mkdir(nested);
  const video = join(nested, 'Artiste - Chanson.mp4');
  await writeFile(video, 'fixture content');
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.addInitScript(() => localStorage.setItem('karaokondo.emulator', 'on'));
  page.setDefaultTimeout(10_000);
  const title = `Soirée ${Date.now()}`;
  await page.goto(`${base}/karaokondo`);
  await page
    .getByRole('button', { name: /créer|nouvel/i })
    .first()
    .click();
  await page.getByLabel('Nom de l’évènement').fill(title);
  await page.locator('input[webkitdirectory]').setInputFiles(folder);
  await page.getByRole('button', { name: 'Créer l’évènement' }).click();
  await page.getByRole('link', { name: new RegExp(title) }).click();
  await page.getByRole('heading', { name: title }).waitFor();
  const detail = page.url();
  const documentUrl = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/demo-karaokondo/databases/(default)/documents/karaoke-events/${detail.split('/').at(-1)}`;
  assert.equal((await fetch(documentUrl)).status, 200);

  await page.reload();
  await page.getByText('Chanson · Artiste', { exact: true }).waitFor();
  await page.getByText(/Aucun dossier vidéo/).waitFor();
  await page.locator('input[webkitdirectory]').setInputFiles(folder);
  await page.getByText('1 sur 1 dans le dossier sélectionné.').waitFor();
  await page.getByRole('button', { name: 'Participants' }).click();
  for (const name of ['Ane', 'Jon']) {
    await page.getByLabel('Nom du participant').fill(name);
    await page.getByRole('button', { name: 'Ajouter' }).click();
    await page.getByRole('button', { name: `Retirer ${name}` }).waitFor();
  }
  await page.getByRole('button', { name: 'Déroulé' }).click();
  await page.getByText('Le déroulé de la soirée sera défini plus tard.').waitFor();
  await page.getByRole('button', { name: 'Historique' }).click();
  await page.getByLabel('Clip du passage').selectOption({ label: 'Chanson · Artiste' });
  await page.getByLabel('Ane', { exact: true }).check();
  await page.getByLabel('Jon', { exact: true }).check();
  await page.getByRole('button', { name: 'Enregistrer le passage' }).click();
  await page.getByText(/Ane, Jon/).waitFor();

  await page.getByRole('button', { name: 'Participants' }).click();
  await page.getByRole('button', { name: 'Retirer Jon' }).click();
  await page.getByRole('button', { name: 'Retirer Jon' }).waitFor({ state: 'hidden' });
  await page.reload();
  await page.getByRole('button', { name: 'Historique' }).click();
  await page.getByText(/Ane, Jon/).waitFor();

  await page.getByRole('link', { name: 'Retour aux évènements' }).click();
  const confirmation = page.waitForEvent('dialog').then(async (dialog) => {
    assert.ok(dialog.message().includes(title));
    await dialog.accept();
  });
  await page.getByRole('button', { name: new RegExp(`supprimer.*${title}`, 'i') }).click();
  await confirmation;
  await page.getByRole('heading', { name: 'Aucun événement pour le moment' }).waitFor();
  assert.equal((await fetch(documentUrl)).status, 404, 'Firestore must confirm deletion');
  await page.goto(detail);
  try {
    await page.getByText(/introuvable ou a été supprimé/).waitFor();
  } catch (error) {
    throw new Error(
      `Unexpected detail at ${page.url()}: ${await page.locator('main').innerText()}`,
      {
        cause: error,
      },
    );
  }
  assert.equal(await readFile(video, 'utf8'), 'fixture content');
});
