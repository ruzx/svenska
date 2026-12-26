// Strings of the listening page (EN + RU); language = getSettings().ui.
import { getSettings } from '../core/storage.js';
const S = {
  en: {
    title: 'Listen', all: 'Listen to everything', tap: 'Tap to start', homeQ: 'A button for this on the phone\'s home screen',
    homeA: 'In Chrome, first add the site to the home screen (menu ⋮, then Install or Add to Home screen). Then press and hold the Svenska icon until “Listen to everything” appears, and drag it to the home screen. One tap on it starts the sound. The length is the one you used last.',
    book: 'For longer listening: the audiobook', intro: 'For washing dishes, walking or commuting. Each session is one audio track, so it keeps playing when the screen is off.',
    mix: 'Everything mixed', mixD: 'A bit of every training in one go, with a short announcement before each: sentences, mistakes, builder, sounds, a story, shadowing and music. In 5 minutes there is no room for the builder and the story.',
    sentences: 'Sentences', sentencesD: 'English, then Swedish twice. Later the English comes back and you say the Swedish first. Chosen from what is hard at your level.',
    mistakes: 'Your mistakes', mistakesD: 'The words and grammar you got wrong lately, in the same sentence or a new one.',
    mistakesN: '{n} to practise', mistakes0: 'None noted yet, so it uses your weakest words',
    shadow: 'Shadowing', shadowD: 'Hear the sentence, say it after the voice, then speak along with it: slowly, then at normal speed.',
    story: 'Stories', storyD: 'A whole story in Swedish, then line by line with English, then the whole story again and a few questions.',
    build: 'Sentence builder', buildD: 'A short tip, then you say longer and longer sentences yourself. Needs more attention. Starts with your weakest grammar.',
    beat: 'Phrases with music', beatD: 'Everyday phrases over calm music, repeated in rhythm. The easiest one to have in the background.',
    sounds: 'Sounds', soundsD: 'Two similar words, like tak and tack. Then you hear one: which was it?',
    music: 'Listen, and say it in the gaps', which: 'Which word was it?', question: 'Answer the question', answer: 'Answer',
    storyPick: 'Which story', storyAuto: 'Choose for me', heardN: 'heard {n}×',
    length: 'Length', min: '{n} min', pause: 'Pauses for speaking', pShort: 'Short', pNormal: 'Normal', pLong: 'Long', speed: 'Speed',
    prepare: 'Prepare and play', preparing: 'Preparing your track…', failed: 'Could not load the recordings. Check the internet connection and try again.', play: 'Play', pauseBtn: 'Pause',
    whole: 'The whole story', listen: 'Listen', repeat: 'Say it after the voice', along: 'Speak along with the voice', sayIt: 'Say it in Swedish', en: 'English',
    hard: 'Hard, again soon', easy: 'Easy, skip it', noted: 'Noted', back: 'Repeat', forward: 'Next', save: 'Save as MP3 ({mb} MB)', saveNote: 'For any music or podcast player. If your phone stops the sound when the screen turns off, use this.',
    lock: 'You can turn the screen off now. The next and previous buttons on the lock screen or headphones skip or repeat a sentence.',
    keys: 'Keys: Space = play / pause · ← repeat · → next · 1 = hard · 2 = easy', done: 'Finished', doneN: 'Heard: {n}, time: {m} min', hardN: 'Marked as hard: {n}. They come back tomorrow.', another: 'Another one', home: 'Home',
    returns: 'Sentences you heard return after 1, 3, 7, 14 and 30 days. Listening alone does not change your level.',
  },
  ru: {
    title: 'Слушать', all: 'Слушать всё подряд', tap: 'Нажмите, чтобы начать', homeQ: 'Кнопка для этого на экране телефона',
    homeA: 'В Chrome сначала добавьте сайт на главный экран (меню ⋮, затем «Установить» или «Добавить на главный экран»). Потом нажмите и удерживайте значок Svenska, пока не появится “Listen to everything”, и перетащите его на экран. Одно нажатие включает звук. Длительность берётся с прошлого раза.',
    book: 'Слушать подольше: аудиокнига', intro: 'Для мытья посуды, прогулки или дороги. Каждое занятие — одна звуковая дорожка, поэтому она играет и с выключенным экраном.',
    mix: 'Всё вместе', mixD: 'Понемногу из каждой тренировки подряд, с коротким объявлением перед каждой: предложения, ошибки, конструктор, звуки, история, шэдоуинг и музыка. В 5 минут конструктор и история не помещаются.',
    sentences: 'Предложения', sentencesD: 'По-английски, затем дважды по-шведски. Позже звучит английский, и вы первым говорите по-шведски. Подобрано из того, что трудно на вашем уровне.',
    mistakes: 'Ваши ошибки', mistakesD: 'Слова и грамматика, где вы недавно ошиблись, в том же предложении или в новом.',
    mistakesN: 'К тренировке: {n}', mistakes0: 'Ошибок пока нет, поэтому берутся самые слабые слова',
    shadow: 'Шэдоуинг', shadowD: 'Послушайте предложение, повторите за голосом, затем говорите вместе с ним: медленно, потом в обычном темпе.',
    story: 'Истории', storyD: 'Вся история по-шведски, затем по строкам с английским, затем снова целиком и несколько вопросов.',
    build: 'Конструктор предложений', buildD: 'Короткая подсказка, затем вы сами говорите всё более длинные предложения. Требует больше внимания. Начинает с самой слабой грамматики.',
    beat: 'Фразы под музыку', beatD: 'Повседневные фразы под спокойную музыку, повторяются в ритме. Лучше всего подходит как фон.',
    sounds: 'Звуки', soundsD: 'Два похожих слова, например tak и tack. Затем звучит одно: какое?',
    music: 'Слушайте и говорите в паузах', which: 'Какое это было слово?', question: 'Ответьте на вопрос', answer: 'Ответ',
    storyPick: 'Какая история', storyAuto: 'Выбрать за меня', heardN: 'прослушано: {n}',
    length: 'Длительность', min: '{n} мин', pause: 'Паузы для речи', pShort: 'Короткие', pNormal: 'Обычные', pLong: 'Длинные', speed: 'Скорость',
    prepare: 'Подготовить и слушать', preparing: 'Готовлю дорожку…', failed: 'Не удалось загрузить записи. Проверьте интернет и попробуйте ещё раз.', play: 'Слушать', pauseBtn: 'Пауза',
    whole: 'Вся история', listen: 'Слушайте', repeat: 'Повторите за голосом', along: 'Говорите вместе с голосом', sayIt: 'Скажите по-шведски', en: 'По-английски',
    hard: 'Трудно, скоро повторить', easy: 'Легко, пропустить', noted: 'Отмечено', back: 'Повторить', forward: 'Дальше', save: 'Сохранить как MP3 ({mb} МБ)', saveNote: 'Для любого плеера. Пригодится, если телефон останавливает звук при выключении экрана.',
    lock: 'Экран можно выключить. Кнопки «вперёд» и «назад» на экране блокировки или наушниках пропускают или повторяют предложение.',
    keys: 'Клавиши: пробел = пуск / пауза · ← повторить · → дальше · 1 = трудно · 2 = легко', done: 'Готово', doneN: 'Прослушано: {n}, минут: {m}', hardN: 'Отмечено трудных: {n}. Они вернутся завтра.', another: 'Ещё одно', home: 'Домой',
    returns: 'Прослушанные предложения возвращаются через 1, 3, 7, 14 и 30 дней. Само прослушивание не меняет ваш уровень.',
  },
};
export function T(key, vars = {}) {
  const lang = getSettings().ui === 'ru' ? 'ru' : 'en';
  return (S[lang][key] ?? S.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}
