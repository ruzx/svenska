// Strings of the situations page (EN + RU); language = getSettings().ui.
import { getSettings } from '../core/storage.js';
const S = {
  en: {
    title: 'Situations and stories', intro: 'Talk to a nurse, a manager or a landlord, and solve short mysteries. Everything is spoken.',
    talks: 'Situations', talksD: 'You hear the other person and answer. Three rounds: choose the answer, build it, then say it yourself.',
    stories: 'Puzzle stories', storiesD: 'A mystery in short parts. Guess before you hear what happens next.',
    r1: 'Choose', r2: 'Build', r3: 'Say it', round: 'Round', parts: '{n} parts', part: 'Part {i} of {n}', solved: 'Finished', goOn: 'Continue from part {i}',
    youTalk: 'You talk to', words: 'Useful words', start: 'Start', you: 'You', back: 'All situations and stories',
    listenFirst: 'Listen first', showText: 'Show the text', hideText: 'Hide the text until I ask for it',
    whatSay: 'What do you say?', sayIt: 'Say it in Swedish', show: 'Show the answer', speak: 'Speak', listening: 'Listening…', heard: 'Heard', notHeard: 'I heard nothing. Try again or show the answer.',
    question: 'Did you understand?', cont: 'Continue', done: 'Well done!', right: 'Right the first time: {a} of {b}', again: 'Once more', next: 'Next round: {r}', whole: 'Hear the whole conversation', stop: 'Stop',
    guess: 'What do you think?', guessNote: 'Just guess. The story will tell.', guessed: 'Your guess is noted.', nextPart: 'Next part', skip: 'Show everything', yourGuesses: 'Your guesses', noted: 'You guessed', was: 'Answer', theEnd: 'The end', retell: 'Now you tell it', all: 'Hear the whole story',
    noAudio: 'These recordings are not made yet, so the voice of your browser reads.',
  },
  ru: {
    title: 'Ситуации и истории', intro: 'Поговорите с медсестрой, начальником или арендодателем и разгадайте короткие загадки. Всё озвучено.',
    talks: 'Ситуации', talksD: 'Вы слышите собеседника и отвечаете. Три круга: выбрать ответ, собрать его, потом сказать самому.',
    stories: 'Истории-загадки', storiesD: 'Загадка в коротких частях. Угадайте, прежде чем услышать продолжение.',
    r1: 'Выбрать', r2: 'Собрать', r3: 'Сказать', round: 'Круг', parts: 'Частей: {n}', part: 'Часть {i} из {n}', solved: 'Пройдено', goOn: 'Продолжить с части {i}',
    youTalk: 'Вы говорите с собеседником', words: 'Полезные слова', start: 'Начать', you: 'Вы', back: 'Все ситуации и истории',
    listenFirst: 'Сначала послушайте', showText: 'Показать текст', hideText: 'Скрывать текст, пока я не попрошу',
    whatSay: 'Что вы скажете?', sayIt: 'Скажите по-шведски', show: 'Показать ответ', speak: 'Говорить', listening: 'Слушаю…', heard: 'Услышано', notHeard: 'Ничего не слышно. Попробуйте ещё раз или откройте ответ.',
    question: 'Вы поняли?', cont: 'Дальше', done: 'Отлично!', right: 'Верно с первого раза: {a} из {b}', again: 'Ещё раз', next: 'Следующий круг: {r}', whole: 'Послушать весь разговор', stop: 'Стоп',
    guess: 'Как вы думаете?', guessNote: 'Просто угадайте. История ответит сама.', guessed: 'Догадка записана.', nextPart: 'Следующая часть', skip: 'Показать всё', yourGuesses: 'Ваши догадки', noted: 'Ваша догадка', was: 'Ответ', theEnd: 'Конец', retell: 'Теперь расскажите вы', all: 'Послушать всю историю',
    noAudio: 'Эти записи ещё не сделаны, поэтому читает голос браузера.',
  },
};
export const T = (k, v = {}) => (S[getSettings().ui]?.[k] ?? S.en[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
