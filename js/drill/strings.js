// Drill-specific UI strings (EN + RU); language = getSettings().ui.
import { getSettings } from '../core/storage.js';
const S = {
  en: {
    title: 'Phrase drills', intro: 'Short spoken phrases built from your weak words and grammar. You hear a phrase in your language, say it in Swedish, then hear the answer — the Pimsleur / Michel Thomas way.',
    mode: 'Mode', mHands: 'Hands-free', mHandsD: 'Walking mode: audio only, big buttons, optional self-rating.', mSpeak: 'Speak + check', mSpeakD: 'Say it aloud; speech recognition (sv-SE) checks you.',
    mType: 'Type', mTypeD: 'Desktop: type the phrase, get diagnostic feedback.', length: 'Length', min: '{n} min', pause: 'Thinking pause', pShort: 'Short', pNormal: 'Normal', pLong: 'Long',
    build: 'Build-up of long phrases', bOff: 'Off', bFwd: 'Forward', bBack: 'Backward', selfRate: 'Self-rating buttons (knew it / didn’t)', start: 'Start drill',
    keys: 'Keys: Space = skip pause / next / replay · 1 = knew it · 2 = didn’t · R = replay', loading: 'Preparing phrases…', empty: 'No suitable phrases found yet — do a normal session first.',
    sayIt: 'Say it in Swedish…', listen: 'Listen', repeat: 'Now you say it', again: 'Once more', listening: 'Listening… speak now', typeIt: 'Type the Swedish phrase', buildUp: 'Build-up',
    buildAdd: 'add', knew: 'Knew it', didnt: 'Didn’t', skip: 'Skip pause', replay: 'Replay', next: 'Next', done: 'Done speaking', check: 'Check', dontKnow: 'I don’t know',
    heard: 'I heard:', nothing: '(nothing heard)', noSR: 'Speech recognition is not available here — switched to hands-free with self-rating.', srFail: 'Speech recognition failed ({e}) — switched to hands-free with self-rating.',
    nextPhrase: 'Next phrase', ok: 'Good', almost: 'Almost', wrong: 'Not quite', target: 'Target', fresh: 'new word', weakW: 'weak word', weakG: 'grammar',
    sumTitle: 'Drill complete', sumPhrases: '{n} phrases practised', sumTime: '{n} min', sumKnew: '{n} said right', sumHard: '{n} to repeat', sumWords: 'Words', sumGrammar: 'Grammar', sumNone: 'No phrases were completed.',
    again2: 'Another drill', home: 'Home', recorded: 'Hands-free phrases without a rating are not counted in your level.',
  },
  ru: {
    title: 'Фразовые тренировки', intro: 'Короткие устные фразы на ваших слабых словах и грамматике. Вы слышите фразу на своём языке, говорите по-шведски, затем слышите ответ — как у Пимслера и Мишеля Томаса.',
    mode: 'Режим', mHands: 'Без рук', mHandsD: 'Для прогулки: только звук, крупные кнопки, самооценка по желанию.', mSpeak: 'Говорить + проверка', mSpeakD: 'Говорите вслух; распознавание речи (sv-SE) проверяет вас.',
    mType: 'Печатать', mTypeD: 'За компьютером: набираете фразу и получаете разбор ошибок.', length: 'Длительность', min: '{n} мин', pause: 'Пауза на ответ', pShort: 'Короткая', pNormal: 'Обычная', pLong: 'Длинная',
    build: 'Наращивание длинных фраз', bOff: 'Выкл.', bFwd: 'Вперёд', bBack: 'С конца', selfRate: 'Кнопки самооценки (знал / не знал)', start: 'Начать',
    keys: 'Клавиши: пробел = пропустить паузу / дальше / повтор · 1 = знал · 2 = не знал · R = повтор', loading: 'Готовлю фразы…', empty: 'Подходящих фраз пока нет — сначала пройдите обычную сессию.',
    sayIt: 'Скажите по-шведски…', listen: 'Слушайте', repeat: 'Теперь повторите', again: 'Ещё раз', listening: 'Слушаю… говорите', typeIt: 'Напишите фразу по-шведски', buildUp: 'Наращивание',
    buildAdd: 'добавьте', knew: 'Знал', didnt: 'Не знал', skip: 'Пропустить паузу', replay: 'Повтор', next: 'Дальше', done: 'Готово', check: 'Проверить', dontKnow: 'Не знаю',
    heard: 'Я услышал:', nothing: '(ничего не слышно)', noSR: 'Распознавание речи здесь недоступно — включён режим без рук с самооценкой.', srFail: 'Распознавание не сработало ({e}) — включён режим без рук с самооценкой.',
    nextPhrase: 'Следующая фраза', ok: 'Хорошо', almost: 'Почти', wrong: 'Не совсем', target: 'Цель', fresh: 'новое слово', weakW: 'слабое слово', weakG: 'грамматика',
    sumTitle: 'Тренировка завершена', sumPhrases: 'Фраз: {n}', sumTime: '{n} мин', sumKnew: 'Верно: {n}', sumHard: 'Повторить: {n}', sumWords: 'Слова', sumGrammar: 'Грамматика', sumNone: 'Ни одной фразы не завершено.',
    again2: 'Ещё тренировка', home: 'Домой', recorded: 'Фразы без оценки в режиме «без рук» не влияют на ваш уровень.',
  },
};
export function T(key, vars = {}) {
  const lang = getSettings().ui === 'ru' ? 'ru' : 'en';
  return (S[lang][key] ?? S.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}
