import { button, element, heading, lessonUrl, link, mixed } from './dom.js';
import { speechButton, stopSpeech } from './speech.js';

const origins = {
  native: '固有词',
  'sino-korean': '汉字词',
  mixed: '混合构词',
  loanword: '外来词',
  unknown: '词源待核验',
};
const classes = {
  noun: '名词', pronoun: '代词', verb: '动词', adjective: '形容词', adverb: '副词',
  copula: '判断词', expression: '表达', particle: '助词', ending: '词尾', other: '其他',
};
const forms = { present: '常用礼貌形', past: '过去形', future: '将来形', formal: '正式礼貌形' };

function normalized(text) {
  return text.normalize('NFKC').toLowerCase();
}

export function matchesWord(entry, query) {
  const fields = [entry.word, entry.hanja, entry.meaning, entry.note, entry.stem, ...Object.values(entry.conjugations ?? {})];
  const text = normalized(fields.filter(Boolean).join(' '));
  return normalized(query).trim().split(/\s+/).every(term => text.includes(term));
}

function vocabCard(entry, store, update) {
  const starred = store.data.bookmarkedVocabularyIds.includes(entry.id);
  const favorite = button(starred ? '已收藏' : '收藏', () => {
    store.update(data => {
      const index = data.bookmarkedVocabularyIds.indexOf(entry.id);
      if (index === -1) data.bookmarkedVocabularyIds.push(entry.id);
      else data.bookmarkedVocabularyIds.splice(index, 1);
    });
    const saved = store.data.bookmarkedVocabularyIds.includes(entry.id);
    favorite.setAttribute('aria-pressed', saved);
    favorite.textContent = saved ? '已收藏' : '收藏';
    update();
  }, 'button quiet favorite-button');
  favorite.setAttribute('aria-pressed', starred);
  favorite.setAttribute('aria-label', '收藏 ' + entry.word);

  const source = entry.sourceUrl && /^https:\/\//i.test(entry.sourceUrl)
    ? link('词典来源 ↗', entry.sourceUrl, 'source-link') : null;
  const details = Object.entries(entry.conjugations ?? {}).map(([name, value]) =>
    element('span', { class: 'word-form' }, forms[name] + ' ', element('span', { lang: 'ko' }, value)));
  if (entry.stem) {
    details.unshift(element('span', { class: 'word-form' }, '词干 ', element('span', { lang: 'ko' }, entry.stem)));
  }
  return element('li', { class: 'word-row', 'data-word': entry.id },
    element('div', { class: 'word-info' },
      element('div', { class: 'word-title' },
        element('h2', { lang: 'ko' }, entry.word),
        entry.hanja ? element('span', { class: 'hanja', lang: 'ko-Hani', title: '汉字本字（词根）' }, entry.hanja) : null),
      element('p', { class: 'word-meaning' }, mixed(entry.meaning)),
      element('p', { class: 'word-meta' }, classes[entry.partOfSpeech] + ' · ' + origins[entry.origin]),
      entry.note && !entry.meaning.includes(entry.note)
        ? element('p', { class: 'word-note' }, mixed(entry.note)) : null,
      details.length ? element('div', { class: 'word-forms' }, ...details) : null,
      source),
    element('div', { class: 'word-actions' }, speechButton(entry.word), favorite));
}

export function renderVocabulary(course, store, lesson) {
  const words = lesson ? lesson.vocabularyIds.map(id => course.words.get(id)) : [...course.words.values()];
  const input = element('input', { id: 'word-search', type: 'search', placeholder: '如 학생、學生、学生', autocomplete: 'off' });
  const favorites = element('input', { type: 'checkbox' });
  const count = element('p', { class: 'muted result-count', role: 'status' });
  const list = element('ul', { class: 'word-list panel', 'aria-label': '词条' });
  const empty = element('p', { class: 'notice', hidden: '' }, '没有符合条件的词条。');
  const root = element('div', null,
    heading(lesson ? '第 ' + lesson.number + ' 课词汇' : '韩语词库',
      '查看词义、汉字词根、词源和已收录的常用词形。'),
    lesson ? element('div', { class: 'button-row lesson-tools' },
      link('← 返回课文', lessonUrl(lesson.id), 'button quiet'), link('查看全部词汇', '#/vocabulary', 'button')) : null,
    element('div', { class: 'vocabulary-tools' },
      element('div', { class: 'field' }, element('label', { for: 'word-search' }, '按韩语、汉字或中文搜索'), input),
      element('label', { class: 'checkbox-label' }, favorites, '仅看收藏')),
    count, empty, list);

  function showWords() {
    stopSpeech();
    const visible = words.filter(entry =>
      (!favorites.checked || store.data.bookmarkedVocabularyIds.includes(entry.id)) && matchesWord(entry, input.value));
    count.textContent = '显示 ' + visible.length + ' / ' + words.length + ' 个词条';
    empty.hidden = visible.length > 0;
    list.hidden = visible.length === 0;
    list.replaceChildren(...visible.map(entry => vocabCard(entry, store, () => {
      if (!favorites.checked) return;
      showWords();
      (list.querySelector('button[aria-pressed]') ?? favorites).focus();
    })));
  }
  input.addEventListener('input', showWords);
  favorites.addEventListener('change', showWords);
  showWords();
  return root;
}
