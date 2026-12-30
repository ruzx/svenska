# Svenska — steg för steg

Swedish for an adult learner stuck on the **intermediate plateau** (A2+/B1: understands a fair amount, speaks a bit,
progress has slowed down). The site keeps estimating the learner's level in the background and gives texts and tasks
at exactly that level, moving them towards B2/C1.

Static site, no build step: HTML/CSS/vanilla JS modules, GitHub Pages, installable offline PWA, progress in
`localStorage`. Interface in English or Russian (translations of words and sentences in English or Russian too).

**Start with the big ▶ button.** A session is 10, 15 or 20 minutes and mixes 8–12 activity types, never the same one twice
in a row. The first session is a warm-up that works out the learner's level; it looks and feels like a normal session.

## What is inside

| Part | Content |
|---|---|
| Vocabulary | 1,752 lemmas with all inflected forms, English + Russian glosses, frequency rank, CEFR estimate |
| Sentences | 1,416 sentences (EN + RU translations), tagged with lemmas, 30 grammar points and 111 chunks |
| Texts | 30 graded texts: 10 real-life topics × 3 levels (A2/B1/B2) — fika, work, Försäkringskassan, school letters, the doctor/1177, housing, news, nature/allemansrätten, holidays, learning languages. Each has questions and a writing task |
| Chunks | 111 collocations and particle verbs (*ta hand om, hålla med, det beror på, se fram emot…*) with examples |
| Sound | 22 minimal pairs (long/short vowels, vowel quality), word accent 1 vs 2, sj vs tj |

### Activities

| Activity | What it trains |
|---|---|
| 🌱 New word | a word met in an **i+1 sentence** (all other words known), with forms, gloss and audio |
| Word meaning / Gap fill / Gap fill (typing) / Recall | recognition → recall in context → free recall (nouns with *en/ett*) |
| Grammar forms | choose the form in context: *stor/stort/stora*, *bilen/bilar*, *skrev/har skrivit*, *en/ett*, *sin/hans*, *i/på/om* |
| Word order | build the sentence from chunks; feedback on **V2, inversion, BIFF** (inte before the verb in subclauses), questions |
| Translate | RU/EN → Swedish, with diagnostic feedback (en/ett, adjective agreement, definite form, tense, word order, å/ä/ö, typos) |
| Phrases | chunks: meaning, then filling in the particle |
| Listening / Dictation | comprehension of a sentence; type what you hear (diff view) |
| Shadowing | listen, say it with the voice, **record yourself** and compare, rate yourself |
| Minimal pairs | *tak/tack, glas/glass, vi/vy*, accent 1/2, sj/tj |
| Reading | a whole graded text at ~95–98 % known words, tap-to-translate, audio per sentence, questions |
| Writing | 1–3 sentences; automatic checks (inversion, BIFF, en/ett, agreement, unknown words) + model answer + self-rating |

The **reading room** (`read.html`) has all 30 texts, labelled *Easy / Just right / Challenge / Hard for now*
from the learner's current estimated vocabulary. **Progress & settings** (`settings.html`) shows the level path, words by
stage (seen → recognised → recalled → used), grammar points (*not yet / practising / solid*), minutes per day, focused practice
of one activity type, export/import of progress.

**Situations and puzzle stories** (`talk.html`): 13 conversations (health centre, 1177, pharmacy, job interview, first day at work, landlord, renting,
preschool, school, Försäkringskassan, shop, laundry room, cancelled train). You hear the other person, answer a question about it, and say your own lines in
three rounds: choose, build, say. 6 mysteries in parts, with a guess before each answer; the guesses are shown at the end. Sources `tools/src/talks_*.txt`,
`mysteries_*.txt`; builder `tools/build_x_talk.py` → `data/talks.json`; page `js/talk/`. Test: `python tools/test_talk.py`.
*Small sounds and moving words* (Settings): a signal when it is your turn, and in word-order tasks the misplaced words glow and slide to their place.

**Course** (`course.html`) is a story in short daily lessons after the Assimil method (hear, read with the translation beside it, speak along,
exercises, and days later say it yourself), plus **grammar by ear**: hear a sentence, change it, hear the answer. First set: 7 lessons (A2–B1) and
6 drills. How it works and how to add lessons: `tools/COURSE.md`. Test: `python tools/test_course.py`.

