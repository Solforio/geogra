// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../../src/App.svelte';
import { defaultFilter, filterPool } from '../../src/core/quiz/filter';
import { defaultSettings } from '../../src/core/quiz/settings';
import { getAllCountries } from '../../src/data';
import { setLocale } from '../../src/i18n/locale.svelte';
import { app, settingsState } from '../../src/ui/state.svelte';

const goTo = async (hash: string) => {
  location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await tick();
};
const openConfig = async () => {
  const view = render(App);
  await goTo('#/config');
  return view;
};
const poolLine = (n: number) => screen.getByText(`${n} paesi disponibili`);
const start = () => screen.getByRole('button', { name: 'Inizia' }) as HTMLButtonElement;
const check = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

beforeEach(() => {
  localStorage.clear();
  setLocale('it');
  app.session = null;
  Object.assign(settingsState.current, structuredClone(defaultSettings));
  location.hash = '';
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('navigation', () => {
  test('Home has a custom quiz button that opens the config screen', async () => {
    render(App);
    await fireEvent.click(screen.getByRole('button', { name: 'Quiz personalizzato' }));
    expect(location.hash).toBe('#/config');
    expect(screen.getByRole('heading', { name: 'Quiz personalizzato' })).toBeTruthy();
  });
  test('#/config is reachable by deep link', async () => {
    await openConfig();
    expect(screen.getByRole('button', { name: 'Inizia' })).toBeTruthy();
  });
});

describe('defaults and pool size', () => {
  test('renders default settings and the 197-country pool', async () => {
    await openConfig();
    poolLine(197);
    expect((screen.getByLabelText('Numero di domande') as HTMLInputElement).value).toBe('10');
    expect(check('Stato → capitale').checked).toBe(true);
    expect(check('Scelta multipla').checked).toBe(true);
    expect(check('Risposta scritta').checked).toBe(false);
    expect(start().disabled).toBe(false);
  });
  test('checking Europe changes the pool to the European count', async () => {
    await openConfig();
    await fireEvent.click(check('Europa'));
    const n = filterPool(getAllCountries(), { ...defaultFilter, continents: ['europe'] }).length;
    poolLine(n);
  });
  test('including dependencies raises the pool to 242', async () => {
    await openConfig();
    await fireEvent.click(check('Includi territori dipendenti'));
    poolLine(242);
  });
  test('an inverted difficulty range empties the pool and disables Start without crashing', async () => {
    await openConfig();
    await fireEvent.change(screen.getByLabelText('Da'), { target: { value: '5' } });
    await fireEvent.change(screen.getByLabelText('A'), { target: { value: '1' } });
    poolLine(0);
    expect(start().disabled).toBe(true);
  });
});

describe('validation', () => {
  test('unchecking every question type disables Start', async () => {
    await openConfig();
    for (const l of [
      'Stato → capitale',
      'Capitale → stato',
      'Bandiera → stato',
      'Stato → bandiera',
    ]) {
      await fireEvent.click(check(l));
    }
    expect(start().disabled).toBe(true);
  });
  test('only country→flag with only typed shows the incompatibility message and disables Start', async () => {
    await openConfig();
    for (const l of ['Stato → capitale', 'Capitale → stato', 'Bandiera → stato']) {
      await fireEvent.click(check(l));
    }
    await fireEvent.click(check('Scelta multipla'));
    await fireEvent.click(check('Risposta scritta'));
    expect(screen.getByText(/non supportano il tipo di risposta/)).toBeTruthy();
    expect(start().disabled).toBe(true);
  });
  test('typo tolerance shows only with typed answers, option count only with multiple choice', async () => {
    await openConfig();
    expect(screen.queryByLabelText('Tolleranza ai refusi')).toBeNull();
    expect(screen.getByLabelText('Opzioni per domanda')).toBeTruthy();
    await fireEvent.click(check('Risposta scritta'));
    expect(screen.getByLabelText('Tolleranza ai refusi')).toBeTruthy();
    await fireEvent.click(check('Scelta multipla'));
    expect(screen.queryByLabelText('Opzioni per domanda')).toBeNull();
  });
});

describe('presets', () => {
  test('loading a built-in preset fills the form', async () => {
    await openConfig();
    await fireEvent.change(screen.getByLabelText('Preset'), {
      target: { value: 'europe-capitals' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Carica' }));
    expect(check('Europa').checked).toBe(true);
    expect(check('Bandiera → stato').checked).toBe(false);
    expect(check('Stato → capitale').checked).toBe(true);
    expect((screen.getByLabelText('Numero di domande') as HTMLInputElement).value).toBe('10');
  });
  test('saving trims the name, lists it, and it persists across a fresh mount; delete removes it', async () => {
    await openConfig();
    await fireEvent.input(screen.getByLabelText('Nome del preset'), {
      target: { value: '  Mio  ' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Salva impostazioni attuali' }));
    expect(screen.getByRole('option', { name: 'Mio' })).toBeTruthy();

    cleanup();
    location.hash = '';
    await openConfig();
    const option = screen.getByRole('option', { name: 'Mio' }) as HTMLOptionElement;
    await fireEvent.change(screen.getByLabelText('Preset'), { target: { value: option.value } });
    await fireEvent.click(screen.getByRole('button', { name: 'Elimina' }));
    expect(screen.queryByRole('option', { name: 'Mio' })).toBeNull();
  });
  test('blocked localStorage: the screen renders and saving does not throw', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await openConfig();
    await fireEvent.input(screen.getByLabelText('Nome del preset'), { target: { value: 'X' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Salva impostazioni attuali' }));
    expect(screen.getByRole('button', { name: 'Inizia' })).toBeTruthy();
  });
});

describe('starting a quiz', () => {
  test('Start launches a session with the form settings and goes to #/quiz', async () => {
    await openConfig();
    await fireEvent.click(check('Europa'));
    await fireEvent.input(screen.getByLabelText('Numero di domande'), { target: { value: '7' } });
    await fireEvent.click(start());
    expect(location.hash).toBe('#/quiz');
    expect(app.session!.config.filter.continents).toEqual(['europe']);
    expect(app.session!.config.count).toBe(7);
    expect(app.session!.questions).toHaveLength(7);
  });
  test('"Tutte" sets the count to all', async () => {
    await openConfig();
    await fireEvent.click(check('Tutte'));
    await fireEvent.click(start());
    expect(app.session!.config.count).toBe('all');
    expect(app.session!.questions.length).toBeGreaterThan(100);
  });
});

describe('settings are normalized when a quiz starts', () => {
  test('an empty or too small timer value never reaches the session', async () => {
    const { startQuizWith } = await import('../../src/ui/state.svelte');
    startQuizWith({
      ...structuredClone(defaultSettings),
      timer: { mode: 'total', seconds: null as unknown as number },
    });
    expect(app.session!.config.timer.seconds).toBe(30);
    startQuizWith({
      ...structuredClone(defaultSettings),
      timer: { mode: 'perQuestion', seconds: 1 },
    });
    expect(app.session!.config.timer.seconds).toBe(5);
  });
  test('a preset saved with an invalid timer is stored normalized', async () => {
    const { savePreset } = await import('../../src/storage/presets');
    const saved = savePreset('X', {
      ...structuredClone(defaultSettings),
      timer: { mode: 'total', seconds: 0 },
    });
    expect(saved[0].settings.timer.seconds).toBe(5);
  });
});

describe('Start requires questions that can actually be built', () => {
  test('two countries in the pool but no usable capital question: Start is disabled with a message', async () => {
    Object.assign(settingsState.current, {
      typeIds: ['capital-of'],
      filter: {
        ...structuredClone(defaultSettings.filter),
        subregions: ['Western Europe'],
        difficultyMin: 3,
        difficultyMax: 3,
      },
    });
    await openConfig();
    poolLine(2); // Liechtenstein and Monaco, but Monaco's capital has its own name
    expect(start().disabled).toBe(true);
    expect(screen.getByText(/Nessuna domanda disponibile/)).toBeTruthy();
  });
});
