import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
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
  await page.addInitScript(() => {
    localStorage.setItem('karaokondo.emulator', 'on');
    // Playwright cannot drive the native directory picker; use the portable fallback input.
    Object.defineProperty(window, 'showDirectoryPicker', { value: undefined, configurable: true });
  });
  page.setDefaultTimeout(10_000);
  const title = `Soirée ${Date.now()}`;
  await page.goto(`${base}/karaokondo`);
  await page
    .getByRole('button', { name: /créer|nouvel/i })
    .first()
    .click();
  await page.getByLabel('Nom de l’événement').fill(title);
  await page.locator('input[webkitdirectory]').setInputFiles(folder);
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await page.getByRole('link', { name: new RegExp(title) }).click();
  await page.getByRole('heading', { name: title }).waitFor();
  const detail = page.url();
  const eventId = new URL(detail).pathname.split('/').at(-1);
  assert.match(eventId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const documentsUrl = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/demo-karaokondo/databases/(default)/documents`;
  const documentUrl = `${documentsUrl}/events/${eventId}`;
  const created = await fetch(documentUrl);
  assert.equal(created.status, 200);
  const { fields } = await created.json();
  const sourceFolder = basename(folder);
  assert.equal(fields.sourceFolder.stringValue, sourceFolder);
  for (const path of ['events/not-a-guid', `karaoke-events/${eventId}`]) {
    const invalid = await fetch(`${documentsUrl}/${path}?currentDocument.exists=false`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    });
    assert.equal(invalid.status, 403, `Firestore must reject creation at ${path}`);
  }
  const moved = await fetch(`${documentUrl}?updateMask.fieldPaths=sourceFolder`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { sourceFolder: { stringValue: 'Autre dossier' } } }),
  });
  assert.equal(moved.status, 403, 'Firestore must keep the source folder fixed');

  await page.reload();
  await page.getByText('Chanson · Artiste', { exact: true }).waitFor();
  assert.equal(await page.getByText(sourceFolder).count(), 0, 'The source folder is not shown');
  await page.getByRole('button', { name: /choisir/i }).waitFor({ state: 'detached' });
  // The refresh action stays available from another tab and brings back the catalogue.
  await page.getByRole('tab', { name: 'Participants' }).click();

  const other = await mkdtemp(join(tmpdir(), 'autre-'));
  t.after(() => rm(other, { recursive: true }));
  await writeFile(join(other, 'Intrus - Clip.mp4'), 'other');
  const wrongChooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Rafraîchir les clips' }).click();
  await (await wrongChooser).setFiles(other);
  await page.getByText(/Ce n’est pas le dossier source/).waitFor();
  await page.getByText('Clip · Intrus').waitFor({ state: 'detached' });

  await writeFile(join(nested, 'Autre - Nouveau.mp4'), 'new fixture');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Rafraîchir les clips' }).click();
  await (await chooser).setFiles(folder);
  await page.getByText('Nouveau · Autre', { exact: true }).waitFor();
  assert.equal(await page.getByText(/Catalogue à jour/).count(), 0, 'No refresh report');
  const refreshed = (await (await fetch(documentUrl)).json()).fields;
  assert.equal(refreshed.clipCount.integerValue, '2');
  assert.equal(refreshed.sourceFolder.stringValue, sourceFolder);
  const clipIds = (data) =>
    data.clips.arrayValue.values.map(({ mapValue }) => mapValue.fields.id.stringValue);
  assert.ok(clipIds(refreshed).includes(clipIds(fields)[0]), 'Unchanged clips keep their ID');

  await page.getByRole('tab', { name: 'Participants' }).click();
  for (const name of ['Ane', 'Jon']) {
    await page.getByLabel('Nom du participant').fill(name);
    await page.getByRole('button', { name: 'Ajouter' }).click();
    await page.getByRole('button', { name: `Retirer ${name}` }).waitFor();
  }
  await page.getByRole('tab', { name: 'Déroulé' }).click();
  await page.getByText('Le déroulé de la soirée sera défini plus tard.').waitFor();
  await page.getByRole('tab', { name: 'Historique' }).click();
  await page.getByLabel('Clip du passage').selectOption({ label: 'Chanson · Artiste' });
  await page.getByLabel('Ane', { exact: true }).check();
  await page.getByLabel('Jon', { exact: true }).check();
  await page.getByRole('button', { name: 'Enregistrer le passage' }).click();
  await page.getByText(/Ane, Jon/).waitFor();

  await page.getByRole('tab', { name: 'Participants' }).click();
  await page.getByRole('button', { name: 'Retirer Jon' }).click();
  await page.getByRole('button', { name: 'Retirer Jon' }).waitFor({ state: 'hidden' });
  await page.reload();
  await page.getByRole('tab', { name: 'Historique' }).click();
  await page.getByText(/Ane, Jon/).waitFor();

  await page.getByRole('link', { name: 'Karaokondo, événements' }).click();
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