**Audiobook** (`book.html`) is for longer listening: a minute of words before the chapter, then the story without interruptions, where you only mark
the places you did not follow ("next" on the headphones), then those places slowly with English, and questions. Good lines return on later days.
It has chapter 1 of *Nils Holgersson* (Selma Lagerlöf, public domain) and opens **your own books** from your device: `book.mp3` + `book.srt` +
`book.en.srt`. Those stay in the browser and are never uploaded. Optional **English during the story**: lines with 2+/3+/4+/5+ words that the
learner model thinks are new get their English voiced right after (or before) them, so there are fewer as you learn (own speed for the
English). **Reading mode** (📖) shows the text with meanings on tap, English per line, and ▶ to listen from any line.
Guide: `tools/BOOK.md`. Test: `python tools/test_book.py`.

**Words I already know** (Progress & settings): import a list of words you understand from elsewhere, for example the "known morphs" .csv of
the Anki add-on AnkiMorphs (`Morph-Lemma,Morph-Inflection`), or a .txt with one word per line; other languages in it do no harm. Words of the
game in the list start as known (`pKnown` at least 0.9 until they are practised, `js/core/known.js`); all forms in it also count as known in
audiobook lines ("English during the story" and the words before a chapter). The list is part of the learner model, so Export keeps it.

**Listen** (`listen.html`) is the hands-free part: 5–30 minutes to play while washing dishes or walking.

**One-tap start:** `listen.html?go=1` plays *Everything mixed* at once, with the length of last time. The manifest offers it as an app shortcut:
press and hold the Svenska icon on Android, then drag *Listen to everything* to the home screen. Chrome allows sound without a tap for sites on
the home screen; if it is blocked, one big button covers the page.

| Training | What you hear |
|---|---|
| 🔀 Everything mixed | a bit of each training below, with a short spoken announcement before each (`mixPlan` in `programs.js`) |
| 🔁 Sentences | English, a pause to say it, Swedish twice; the sentence comes back later in the session and on day 1, 3, 7, 14 and 30 |
| 🩹 Your mistakes | the same, with the words and grammar points answered wrong lately in the other exercises |
| 🧱 Sentence builder | a one-line grammar tip, then longer and longer sentences to say; starts with the weakest grammar point |
| 👥 Shadowing | Swedish slowly, then at normal speed, with room to speak along |
| 📖 Stories | a graded text whole, line by line with English, whole again, then questions |
| 🎵 Phrases with music | a phrase and an example in rhythm over calm music |
| 👂 Sounds | two similar words, then "which one was it?" |

- Sentences are picked like in the exercises: about at the learner's level, hard ones come back sooner.
- **One session = one MP3 track**, joined in the browser from ready clips (`js/listen/mp3.js`), so nothing has to run between
  sentences while the screen is off. Lock-screen and headphone buttons skip or repeat. *Save as MP3* works in any player.
- **Bluetooth**: headphones fall asleep between clips and lose the start of the next one. So the exercises (`js/core/audio.js`) play silence
  after a clip and, when the output may be asleep or the microphone was just used, before it. The voice also waits for the "right answer"
  tones. In Listen the speed changes only in pauses, and after a longer pause playback goes back 0.8 s.
- English clips are packed: `audio/en/NN.mp3` with positions in `data/en.json`. A session fetches only the packs it needs. A sentence
  without an English clip is not used here, and a training without its clips is not shown.
- Files: `js/listen/` (`programs.js` = what is played, `clips.js`, `mp3.js`, `listen.js` = the page), `tools/src/builders.txt`
  (sentence builder), `tools/build_listen.py` (lines to record), `tools/make_beat.py` (music), `tools/pack_english.py` (packs).
- Test: `python tools/test_listen.py`.

## The hidden level model

- **Ability θ and item difficulty on one scale: ln(frequency rank).** A word's prior difficulty is `ln(rank + 30)`; grammar
  points and chunks get a difficulty from their CEFR level; texts from the 92nd percentile of their words. θ ≈ ln(size of the
  vocabulary the learner knows), so the estimate is interpretable.
- **Elo/IRT updates** after every answer (Pelánek 2016; Klinkenberg et al. 2011): P(correct) = guessing + (1 − guessing)·σ(1.7(θ − b) − d_activity).
  θ moves in big steps during the warm-up (computerised adaptive testing: items are chosen around the current θ, alternately
  slightly below and above it) and small steps afterwards; every item's difficulty is also calibrated for this learner.
