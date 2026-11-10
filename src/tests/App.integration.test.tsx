import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import JSZip from 'jszip';
import type { ImageAnalysis } from '../../shared/vision';
import { processZip } from '../lib/zip/processZip';
import { archiveFingerprint } from '../lib/archive/fingerprint';
import { saveReview, SCHEMA_VERSION, APP_VERSION } from '../lib/review/persistence';
import { emptyReview, reviewReducer } from '../lib/review/model';
import App from '../App';

// jsdom cannot decode/resize images. The fake "preprocess" just forwards the fake file content, which our fake API reads.
vi.mock('../lib/image/canvas', () => ({
  prepareForAnalysis: async (blob: Blob) => ({ mimeType: 'image/jpeg', dataBase64: btoa(await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(blob); })) }),
  prepareForDocx: async () => ({ bytes: new Uint8Array([1]), mime: 'image/jpeg', width: 10, height: 10 }),
}));

const analysisFor = (content: string): ImageAnalysis => {
  const base: Omit<ImageAnalysis, 'categories'> = { description: `fake analysis of ${content}`, visibleText: [], sectorHint: null, watermark: null, uncertainty: null };
  if (content === 'CARD') return { ...base, categories: [{ category: 'person_id_or_certificate', score: 0.96, reason: 'it is a worker ID/training card' }] };
  if (content === 'TOWER') return { ...base, categories: [{ category: 'tower_overview', score: 0.92, reason: 'a lattice tower is visible' }] };
  return { ...base, categories: [{ category: 'unclear', score: 0.5, reason: 'cannot tell' }] };
};

function installFakeServer(opts: { configured: boolean } = { configured: true }) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push(url);
    if (url === '/api/status') {
      return new Response(JSON.stringify({ configured: opts.configured, provider: 'anthropic', model: 'claude-haiku-5-5', tokenRequired: false, version: '0.3.0', unavailableReason: opts.configured ? undefined : 'No API key is configured on the server (ANTHROPIC_API_KEY). AI analysis is unavailable.' }), { status: 200 });
    }
    if (url === '/api/analyze') {
      const body = JSON.parse(String(init?.body));
      const content = atob(body.dataBase64);
      return new Response(JSON.stringify({ ok: true, analysis: analysisFor(content), usage: { inputTokens: 1500, outputTokens: 200 }, model: 'claude-haiku-5-5' }), { status: 200 });
    }
    return new Response('not found', { status: 404 });
  }));
  return calls;
}

async function makeZip(): Promise<File> {
  const z = new JSZip();
  z.file('Photos/tower_training_card.jpg', 'CARD'); // file NAME says tower, picture is a worker's card
  z.file('1.1_1_1.jpg', 'TOWER'); // generic name, genuinely a tower
  z.file('IMG_0005.jpg', 'MISC');
  z.file('Docs/notes.pdf', 'pdf');
  const blob = await z.generateAsync({ type: 'blob' });
  return new File([blob], 'Temp.zip', { type: 'application/zip' });
}

async function upload(container: HTMLElement, file: File) {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  fireEvent.change(input);
  await screen.findByText('Temp.zip');
}
const openTab = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const humanState = () => within(screen.getByTestId('human-state')).getByText(/None yet|Confirmed by operator|Flagged for review|Marked missing/);

async function analyseAll() {
  fireEvent.click(await screen.findByRole('button', { name: /Analyse 3 images with AI/ }));
  fireEvent.click(await screen.findByRole('button', { name: /Send 3 images/ }));
  await screen.findByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'Analysed: 3', {}, { timeout: 5000 });
}

