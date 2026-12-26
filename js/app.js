import { loadCourse } from './content.js';
import { button, element, heading, lessonUrl, link, mixed } from './dom.js';
import { paginateSection, renderLesson } from './lesson.js';
import { createProgressStore, PROGRESS_KEY, recordAnswer, summarize } from './progress.js';
import { registerPwa } from './pwa.js';
import { createQuizSession, renderQuiz } from './quiz.js';
import { accuracy, renderRecords, stat } from './records.js';
import { stopSpeech } from './speech.js';
import { renderVocabulary } from './vocabulary.js';

const main = document.querySelector('#main');
const breadcrumb = document.querySelector('#breadcrumb');
const storageBanner = document.querySelector('#storage-banner');
const storage = {
  getItem: key => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
};
let store;
let course;
let quizSession;
let quizRoute;

function showStorage(mode) {
  storageBanner.hidden = mode === 'ready';
  storageBanner.textContent = mode === 'damaged'
    ? '本机学习记录无法读取，原文件已保留。本次学习暂存于页面，可到学习记录页下载原文件或导入有效备份。'
    : mode === 'unavailable' ? '浏览器存储暂不可用。本次学习暂存于页面，请及时导出记录。' : '';
}

function home() {
  const progress = store.data;
  const totals = summarize(progress, course);
  const entries = course.curriculum.lessons;
  const ready = entries.filter(item => item.status === 'ready');
  const planned = entries.filter(item => item.status === 'planned');
  const position = course.sections.get(progress.resumeSectionId);
  const unfinished = ready.find(item => !progress.completedLessonIds.includes(item.id));
  const resume = position && !progress.completedLessonIds.includes(position.lessonId) ? position : null;
  const resumePage = resume ? Math.min(progress.resumePage, paginateSection(resume.section).length) : 1;
  const destination = lessonUrl(resume?.lessonId ?? unfinished?.id ?? ready[0]?.id, resume?.section.id, resumePage);
  const cta = resume ? '继续学习' : unfinished ? '开始学习第 ' + unfinished.number + ' 课' : '复习课程';
  const courseCards = ready.map(item => {
    const { lesson, quiz } = course.lessons.get(item.id);
    const visited = lesson.sections.filter(section => progress.visitedSectionIds.includes(section.id)).length;
    const label = progress.completedLessonIds.includes(item.id)
      ? '已完成' : visited ? '已浏览 ' + visited + ' / ' + lesson.sections.length + ' 节' : '可学习';
    return element('li', { class: 'course-card' },
      element('div', { class: 'course-card-top' },
        element('span', { class: 'lesson-number', 'aria-hidden': 'true' }, String(item.number).padStart(2, '0')),
        element('span', { class: 'course-status' }, label)),
      element('h3', null, link(mixed(item.title), lessonUrl(item.id))),
      element('p', { class: 'course-summary' }, mixed(item.summary)),
      element('div', { class: 'course-card-foot' },
        element('span', null, lesson.sections.length + ' 节 · ' + quiz.questions.length + ' 题'),
        link('进入第 ' + item.number + ' 课 →', lessonUrl(item.id), 'button quiet')));
  });
  const plannedPanel = planned.length ? element('details', { class: 'panel planned-panel' },
    element('summary', null, '后续课程 · ' + planned.length + ' 课待编写'),
    element('ol', { class: 'planned-list', start: planned[0].number }, ...planned.map(item =>
      element('li', null,
        element('span', { class: 'planned-number' }, String(item.number).padStart(2, '0')),
        element('div', null, element('strong', null, mixed(item.title)), element('p', null, mixed(item.summary))),
        element('span', { class: 'planned-status' }, '待编写'))))) : null;
  const heroArt = element('div', { class: 'hero-art', 'aria-hidden': 'true' },
    element('div', { class: 'art-orbit' }),
    element('div', { class: 'art-page back-page' }),
    element('div', { class: 'art-page front-page', lang: 'ko' },
      element('span', { class: 'art-type' }, '한글'),
      element('span', { class: 'art-rule' })));
  return element('div', { class: 'home-page' },
    element('section', { class: 'hero', 'aria-labelledby': 'home-heading' },
      element('div', { class: 'hero-copy' },
        element('h1', { id: 'home-heading' }, course.curriculum.title),
        element('p', null, '面向中文母语者的韩语语法课。从句子结构和常用词形开始，学完就练。'),
        ready.length ? link(cta + ' →', destination, 'button primary') : null,
        resume ? element('span', { class: 'resume-caption' },
          '上次读到　', mixed(resume.section.title), ' · 第 ' + resumePage + ' 页') : null),
      heroArt),
    element('dl', { class: 'stats-grid panel home-stats' },
      stat(totals.completed + ' / ' + entries.length, '已完成课程'),
      stat(totals.visited + ' / ' + course.sections.size, '已浏览章节'),
      stat(accuracy(totals), '练习正确率'),
      stat(totals.mistakes, '错题')),
    element('section', { class: 'course-directory', 'aria-labelledby': 'course-directory-heading' },
      element('div', { class: 'section-title' },
        element('h2', { id: 'course-directory-heading' }, '课程目录'),
        element('span', { class: 'muted' }, ready.length + ' / ' + entries.length + ' 课可学习')),
      element('ol', { class: 'course-grid', 'aria-label': '可学习课程' }, ...courseCards),
      plannedPanel));
}

