# Arabito

A free, open-source web app that teaches **Syrian Arabic (Damascene dialect)** to **Italian speakers**, from A1 to C1. Learners read Arabic script with a Latin transliteration, listen to native-style audio, and practise speaking.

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
js/main.js            Router (#/, #/lezione/<unit>/<n>, #/test/<level>, #/carte, #/ascolto, #/parla, #/profilo)
js/store.js           Progress saved on the device, merge logic for backup codes
js/exercises.js       Builds each lesson's steps from the unit data
js/audio.js           Plays audio/<unit>/<item>.mp3, falls back to the device voice
js/speak.js           Records the learner and draws their voice next to the model clip
js/match.js           On-device comparison of a recording with the model clip
js/views/             One file per screen
data/a1/              Course outline and one JSON file per unit
audio/                One MP3 per word and sentence (voice: Amina, see Credits)
sw.js                 Offline cache
```

## Transliteration

Transliteration uses the chat alphabet Syrians write with (Arabizi): `2` for ء and the Syrian ق (glottal stop), `3` for ع, `7` for ح, `kh` for خ, `gh` for غ, `sh` for ش. Long vowels are written as plain vowels: مرحبا = mar7aba, قهوة = 2ahwe, دقيقة = d2i2a.

## Adding content

Each unit file in `data/<level>/` has `items` (words and phrases with `ar`, `tr`, `it`), `sentences` (Arabic split into words for the build-the-sentence exercise) and `lessons` (which items and sentences each lesson uses). Add the unit to `course.json` with its `file`.

## Progress and privacy

There are no accounts and no server. Progress is saved in the browser (localStorage). To move it to another device, copy the backup code in Profilo and paste it there; the two are merged, so nothing is lost.

## Deploy

GitHub Pages, from the `main` branch root. After changing app files, bump `VERSION` in `sw.js` so installed copies update.

## Speaking practice and level tests

Each lesson ends with two "say it out loud" steps: the learner records a word and sees and hears it next to Amina's clip. Recordings stay in memory on the device and are never uploaded. The Pratica tab has the same drill for learned words (#/parla). After each recording, `js/match.js` compares it with Amina's clip on the device (MFCC features, a few frequency warps so a different voice matters less, dynamic time warping for speed) and shows a rough score: close, almost, or try again. It checks the same sounds in the same order, not fine accent details, and it is marked as a trial. Speech recognisers were not used: free ones are trained on standard Arabic and would mark correct Syrian forms as wrong.

When every unit of a level is finished, the level test opens (#/test/a1): 20 questions from all units, no retries, 80% to pass. Passing unlocks the next level button.

## Credits

- Audio: the voice "Amina" generated with Leva-TTS (built on Coqui XTTS-v2). Both are licensed for non-commercial use only (CC BY-NC 4.0 and the Coqui Public Model License), so Arabito and its audio must stay free and ad-free. A few words were recorded by a native speaker.
- Fonts: Bodoni Moda, Figtree and Amiri from Google Fonts, under the SIL Open Font License.

## License

The code is MIT. The audio clips follow the non-commercial terms above.
