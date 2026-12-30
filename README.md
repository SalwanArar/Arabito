# Arabito

A free, open-source web app that teaches **Syrian Arabic (Damascene dialect)** to **Italian and Dutch speakers**, from A1 to C1. Learners read Arabic script with a Latin transliteration, listen to native-style audio, and practise speaking.

Live app: https://salwanarar.github.io/Arabito/

Status: early build. Level A1 has 12 units with Syrian audio; content is under review by a native speaker.

## Run it locally

No build step. Serve the folder with any static server:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. (Opening `index.html` directly from disk won't work, because the app loads its lessons with `fetch`.)

## Structure

```
index.html            App shell and icon set
css/tokens.css        Colours, type and spacing (see DESIGN.md)
css/app.css           Layout and components
js/main.js            Router (#/, #/lezione/<unit>/<n>, #/test/<level>, #/alfabeto, #/alfabeto/modulo/<m>, #/alfabeto/lezione/<m>/<n>, #/alfabeto/quiz/<m>, #/alfabeto/test, #/alfabeto/lettera/<id>, #/carte, #/ascolto, #/parla, #/profilo, #/guida)
js/store.js           Progress saved on the device, merge logic for backup codes
js/i18n.js            Interface language: t(), pick(), localize() and the language switch
js/lang/nl.js         Dutch interface texts, keyed by the Italian text
js/reading-guide.js   How to read the transcription, for Dutch speakers
js/exercises.js       Builds each lesson's steps from the unit data
js/audio.js           Plays audio/<unit>/<item>.mp3, falls back to the device voice
js/speak.js           Records the learner and draws their voice next to the model clip
js/match.js           On-device comparison of a recording with the model clip
js/views/             One file per screen
data/a1/              Course outline and one JSON file per unit
data/alfabeto/        Letters and modules of the Alfabeto section
audio/                One MP3 per word and sentence (voice: Amina, see Credits)
sw.js                 Offline cache
```

## Transliteration

Transliteration uses the chat alphabet Syrians write with (Arabizi): `2` for ء and the Syrian ق (glottal stop), `3` for ع, `7` for ح, `kh` for خ, `gh` for غ, `sh` for ش. Long vowels are written as plain vowels: مرحبا = mar7aba, قهوة = 2ahwe, دقيقة = d2i2a.

Dutch speakers see the same transliteration. Because it differs from Dutch spelling (`u` = oe, `y` = j, `j` = zj), they get a reading guide before the first lesson, in the Alfabeto introduction and in the profile.

## Languages

The app is written in Italian and translated to Dutch. The learner switches language on the home page, in the sidebar or in the profile. The choice is saved with the progress (`settings.lang`), so it travels with the backup code; progress itself does not depend on the language. A first visit follows the browser's language, and progress saved before Dutch was added stays in Italian.

- **Interface texts**: wrap the Italian in `t('…')` and add the Dutch to `js/lang/nl.js`. Long explanations use `pick({ it, nl })`.
- **Lesson data**: the Dutch sits next to the Italian. `nl` translates `it`; any other text gets a `_nl` twin (`title_nl`, `note_nl`, `sound_nl`…). A `note_nl` without a `note` is shown to Dutch speakers only.
- **Check**: `node tools/check-i18n.mjs` lists missing or unused translations, and words of one unit that share the same meaning (they would be two right answers). Run it after changing texts.

## Alfabeto

The Alfabeto tab teaches the letters outside the A1 to C1 levels. `data/alfabeto/letters.json` lists the modules (letters grouped by shape) and every letter with its sound, Syrian note, forms and example words. Example words point to A1 items (`unit` and `id`), so they reuse the A1 audio; words written inline (`ar`, `tr`, `it`) have no clip yet. A letter's name plays `audio/alfabeto/<id>.mp3` when it exists, otherwise the device voice. Each module has `lessons`: a lesson teaches new `letters`, new vowel `signs`, or is an `intro` or `review`. `js/abc-lessons.js` turns them into steps (letter, sound, family by dots, joined form, first letter of a heard word, read a word, write a word by tapping letters, syllables with vowel signs, say it) and builds the 8-question module quiz (6 right to pass). Words come from A1 and are used only once all their letters have been taught. Module 8 teaches the special signs (ة ى ء لا ال, shadda, tanwin); a lesson with `info` adds an explanation card (hamza seats, the article with sun and moon letters). Module 9 has `reading` lessons that read, hear, build and trace real A1 words. When every module is finished, the alphabet test opens (#/alfabeto/test): 20 questions including two free writing steps, 80% to pass. `js/views/abc-steps.js` draws those steps inside the lesson runner of `lesson.js`.

Opening a letter's page or finishing its lesson marks it as seen. Lessons done, quiz results and seen letters are saved with the rest of the progress (`abc` in `store.js`) and travel with the backup code. Finished letters become flashcards with keys `alfabeto/<letterId>`; Carte shows them in a random form, and the listening and speaking drills skip them.

## Writing practice (tracing)

Learners trace letters and words with a finger, pen or mouse (`js/trace.js`). Each letter form and each one-word A1 item has stroke paths in `data/alfabeto/strokes.json` and `strokes-words.json`. They are generated, not drawn by hand: `tools/strokes/build.sh` renders every form with Noto Naskh Arabic in a headless browser (so the browser does the joining), thins each shape to its centre line with scikit-image, follows the line into strokes starting from the right, and keeps dots apart. The pad shows the guide, a demo that writes itself, and three levels of help: Traccia (full guide), Solo il punto (only where to start), Da solo (blank). The check runs on the device and is lenient on shape but strict on where the first stroke starts, its direction, and writing the body before the dots.

Stroke order comes from the font's shapes, so some forms may start or turn the wrong way. The hidden page `#/tratti` shows every form writing itself; fix wrong ones in `tools/strokes/overrides.json` and rebuild. An override can set `start`, `reverse`, `order`, `merge` or `noretrace`, or give hand-drawn `strokes` in em units (as done for the hamza).

Tracing appears in Alfabeto lessons, on every letter page (Esercitati a scrivere, any form, any help level), and as one "Traccia la parola" step in each A1 lesson. That step can be turned off in Profilo.

## How-to-use guide

`js/views/guide.js` (#/guida) teaches the app itself in 8 steps: the learner hears a word, answers, records, traces a letter and turns a card, using the real controls on example content. Nothing in it counts as progress. It opens by itself on a first visit, with a skip button; learners who already have progress see a hint on the home page once. It can be reopened from the bottom of the home page and from the profile. When an exercise changes, update its step here too.

## Adding content

Each unit file in `data/<level>/` has `items` (words and phrases with `ar`, `tr`, `it`, `nl`), `sentences` (Arabic split into words for the build-the-sentence exercise) and `lessons` (which items and sentences each lesson uses). Add the unit to `course.json` with its `file`.

## Progress and privacy

There are no accounts and no server. Progress is saved in the browser (localStorage). To move it to another device, copy the backup code in Profilo and paste it there; the two are merged, so nothing is lost.

## Deploy

GitHub Pages, from the `main` branch root. After changing app files, bump `VERSION` in `sw.js` so installed copies update.

## Speaking practice and level tests

Each lesson ends with two "say it out loud" steps: the learner records a word and sees and hears it next to Amina's clip. Recordings stay in memory on the device and are never uploaded. The Pratica tab has the same drill for learned words (#/parla). There is no automatic score yet. An on-device comparison (`js/match.js`: MFCC, frequency warping, DTW) was tried and calibrated on a real speaker with `#/calibra`: right and wrong words scored the same, so it is switched off. Speech recognisers were not used either, because free ones are trained on standard Arabic.

When every unit of a level is finished, the level test opens (#/test/a1): 20 questions from all units, no retries, 80% to pass. Passing unlocks the next level button.

## Credits

- Audio: the voice "Amina" generated with Leva-TTS (built on Coqui XTTS-v2). Both are licensed for non-commercial use only (CC BY-NC 4.0 and the Coqui Public Model License), so Arabito and its audio must stay free and ad-free. A few words were recorded by a native speaker.
- Fonts: Bodoni Moda, Figtree and Amiri from Google Fonts, under the SIL Open Font License.

## License

The code is MIT. The audio clips follow the non-commercial terms above.
