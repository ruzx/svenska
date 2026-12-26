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

## The book of the site

`tools\src\book_*.txt` → `tools/build_x_book.py` → `data/book.json` and the clips; `5_new_audio.bat` does it all. Only texts in the public domain.
Look at `book_nils.txt` for the format. New words go in `lemmas_8_book.txt`. Its lines return in Listen → Sentences; those of your own books return on the book page.

## How it works

- `js/book/`: `book.js` page and player, `tracks.js` what is played, `own.js` your files (IndexedDB `svenska-books`), `pcm.js` cuts pieces out of any MP3, `shared.js`, `strings.js`.
- The story of your own book is played straight from your file. The words and the marked places are cut out and joined into one track before they are needed, so it goes on with the screen off.
- Headphones, during the story: "next" = mark, "previous" = repeat the line. Pause and play within 2.5 s = mark (for headphones with one button).
  A mark in the first 1.5 s of a line means the line before.
- `tools/book_text.py`: word analysis shared by `build_x_book.py` and `my_book.py`.
