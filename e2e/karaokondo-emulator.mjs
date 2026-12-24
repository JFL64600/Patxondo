import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
  const video = join(nested, 'Artiste - Chanson.webm');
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
  const videoBytes = Buffer.from(
    await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 24;
      const context = canvas.getContext('2d');
      const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: 'video/webm' });
      const chunks = [];
      const ended = new Promise((resolve) => recorder.addEventListener('stop', resolve));
      recorder.addEventListener('dataavailable', ({ data }) => chunks.push(data));
      recorder.start();
      for (let frame = 0; frame < 50; frame++) {
        context.fillStyle = frame % 2 ? 'blue' : 'red';
        context.fillRect(0, 0, 24, 24);
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
      recorder.stop();
      await ended;
      return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
    }),
  );
  await writeFile(video, videoBytes);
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
  const patch = (url, fields) =>
    fetch(
      `${url}?${new URLSearchParams(Object.keys(fields).map((key) => ['updateMask.fieldPaths', key]))}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields }),
      },
    );
  const stringValue = (value) => ({ stringValue: value });
  const integerValue = (value) => ({ integerValue: `${value}` });
  const mapValue = (fields) => ({ mapValue: { fields } });
  const arrayValue = (values) => ({ arrayValue: { values } });
  const created = await fetch(documentUrl);
  assert.equal(created.status, 200);
  const { fields } = await created.json();
  const sourceFolder = basename(folder);
  assert.equal(fields.sourceFolder.stringValue, sourceFolder);
  assert.deepEqual(fields.nextParticipantId, integerValue(1));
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

  await page.goto(`${detail}?catalogue-demo=1`);
  const catalogue = page.getByRole('tabpanel', { name: 'Catalogue' }).getByRole('list');
  const labels = catalogue.getByRole('listitem');
  await labels.nth(500).waitFor();
  const [realClip, ...samples] = await labels.allTextContents();
  assert.equal(realClip.trim(), 'Chanson - Artiste');
  assert.equal(samples.length, 500);
  assert.equal(new Set(samples).size, 500);
  assert.ok(samples.every((label) => /^.+ - .+$/.test(label.trim())));
  assert.equal(await catalogue.evaluate((list) => getComputedStyle(list).listStyleType), 'none');
  await page.goto(detail);
  await page.getByText('Chanson - Artiste', { exact: true }).waitFor();
  assert.equal(await labels.count(), 1);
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
  await page.getByText('Clip - Intrus').waitFor({ state: 'detached' });

  await writeFile(join(nested, 'Autre - Nouveau.webm'), videoBytes);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Rafraîchir les clips' }).click();
  await (await chooser).setFiles(folder);
  await page.getByText('Nouveau - Autre', { exact: true }).waitFor();
  assert.equal(await page.getByText(/Catalogue à jour/).count(), 0, 'No refresh report');
  const refreshed = (await (await fetch(documentUrl)).json()).fields;
  assert.equal(refreshed.clipCount.integerValue, '2');
  assert.equal(refreshed.sourceFolder.stringValue, sourceFolder);
  const clipIds = (data) =>
    data.clips.arrayValue.values.map(({ mapValue }) => mapValue.fields.id.stringValue);
  assert.ok(clipIds(refreshed).includes(clipIds(fields)[0]), 'Unchanged clips keep their ID');

  const addParticipant = page.getByRole('button', { name: 'Ajouter un participant' });
  const participantName = page.getByRole('textbox', { name: 'Nom du participant', exact: true });
  const participantInputs = page.locator('.participants').getByRole('textbox');
  const openDraft = async () => {
    await addParticipant.click();
    await page.waitForFunction(() =>
      document.activeElement?.matches('.participants li:last-child input'),
    );
    assert.equal(await participantInputs.last().getAttribute('aria-label'), 'Nom du participant');
  };
  assert.equal(await participantName.count(), 0);
  await openDraft();
  assert.equal(await page.getByRole('button', { name: 'Ajouter', exact: true }).count(), 0);
  await participantName.fill('À annuler');
  await page.getByRole('button', { name: 'Annuler l’ajout du participant' }).click();
  await participantName.waitFor({ state: 'detached' });

  const programme = page.getByRole('tab', { name: 'Déroulé' });
  const draw = page.getByRole('button', { name: 'Tirer au sort' });
  for (const name of ['Ane', 'Jon']) {
    await openDraft();
    if (name === 'Jon') {
      const size = (input) =>
        input.evaluate(({ offsetWidth, offsetHeight }) => [offsetWidth, offsetHeight]);
      const ane = page.getByRole('textbox', { name: 'Modifier le nom de Ane' });
      assert.deepEqual(await size(ane), await size(participantName));
    }
    await participantName.fill(name);
    await participantName.press(name === 'Ane' ? 'Enter' : 'Shift+Tab');
    await page.getByRole('button', { name: `Retirer ${name}` }).waitFor();
    await participantName.waitFor({ state: 'detached' });
    if (name === 'Ane') {
      await programme.click();
      await page.getByLabel('Clip du passage').waitFor();
      assert.equal(await draw.count(), 0);
    }
  }
  assert.deepEqual(
    await participantInputs.evaluateAll((inputs) => inputs.map((input) => input.value)),
    ['Ane', 'Jon'],
  );
  await openDraft();
  const layout = () =>
    page.locator('.participants li').evaluateAll((entries) =>
      entries.map(({ offsetLeft, offsetTop, offsetWidth, offsetHeight }) => ({
        x: offsetLeft,
        y: offsetTop,
        size: [offsetWidth, offsetHeight],
      })),
    );
  const viewport = page.viewportSize();
  const wide = await layout();
  assert.equal(wide[2].y, wide[0].y);
  assert.ok(wide[2].x > wide[1].x && wide[1].x > wide[0].x);

  await page.setViewportSize({ ...viewport, width: 640 });
  const wrapped = await layout();
  assert.equal(wrapped[1].y, wrapped[0].y);
  assert.ok(wrapped[2].y > wrapped[1].y);
  assert.equal(wrapped[2].x, wrapped[0].x);
  assert.deepEqual(
    wrapped.map(({ size }) => size),
    wide.map(({ size }) => size),
  );

  await page.setViewportSize(viewport);
  await page.getByRole('button', { name: 'Annuler l’ajout du participant' }).click();
  const history = page.getByRole('tab', { name: 'Historique' });
  const clipSelect = page.getByLabel('Clip du passage');
  const schedule = page.getByRole('button', { name: 'Ajouter au déroulé' });
  const microphone = { name: 'Lancer le passage' };
  const duet = page.getByRole('listitem').filter({ hasText: /Ane, Jon/ });
  const solo = page.getByRole('listitem').filter({ hasText: /Nouveau · Autre/ });
  await programme.click();
  await page.getByText('Aucun passage prévu.').waitFor();
  const aneSinger = page.getByLabel('Ane', { exact: true });
  const disabledSchedule = schedule.and(page.locator('button:disabled'));
  const enabledSchedule = schedule.and(page.locator('button:enabled'));
  await disabledSchedule.waitFor();
  await aneSinger.check();
  await disabledSchedule.waitFor();
  await clipSelect.selectOption({ label: 'Chanson · Artiste' });
  await enabledSchedule.waitFor();
  await aneSinger.uncheck();
  await disabledSchedule.waitFor();
  await aneSinger.check();
  await enabledSchedule.waitFor();
  await clipSelect.selectOption('');
  await disabledSchedule.waitFor();
  await clipSelect.selectOption({ label: 'Chanson · Artiste' });
  await page.getByLabel('Jon', { exact: true }).check();
  await schedule.click();
  await duet.waitFor();
  await duet.getByText('Ane, Jon — Chanson · Artiste', { exact: true }).waitFor();
  await duet.getByRole('button', microphone).locator('svg').waitFor();
  await clipSelect.and(page.locator('select:enabled')).waitFor();
  assert.ok(await schedule.isDisabled());
  assert.equal(await clipSelect.inputValue(), '');
  assert.equal(await aneSinger.isChecked(), false);
  await clipSelect.selectOption({ label: 'Nouveau · Autre' });
  await page.getByLabel('Ane', { exact: true }).check();
  await schedule.click();
  await solo.waitFor();

  for (let index = 1; index <= 15; index++) {
    const name = `Participant ${index}`;
    await openDraft();
    await participantName.fill(name);
    await participantName.press('Enter');
    await page.getByRole('button', { name: `Retirer ${name}`, exact: true }).waitFor();
    await participantName.waitFor({ state: 'detached' });
  }
  await programme.click();
  const programmePanel = page.getByRole('tabpanel', { name: 'Déroulé' });
  await programmePanel.getByRole('checkbox', { name: 'Participant 15', exact: true }).waitFor();
  assert.equal(await programmePanel.getByRole('checkbox').count(), 17);
  const programmeLayout = () =>
    Promise.all([
      programmePanel.locator('form').boundingBox(),
      programmePanel.getByRole('list').boundingBox(),
    ]);
  const assertAlignedControls = async (form) => {
    const [clipBox, singersBox, addBox] = await Promise.all([
      clipSelect.boundingBox(),
      programmePanel.locator('fieldset').boundingBox(),
      schedule.boundingBox(),
    ]);
    assert.equal(singersBox.x, clipBox.x);
    assert.equal(singersBox.width, clipBox.width);
    assert.equal(clipBox.width, form.width);
    assert.equal(addBox.x + addBox.width, singersBox.x + singersBox.width);
  };
  const [formWide, listWide] = await programmeLayout();
  assert.equal(formWide.y, listWide.y);
  assert.ok(listWide.x >= formWide.x + formWide.width);
  assert.ok(Math.abs(listWide.width - 2 * formWide.width) < 1);
  await assertAlignedControls(formWide);

  await page.setViewportSize({ ...viewport, width: 640 });
  const [formNarrow, listNarrow] = await programmeLayout();
  assert.equal(formNarrow.x, listNarrow.x);
  assert.equal(formNarrow.width, listNarrow.width);
  assert.ok(listNarrow.y >= formNarrow.y + formNarrow.height);
  await assertAlignedControls(formNarrow);
  await page.setViewportSize(viewport);

  const scheduled = (await (await fetch(documentUrl)).json()).fields;
  const pending = scheduled.programme.arrayValue.values.map(({ mapValue }) => mapValue.fields);
  assert.equal(pending.length, 2);
  assert.ok(pending.every((entry) => !('playedAt' in entry) && !('singers' in entry)));
  assert.deepEqual(pending[0].singerIds, arrayValue([integerValue(1), integerValue(2)]));
  assert.deepEqual(pending[1].singerIds, arrayValue([integerValue(1)]));
  await page.reload();
  await history.click();
  await page.getByText('Aucun passage enregistré.').waitFor();
  assert.equal(await clipSelect.count(), 0);
  await programme.click();
  await duet.waitFor();
  await solo.waitFor();

  const playFirst = duet.getByRole('button', microphone);
  const playNext = solo.getByRole('button', microphone);
  const removeDuet = duet.getByRole('button', {
    name: 'Retirer du déroulé : Chanson — Ane, Jon',
    exact: true,
  });
  const [microphoneBox, passageBox, removePassageBox] = await Promise.all([
    playFirst.boundingBox(),
    duet.getByText('Ane, Jon — Chanson · Artiste', { exact: true }).boundingBox(),
    removeDuet.boundingBox(),
  ]);
  assert.ok(microphoneBox.x + microphoneBox.width <= passageBox.x);
  assert.ok(passageBox.x + passageBox.width <= removePassageBox.x);
  assert.equal((await removeDuet.textContent()).trim(), '−');
  assert.equal(await duet.getByRole('textbox').count(), 0);
  assert.ok(await playFirst.isEnabled());
  assert.ok(await playNext.isDisabled());
  const buttonColors = (button) =>
    button.evaluate((element) => {
      const { color, backgroundColor, borderColor, opacity } = getComputedStyle(element);
      return { color, backgroundColor, borderColor, opacity };
    });
  assert.deepEqual(await buttonColors(disabledSchedule), await buttonColors(playNext));

  const selectPlaybackFolder = async (path) => {
    const picker = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Choisir le dossier des vidéos' }).click();
    await (await picker).setFiles(path);
  };
  const player = page.locator('video');
  const missingClipFolder = join(other, sourceFolder);
  await mkdir(missingClipFolder);
  await writeFile(join(missingClipFolder, 'another.webm'), videoBytes);
  await playFirst.click();
  await selectPlaybackFolder(other);
  await page
    .getByRole('alert')
    .filter({ hasText: /Ce n’est pas le dossier source/ })
    .waitFor();
  await selectPlaybackFolder(missingClipFolder);
  await page
    .getByRole('alert')
    .filter({ hasText: /Le clip est introuvable/ })
    .waitFor();
  assert.equal(await player.count(), 0);
  await selectPlaybackFolder(folder);
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0);
  assert.match(await player.getAttribute('src'), /^blob:/);
  assert.ok(await playNext.isDisabled());
  await page.getByRole('button', { name: 'Annuler la lecture' }).click();
  await player.waitFor({ state: 'detached' });
  const cancelled = (await (await fetch(documentUrl)).json()).fields;
  assert.deepEqual(cancelled.history, scheduled.history);
  assert.deepEqual(cancelled.programme, scheduled.programme);

  const finishingAt = Date.now();
  await playFirst.click();
  await player.waitFor();
  await duet.waitFor({ state: 'detached' });
  await playNext.and(page.locator('button:enabled')).waitFor();
  await history.click();
  await duet.waitFor();
  assert.equal(await solo.count(), 0);
  const finished = (await (await fetch(documentUrl)).json()).fields;
  const [entry] = finished.history.arrayValue.values.map(({ mapValue }) => mapValue.fields);
  const playedAt = Number(entry.playedAt.integerValue);
  assert.equal(entry.id.stringValue, pending[0].id.stringValue);
  assert.deepEqual(entry.singers, arrayValue([stringValue('Ane'), stringValue('Jon')]));
  assert.ok(!('singerIds' in entry));
  assert.ok(playedAt >= finishingAt && playedAt <= Date.now());
  assert.equal(finished.programme.arrayValue.values.length, 1);
  const date = new Intl.DateTimeFormat('fr', { dateStyle: 'medium', timeStyle: 'short' }).format(
    playedAt,
  );
  await duet.getByText(`Ane, Jon — Chanson · Artiste · ${date}`, { exact: true }).waitFor();

  await programme.click();
  await clipSelect.selectOption({ label: 'Chanson · Artiste' });
  await page.getByLabel('Jon', { exact: true }).check();
  await schedule.click();
  const jonSolo = programmePanel.getByText('Jon — Chanson · Artiste', { exact: true });
  await jonSolo.waitFor();
  await clipSelect.and(page.locator('select:enabled')).waitFor();
  await clipSelect.selectOption({ label: 'Chanson · Artiste' });
  await aneSinger.check();
  await page.getByLabel('Jon', { exact: true }).check();
  await schedule.click();
  await duet.waitFor();

  await page.getByRole('tab', { name: 'Participants' }).click();
  const jon = page.getByRole('textbox', { name: 'Modifier le nom de Jon' });
  const participantId = async (name, url = documentUrl) => {
    const { fields } = await (await fetch(url)).json();
    return fields.participants.arrayValue.values
      .map(({ mapValue }) => mapValue.fields)
      .find((person) => person.name.stringValue === name)?.id.integerValue;
  };
  const jonId = await participantId('Jon');
  assert.equal(jonId, '2');
  await jon.fill('ANÉ');
  await jon.press('Enter');
  await page.getByRole('alert').filter({ hasText: 'Ce nom est déjà dans la liste.' }).waitFor();
  assert.equal(await jon.inputValue(), 'Jon');
  await jon.fill('  Jokin  ');
  await jon.press('Tab');
  const jokin = page.getByRole('textbox', { name: 'Modifier le nom de Jokin' });
  await jokin.waitFor();
  assert.equal(await participantId('Jokin'), jonId);
  await page.reload();
  await page.getByRole('tab', { name: 'Participants' }).click();
  assert.equal(await jokin.inputValue(), 'Jokin');
  await programme.click();
  await programmePanel.getByText('Jokin — Chanson · Artiste', { exact: true }).waitFor();
  await programmePanel.getByText('Ane, Jokin — Chanson · Artiste', { exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Participants' }).click();
  const removeJokin = page.getByRole('button', { name: 'Retirer Jokin' });
  assert.equal((await removeJokin.textContent()).trim(), '−');
  const [nameBox, removeBox] = await Promise.all([jokin.boundingBox(), removeJokin.boundingBox()]);
  assert.equal(removeBox.x, nameBox.x + nameBox.width, 'The button touches the name field');
  assert.equal(removeBox.y, nameBox.y);
  assert.equal(removeBox.height, nameBox.height);
  await removeJokin.click();
  await jokin.waitFor({ state: 'detached' });
  await page.reload();
  await programme.click();
  await solo.waitFor();
  await programmePanel.getByText('Ane — Chanson · Artiste', { exact: true }).waitFor();
  assert.equal(await programmePanel.getByRole('listitem').count(), 2);

  const beforeRemoval = (await (await fetch(documentUrl)).json()).fields;
  const remaining = programmePanel
    .getByRole('listitem')
    .filter({ has: page.getByText('Ane — Chanson · Artiste', { exact: true }) });
  await solo
    .getByRole('button', { name: 'Retirer du déroulé : Nouveau — Ane', exact: true })
    .click();
  await solo.waitFor({ state: 'detached' });
  await remaining.getByRole('button', microphone).and(page.locator('button:enabled')).waitFor();
  await page.reload();
  await programme.click();
  await remaining.waitFor();
  assert.equal(await programmePanel.getByRole('listitem').count(), 1);
  const afterRemoval = (await (await fetch(documentUrl)).json()).fields;
  assert.deepEqual(
    afterRemoval.programme.arrayValue.values,
    beforeRemoval.programme.arrayValue.values.slice(1),
  );
  assert.deepEqual(afterRemoval.history, beforeRemoval.history);
  assert.deepEqual(afterRemoval.participants, beforeRemoval.participants);

  await page.getByRole('tab', { name: 'Historique' }).click();
  await page.getByText(/Ane, Jon/).waitFor();

  await programme.click();
  await draw.click();
  const drawn = programmePanel.getByRole('listitem').first();
  await drawn.getByText('Nouveau', { exact: true }).waitFor();
  const drawnSingers = await drawn.locator('.passage-singers').innerText();
  if (drawnSingers !== 'Mélée') {
    assert.ok(drawnSingers.split(', ').length >= 2 && drawnSingers.split(', ').length <= 5);
  }
  await drawn.getByRole('button', microphone).click();
  await selectPlaybackFolder(folder);
  await remaining.getByRole('button', microphone).and(page.locator('button:enabled')).waitFor();
  await history.click();
  await page
    .getByRole('tabpanel', { name: 'Historique' })
    .getByRole('listitem')
    .first()
    .getByText(drawnSingers, { exact: true })
    .waitFor();
  await programme.click();
  await remaining.waitFor();
  assert.equal(await draw.count(), 0);
  await openDraft();
  await participantName.fill('Jon');
  await participantName.press('Enter');
  await page.getByRole('button', { name: 'Retirer Jon' }).waitFor();
  assert.equal(await participantId('Jon'), '18', 'Deleted IDs are not reused');
  assert.equal((await patch(documentUrl, { nextParticipantId: integerValue(2) })).status, 403);
  const resetSequence = await fetch(`${documentUrl}?updateMask.fieldPaths=nextParticipantId`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: {} }),
  });
  assert.equal(resetSequence.status, 403);

  const filler = Array.from({ length: 499 }, (_, index) =>
    mapValue({
      ...pending[0],
      id: stringValue(`filler-${index}`),
      singerIds: arrayValue([integerValue(1)]),
    }),
  );
  const list = programmePanel.locator('.programme-entry');
  assert.equal((await patch(documentUrl, { programme: arrayValue(filler) })).status, 200);
  await programme.click();
  await list.nth(498).waitFor();
  await clipSelect.selectOption({ label: 'Chanson · Artiste' });
  await aneSinger.check();
  await enabledSchedule.waitFor();
  await schedule.click();
  await list.nth(499).waitFor();
  await clipSelect.selectOption({ label: 'Chanson · Artiste' });
  await aneSinger.check();
  assert.ok(
    await schedule.isDisabled(),
    'The plus button is disabled at 500 with a valid selection',
  );
  assert.equal(
    (await patch(documentUrl, { programme: arrayValue([...filler, ...filler.slice(0, 2)]) }))
      .status,
    403,
  );
  await list
    .last()
    .getByRole('button', { name: /Retirer du déroulé/ })
    .click();
  await enabledSchedule.waitFor();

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
  assert.deepEqual(await readFile(video), videoBytes);

  const legacyId = randomUUID();
  const legacyUrl = `${documentsUrl}/events/${legacyId}`;
  const { nextParticipantId, ...legacyEvent } = fields;
  assert.equal(nextParticipantId.integerValue, '1');
  assert.equal((await patch(legacyUrl, legacyEvent)).status, 200);
  const namedPassage = {
    ...pending[0],
    id: stringValue('legacy-passage'),
    singers: arrayValue([stringValue('Ane'), stringValue('Jon')]),
    melee: { booleanValue: true },
  };
  delete namedPassage.singerIds;
  const legacyHistory = arrayValue([mapValue({ ...namedPassage, playedAt: integerValue(1) })]);
  assert.equal(
    (
      await patch(legacyUrl, {
        participants: arrayValue(
          ['Ane', 'Jon'].map((name) =>
            mapValue({ id: stringValue(randomUUID()), name: stringValue(name) }),
          ),
        ),
        programme: arrayValue([mapValue(namedPassage)]),
        history: legacyHistory,
      })
    ).status,
    200,
  );
  await page.goto(detail.replace(eventId, legacyId));
  await programme.click();
  await programmePanel.getByText('Mélée', { exact: true }).waitFor();
  await openDraft();
  await participantName.fill('Kattin');
  await participantName.press('Enter');
  await page.getByRole('button', { name: 'Retirer Kattin' }).waitFor();
  assert.equal(await participantId('Ane', legacyUrl), '1');
  assert.equal(await participantId('Jon', legacyUrl), '2');
  assert.equal(await participantId('Kattin', legacyUrl), '3');
  const migrated = (await (await fetch(legacyUrl)).json()).fields;
  assert.deepEqual(migrated.history, legacyHistory);
  const migratedPassage = migrated.programme.arrayValue.values[0].mapValue.fields;
  assert.ok(!('singers' in migratedPassage));
  assert.deepEqual(migratedPassage.singerIds, arrayValue([integerValue(1), integerValue(2)]));
  await programme.click();
  await programmePanel.getByText('Mélée', { exact: true }).waitFor();
});
