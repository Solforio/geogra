// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../../src/App.svelte';
import { exportHistory, parseImport } from '../../src/core/stats/codec';
import type { SessionRecord } from '../../src/core/stats/record';
import { setLocale } from '../../src/i18n/locale.svelte';
import {
  clearHistory,
  listSessions,
  resetHistoryForTests,
  saveMany,
} from '../../src/storage/history';
import { app } from '../../src/ui/state.svelte';

const goTo = async (hash: string) => {
  location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await tick();
};
const rec = (id: string, finishedAt: number): SessionRecord => ({
  schemaVersion: 1,
  id,
  startedAt: finishedAt - 1000,
  finishedAt,
  seed: id,
  datasetVersion: 'v',
  suddenDeath: false,
  answers: [
    {
      typeId: 'capital-of',
      mode: 'mcq',
      subjectId: 'ITA',
      correct: true,
      ms: 900,
      timedOut: false,
    },
  ],
});
const fileOf = (text: string) => new File([text], 'history.json', { type: 'application/json' });
const importFile = async (text: string) => {
  const input = (await screen.findByLabelText('Importa storico')) as HTMLInputElement;
  await fireEvent.change(input, { target: { files: [fileOf(text)] } });
};

beforeEach(async () => {
  localStorage.clear();
  setLocale('it');
  app.session = null;
  await clearHistory();
  resetHistoryForTests();
  location.hash = '';
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const open = async () => {
  render(App);
  await goTo('#/stats');
};

describe('export', () => {
  test('downloads a file named by date that parses back', async () => {
    await saveMany([rec('a', 1_000_000), rec('b', 2_000_000)]);
    let blob: Blob | undefined;
    let downloadName = '';
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
      blob = b as Blob;
      return 'blob:x';
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloadName = this.download;
    });
    await open();
    await fireEvent.click(await screen.findByRole('button', { name: 'Esporta storico' }));
    expect(downloadName).toMatch(/^geogra-history-\d{4}-\d{2}-\d{2}\.json$/);
    const parsed = parseImport(await blob!.text());
    expect(parsed.ok && parsed.sessions.map((s) => s.id)).toEqual(['a', 'b']);
  });

  test('is disabled when there is nothing to export', async () => {
    await open();
    const button = await screen.findByRole('button', { name: 'Esporta storico' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('import', () => {
  test('adds records, reports counts, and the history shows them', async () => {
    await open();
    await importFile(exportHistory([rec('a', 1_000_000), rec('b', 2_000_000)], 1));
    expect(await screen.findByText('2 aggiunti, 0 scartati')).toBeTruthy();
    expect((await listSessions()).sessions).toHaveLength(2);
    expect(await screen.findByRole('table', { name: 'Per tipo di domanda' })).toBeTruthy();
  });

  test('importing the same file again adds nothing', async () => {
    const text = exportHistory([rec('a', 1_000_000)], 1);
    await open();
    await importFile(text);
    await screen.findByText('1 aggiunti, 0 scartati');
    await importFile(text);
    expect(await screen.findByText('0 aggiunti, 1 scartati')).toBeTruthy();
    expect((await listSessions()).sessions).toHaveLength(1);
  });

  test('invalid records are counted as skipped', async () => {
    await open();
    const file = JSON.parse(exportHistory([rec('a', 1_000_000)], 1));
    file.sessions.push({ nope: true });
    await importFile(JSON.stringify(file));
    expect(await screen.findByText('1 aggiunti, 1 scartati')).toBeTruthy();
  });

  test.each([
    ['{nope', /non è un JSON valido/],
    ['[]', /non è un export di GeoGra/],
  ])('a bad file (%s) shows an error and changes nothing', async (text, message) => {
    await saveMany([rec('keep', 1_000_000)]);
    await open();
    await importFile(text);
    expect(await screen.findByText(message)).toBeTruthy();
    expect((await listSessions()).sessions.map((s) => s.id)).toEqual(['keep']);
  });

  test('a file over the size limit is rejected', async () => {
    await open();
    const big = new File(['x'], 'big.json');
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
    const input = (await screen.findByLabelText('Importa storico')) as HTMLInputElement;
    await fireEvent.change(input, { target: { files: [big] } });
    expect(await screen.findByText(/troppo grande/)).toBeTruthy();
  });
});

describe('clear', () => {
  test('needs a second confirming click, then empties the history', async () => {
    await saveMany([rec('a', 1_000_000)]);
    await open();
    await fireEvent.click(await screen.findByRole('button', { name: 'Cancella storico' }));
    expect((await listSessions()).sessions).toHaveLength(1);
    await fireEvent.click(screen.getByRole('button', { name: 'Sì, cancella tutto' }));
    await waitFor(async () => expect((await listSessions()).sessions).toHaveLength(0));
    expect(await screen.findByText(/Nessun quiz completato/)).toBeTruthy();
  });

  test('cancel keeps the history', async () => {
    await saveMany([rec('a', 1_000_000)]);
    await open();
    await fireEvent.click(await screen.findByRole('button', { name: 'Cancella storico' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Annulla' }));
    expect(screen.getByRole('button', { name: 'Cancella storico' })).toBeTruthy();
    expect((await listSessions()).sessions).toHaveLength(1);
  });

  test('focus moves to Cancel when asking to confirm and back to Clear when cancelled', async () => {
    await saveMany([rec('a', 1_000_000)]);
    await open();
    await fireEvent.click(await screen.findByRole('button', { name: 'Cancella storico' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Annulla' })),
    );
    expect(screen.getByRole('alert').textContent).toContain('Non si può annullare');
    await fireEvent.click(screen.getByRole('button', { name: 'Annulla' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancella storico' })),
    );
  });

  test('after clearing, focus goes to the heading instead of being lost', async () => {
    await saveMany([rec('a', 1_000_000)]);
    await open();
    await fireEvent.click(await screen.findByRole('button', { name: 'Cancella storico' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Sì, cancella tutto' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Statistiche' })),
    );
  });
});
