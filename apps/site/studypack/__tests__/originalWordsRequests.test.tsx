/**
 * originalWordsRequests.test.ts — what the TV sends with ADR-0018 off and on (R14)
 *
 * Off (the shipped default): every request is byte-identical to today's —
 * pinned by SHA-256 hashes re-captured 2026-12-03 (follow-up rule added to the ask contract) with the real
 * committed xref + Bible files: the forwarded final body (finalOfSent; once the
 * own-key POST body), and the proxy's final
 * messages (validateRequest) for the same data body.
 * On (mocked): a word question carries the ORIGINAL WORDS block and the
 * server adds exactly one rule; a general question is still today's request;
 * finalAIBody and the proxy build the same messages; the panel credits STEP Bible.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { parseStudyPack, buildSlides } from '../../../../shared/studypack/packTypes';
import { signInSeam, signOutSeam, finalOfSent } from '../../../../tests/utils/hostedSeam';
import {
  ASK_AI_ANSWER_CONTRACT, ASK_AI_ORIGINAL_WORDS_RULE, ASK_AI_RELATED_VERSES_RULE, ORIGINAL_WORDS_HEADING, PromptMessage, askSystemText,
} from '../../../../supabase/functions/_shared/aiPrompts';
import { validateRequest } from '../../../../supabase/functions/ai-proxy/policy';
import { STEP_BIBLE_NAME, STEP_BIBLE_URL } from '../../../../shared/studypack/tvHints';
import { REQUEST_HASH_PACK_PATH } from '../../../../shared/studypack/__tests__/fixtures';
import { stubBundledFetch } from './bundledFetch';

const origSwitch = vi.hoisted(() => ({ on: false }));
vi.mock('../originalWords', async importOriginal => {
  const real = await importOriginal<typeof import('../originalWords')>();
  return { ...real, get ORIGINAL_WORDS_ENABLED() { return origSwitch.on; } };
});

import { streamStudyAI } from '../askAIFallback';
import { buildRequestBody } from '../../../../shared/studypack/askAIStream';
import { questionForSelection } from '../../../../shared/studypack/askAI';
import { clearRelatedVersesCache, loadRelatedVerses } from '../relatedVerses';
import { clearExternalVerseCache } from '../externalVerses';
import { ORIGINAL_WORDS_ENABLED, clearOriginalWordsCache, lastOriginalWords } from '../originalWords';
import AskAIOverlay from '../AskAIOverlay';

const pack = parseStudyPack(JSON.parse(readFileSync(REQUEST_HASH_PACK_PATH, 'utf-8')));
const slide = buildSlides(pack)[0];
const MODEL = 'google/gemini-2.5-flash';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const getItemMock = window.localStorage.getItem as ReturnType<typeof vi.fn>;

const WORD_QUESTION = questionForSelection('忧虑', 34);
/** [question, final body hash (once the own-key POST body), proxy final-messages hash] re-captured 2026-12-03 (slide 0, no history). */
const GOLDEN: Array<[string, string, string]> = [
  [WORD_QUESTION, 'aa61e1f3e01c220b8f87881537c27676aba660fdd98e8b8ba138902b05731b3c', 'bf4a58bff9fc6e36e92626202d0d509711fc85c189469cb92e6ec14cbe931d95'],
  [questionForSelection('明天'), '0f94daff5a5a931d8030e1d49e972a4063460f40b6dec369628187a507cde9b1', 'afaf66dd5ffd6a304ae6e025a2ff43eea591699304d73e295e24fb1c2321bbcd'],
  ['第27节是什么意思？', '624c38e0712acb1a4b7145bf87c2ab279bda10bff68960656c710618447c5daa', '59502cad15aea9610d22a90cba5b8143e2e8bae04c2adc305911bd83da6fea24'],
  ['What does the whole Bible say about worry?', '5659e9e4577afd97d482de657cc250282d93e4865b3737cdd784881f9a34d8ea', 'c281a4fc1fed199d4e91539c889bbe8653dff956f331817834632fd632d0ce5d'],
];

function sse(): Response {
  const line = `data: ${JSON.stringify({ choices: [{ delta: { content: 'ok' } }] })}\n`;
  const body = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(line)); c.close(); } });
  return { ok: true, status: 200, body } as unknown as Response;
}

type Call = [string, RequestInit | undefined];

/** Ask once with the real files (signed in); returns every fetch call. */
async function ask(question: string): Promise<Call[]> {
  const files = stubBundledFetch();
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => (init?.method === 'POST' ? sse() : files(url)));
  vi.stubGlobal('fetch', fetchMock);
  await streamStudyAI(pack, slide, [], question, () => undefined, new AbortController().signal);
  return fetchMock.mock.calls as unknown as Call[];
}
/** Each POST as the proxy forwards it (final messages built; once the own-key body, so the master hashes hold). */
const posts = (calls: Call[]) => calls.filter(c => c[1]?.method === 'POST').map(c => finalOfSent(c[1]!.body as string));

