// Interface strings (English / Russian). t('key', {n: 3})
import { getSettings } from './core/storage.js';
const S = {
  en: {
    app: 'Svenska — step by step', drillNav: 'Phrase drills', deskNav: 'Type & video', drillTile: 'Listen, say it, hear it — your hard words in short phrases', deskTile: 'Type what you hear (desktop) — also with your own videos and subtitles', tagline: 'Swedish for the intermediate plateau: read, listen, speak, write — at exactly your level.',
    start: 'Start today’s session', startFirst: 'Start — first session', minutes: '≈ {n} min', read: 'Reading room', progress: 'Progress & settings',
    install: 'Install app', streak: '{n}-day streak', thisWeek: '{n} min this week', due: '{n} things to review',
    path: 'Your path', step: 'Step {n} of {m}', words: '≈ {n} words you know', nextStep: 'Next: {s}',
    exit: 'Finish', next: 'Next', check: 'Check', skip: 'Skip', iDontKnow: 'I don’t know', gotIt: 'Got it', continue: 'Continue',
    correct: 'Correct!', almost: 'Almost', wrong: 'Not quite', answerWas: 'Answer:', yourAnswer: 'You wrote:', alsoRight: 'My answer is also right',
    listen: 'Listen', slower: 'Slower', translation: 'Translation', showTranslation: 'Show translation', hint: 'Hint',
    tapWord: 'Tap any word to see what it means.', addWord: 'Add to my words', added: 'Added', compound: 'compound',
    newWord: 'New word', meaningQ: 'What does the highlighted word mean?', clozeQ: 'Choose the missing word', clozeTypeQ: 'Type the missing word',
    recallQ: 'Write in Swedish', recallNoun: 'Include en or ett', formQ: 'Choose the right form', reorderQ: 'Put the words in order',
    translateQ: 'Translate into Swedish', listenQ: 'What did you hear?', dictationQ: 'Write what you hear', shadowQ: 'Listen, then say it aloud with the voice',
    pairQ: 'Which word do you hear?', accentQ: 'Which word accent do you hear?', sjtjQ: 'Which sound: sj or tj?', chunkQ: 'Complete the phrase',
    chunkMeaningQ: 'What does this phrase mean?', readQ: 'Read the text', writeQ: 'Write a short answer (1–3 sentences)', questionsQ: 'Questions',
    accent1: 'Accent 1 (acute) — single fall', accent2: 'Accent 2 (grave) — two peaks',
    record: 'Record', stop: 'Stop', playMe: 'My voice', playVoice: 'The voice', rateEasy: 'Easy', rateOk: 'OK', rateHard: 'Hard',
    noMic: 'No microphone available — say it aloud, then rate yourself.', selfRate: 'How did it go?',
    modelAnswer: 'Model answer', yourText: 'Your text', checkText: 'Check my text', wroteWell: 'Well written', wroteOk: 'Mostly right', wroteHard: 'Struggled',
    sessionDone: 'Session complete', summaryTime: '{n} min', summaryNew: '{n} new words', summaryReviewed: '{n} words strengthened', summaryGrammar: 'Grammar today: {s}',
    backHome: 'Home', again: 'Another session', warmup: 'Warm-up', warmupNote: 'A first mixed session — it helps the app find texts and tasks that fit you.',
    library: 'Reading room', libraryNote: 'Three texts on each topic, from easier to harder (narrow reading). Labels show how well each text fits you now.',
    fitEasy: 'Easy', fitRight: 'Just right', fitChallenge: 'Challenge', fitHard: 'Hard for now', readDone: 'I’ve read it', playAll: 'Play all',
    questions: 'Questions', writePrompt: 'Writing', topicFor: 'Topic',
    settings: 'Settings', uiLang: 'Interface language', glossLang: 'Translations', sessionLen: 'Session length', voiceRate: 'Voice speed',
    audioSrc: 'Voice', audioAuto: 'Recorded clips (browser voice if missing)', audioBrowser: 'Always browser voice', browserVoice: 'Browser voice', testVoice: 'Test',
    autoNext: 'Continue automatically after a right answer',
    offAudio: 'Offline audio', offIntro: 'Download voice clips so that they also play without internet. Clips you hear are saved anyway; the site also quietly fetches the clips you will need next.',
    offPackTexts: 'Texts, words and sounds', offPackNear: 'Sentences near my level', offPackAll: 'All sentences',
    offClips: '{n} clips ≈ {mb} MB', offGet: 'Download', offPause: 'Pause', offResume: 'Resume', offCancel: 'Cancel', offDelete: 'Delete offline audio', offDeleteConfirm: 'Delete all downloaded voice clips from this device?',
    offCached: '{n} clips saved on this device', offStorage: 'Storage used: {u} of {q}', offSafari: 'Safari and iPhone may delete saved files if the device is short of space or the app is unused for weeks; if so, download again.',
    offProgress: '{d} / {n} clips', offDone: 'Done', offFailed: '{n} clips failed (try again)', offOnline: 'Go online to download.', offPersist: 'Storage protected from automatic cleanup.',
    autoplay: 'Read sentences aloud automatically', noSvVoice: 'No Swedish browser voice found. On Windows add Swedish in Settings → Time & language → Speech, or use Edge / Chrome.',
    yourWords: 'Your words', stSeen: 'seen', stRec: 'recognised', stRecall: 'recalled', stProd: 'used', grammarPts: 'Grammar', gNew: 'not yet', gLearning: 'practising', gSolid: 'solid',
    history: 'Last 14 days', exportP: 'Export progress', importP: 'Import progress', resetP: 'Reset everything', resetConfirm: 'Delete all progress on this device?',
    redoPlacement: 'Re-check my level', focus: 'Practise one thing', about: 'About, sources and licences', imported: 'Progress imported.',
    tMeaning: 'Word meaning', tCloze: 'Gap fill', tClozeType: 'Gap fill (typing)', tRecall: 'Recall', tForm: 'Grammar forms', tReorder: 'Word order', tTranslate: 'Translate',
    tListen: 'Listening', tDictation: 'Dictation', tShadow: 'Shadowing', tPairs: 'Minimal pairs', tChunk: 'Phrases', tRead: 'Reading', tWrite: 'Writing', tIntro: 'New word',
    fbInversion: 'Inversion: when a sentence starts with something other than the subject (time, place, “därför”…), the verb comes second and the subject after it.',
    fbV2: 'V2: the finite verb must be the second element of a main clause.', fbBiff: 'Subordinate clause (att, om, när, eftersom…): “inte”, “aldrig” etc. go BEFORE the verb.',
    fbQuestion: 'Yes/no questions start with the verb: “Kommer du?”', fbOrder: 'Word order differs from the model.', fbGenderEtt: 'is an ett-word: ett {w}', fbGenderEn: 'is an en-word: en {w}',
    fbAdjT: 'With an ett-word the adjective takes -t: {w}', fbAdjA: 'Plural or definite: the adjective takes -a: {w}', fbDef: 'Definite form needed here: {w}', fbIndef: 'Indefinite form here: {w}',
    fbPl: 'Plural needed: {w}', fbSg: 'Singular here: {w}', fbSup: 'After har/hade use the supine: {w}', fbPast: 'Past tense here: {w}', fbPres: 'Present tense here: {w}',
    fbInf: 'Infinitive after a modal verb or att: {w}', fbForm: 'Right word, wrong form: {w}', fbMissing: 'Missing: {w}', fbExtra: 'Not needed: {w}', fbSpelling: 'Spelling: {w}',
    fbDiacritics: 'Watch å, ä, ö: {w}', fbTypo: 'Small typo — accepted: {w}', fbSin: '“sin/sitt/sina” refers back to the subject of the same clause.',
    lintInversion: 'Check the word order after “{w}”: verb before subject.', lintBiff: 'In “{w} …” clauses “inte” comes before the verb.', lintEtt: '“{w}” is an ett-word.', lintEn: '“{w}” is an en-word.',
    lintAdj: 'Adjective agreement: “{w}”.', lintUnknown: 'Check: {w}', lintShort: 'Try to write at least one full sentence.', lintNone: 'No common errors spotted. Compare with the model answer.',
    offline: 'Works offline once loaded.', loading: 'Loading…', of: 'of',
  },
  ru: {
    app: 'Svenska — шаг за шагом', drillNav: 'Фразы', deskNav: 'Печать и видео', drillTile: 'Послушать, сказать, услышать — трудные слова в коротких фразах', deskTile: 'Печатайте услышанное (ПК) — и со своими видео и субтитрами', tagline: 'Шведский для тех, кто застрял на среднем уровне: читать, слушать, говорить, писать — точно на вашем уровне.',
    start: 'Начать занятие', startFirst: 'Начать — первое занятие', minutes: '≈ {n} мин', read: 'Читальный зал', progress: 'Прогресс и настройки',
    install: 'Установить', streak: '{n} дн. подряд', thisWeek: '{n} мин за неделю', due: 'Повторить: {n}',
    path: 'Ваш путь', step: 'Шаг {n} из {m}', words: '≈ {n} знакомых слов', nextStep: 'Дальше: {s}',
    exit: 'Закончить', next: 'Дальше', check: 'Проверить', skip: 'Пропустить', iDontKnow: 'Не знаю', gotIt: 'Понятно', continue: 'Продолжить',
    correct: 'Верно!', almost: 'Почти', wrong: 'Не совсем', answerWas: 'Ответ:', yourAnswer: 'Вы написали:', alsoRight: 'Мой ответ тоже верный',
    listen: 'Слушать', slower: 'Медленнее', translation: 'Перевод', showTranslation: 'Показать перевод', hint: 'Подсказка',
    tapWord: 'Нажмите на слово, чтобы увидеть перевод.', addWord: 'В мои слова', added: 'Добавлено', compound: 'сложное слово',
    newWord: 'Новое слово', meaningQ: 'Что значит выделенное слово?', clozeQ: 'Выберите пропущенное слово', clozeTypeQ: 'Впишите пропущенное слово',
    recallQ: 'Напишите по-шведски', recallNoun: 'С артиклем en или ett', formQ: 'Выберите правильную форму', reorderQ: 'Составьте предложение',
    translateQ: 'Переведите на шведский', listenQ: 'Что вы услышали?', dictationQ: 'Запишите, что слышите', shadowQ: 'Послушайте и повторите вслух вместе с голосом',
    pairQ: 'Какое слово вы слышите?', accentQ: 'Какое словесное ударение вы слышите?', sjtjQ: 'Какой звук: sj или tj?', chunkQ: 'Закончите выражение',
    chunkMeaningQ: 'Что значит это выражение?', readQ: 'Прочитайте текст', writeQ: 'Напишите короткий ответ (1–3 предложения)', questionsQ: 'Вопросы',
    accent1: 'Акцент 1 (акут) — одно падение', accent2: 'Акцент 2 (гравис) — два пика',
    record: 'Записать', stop: 'Стоп', playMe: 'Мой голос', playVoice: 'Образец', rateEasy: 'Легко', rateOk: 'Нормально', rateHard: 'Трудно',
    noMic: 'Микрофон недоступен — скажите вслух и оцените себя.', selfRate: 'Как получилось?',
    modelAnswer: 'Образец ответа', yourText: 'Ваш текст', checkText: 'Проверить текст', wroteWell: 'Хорошо', wroteOk: 'В основном верно', wroteHard: 'Было трудно',
    sessionDone: 'Занятие окончено', summaryTime: '{n} мин', summaryNew: 'Новых слов: {n}', summaryReviewed: 'Закреплено слов: {n}', summaryGrammar: 'Грамматика сегодня: {s}',
    backHome: 'На главную', again: 'Ещё занятие', warmup: 'Разминка', warmupNote: 'Первое смешанное занятие — оно помогает подобрать тексты и задания под вас.',
    library: 'Читальный зал', libraryNote: 'По три текста на каждую тему — от простого к сложному (узкое чтение). Метки показывают, насколько текст подходит вам сейчас.',
    fitEasy: 'Легко', fitRight: 'В самый раз', fitChallenge: 'С вызовом', fitHard: 'Пока трудно', readDone: 'Прочитано', playAll: 'Слушать всё',
    questions: 'Вопросы', writePrompt: 'Письмо', topicFor: 'Тема',
    settings: 'Настройки', uiLang: 'Язык интерфейса', glossLang: 'Переводы', sessionLen: 'Длительность занятия', voiceRate: 'Скорость речи',
    audioSrc: 'Голос', audioAuto: 'Записанные файлы (иначе голос браузера)', audioBrowser: 'Всегда голос браузера', browserVoice: 'Голос браузера', testVoice: 'Тест',
    autoNext: 'Переходить дальше автоматически после верного ответа',
    offAudio: 'Аудио офлайн', offIntro: 'Скачайте озвучку, чтобы она работала без интернета. Прослушанные фразы сохраняются сами; сайт также тихо подгружает то, что понадобится дальше.',
    offPackTexts: 'Тексты, слова и звуки', offPackNear: 'Предложения вашего уровня', offPackAll: 'Все предложения',
    offClips: '{n} клипов ≈ {mb} МБ', offGet: 'Скачать', offPause: 'Пауза', offResume: 'Продолжить', offCancel: 'Отмена', offDelete: 'Удалить офлайн-аудио', offDeleteConfirm: 'Удалить все скачанные аудиоклипы с этого устройства?',
    offCached: 'Сохранено клипов на устройстве: {n}', offStorage: 'Занято: {u} из {q}', offSafari: 'Safari и iPhone могут удалить сохранённые файлы при нехватке места или если приложением не пользуются неделями; тогда скачайте снова.',
    offProgress: '{d} / {n} клипов', offDone: 'Готово', offFailed: 'Не удалось скачать клипов: {n} (повторите)', offOnline: 'Для загрузки нужен интернет.', offPersist: 'Хранилище защищено от автоочистки.',
    autoplay: 'Автоматически озвучивать предложения', noSvVoice: 'В браузере нет шведского голоса. В Windows добавьте шведский: Параметры → Время и язык → Речь, или используйте Edge / Chrome.',
    yourWords: 'Ваши слова', stSeen: 'встречено', stRec: 'узнаёте', stRecall: 'вспоминаете', stProd: 'используете', grammarPts: 'Грамматика', gNew: 'ещё нет', gLearning: 'в работе', gSolid: 'уверенно',
    history: 'Последние 14 дней', exportP: 'Сохранить прогресс', importP: 'Загрузить прогресс', resetP: 'Сбросить всё', resetConfirm: 'Удалить весь прогресс на этом устройстве?',
    redoPlacement: 'Перепроверить уровень', focus: 'Потренировать одно', about: 'О сайте, источники и лицензии', imported: 'Прогресс загружен.',
    tMeaning: 'Значение слова', tCloze: 'Пропуск', tClozeType: 'Пропуск (вписать)', tRecall: 'Вспомнить слово', tForm: 'Формы', tReorder: 'Порядок слов', tTranslate: 'Перевод',
    tListen: 'Аудирование', tDictation: 'Диктант', tShadow: 'Шэдоуинг', tPairs: 'Минимальные пары', tChunk: 'Выражения', tRead: 'Чтение', tWrite: 'Письмо', tIntro: 'Новое слово',
    fbInversion: 'Инверсия: если предложение начинается не с подлежащего (время, место, «därför»…), глагол стоит вторым, а подлежащее — после него.',
    fbV2: 'V2: спрягаемый глагол должен стоять на втором месте в главном предложении.', fbBiff: 'В придаточном (att, om, när, eftersom…) «inte», «aldrig» и т. п. стоят ПЕРЕД глаголом.',
    fbQuestion: 'Общий вопрос начинается с глагола: «Kommer du?»', fbOrder: 'Порядок слов отличается от образца.', fbGenderEtt: '— слово ett: ett {w}', fbGenderEn: '— слово en: en {w}',
    fbAdjT: 'Со словом ett прилагательное получает -t: {w}', fbAdjA: 'Множественное число или определённая форма: прилагательное на -a: {w}', fbDef: 'Здесь нужна определённая форма: {w}', fbIndef: 'Здесь неопределённая форма: {w}',
    fbPl: 'Нужно множественное число: {w}', fbSg: 'Здесь единственное число: {w}', fbSup: 'После har/hade — супин: {w}', fbPast: 'Здесь прошедшее время: {w}', fbPres: 'Здесь настоящее время: {w}',
    fbInf: 'После модального глагола или att — инфинитив: {w}', fbForm: 'Слово верное, форма нет: {w}', fbMissing: 'Пропущено: {w}', fbExtra: 'Лишнее: {w}', fbSpelling: 'Орфография: {w}',
    fbDiacritics: 'Внимание к å, ä, ö: {w}', fbTypo: 'Опечатка — засчитано: {w}', fbSin: '«sin/sitt/sina» относится к подлежащему того же предложения.',
    lintInversion: 'Проверьте порядок слов после «{w}»: глагол перед подлежащим.', lintBiff: 'В придаточном «{w} …» «inte» стоит перед глаголом.', lintEtt: '«{w}» — слово ett.', lintEn: '«{w}» — слово en.',
    lintAdj: 'Согласование прилагательного: «{w}».', lintUnknown: 'Проверьте: {w}', lintShort: 'Попробуйте написать хотя бы одно полное предложение.', lintNone: 'Типичных ошибок не найдено. Сравните с образцом.',
    offline: 'Работает офлайн после загрузки.', loading: 'Загрузка…', of: 'из',
  },
};
export function t(key, vars = {}) {
  const lang = getSettings().ui;
  let s = (S[lang] && S[lang][key]) ?? S.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}
