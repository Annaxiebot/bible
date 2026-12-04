/**
 * guideScriptFold.ts — fold 繁/简 before guide matching · 繁简归一 (ADR-0019 §4)
 *
 * The owner's guides are Traditional; the app renders Simplified (the model
 * converts as the content contract asks). A faithfully converted line is
 * still the guide's own text, so the word-for-word and leader-answer checks
 * compare both sides folded to Simplified. opencc-js's 繁→简 table (~68 KB)
 * loads lazily, only when a guide pack is marked — the journal already ships
 * the same dependency for its 繁/简 toggle.
 */

export type ScriptFold = (text: string) => string;

let loaded: Promise<ScriptFold> | null = null;

/** The 繁→简 fold, or the identity when the table cannot load (the check then stays script-sensitive — flags may be false alarms, never lost). */
export function loadScriptFold(): Promise<ScriptFold> {
  loaded ??= import('opencc-js/t2cn')
    .then(m => m.Converter({ from: 'tw', to: 'cn' }) as ScriptFold)
    .catch(() => {
      // A failed chunk load must not sink pack generation; retry on the next pack.
      loaded = null;
      return (text: string) => text;
    });
  return loaded;
}