function unavailable() {
  return element('div', null, heading('此学习页面暂不可用', '请从课程目录打开已就绪的课程。'),
    link('返回课程目录', '#/', 'button primary'));
}

function render({ focus = true, imported = false } = {}) {
  if (!course) return;
  stopSpeech();
  store.sync();
  const [route = '', id, item, pageParam] = location.hash.slice(1).split('/').filter(Boolean);
  const bundle = course.lessons.get(id);
  const active = route === 'vocabulary' ? 'vocabulary' : route === 'progress' || route === 'review' ? 'progress' : 'course';
  for (const anchor of document.querySelectorAll('[data-nav]')) {
    if (anchor.dataset.nav === active) anchor.setAttribute('aria-current', 'page');
    else anchor.removeAttribute('aria-current');
  }
  if (quizRoute !== location.hash) {
    quizSession = undefined;
    quizRoute = location.hash;
  }
  let content;
  let pageLabel = '课程';
  switch (route) {
    case '':
      content = home();
      break;
    case 'lesson': {
      if (!bundle) break;
      const section = item
        ? bundle.lesson.sections.find(entry => entry.id === item)
        : bundle.lesson.sections.find(entry => entry.id === store.data.resumeSectionId) ?? bundle.lesson.sections[0];
      if (!section) break;
      const pages = paginateSection(section);
      const requestedPage = item ? Number(pageParam ?? 1)
        : section.id === store.data.resumeSectionId ? store.data.resumePage : 1;
      const pageNumber = Number.isSafeInteger(requestedPage)
        ? Math.max(1, Math.min(requestedPage, pages.length)) : 1;
      if (store.data.resumeSectionId !== section.id || store.data.resumePage !== pageNumber) {
        store.update(data => {
          if (!data.visitedSectionIds.includes(section.id)) data.visitedSectionIds.push(section.id);
          data.resumeSectionId = section.id;
          data.resumePage = pageNumber;
        });
      }
      pageLabel = '第 ' + bundle.lesson.number + ' 课';
      content = renderLesson(bundle, section, pages, pageNumber, store);
      break;
    }
    case 'quiz':
    case 'review': {
      if (!bundle) break;
      const review = route === 'review';
      const questions = bundle.quiz.questions.filter(question => {
        if (item) return question.id === item;
        if (!review) return true;
        const stats = store.data.questionStats[question.id];
        return stats && stats.attempts > stats.correct;
      });
      if (!questions.length) break;
      quizSession ??= createQuizSession(questions);
      pageLabel = '第 ' + bundle.lesson.number + ' 课 · ' + (review || item ? '重练' : '练习');
      content = renderQuiz({
        title: pageLabel,
        lesson: bundle.lesson,
        session: quizSession,
        record: (questionId, correct) => store.update(data => recordAnswer(data, questionId, correct)),
        repeat: () => {
          quizSession = createQuizSession(questions);
          render();
        },
      });
      break;
    }
    case 'vocabulary':
      if (id && !bundle) break;
      pageLabel = '词库';
      content = renderVocabulary(course, store, bundle?.lesson);
      break;
    case 'progress':
      pageLabel = '学习记录';
      content = renderRecords(course, store, () => render({ imported: true }), imported);
      break;
    default:
      break;
  }
  breadcrumb.textContent = pageLabel;
  document.title = pageLabel === '课程' ? course.curriculum.title : pageLabel + ' · ' + course.curriculum.title;
  main.replaceChildren(content ?? unavailable());
  if (focus) {
    const target = main.querySelector('#section-heading') ?? main.querySelector('h1') ?? main;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

async function start() {
  main.replaceChildren(element('p', { role: 'status' }, '正在加载课程…'));
  try {
    course = await loadCourse();
    store = createProgressStore(storage, showStorage);
    render({ focus: false });
    registerPwa();
  } catch {
    course = undefined;
    main.replaceChildren(heading('课程暂时无法加载', '请检查网络连接或本地服务器，然后重试。'),
      button('重试', start, 'button primary'));
  }
}

window.addEventListener('hashchange', () => render());
window.addEventListener('storage', event => {
  if ((event.key === PROGRESS_KEY || event.key === null) && course) {
    const route = location.hash;
    if (['', '#/', '#/progress'].includes(route)) render({ focus: false });
    else store.sync();
  }
});
document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
});
start();