- **Never a test score.** The learner sees a **level path** of 12 named steps (*First words → Fika talk → At work → Following
  the news → … → At home in Swedish*, roughly A1 → C1) and "≈ N words you know".
- **Knowledge per lemma**: stage seen / recognised / recalled / used (production), plus an **FSRS-4.5** memory card
  (default parameters, 90 % retention). Words met while reading count as seen; tapping a word = evidence it is unknown;
  reading without tapping = weak evidence it is known.
- **Success-rate controller**: the last 40 answers are kept at **80–85 % correct** (Wilson et al. 2019) by making new items and
  activity types harder or easier.
- **Coverage**: texts are chosen so that **~95–98 % of running words are known** (Hu & Nation 2000; Nation 2006; Laufer &
  Ravenhorst-Kalovski 2010); new words are introduced in sentences where they are the *only* unknown word (i+1).
- **During a session**: a missed word, phrase or grammar point returns about four tasks later as a different question, one step
  easier. Looking a word up before answering counts as "not remembered yet". Another word with the same meaning (*arbeta* for
  *jobba*) is not a mistake. "I already know this" on a new word swaps its follow-up for a typing task and, if right, puts it ~45 days ahead.
  From the third review on, a word is asked in new sentences. When many reviews wait, fewer new words are added.
- **Keyboard**: 1–9 choose an option or word tile, Backspace undoes a tile, Enter checks/continues, R plays the audio again.
- **Session builder** (`js/core/planner.js`): due FSRS reviews (≈35 % of the time), 4–8 new words (the most frequent words just
  beyond the current vocabulary, each followed by a test ≥ 3 tasks later), probes of probably-known words (keeps the estimate
  honest), the two weakest grammar points, listening + dictation or shadowing, a minimal-pair task, a translation, a chunk,
  a text (+ writing every other session); interleaved by activity family, never the same type twice in a row.

## Why these methods (plateau breaking)

- **Extensive reading and listening at the right level** — comprehensible input (Krashen 1985); 95–98 % lexical coverage for
  unassisted comprehension (Hu & Nation 2000; Nation 2006; Laufer & Ravenhorst-Kalovski 2010; Schmitt, Jiang & Grabe 2011);
  extensive reading improves reading and vocabulary (Nation & Waring 2020; Jeon & Day 2016).
- **Narrow reading** — several texts on the same topic recycle vocabulary (Krashen 2004; Schmitt & Carter 2000).
- **Vocabulary in context, sentence mining** — words are reviewed in the sentence they were met in (cloze), which supports
  form–meaning–use knowledge (Webb 2007; Nation 2013).
- **Retrieval practice and spacing** — testing beats rereading (Roediger & Karpicke 2006), spaced reviews (Cepeda et al. 2006),
  scheduled with FSRS (Ye, Su & Cao 2022).
- **From recognition to production** — receptive knowledge comes before productive knowledge; production has to be trained
  (Laufer & Goldstein 2004); pushed output makes learners notice gaps (Swain 1985, 1995).
- **Immediate, explicit corrective feedback** on word order and morphology (Lyster & Saito 2010; Li 2010). The order of
  difficulty for Swedish word order (V2/inversion before subordinate-clause negation) follows processability research
  (Pienemann & Håkansson 1999; Glahn et al. 2001).
- **Chunks and collocations** — formulaic language is central to fluency (Wray 2002; Boers & Lindstromberg 2012).
- **Interleaving and variety** (Rohrer & Taylor 2007; Kornell & Bjork 2008; Nakata & Suzuki 2019).
- **Listening and pronunciation** — dictation, shadowing (Hamada 2016; Kadota 2019), minimal-pair perception training
  (Thomson 2018); Swedish word accents (Bruce 1977).
- **Intermediate plateau** — more varied, more challenging input and output instead of the same comfortable routine (Richards 2008).

<details><summary>References</summary>