beforeEach(() => { window.localStorage.clear(); window.sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('v0.3 workflow: AI suggests, the operator decides', () => {
  it('REGRESSION: a card named "tower" is not offered for Photo Tower; previewing never confirms; only the Confirm button does', async () => {
    const calls = installFakeServer();
    const { container } = render(<App />);
    await upload(container, await makeZip());

    // Nothing is sent to the AI until the operator asks (only the status check happened so far).
    expect(calls.filter((c) => c === '/api/analyze')).toHaveLength(0);
    await analyseAll();
    expect(calls.filter((c) => c === '/api/analyze')).toHaveLength(3);

    openTab(/Photo review/);
    fireEvent.click(screen.getByText('Photo Tower'));
    expect(humanState()).toHaveTextContent('None yet'); // fresh session: unresolved

    // The AI suggested the genuine tower photo (generic file name) and NOT the card.
    expect(await screen.findByRole('tab', { name: /AI suggestions \(1\)/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Preview 1.1_1_1.jpg')).toBeInTheDocument();
    expect(screen.queryByLabelText('Preview tower_training_card.jpg')).not.toBeInTheDocument();

    // Previewing it (clicking) must NOT confirm anything. This was the v0.2 bug.
    fireEvent.click(screen.getByLabelText('Preview 1.1_1_1.jpg'));
    fireEvent.click(screen.getByLabelText('Preview 1.1_1_1.jpg'));
    expect(humanState()).toHaveTextContent('None yet');
    expect(Object.keys(window.localStorage).filter((k) => k.includes(':review:'))).toHaveLength(0); // nothing even saved

    // Explicit confirmation is the only way.
    fireEvent.click(screen.getByRole('button', { name: /Confirm this image/ }));
    expect(humanState()).toHaveTextContent('Confirmed by operator');
    await waitFor(() => expect(Object.keys(window.localStorage).some((k) => k.startsWith('indohr-qc:v3:review:'))).toBe(true));

    // Clear returns to "AI suggested / none yet", not stuck on confirmed.
    fireEvent.click(screen.getByRole('button', { name: /Clear my decision/ }));
    expect(humanState()).toHaveTextContent('None yet');
  });

  it('the operator can pick the wrong-looking file from "All images" manually, and must still confirm explicitly', async () => {
    installFakeServer();
    const { container } = render(<App />);
    await upload(container, await makeZip());
    await analyseAll();
    openTab(/Photo review/);
    fireEvent.click(screen.getByText('Photo Tower'));
    fireEvent.click(screen.getByRole('tab', { name: /All images/ }));
    fireEvent.click(screen.getByTitle('IMG_0005.jpg'));
    expect(humanState()).toHaveTextContent('None yet');
    expect(screen.getByText(/AI does not think this image is a good match/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm this image/ }));
    expect(humanState()).toHaveTextContent('Confirmed by operator');
  });

  it('marking evidence missing records a note and no image', async () => {
    installFakeServer();
    const { container } = render(<App />);
    await upload(container, await makeZip());
    openTab(/Photo review/);
    fireEvent.click(screen.getByText('Photo Tower'));
    fireEvent.click(screen.getByRole('button', { name: /Mark evidence missing/ }));
    fireEvent.change(screen.getByPlaceholderText(/Why is it missing/), { target: { value: 'not photographed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(humanState()).toHaveTextContent('Marked missing');
    expect(screen.getByText(/Your note: not photographed/)).toBeInTheDocument();
  });
});

describe('no AI available', () => {
  it('still opens the ZIP, says AI is unavailable, offers no AI button, and manual review works', async () => {
    installFakeServer({ configured: false });
    const { container } = render(<App />);
    await upload(container, await makeZip());
    expect((await screen.findAllByText(/AI analysis is unavailable/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Analyse .* with AI/ })).not.toBeInTheDocument();

    openTab(/Inventory/);
    expect(screen.getByText('1.1_1_1.jpg')).toBeInTheDocument();

    openTab(/Photo review/);
    fireEvent.click(screen.getByText('Photo Tower'));
    expect(screen.getByRole('tab', { name: /AI suggestions \(0\)/ })).toBeInTheDocument();
    expect(screen.getByText(/No AI analysis yet/)).toBeInTheDocument();
    // file-name hints exist but are clearly "not verified" and never "AI suggested"
    fireEvent.click(screen.getByRole('tab', { name: /File-name hints \(1\)/ }));
    expect(screen.getByText(/NOT visually checked/)).toBeInTheDocument();
    expect(humanState()).toHaveTextContent('None yet');
  });
});

describe('saved sessions are never applied silently', () => {
  async function seedSavedReview(file: File) {
    const { entries } = await processZip(file);
    const fingerprint = archiveFingerprint(entries);
    const tower = entries.find((e) => e.path === '1.1_1_1.jpg')!;
    saveReview({
      schema: SCHEMA_VERSION, appVersion: APP_VERSION, archive: { fingerprint, name: 'Temp.zip', size: file.size, entryCount: entries.length }, savedAt: '2026-10-19T09:00:00.000Z',
      state: reviewReducer(emptyReview(), { type: 'confirm', slotId: 'site_photo_tower', entryId: tower.id, now: '2026-10-19T09:00:00.000Z' }),
    });
  }

  it('an older saved review for the same ZIP is OFFERED, the session starts blank, and Restore is a deliberate click', async () => {
    installFakeServer();
    const file = await makeZip();
    await seedSavedReview(file);
    const { container } = render(<App />);
    await upload(container, file);

    expect(await screen.findByText(/A saved review exists for this exact ZIP/)).toBeInTheDocument();
    openTab(/Photo review/);
    fireEvent.click(screen.getByText('Photo Tower'));
    expect(humanState()).toHaveTextContent('None yet'); // NOT silently confirmed

    fireEvent.click(screen.getByRole('button', { name: /Restore saved review/ }));
    expect(humanState()).toHaveTextContent('Confirmed by operator');
    expect(screen.queryByText(/A saved review exists/)).not.toBeInTheDocument();
  });

  it('choosing "Start fresh" keeps the session blank', async () => {
    installFakeServer();
    const file = await makeZip();
    await seedSavedReview(file);
    const { container } = render(<App />);
    await upload(container, file);
    fireEvent.click(await screen.findByRole('button', { name: 'Start fresh' }));
    openTab(/Photo review/);
    fireEvent.click(screen.getByText('Photo Tower'));
    expect(humanState()).toHaveTextContent('None yet');
  });

  it('data left by v0.2 (old key and format) is ignored completely', async () => {
    installFakeServer();
    const file = await makeZip();
    window.localStorage.setItem('indohr-qc-review:temp-zip_123', JSON.stringify({ formatVersion: 1, decisions: [{ categoryId: 'photo_tower', status: 'confirmed', selectedEntryId: 'e0_x' }] }));
    const { container } = render(<App />);
    await upload(container, file);
    expect(screen.queryByText(/A saved review exists/)).not.toBeInTheDocument();
    openTab(/Photo review/);
    fireEvent.click(screen.getByText('Photo Tower'));
    expect(humanState()).toHaveTextContent('None yet');
  });

  it('a different ZIP with the same name does not get the earlier review (fingerprint is content-based)', async () => {
    installFakeServer();
    await seedSavedReview(await makeZip());
    const z = new JSZip();
    z.file('1.1_1_1.jpg', 'DIFFERENT CONTENT');
    z.file('a.jpg', 'x');
    const other = new File([await z.generateAsync({ type: 'blob' })], 'Temp.zip');
    const { container } = render(<App />);
    await upload(container, other);
    expect(screen.queryByText(/A saved review exists/)).not.toBeInTheDocument();
  });
});

describe('start over and finalize', () => {
  it('Start over asks for confirmation when there are decisions, and keeps them if cancelled', async () => {
    installFakeServer();
    const { container } = render(<App />);
    await upload(container, await makeZip());
    openTab(/Photo review/);
    fireEvent.click(screen.getByText('Photo Tower'));
    fireEvent.click(screen.getByRole('button', { name: /Mark evidence missing/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('button', { name: /Start over/ }));
    expect(await screen.findByText(/This closes the current ZIP/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText(/This closes the current ZIP/)).not.toBeInTheDocument();
    expect(humanState()).toHaveTextContent('Marked missing');
    fireEvent.click(screen.getByRole('button', { name: /Start over/ }));
    await screen.findByText(/This closes the current ZIP/);
    const buttons = screen.getAllByRole('button', { name: 'Start over' }); // sidebar + dialog
    fireEvent.click(buttons[buttons.length - 1]); // the dialog's confirm button
    expect(await screen.findByText(/Drag and drop the NDPD ZIP/)).toBeInTheDocument();
  });

  it('Finalize shows an incomplete summary and blocks generation until a template is chosen', async () => {
    installFakeServer();
    const { container } = render(<App />);
    await upload(container, await makeZip());
    openTab(/Finalize/);
    expect(screen.getByText('Pre-generation checklist')).toBeInTheDocument();
    expect(screen.getByText(/Required fields still empty/)).toBeInTheDocument();
    const gen = screen.getByRole('button', { name: /Generate INCOMPLETE/ });
    expect(gen).toBeDisabled();
    expect(screen.getByText(/INCOMPLETE: gaps will be shown as red placeholders/)).toBeInTheDocument();
  });
});
