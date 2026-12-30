# The audiobook page (book.html)

## Your own book

Open the page, press **Open files** and choose all files of the book at once (or one .zip with them):

| File | What it is |
|---|---|
| `book.mp3` | the audiobook. Needed. Only MP3 |
| `book.srt` | the Swedish text with times. Needed |
| `book.en.srt` or `book.ru.srt` | the translation. The times need not be the same as in the Swedish file |
| `book.extra.mp3` + `book.extra.srt`, `book.json` | made by `my_book.bat`: an English voice, words, questions |

The names must begin the same way. The files are kept in that browser only (on the phone: open them on the phone). A file longer than 25 minutes becomes several parts.
Clearing the browser's data removes them, so keep the originals.

**A video or another sound format** (for example `book.mp4` from YouTube, which is only a picture with sound): drag it onto `tools\my_book.bat`.
It first makes `book.mp3` next to it (mono, 64 kbit/s), then the rest as below. Put `book.srt` (and `book.en.srt`) next to it with the same name.

**No .srt?** Drag `book.mp3` onto `tools\my_book.bat`, or put it into `my-books` and double-click the script. It writes down the text with speech
recognition, translates it, adds the English voice and makes `my-books\book\book.zip`. It runs by itself; the result is in `my-books\report.txt`.
The computer translation has mistakes. If you have a `book.srt` or `book.en.srt` next to the MP3, it uses that.

**A text without sound?** Write it as a .txt (format below), drag it onto the same script: it is read aloud and gets the same files.

    title: Titel | English title | Русское название
    names: Hodja, Buchara                    (names that may stand first in a sentence)
    voices: H=M1, B=F1                       (Supertonic voices F1-F5, M1-M5; the narrator is F2)
    ## a new part                            (a longer pause)
    *En mening på svenska. || A sentence in English.       (* = a good one to repeat on later days)
    H: Hej! || Hello!                        (said by the voice H)
    ? question || right || wrong || wrong || question in English || right answer in English

`my-books` is in `.gitignore`: books under copyright must never get into git or onto the site.

## Words before the chapter, English during the story

- **Words before** (on by default): up to 7 words of this part that the learner model thinks you probably do not know (`pKnown < 0.6`), the
  ones that come often in the part first. Only words of the game's word list, and only those with a recording (the site's word clips, or the
  `w <id>` clips that `my_book.bat` puts into `book.extra.mp3`). The choice is made again each time you start a part, from what you know then.
- **English during the story** (off by default, on the book page under the chapters): a line with at least N new words (2, 3, 4 or 5) gets its
  English after it, or before it. A "new" word is one of the word list with `pKnown < 0.5`, or a word in small letters that the game does not know
  (words with a capital letter are taken as names). The English voice comes from `book.extra.mp3` (`e<n>` clips made by `my_book.bat`);
  without it the browser's own English voice reads the line from `book.en.srt`. The number of such lines in the part is shown under the player.
  With English clips (from `my_book.bat`) the part is built as one track with the English in it, so it plays on with the screen off
  ("English speed" makes those pieces faster). Without them the story pauses, the browser's voice reads the line, the story goes on;
  that may stop with the screen off. "Next" during the English marks that line,
  "previous" repeats the line with its English. For the site's book the English clips are part of the track.
  A hard book (many words outside the word list) has many such lines: start with 4+ and go down when it feels easy.
- A list of known words (Progress & settings → Words I already know, e.g. the AnkiMorphs "known morphs" .csv) makes both choices fit you better:
  words of the game in it count as known, and its other forms are not counted as new in audiobook lines.

## Reading mode

📖 Read (next to ▶ for every chapter or part): the whole text, a word's meaning on tap, the English under every line, under the hard
lines or nowhere, "EN" for one line, and ▶ to listen from that line.

## The book of the site

`tools\src\book_*.txt` → `tools/build_x_book.py` → `data/book.json` and the clips; `5_new_audio.bat` does it all. Only texts in the public domain.
Look at `book_nils.txt` for the format. New words go in `lemmas_8_book.txt`. Its lines return in Listen → Sentences; those of your own books return on the book page.

## How it works

- `js/book/`: `book.js` page and player, `tracks.js` what is played, `own.js` your files (IndexedDB `svenska-books`), `pcm.js` cuts pieces out of any MP3, `shared.js`, `strings.js`.
- The story of your own book is played straight from your file. The words and the marked places are cut out and joined into one track before they are needed, so it goes on with the screen off.
- Headphones, during the story: "next" = mark, "previous" = repeat the line. Pause and play within 2.5 s = mark (for headphones with one button).
  A mark in the first 1.5 s of a line means the line before.
- `tools/book_text.py`: word analysis shared by `build_x_book.py` and `my_book.py`.