- Boers, F. & Lindstromberg, S. (2012). Experimental and intervention studies on formulaic sequences in a second language. *Annual Review of Applied Linguistics* 32.
- Bruce, G. (1977). *Swedish word accents in sentence perspective.* Gleerup.
- Cepeda, N. J. et al. (2006). Distributed practice in verbal recall tasks. *Psychological Bulletin* 132(3).
- Glahn, E., Håkansson, G., Hammarberg, B., Holmen, A., Hvenekilde, A. & Lund, K. (2001). Processability in Scandinavian second language acquisition. *SSLA* 23(3).
- Hamada, Y. (2016). Shadowing: Who benefits and how? *Language Teaching Research* 20(1).
- Hu, M. & Nation, I. S. P. (2000). Unknown vocabulary density and reading comprehension. *Reading in a Foreign Language* 13(1).
- Jeon, E.-Y. & Day, R. R. (2016). The effectiveness of extensive reading: a meta-analysis. *Reading in a Foreign Language* 28(2).
- Kadota, S. (2019). *Shadowing as a practice in second language acquisition.* Routledge.
- Klinkenberg, S., Straatemeier, M. & van der Maas, H. (2011). Computer adaptive practice of maths ability using a new item response model for on-the-fly ability and difficulty estimation. *Computers & Education* 57(2).
- Kornell, N. & Bjork, R. A. (2008). Learning concepts and categories: Is spacing the "enemy of induction"? *Psychological Science* 19(6).
- Krashen, S. (1985). *The Input Hypothesis.* Longman. — (2004). The case for narrow reading. *Language Magazine* 3(5).
- Laufer, B. & Goldstein, Z. (2004). Testing vocabulary knowledge: size, strength, and computer adaptiveness. *Language Learning* 54(3).
- Laufer, B. & Ravenhorst-Kalovski, G. C. (2010). Lexical threshold revisited. *Reading in a Foreign Language* 22(1).
- Li, S. (2010). The effectiveness of corrective feedback in SLA: a meta-analysis. *Language Learning* 60(2).
- Lyster, R. & Saito, K. (2010). Oral feedback in classroom SLA: a meta-analysis. *SSLA* 32(2).
- Nakata, T. & Suzuki, Y. (2019). Mixing grammar exercises facilitates long-term retention. *Modern Language Journal* 103(3).
- Nation, I. S. P. (2006). How large a vocabulary is needed for reading and listening? *Canadian Modern Language Review* 63(1). — (2013). *Learning Vocabulary in Another Language* (2nd ed.). CUP.
- Nation, I. S. P. & Waring, R. (2020). *Teaching Extensive Reading in Another Language.* Routledge.
- Pelánek, R. (2016). Applications of the Elo rating system in adaptive educational systems. *Computers & Education* 98.
- Pienemann, M. & Håkansson, G. (1999). A unified approach toward the development of Swedish as L2: a processability account. *SSLA* 21(3).
- Richards, J. C. (2008). *Moving Beyond the Plateau: From Intermediate to Advanced Levels in Language Learning.* CUP.
- Roediger, H. L. & Karpicke, J. D. (2006). Test-enhanced learning. *Psychological Science* 17(3).
- Rohrer, D. & Taylor, K. (2007). The shuffling of mathematics problems improves learning. *Instructional Science* 35.
- Schmitt, N. & Carter, R. (2000). The lexical advantages of narrow reading for second language learners. *TESOL Journal* 9(1).
- Schmitt, N., Jiang, X. & Grabe, W. (2011). The percentage of words known in a text and reading comprehension. *Modern Language Journal* 95(1).
- Swain, M. (1985). Communicative competence: some roles of comprehensible input and comprehensible output. In Gass & Madden (eds.), *Input in SLA*. — (1995). Three functions of output in second language learning.
- Thomson, R. I. (2018). High Variability [Pronunciation] Training (HVPT): a proven technique about which every language teacher and learner ought to know. *Journal of Second Language Pronunciation* 4(2).
- Webb, S. (2007). The effects of repetition on vocabulary knowledge. *Applied Linguistics* 28(1).
- Wilson, R. C., Shenhav, A., Straccia, M. & Cohen, J. D. (2019). The Eighty Five Percent Rule for optimal learning. *Nature Communications* 10.
- Wray, A. (2002). *Formulaic Language and the Lexicon.* CUP.
- Ye, J., Su, J. & Cao, Y. (2022). A stochastic shortest path algorithm for optimizing spaced repetition scheduling. *KDD '22* (FSRS; open-spaced-repetition).

The reference list was compiled from memory — check details before citing it in academic work.
</details>

## Voice (audio clips)

Until clips are generated the site uses the **browser's Swedish voice** (Edge/Chrome on Windows have good ones; otherwise add
Swedish under *Settings → Time & language → Speech*). Generated clips are used automatically when present.