export function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.documentElement.lang = getSettings().ui;
}
// level path: 12 steps on the ln-rank ability scale
export const STEPS = [
  { en: 'First words', ru: 'Первые слова', cefr: 'A1' }, { en: 'Everyday basics', ru: 'Основы быта', cefr: 'A1+' },
  { en: 'Fika talk', ru: 'Разговор за фикой', cefr: 'A2' }, { en: 'Errands & letters', ru: 'Дела и письма', cefr: 'A2+' },
  { en: 'At work', ru: 'На работе', cefr: 'B1−' }, { en: 'Telling stories', ru: 'Рассказываю', cefr: 'B1' },
  { en: 'Discussing', ru: 'Обсуждаю', cefr: 'B1+' }, { en: 'Following the news', ru: 'Понимаю новости', cefr: 'B2−' },
  { en: 'Arguing a case', ru: 'Аргументирую', cefr: 'B2' }, { en: 'Nuances', ru: 'Нюансы', cefr: 'B2+' },
  { en: 'Fluent', ru: 'Свободно', cefr: 'C1−' }, { en: 'At home in Swedish', ru: 'Как дома', cefr: 'C1' },
];
export const STEP0 = 5.6, STEPW = 0.3;
export function stepOf(theta) {
  const x = (theta - STEP0) / STEPW;
  const i = Math.max(0, Math.min(STEPS.length - 1, Math.floor(x)));
  return { i, frac: Math.max(0, Math.min(1, x - i)) };
}
