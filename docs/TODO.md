
## CI e2e — FIXED 2026-11-01 (was red since 2026-10-23)
The Tests workflow's e2e job fails on every push since f0d66b4a was the last
green run. Local Playwright passes (225). CI-only failures: leader-home.spec:40
(lh-counts not found), signup.spec:263, tv-presentation.spec:97/:105 (QR lines).
Suspects: CI lacks the Supabase env the specs now rely on, and
public/packs/2026-10-02-john3.json is gitignored on purpose (never commit it).
Two stale specs from 2026-10-31 (ns-save, scroll-to-answer-start) already fixed
in dbe1f31b; the rest needs a CI-env reproduction.


## Usability review follow-ups (2026-11-01, verified claims only)
- Phone hero: trim the intro so 新建查经 / Explore sample land in the first screen.
- Verse-ref popups are hover-only; dotted underline invites a tap/click that
  does nothing — open the popup on click/tap too.
- Check sample slides for clipped English scripture tails at presentation size.
- Stats strip: "31,100+" was misread as "31 languages, 100+ studies" — keep the
  value and unit visually joined.
- A one-line "who runs this" note near the footer privacy link.
Done from the reviews: privacy.html linked from the footer; SPA 404 fallback.
Refuted: "Vibe Studio/Notability/voice" (not this site); unsourced stats (ours
are honest counts); missing meta/OG (description + og:description exist).

## Personalization follow-ups (ADR-0030, 2026-11-25)
- NL → view prefs: a "用一句话告诉 AI 你的偏好" box that maps free text to ViewPrefs
  needs a new `role`/intent in supabase/functions/ai-proxy (the current system
  prompt is the Bible-QA scope guard and would refuse a JSON-mapping task).
- Member-visible AI personalization beyond display prefs (e.g. per-member
  question depth) requires member identity — revisit with sign-in adoption.
- Leader-settings sync (all keys, pre-existing): whole-map push + "omit empty"
  means a cleared value on device A can be resurrected by device B's next push;
  needs tombstones or per-key updates (GPT review 2026-11-25, rare multi-device case).
- ViewPrefsPanel: full focus trap + focus return (Escape/close work; Tab can
  still reach background controls; Space on the focused button may advance a slide first).
- Escape with the prefs panel AND a verse tooltip both open closes both (two
  capture listeners on window; keyboard-only path, cosmetic) — GPT round 2.

- guide 繁/简 fold (R13 2026-12-03 warnings): move the lazy opencc t2cn loader shared/ (duplicated in apps/journal/services/chineseDictionary.ts and apps/site/newstudy/guide/guideScriptFold.ts); use ScriptFold type in guidePack's fold param; add tests for generateGuidePack passing the fold through and the identity fallback after a failed table load.
- Ask-AI Clear race (R13 2026-12-04 warning): a Clear tapped right after an answer can delete saved history before the background saveAskExchange inserts, so one exchange returns on the next open; sequence the delete after the pending write (useAskHistory.ts).