On your Windows PC (64-bit Python 3.10–3.13 from python.org; everything goes into a private venv `tools\tts\.venv`):

1. `tools\tts\1_voice_samples.bat` — renders test sentences with **Piper** (`sv_SE-nst-medium`, `sv_SE-lisa-medium`) and
   **Supertonic-3** (M1–M5, F1–F5) into a page so you can compare. Problems found automatically are shown in red.
2. `tools\tts\2_make_all_audio.bat` — asks engine/voice/speed and generates ≈ 4,900 clips: `audio/s/` (sentences),
   `audio/t/` (text sentences), `audio/w/` (words), `audio/p/` (minimal pairs). Existing clips are kept unless you say so.
3. `tools\tts\3_verify_audio.bat` — checks **every clip**: frame analysis (a short separate burst before the speech — the
   "uh" artefact some models produce —, clip too short/long for its text, clipping, long pauses) and **speech recognition**
   (faster-whisper, Swedish) of every sentence, comparing what it heard with the text. Writes `tools/tts/report.html` with players.
4. `tools\tts\4_redo_flagged.bat` — regenerates flagged clips with other seeds/speeds and keeps the best.

**After adding or changing content** use only `tools\tts\5_new_audio.bat` (guide: `tools/ADD-CONTENT.md`). It builds the exercises, records
what is new in Swedish and English, checks it by speech recognition with retakes, mixes the music and packs. `tools/tts/recorded.json`
remembers the text of each clip. Steps 1–4 are for choosing a voice and redoing everything.

Every clip is also cleaned when generated: silence trimmed, the leading burst cut off, loudness normalised, MP3 48 kbit/s.
The script then writes `data/audio.json` — `{"v":2,"s":{id: hash8},…}`, the hash being the first 8 hex digits of the MP3's md5, used as `?v=` on the clip URL so a regenerated clip is downloaded again (the old list format still works) — and refreshes the offline file list and `sw.js` version.

Known limitation: TTS cannot pronounce homographs that differ only in word accent (*anden* "the duck" / *anden* "the spirit",
*tomten*), so the accent exercise uses unambiguous words. Listen to the accent words once after generating.

## Offline

- **Two caches** (`sw.js`): `svenska-core-vN` (html, js, css, icons, data; listed in `data/files.json`, replaced on every
  version bump) and `svenska-audio-v1` (voice clips; filled on demand and never deleted by an update). `files.json` no longer
  lists audio. Everything is served from the saved copy first, so repeat visits do not wait for the network. An update downloads
  only the files whose hash changed, then a "New version ready" note appears (never during practice).
  **Run `python tools/list_files.py` before every publish**; without it visitors keep the old copy. On `http://localhost` files
  come from the network first, so edits show at once.
- **Smart prefetch** (`js/core/offline.js`): after a session and on the home page (online, not "data saver") the clips for
  due reviews, the next planned session (a dry-run `Planner`), the 3 best-fitting unread texts and their words are fetched, 4 at a time.
- **Automatic download on Wi-Fi** (Settings → Offline audio): off, "for my level" or everything. It uses `navigator.connection.type`, which
  only some browsers give (Chrome on Android does; Safari, Firefox and computers do not, there the buttons remain). It runs while the
  app is open, stops when the phone goes to mobile data and goes on at the next visit. On mobile data nothing is fetched ahead.
- **Settings → Offline audio**: download packs (texts + words + sounds; sentences near my level; all sentences; English for the Listen page) with
  progress, pause/resume, retry, storage estimate and "Delete offline audio". Safari/iOS may evict stored data.
- Not cached while offline → the browser's Swedish voice is used. After a right answer the next task starts by itself
  (setting *Continue automatically*; Enter or any click cancels the countdown).
- Test: `python tools/test_site.py` (builds a temp copy with dummy clips, checks auto-advance, offline playback, cache survival).

## Data pipeline (`tools/`)

