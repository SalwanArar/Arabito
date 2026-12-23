# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegated: plain HTML, CSS and modern JavaScript modules with no framework and no build step, shipped as an installable PWA on GitHub Pages. Chosen so the owner can review the code directly and so the app loads fast and works offline. Firebase (free Spark tier) for sign-in and cross-device progress sync. Only free, open-source libraries.

## Users

Italian and Dutch speakers (adults) learning Syrian Arabic (Levantine, Damascene) from zero. They study in short sessions on a phone, and sometimes on a tablet or laptop, and expect to pick up on one device where they stopped on another. Open decision: whether accounts are open to anyone or the app serves a single learner.

## Product Purpose

Take a learner from A1 to C1 in spoken Syrian Arabic so they can read it, understand it by ear, and speak it. Success means the learner can hold a real conversation in the dialect, not just pass quizzes in Modern Standard Arabic.

## Positioning

Syrian dialect specifically (not MSA, not Egyptian), taught from Italian or Dutch. Every word and phrase shows Arabic script and a Latin transliteration together, with native-sounding Levantine audio.

## Operating Context

CEFR levels A1, A2, B1, B2, C1. Each level is a path of units, and each unit has several lessons. Lesson exercises: listen and pick, match, build the sentence, type it, speak it by recording and comparing to the model audio. Flashcards with spaced repetition, streaks, and a test at the end of each level that unlocks the next.

## Capabilities and Constraints

- Interface and explanations in Italian and Dutch, chosen by the learner. Arabic content is right-to-left and must render well next to Italian (left-to-right) text.
- Transliteration shown alongside Arabic script, with the option to hide it as the learner advances.
- Audio is pre-generated with a free, open-source Levantine voice model and stored as files; clips the owner flags as wrong are re-recorded by a human.
- Progress saved on the device; a backup code moves it between devices (no accounts, no server).
- First release: A1 only. A2 to C1 follow.
- Free and open-source tools only.

## Brand Commitments

- Name: Arabito.
- Owner's stated feel: modern, classy, and somewhat girly but not fully. Easy and fun.
- Owner rejected the look of the reference app (mauii/nederlands-leren) as generic; the product must not resemble it.

## Evidence on Hand

No content, audio, logo or imagery exists yet. Do not invent learner counts, testimonials or claims of accreditation.

## Product Principles

1. The dialect as it is spoken in Syria comes first, even where it departs from textbook Arabic.
2. Listening and speaking are as central as reading.
3. Short, satisfying sessions that are easy to resume on any device.
4. Never make a learner feel lost: every Arabic item has script, transliteration and meaning within reach.

## Accessibility & Inclusion

WCAG AA contrast. Arabic text set large enough to read diacritics on a phone. All audio controls usable by keyboard and screen reader. Respect reduced-motion preferences.
