// Strings of the course page (EN + RU); language = getSettings().ui.
import { getSettings } from '../core/storage.js';
const S = {
  en: {
    title: 'Course', intro: 'One short lesson a day, 20–30 minutes. Listen first, then read, then say it along with the voices. Do not learn by heart: the words come back in later lessons.',
    waves: 'First you only need to understand. A few days later the lesson comes back, and then you say it in Swedish yourself.',
    lessons: 'The cat on the stairs', lesson: 'Lesson {n}', review: 'Review', next: 'Go on: lesson {n}', again: 'Time to say lesson {n} in Swedish', allDone: 'You have done all the lessons.',
    byEar: 'Grammar by ear', byEarD: 'Hear a sentence, change it, say it. Then hear the answer.', best: 'last time {ok} of {n}',
    done: 'done', said: 'said in Swedish', due: 'say it now',
    tabHear: '🎧 Listen', tabRead: '📖 Read', tabSpeak: '👥 Speak along', tabEx: '✍️ Exercises', tabSay: '🗣️ Say it',
    hear: 'Listen once or twice without the text. Who is talking, and what is it about?', read: 'Read and listen. Tap a word to see what it means. The small numbers are notes.',
    speak: 'Speak at the same time as the voices, just behind them. First without the text, then with it. Two or three times is enough.',
    showText: 'Show the text', hideText: 'Hide the text', showTr: 'Show translation', hideTr: 'Hide translation', notes: 'Notes',
    speed: 'Speed', save: 'Save as MP3', noClips: 'This lesson is not recorded yet, so the voice of your browser reads it.', playAll: 'Play', stopAll: 'Stop',
    ex1: '1. Do you understand?', ex1d: 'The same words in new sentences. Listen, think what it means, then look.', ex2: '2. The missing word', ex2d: 'Write the word and press Enter.', check: 'Check',
    finish: 'Finish the lesson', finished: 'Lesson {n} is done.', finishedD: 'It will come back in a few days, to say it in Swedish.', toEar: 'Practise its grammar by ear', nextLesson: 'Next lesson', all: 'All lessons',
    sayD: 'You see the meaning. Say it in Swedish (or type it), then look.', handsfree: 'Hands-free version', handsfreeSay: 'English, a pause to say it, then Swedish twice.', handsfreeEar: 'A sentence, a pause to change it, then the answer twice.', prepare: 'Prepare',
    typeOr: 'Say it aloud, or type it here', show: 'Show the answer', got: '👍 I had it', not: '👎 Not yet', cueText: 'Show the words', result: '{ok} of {n}', resultD: 'The ones you missed are normal. They come back.', redo: 'Repeat the missed ones', part1: 'Change the sentence', part2: 'What does it mean?', hearAgain: 'Listen again',
    failed: 'The sound could not be loaded. Are you offline?',
  },
  ru: {
    title: 'Курс', intro: 'Один короткий урок в день, 20–30 минут. Сначала послушайте, потом прочитайте, потом говорите вместе с голосами. Не заучивайте: слова вернутся в следующих уроках.',
    waves: 'Сначала нужно только понимать. Через несколько дней урок возвращается, и тогда вы сами говорите его по-шведски.',
    lessons: 'Кот на лестнице', lesson: 'Урок {n}', review: 'Повторение', next: 'Дальше: урок {n}', again: 'Пора сказать урок {n} по-шведски', allDone: 'Все уроки пройдены.',
    byEar: 'Грамматика на слух', byEarD: 'Услышьте предложение, измените его, скажите. Потом услышите ответ.', best: 'в прошлый раз {ok} из {n}',
    done: 'пройден', said: 'сказан по-шведски', due: 'пора говорить',
    tabHear: '🎧 Слушать', tabRead: '📖 Читать', tabSpeak: '👥 Говорить вместе', tabEx: '✍️ Упражнения', tabSay: '🗣️ Сказать',
    hear: 'Послушайте раз или два без текста. Кто говорит и о чём?', read: 'Читайте и слушайте. Нажмите на слово, чтобы узнать значение. Маленькие цифры — примечания.',
    speak: 'Говорите одновременно с голосами, чуть позади них. Сначала без текста, потом с текстом. Двух-трёх раз достаточно.',
    showText: 'Показать текст', hideText: 'Скрыть текст', showTr: 'Показать перевод', hideTr: 'Скрыть перевод', notes: 'Примечания',
    speed: 'Скорость', save: 'Сохранить MP3', noClips: 'Этот урок ещё не записан, поэтому его читает голос браузера.', playAll: 'Слушать', stopAll: 'Стоп',
    ex1: '1. Понимаете?', ex1d: 'Те же слова в новых предложениях. Послушайте, подумайте, что это значит, потом проверьте.', ex2: '2. Пропущенное слово', ex2d: 'Напишите слово и нажмите Enter.', check: 'Проверить',
    finish: 'Закончить урок', finished: 'Урок {n} пройден.', finishedD: 'Через несколько дней он вернётся, чтобы сказать его по-шведски.', toEar: 'Его грамматика на слух', nextLesson: 'Следующий урок', all: 'Все уроки',
    sayD: 'Вы видите смысл. Скажите по-шведски (или напишите), потом проверьте.', handsfree: 'Версия без рук', handsfreeSay: 'По-английски, пауза для ответа, потом дважды по-шведски.', handsfreeEar: 'Предложение, пауза, потом ответ дважды.', prepare: 'Подготовить',
    typeOr: 'Скажите вслух или напишите здесь', show: 'Показать ответ', got: '👍 Получилось', not: '👎 Ещё нет', cueText: 'Показать слова', result: '{ok} из {n}', resultD: 'Ошибки — это нормально. Эти предложения вернутся.', redo: 'Повторить ошибки', part1: 'Измените предложение', part2: 'Что это значит?', hearAgain: 'Ещё раз',
    failed: 'Не удалось загрузить звук. Нет интернета?',
  },
};
export function T(key, vars = {}) {
  const lang = getSettings().ui === 'ru' ? 'ru' : 'en';
  return (S[lang][key] ?? S.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}