```
tools/src/lemmas_*.txt     lemma | pos | inflection code | English | Russian       (editable)
tools/src/sentences_*.txt  sv | en | ru, with "# topic:" headers
tools/src/texts_*.txt      graded texts: sentences, ? questions, W: writing prompt
tools/src/chunks.txt       collocations with examples;  grammar.json;  sounds.txt;  names.txt
tools/build_data.py        → data/lex.json sentences.json texts.json grammar.json chunks.json sounds.json
                             + tools/build_report.txt (coverage, unknown words, grammar tag counts)
tools/fetch_sources.py     downloads Kelly list, Tatoeba (swe↔eng/rus), Folkets lexikon into tools/cache/
tools/suggest_lemmas.py    next words to add (Kelly CEFR level, Folkets gloss) → tools/src/suggested.txt
tools/build_listen.py      builders.txt → data/builders.json, and the lists of lines to record for the Listen page
tools/make_beat.py         phrases over music;  tools/pack_english.py  clips → audio/en + data/en.json
tools/list_files.py        offline file list + sw.js version bump
tools/test_site.py         headless-browser test (a scripted learner plays several sessions);  tools/test_listen.py
tools/build_data.bat       Windows: (optionally fetch sources), build, list files
```

`build_data.py` generates all inflected forms from short codes (nouns `en ar`, `ett n`, irregular `=def,pl,defpl`; verbs
`1/2a/2b/3` or `=present,past,supine`; adjectives regular or explicit), lemmatises every token (with genitive -s,
compounds — *köksbordet* = kök + bord — and the *jätte-* prefix), detects 30 grammar points (V2, inversion, BIFF, perfect,
s-passive, adjective agreement, …) and 111 chunks, and computes difficulties. **Every word in every sentence and text has a
lemma with a gloss** (the build report shows 0 unknown words); add a lemma whenever the report lists one.

To add content: write it in `tools/src` and run `tools\tts\5_new_audio.bat`, see `tools/ADD-CONTENT.md`.
With `tools/cache/tatoeba_extra.tsv` present, Tatoeba sentences whose every word is known to the lemma list are added automatically.

## Run locally / publish

```bash
python -m http.server 8000          # open http://localhost:8000
python tools/test_site.py --sessions 3   # needs: pip install playwright && python -m playwright install chromium
```
GitHub Pages: *Settings → Pages → Deploy from a branch → main / (root)*. All paths are relative. After changes run
`python tools/list_files.py` so installed apps update.

## Structure

```
index.html  play.html (?only=dictation&min=8 for focused practice)  read.html (?t=fika-b1)  settings.html
css/style.css   icons/   audio/{s,t,w,p}/*.mp3   data/*.json
js/core/  data.js  model.js (Elo/IRT + knowledge)  fsrs.js  planner.js (sessions)  check.js (answer diagnosis)  audio.js  ui.js  storage.js
js/acts/  vocab.js (intro, meaning, cloze, clozeType, recall, chunk)  grammar.js (form, reorder, translate)
          listening.js (listen, dictation, shadow, pairs)  reading.js (read, write)
js/listen/ programs.js clips.js mp3.js listen.js strings.js (listen.html)
js/       hub.js play.js read.js settings.js path.js fit.js i18n.js pwa.js
```

## Sources and licences

- **Sentences, texts, glosses, chunk examples and grammar notes** in `tools/src/` were written for this project: **CC BY-SA 4.0**.
- **Word frequencies**: [wordfreq](https://github.com/rspeer/wordfreq) by Robyn Speer — data CC BY-SA 4.0.
- **Swedish Kelly list** (optional, via `fetch_sources.py`): Volodina, E. & Johansson Kokkinakis, S. (2012/2017), Språkbanken Text,
  University of Gothenburg — **CC BY 4.0**. Kilgarriff et al. (2014), *Corpus-based vocabulary lists for language learners for nine languages*, LRE 48.
- **Tatoeba** (optional): sentences and translations from [tatoeba.org](https://tatoeba.org) — **CC BY 2.0 FR**; each imported
  sentence keeps its Tatoeba number in `data/sentences.json` (`attr`).
- **Folkets lexikon** (optional, for suggestions): KTH / Viggo Kann & Joachim Hollman — **CC BY-SA 2.5**.
- **Voices**: Piper (MIT) with the `sv_SE-nst-medium` / `sv_SE-lisa-medium` voices from `rhasspy/piper-voices` (trained on the NST
  Swedish dataset) or Supertonic-3 (check its model licence before publishing clips). Speech check: faster-whisper (MIT).
- **Listen page**: English voice made with [Kokoro-82M v0.19](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0); extra Swedish lines with
  Supertonic-3 (same voice as the other clips). The music is synthesised by `tools/make_beat.py`, no samples. Sentence builder: **CC BY-SA 4.0**.
- Code: MIT.
