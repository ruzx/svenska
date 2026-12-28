// Strings of the audiobook page (EN + RU); language = getSettings().ui.
import { getSettings } from '../core/storage.js';
const S = {
  en: {
    title: 'Audiobook', intro: 'A real story, one chapter at a time. It keeps playing when the screen is off.',
    step1: 'Before: one minute with a few words from the chapter that you probably don’t know.', step2: 'During: just listen. If you get lost, mark the place and keep listening.',
    step3: 'After: the marked places come back slowly, with English. Then a few questions.', step4: 'Later days: those sentences return for review.',
    ownH: 'Your own book', ownD: 'Choose all its files at once (or one .zip):', own1: 'book.mp3 and book.srt (the Swedish text with times): needed', own2: 'book.en.srt or book.ru.srt: the translation, if you have it', own3: 'No .srt? The script tools\\my_book.bat makes both on your PC.', ownPrivate: 'The files stay in this browser. Nothing is uploaded.', open: 'Open files', opening: 'Reading the files…', own: 'only on this device', remove: 'Remove from this device', sure: 'Really remove it? Tap again', part: 'Part {n}', min: '{m} min',
    added: 'Added: {name}', noMp3: '{name}: the .mp3 file is missing. Choose it together with the .srt.', noSrt: '{name}: the Swedish .srt file is missing. Choose it together with the .mp3.', emptySrt: '{name}: no lines with times were found in the .srt file.', badMp3: '{name}: this is not an MP3 file.', longSrt: '{name}: the .srt is longer than the .mp3. They may not belong together.', badZip: '{name}: this .zip could not be opened.', openFailed: 'The files could not be saved. The device may be out of space.',
    review: 'Review ({n})', reviewed: 'Review finished', reviewedN: 'Sentences: {n}. They return later, each time after a longer break.', backOwn: 'Marked: {n}. They come back tomorrow under “Review” on this page, and {g} more good sentences over the next days.', ph_try: 'Say it in Swedish',
    help: 'English during the story', helpD: 'Lines with many words that are probably new to you get their English voiced right after (or before) them. It follows what you know, so there are fewer of them as you learn.', helpOff: 'Off', helpN: 'Lines with {n}+ new words', helpAfter: 'after the line', helpBefore: 'before the line', helpOn: 'English for {n} hard lines in this part.', ph_help: 'In English',
    words: 'Words before the chapter', wordsD: 'About one minute.', summaries: 'English summary before each part', summariesD: 'One or two sentences in English, so you know what is coming. For a chapter that feels too hard.',
    today: 'Words today:', heardN: 'heard {n}×', goOn: 'Go on where I stopped', fromStart: 'From the start', play: 'Play', pause: 'Pause', noAudio: 'This chapter has no recording yet.',
    preparing: 'Preparing the chapter…', failed: 'Could not load the recordings. Check the internet connection and try again.',
    mark: 'I got lost here', marked: 'Marked, keep listening', unmark: 'Remove the mark', back: 'Repeat', forward: 'Next', speed: 'Speed', skip: 'Skip to the marked places and questions',
    lock: 'You can turn the screen off now. On headphones or the lock screen, “next” marks the place and “previous” repeats the sentence. With only one button: pause and play again at once.',
    lockAfter: 'Now “next” skips and “previous” repeats, as usual.', lockShort: '⏭ = mark this place', save: 'Save as MP3 ({mb} MB)',
    ph_note: 'Listen', ph_word: 'A word from the chapter', ph_recall: 'Do you remember it?', ph_part: 'What happens next', ph_story: 'The story', ph_slow: 'Slowly', ph_en: 'English', ph_again: 'At normal speed', ph_repeat: 'Say it if you like', ph_question: 'Answer the question', ph_answer: 'Answer',
    done: 'Chapter finished', stopped: 'Stopped', time: 'Time: {m} min', back1: 'Marked: {n}. They come back tomorrow in Listen → Sentences, and {g} more good sentences over the next days.', kept: 'Your place and your marks are saved.', home: 'Home', toBook: 'Back to the book',
  },
  ru: {
    title: 'Аудиокнига', intro: 'Настоящая история, по одной главе. Звук продолжается и с выключенным экраном.',
    step1: 'До: одна минута на несколько слов из главы, которых вы, скорее всего, не знаете.', step2: 'Во время: просто слушайте. Если потеряли нить, отметьте место и слушайте дальше.',
    step3: 'После: отмеченные места звучат медленно, с английским. Затем несколько вопросов.', step4: 'В следующие дни: эти предложения вернутся для повторения.',
    ownH: 'Ваша книга', ownD: 'Выберите сразу все её файлы (или один .zip):', own1: 'book.mp3 и book.srt (шведский текст со временем): обязательно', own2: 'book.en.srt или book.ru.srt: перевод, если есть', own3: 'Нет .srt? Скрипт tools\\my_book.bat сделает оба файла на вашем компьютере.', ownPrivate: 'Файлы остаются в этом браузере. Ничего не отправляется.', open: 'Открыть файлы', opening: 'Читаю файлы…', own: 'только на этом устройстве', remove: 'Удалить с этого устройства', sure: 'Точно удалить? Нажмите ещё раз', part: 'Часть {n}', min: '{m} мин',
    added: 'Добавлено: {name}', noMp3: '{name}: нет файла .mp3. Выберите его вместе с .srt.', noSrt: '{name}: нет шведского файла .srt. Выберите его вместе с .mp3.', emptySrt: '{name}: в файле .srt нет строк со временем.', badMp3: '{name}: это не файл MP3.', longSrt: '{name}: .srt длиннее, чем .mp3. Возможно, они от разных записей.', badZip: '{name}: не удалось открыть .zip.', openFailed: 'Не удалось сохранить файлы. Возможно, на устройстве нет места.',
    review: 'Повторить ({n})', reviewed: 'Повторение закончено', reviewedN: 'Предложений: {n}. Они вернутся позже, каждый раз через больший срок.', backOwn: 'Отмечено: {n}. Они вернутся завтра в «Повторить» на этой странице, и ещё {g} хороших предложений в следующие дни.', ph_try: 'Скажите по-шведски',
    help: 'Английский во время истории', helpD: 'Строки, где много слов, которых вы, скорее всего, не знаете, получают английский перевод голосом сразу после (или перед) ними. Это зависит от того, что вы знаете, так что со временем таких строк меньше.', helpOff: 'Выключено', helpN: 'Строки с {n}+ новыми словами', helpAfter: 'после строки', helpBefore: 'перед строкой', helpOn: 'Английский для {n} трудных строк в этой части.', ph_help: 'По-английски',
    words: 'Слова перед главой', wordsD: 'Около минуты.', summaries: 'Краткое содержание перед каждой частью', summariesD: 'Одно-два предложения по-английски, чтобы знать, что будет. Если глава кажется слишком трудной.',
    today: 'Слова сегодня:', heardN: 'прослушано: {n}', goOn: 'Продолжить с того же места', fromStart: 'С начала', play: 'Слушать', pause: 'Пауза', noAudio: 'У этой главы ещё нет записи.',
    preparing: 'Готовлю главу…', failed: 'Не удалось загрузить записи. Проверьте интернет и попробуйте снова.',
    mark: 'Здесь я не понял(а)', marked: 'Отмечено, слушайте дальше', unmark: 'Убрать отметку', back: 'Повторить', forward: 'Дальше', speed: 'Скорость', skip: 'Сразу к отмеченным местам и вопросам',
    lock: 'Экран можно выключить. На наушниках или экране блокировки «вперёд» отмечает место, «назад» повторяет предложение. Если кнопка одна: пауза и сразу снова пуск.',
    lockAfter: 'Теперь «вперёд» пропускает, а «назад» повторяет, как обычно.', lockShort: '⏭ = отметить место', save: 'Сохранить как MP3 ({mb} МБ)',
    ph_note: 'Слушайте', ph_word: 'Слово из главы', ph_recall: 'Помните?', ph_part: 'Что будет дальше', ph_story: 'История', ph_slow: 'Медленно', ph_en: 'По-английски', ph_again: 'С обычной скоростью', ph_repeat: 'Можно повторить вслух', ph_question: 'Ответьте на вопрос', ph_answer: 'Ответ',
    done: 'Глава закончена', stopped: 'Остановлено', time: 'Время: {m} мин', back1: 'Отмечено: {n}. Они вернутся завтра в «Слушать → Предложения», и ещё {g} хороших предложений в следующие дни.', kept: 'Место и отметки сохранены.', home: 'Главная', toBook: 'К книге',
  },
};
const lang = () => (getSettings().ui === 'ru' ? 'ru' : 'en');
export const title = (o) => (lang() === 'ru' ? o.title_ru : o.title_en);
export function T(key, vars = {}) { return (S[lang()][key] ?? S.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ''); }
