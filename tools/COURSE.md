# The course page (course.html): how it works and how to add lessons

Write in `tools\src\course_*.txt` (UTF-8), then double-click `tools\tts\5_new_audio.bat`. It builds `data/course.json`, records the new lines and packs them.
Only to check the text: `tools\tts\.venv\Scripts\python tools\build_x_course.py`. A mistake stops it and it names the file and line.

## The method

| In the course | Where it comes from |
|---|---|
| Swedish and translation side by side | Arguelles, "What I owe to Assimil" (blog.assimil.com): he names the bilingual text as the first strength |
| The lesson track has only Swedish: no English, no music, no long pauses | same article |
| "Speak along" (shadowing) | same article |
| Every 7th lesson is a review and ends with a rhyme | the article praises a song in every 7th lesson; the review is the usual Assimil plan |
| Two waves: first understand, later say it yourself | the Assimil method; there the second wave starts at about lesson 50. Here after 3 more lessons or 7 days (`LATER`, `WEEK` in `js/course/course.js`), raise it when the course is longer |
| One story with humour, dense dialogues, short notes after the example | our own reading of what makes the older courses good, not a quote |

All texts are original. Do not copy lessons from Assimil books.

## A lesson

    voices: Nadia=F1, Erik=M1          (Supertonic voices F1-F5, M1-M5; for all lessons below in this file)
    names: Sigge                       (names that may stand first in a sentence)
    fix: fråga = fraaga_v inf          (only if a tapped word shows the wrong one of two words)

    === 8 | B1 | s_passive | Svensk titel | English title | Русское название
    Nadia: Hej! || Hi! || Привет!
    N: 1 | Hej | note in English about line 1 | примечание по-русски
    X: A new sentence with known words. || English || русский          exercise 1, understand (about 5)
    F: A sentence with [one] word missing. || English || русский       exercise 2, fill in (about 5)

The third field is a grammar id from `grammar.json`, or `-` in a review lesson. 12-15 lines per lesson, each line short enough to say in one breath.

## A grammar drill (`course_grammar.txt`)

    === inversion | Verb second | Глагол на втором месте
    T: the rule in one line || правило
    I: what to do || что делать
    D: Jag jobbar hemma. Idag. || Idag jobbar jag hemma. || English || русский         hear, change, say
    L: Bor hon här? || question | right answer | wrong || вопрос | верно | неверно       hear, choose the meaning

New words go in `lemmas_7_course.txt` (format: `ADD-CONTENT.md`).

## Files

`course.html`, `css/course.css`, `js/course/` (`course.js` page, `player.js` one track per lesson, `strings.js` texts EN/RU), `tools/build_x_course.py`, `tools/test_course.py`.
Clips: `audio/t/course-*.mp3`; English for the hands-free version is in the packs. Progress is in the learner model (`model().course`), so Export includes it.