/** The proxy's final messages for the data body the TV builds (real related verses). */
async function proxyMessages(question: string, original: Parameters<typeof buildRequestBody>[4]['original'] = []): Promise<PromptMessage[]> {
  const related = (await loadRelatedVerses(pack, question)).related;
  const v = validateRequest({ ...JSON.parse(buildRequestBody(pack, slide, [], question, { model: MODEL, related, original })), role: 'ask' });
  if (!('request' in v)) throw new Error(v.detail);
  return v.request.messages;
}

beforeEach(() => {
  vi.unstubAllGlobals();
  clearRelatedVersesCache();
  clearExternalVerseCache();
  clearOriginalWordsCache();
  origSwitch.on = false;
  getItemMock.mockReset().mockReturnValue(null);
  signInSeam();
});
afterEach(signOutSeam);

describe('switch off (default): today\'s request, byte for byte', () => {
  it.each(GOLDEN)('%s → final body and proxy messages match master; no word data fetched', async (question, bodyHash, proxyHash) => {
    expect(ORIGINAL_WORDS_ENABLED).toBe(false);
    const calls = await ask(question);
    expect(posts(calls).map(sha)).toEqual([bodyHash]);
    expect(calls.some(c => c[0].includes('/orig/'))).toBe(false);
    stubBundledFetch();
    expect(sha(JSON.stringify(await proxyMessages(question)))).toBe(proxyHash);
  });
});

describe('switch on (mocked)', () => {
  it('a word question: the block in the user message, the rule numbered 8 after rule 7, same on both paths', async () => {
    origSwitch.on = true;
    const [body] = posts(await ask(WORD_QUESTION));
    const own = (JSON.parse(body) as { messages: PromptMessage[] }).messages; // the forwarded body: final messages built
    const result = lastOriginalWords()!;
    expect(result.targets).toEqual([34]);
    expect(result.warnings).toEqual([]);
    const user = own.at(-1)!.content;
    expect(user).toContain(`\n\n${ORIGINAL_WORDS_HEADING} (STEP Bible`);
    expect(user).toContain('[马太福音 6:34 · Matthew 6:34 · Greek]');
    expect(user).toMatch(/merimnēsēte \(μεριμνήσητε\) · G3309 · V-AAS-2P · .* — μεριμνάω \(merimnaō\): to worry/);
    expect(user.indexOf(ORIGINAL_WORDS_HEADING)).toBeGreaterThan(user.indexOf('RELATED VERSES ('));
    expect(user.indexOf(ORIGINAL_WORDS_HEADING)).toBeLessThan(user.indexOf('CURRENT SLIDE:'));
    stubBundledFetch();
    const control = await proxyMessages(WORD_QUESTION);
    const hosted = await proxyMessages(WORD_QUESTION, result.verses);
    expect(own).toEqual(hosted);
    expect(hosted[0].content).toBe(control[0].content.replace(
      `${ASK_AI_ANSWER_CONTRACT}\n${ASK_AI_RELATED_VERSES_RULE}`,
      `${ASK_AI_ANSWER_CONTRACT}\n${ASK_AI_RELATED_VERSES_RULE}\n8. ${ASK_AI_ORIGINAL_WORDS_RULE}`,
    ));
  });

  it('a general question is still today\'s request (no block, no rule, no word fetch)', async () => {
    origSwitch.on = true;
    const [question, bodyHash] = GOLDEN[3];
    const calls = await ask(question);
    expect(posts(calls).map(sha)).toEqual([bodyHash]);
    expect(calls.some(c => c[0].includes('/orig/'))).toBe(false);
  });

  it('without related verses the rule is numbered 7; with neither block the text is unchanged', () => {
    expect(askSystemText('bilingual', false, true)).toBe(askSystemText('bilingual').replace(ASK_AI_ANSWER_CONTRACT, `${ASK_AI_ANSWER_CONTRACT}\n7. ${ASK_AI_ORIGINAL_WORDS_RULE}`));
    expect(askSystemText('bilingual', false, false)).toBe(askSystemText('bilingual'));
    expect(ASK_AI_ORIGINAL_WORDS_RULE).toContain("use only the ORIGINAL WORDS for that verse: name the word, its transliteration and Strong's number as given");
  });
});

describe('the STEP Bible credit (CC BY 4.0) in the one sources line', () => {
  const stepLink = () => [...screen.getByTestId('ask-sources').querySelectorAll('a')].find(a => a.textContent === STEP_BIBLE_NAME);

  it('is absent while the switch is off', () => {
    render(<AskAIOverlay pack={pack} slide={slide} initialQuestion={null} onClose={() => undefined} />);
    expect(stepLink()).toBeUndefined();
  });

  it('with the switch on, "STEP Bible" is named and linked to www.STEPBible.org, after OpenBible.info', () => {
    origSwitch.on = true;
    render(<AskAIOverlay pack={pack} slide={slide} initialQuestion={null} onClose={() => undefined} />);
    expect(stepLink()?.getAttribute('href')).toBe(STEP_BIBLE_URL);
    expect(screen.getByTestId('ask-sources').textContent).toBe('资料 Sources：OpenBible.info · STEP Bible');
  });
});
