import { button, element, heading, lessonUrl, link, mixed } from './dom.js';
import { speechButton } from './speech.js';

function renderBlock(block) {
  switch (block.type) {
    case 'text':
      return element('p', { class: 'lesson-text' }, mixed(block.text));
    case 'example':
      return element('figure', { class: 'example' },
        element('div', { class: 'example-line' },
          element('p', { lang: 'ko' }, block.korean), speechButton(block.korean)),
        element('figcaption', null,
          element('p', null, mixed(block.chinese)),
          block.analysis ? element('p', { class: 'example-analysis' }, mixed(block.analysis)) : null));
    case 'table': {
      const header = element('tr', null, ...block.headers.map(text => element('th', { scope: 'col' }, mixed(text))));
      const rows = block.rows.map(row => element('tr', null,
        ...row.map(text => element('td', null, mixed(text)))));
      const table = element('table', null, element('thead', null, header), element('tbody', null, ...rows));
      return element('div', { class: 'table-scroll', tabindex: 0, role: 'region', 'aria-label': block.headers.join('、') }, table);
    }
    default:
      throw new Error('出现了无法显示的课程内容。');
  }
}

export function renderLesson({ lesson, quiz }, section, store) {
  const { id, sections } = lesson;
  const index = sections.indexOf(section);
  const visited = sections.filter(item => store.data.visitedSectionIds.includes(item.id)).length;
  const complete = store.data.completedLessonIds.includes(id);
  const sectionLabel = '第 ' + (index + 1) + ' 节';
  const nearest = element('select', { id: 'section-picker' }, ...sections.map((item, position) =>
    element('option', { value: item.id, selected: item === section ? '' : null },
      (position + 1) + ' · ' + item.title)));
  nearest.addEventListener('change', () => { location.hash = lessonUrl(id, nearest.value); });
  const sectionNav = element('nav', { class: 'section-nav', 'aria-label': '本课章节' },
    element('h2', null, '本课章节'),
    element('ol', null, ...sections.map((item, position) => {
      const anchor = link(mixed(item.title), lessonUrl(id, item.id));
      if (item === section) anchor.setAttribute('aria-current', 'location');
      if (store.data.visitedSectionIds.includes(item.id)) anchor.classList.add('visited');
      anchor.prepend(element('span', { 'aria-hidden': 'true' }, String(position + 1).padStart(2, '0')));
      return element('li', null, anchor);
    })));

  const completion = element('div', { class: 'notice completion-notice', role: 'status', hidden: complete ? null : '' },
    complete ? '课程已标记为完成。' : '');
  const finish = button('完成课程', () => {
    const saved = store.update(data => {
      if (!data.completedLessonIds.includes(id)) data.completedLessonIds.push(id);
    });
    completion.hidden = false;
    completion.textContent = saved ? '课程已标记为完成。' : '课程已在本次会话标记为完成。';
    finish.disabled = true;
  }, 'button primary');
  if (complete) finish.disabled = true;

  const sectionPanel = element('article', { class: 'panel lesson-panel', 'aria-labelledby': 'section-heading', 'data-section': section.id },
    element('header', { class: 'section-heading' },
      element('p', { class: 'section-kicker' }, sectionLabel + ' / 共 ' + sections.length + ' 节'),
      element('h2', { id: 'section-heading' }, mixed(section.title))),
    ...section.blocks.map(renderBlock),
    element('nav', { class: 'section-actions button-row', 'aria-label': '章节切换' },
      index > 0 ? link('← 上一节', lessonUrl(id, sections[index - 1].id), 'button') : null,
      index + 1 < sections.length
        ? link('下一节 →', lessonUrl(id, sections[index + 1].id), 'button primary')
        : finish),
    index === sections.length - 1 ? completion : null);

  return element('div', null,
    heading('第 ' + lesson.number + ' 课　' + lesson.title),
    element('div', { class: 'lesson-tools button-row' },
      link('随堂练习 · ' + quiz.questions.length + ' 题', '#/quiz/' + id, 'button primary'),
      link('本课词汇 · ' + lesson.vocabularyIds.length + ' 词', '#/vocabulary/' + id, 'button'),
      element('span', { class: 'muted' }, '已浏览 ' + visited + ' / ' + sections.length + ' 节' + (complete ? ' · 已完成' : ''))),
    element('details', { class: 'panel objectives', open: index === 0 ? '' : null },
      element('summary', null, '学习目标'),
      element('ul', null, ...lesson.objectives.map(text => element('li', null, mixed(text))))),
    element('div', { class: 'section-picker field' }, element('label', { for: 'section-picker' }, '本课章节'), nearest),
    element('div', { class: 'lesson-grid' }, sectionPanel, sectionNav));
}
