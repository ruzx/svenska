# Add your own sentences, texts and phrases

1. Open a file in `tools\src` in Notepad and add lines (formats below). Save as UTF-8.
2. Double-click `tools\tts\5_new_audio.bat`.
3. When it is done, a page opens with the new recordings. Then commit and push.

The script checks the lines, builds the exercises, records Swedish and English for what is new or changed, listens to each recording
with speech recognition and speaks it again if it was not understood, makes the music for new phrases, and packs everything.
Nothing new means nothing to do. A mistake in a line stops it before anything is changed, and it tells you the file and line.
You can close the window at any time; start it again and it goes on. The first run downloads the voices and speech recognition (about 1.2 GB).

## Formats

| File | One line looks like this |
|---|---|
| `sentences_*.txt` | `Det finns bullar i köket. \| There are buns in the kitchen. \| На кухне есть булочки.` |
| `chunks.txt` (phrases) | `phrase \| level \| English \| Russian \| example sv \| example en \| example ru` |
| `builders.txt` (sentence builder) | `I live here \| jag bor här`, from short to long, under `# grammar id \| tip` |
| `sounds.txt` | `pair \| length \| tak \| tack \| roof \| thanks \| крыша \| спасибо` |
| `lemmas_*.txt` (words) | `arbete \| n \| ett n \| work, job \| работа \|` (word, kind, forms, English, Russian, topics) |
| `names.txt` | one name per line |
| `readings.txt` | `1177 = elva sjuttiosju`: how the Swedish voice should say something |

In `sentences_*.txt`, a line `# topic: fika` sets the topic for the lines after it. Topics: authorities, everyday, fika, health, home, news,
school, town, work.

A text in `texts_*.txt`:

    === my-text-a2 | fika | A2 | Svensk titel | English title | Русское название
    Klockan är tre. || It is three. || Три часа.
    ? Vad är klockan? || tre || fyra || fem
    W: Vad gör du klockan tre? || Klockan tre dricker jag kaffe.

`?` is a question with the right answer first. `W:` is a writing task with a model answer.

A conversation in `talks_*.txt` (you are always `J`, the voices are F1-F5 and M1-M5):

    === talk-bank | 🏦 | A2 | På banken | At the bank | В банке
    i: You want to open an account. || Вы хотите открыть счёт.
    @ A = F3 | bankmannen | the clerk | сотрудник банка
    A: Hej! Vad kan jag hjälpa dig med? || Hello! How can I help you? || Здравствуйте! Чем могу помочь?
    J: Jag vill öppna ett konto. || I want to open an account. || Я хочу открыть счёт.
    ? Vad vill du göra? || Öppna ett konto || Låna pengar || Betala en räkning

A puzzle story in `mysteries_*.txt` has the same lines (without a letter the storyteller reads), and also `---` where a new part starts, `??` for a guess
that the story answers later, and `W:` with a writing task at the end.

## Is it ready to push?

Open `tools\tts\new_audio_report.READY.txt`. Its first line says *svenska is READY TO PUSH* or what is missing.

The PC writes it by itself after each recording: it checks every clip, sets the version, lists the files for the offline app and runs the page tests in
a hidden Edge or Chrome. Nothing is published.

**After a restart of the PC, or to check again after any change: double-click `tools\tts\6_record_and_finish.bat`.** It records what is still missing, goes on
where it stopped, and does all the checks. You may close its window. It writes details in `tools\tts\work\finish.log`.

## If something is wrong

- **"no translation for ..."**: learners cannot tap that word. Add it to a `lemmas_*.txt` file, or to `names.txt` if it is a name, and run again.
- **A word is said wrongly**: add it to `readings.txt` and run again.
- **Go back**: each run that changes something first saves the old data as `tools\cache\before-new-audio-<date>.zip`; unzip it over the `svenska` folder.
  Your files in `tools\src` are not in it.

## Many new words at once

Write a short list (the format is at the top of `tools\pack_words.py`) and run
`python tools\pack_words.py list.txt tools\src\lemmas_9_more.txt`. It skips the words that are already there and adds the rest at the end of the file.
For words in a file named `lemmas_*_more.txt` only the first two
Tatoeba sentences per word are used, so that the recording does not take days.

## Options (in a terminal)

- `5_new_audio.bat --dry` only shows what would be recorded.
- `5_new_audio.bat --more-english 500` also records English for 500 more Tatoeba sentences, so Listen can use them.
- The recording works quietly, with half of the processor. `speed_full.bat` makes it faster and louder, for example at night; `speed_medium.bat`
  is in between, `speed_quiet.bat` makes it quiet again. They work while it is recording.

## What is where

Everything needed to make the site is on this PC:

| What | Where |
|---|---|
| Exercise sources, word lists | `tools\src`, `tools\cache` |
| Building the exercises | `tools\build_data.py`, `build_listen.py`, `build_x_course.py`, `build_x_talk.py`; the course is described in `tools\COURSE.md` |
| Recording, checking, packing | `tools\tts\new_audio.py`; which text each clip says: `tools\tts\recorded.json` |
| Music | `tools\make_beat.py` |
| Voices | Swedish: Supertonic-3, voice F2, story questions M1. English: Kokoro v0.19, voice am_michael, in `tools\tts\models` |
| Programs for the voices | `tools\tts\.venv` (made by the .bat files) |
| Tests | `tools\test_site.py`, `test_listen.py`, `test_drill.py`, `test_desk.py`, `test_course.py`, `test_talk.py`; `test_update.py`: saved progress survives an update |

The Swedish voice and the speech recognition are kept by their own programs in your Windows user folder, not here. `tools\cache`, the voices and
`.venv` are not on GitHub. On a new PC the .bat downloads the voices and programs again, but copy `tools\cache` yourself.
