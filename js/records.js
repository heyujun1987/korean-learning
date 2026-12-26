import { button, element, heading, link, mixed } from './dom.js';
import { parseProgress, summarize } from './progress.js';

function download(raw, name) {
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  const anchor = element('a', { href: url, download: name });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function accuracy(totals) {
  return totals.attempts ? Math.round((totals.correct / totals.attempts) * 100) + '%' : '—';
}

export function stat(value, label) {
  return element('div', { class: 'stat' },
    element('dt', null, label), element('dd', null, String(value)));
}

function importSummary(totals) {
  const known = totals.completed + ' 课完成 · ' + totals.visited + ' 节已浏览 · ' +
    totals.bookmarks + ' 个收藏 · ' + totals.attempts + ' 次作答';
  return totals.unknown ? known + ' · ' + totals.unknown + ' 个暂未识别的 ID' : known;
}

function backupControls(course, store, onImported) {
  const message = element('p', { role: 'status' });
  const preview = element('div', { class: 'backup-preview', hidden: '' });
  const file = element('input', { id: 'backup-file', type: 'file', accept: '.json,application/json' });
  let previewVersion = 0;
  file.addEventListener('change', async () => {
    const version = ++previewVersion;
    const selected = file.files[0];
    preview.hidden = true;
    preview.replaceChildren();
    message.textContent = '';
    if (!selected) return;
    try {
      if (selected.size > 1024 * 1024) throw new Error('备份文件超过 1 MB。');
      const incoming = parseProgress(await selected.text());
      if (version !== previewVersion) return;
      const totals = summarize(incoming, course);
      const current = summarize(store.data, course);
      const choice = element('select', { id: 'backup-mode' },
        element('option', { value: 'merge' }, '合并学习记录'),
        element('option', { value: 'replace' }, '替换学习记录'));
      const confirm = button('确认导入', () => {
        try {
          store.import(incoming, choice.value);
          onImported();
        } catch (error) {
          message.textContent = error.message;
        }
      }, 'button primary');
      preview.append(element('h3', null, '确认前预览'),
        element('p', null, '本机记录　' + importSummary(current)),
        element('p', null, '备份记录　' + importSummary(totals)),
        element('p', { class: 'muted' }, '合并时按 ID 汇集阅读、完成和收藏。同一题保留作答次数较多的一份统计，次数相同则保留答题时间较晚的一份。继续学习位置优先用本机记录。'),
        totals.unknown ? element('p', { class: 'notice warning' },
          '备份中的未知 ID 将保留在记录与导出中，当前课程统计会跳过这些 ID。') : null,
        element('p', { class: 'muted' }, '合并和替换都会保存导入前的原始记录，可在本页下载。'),
        element('div', { class: 'field' }, element('label', { for: 'backup-mode' }, '导入方式'), choice),
        element('div', { class: 'button-row' }, confirm, button('取消导入', () => {
          previewVersion++;
          preview.hidden = true;
          preview.replaceChildren();
          file.value = '';
          message.textContent = '已取消导入。';
          file.focus();
        })));
      preview.hidden = false;
      message.textContent = '备份已通过检查，等待确认。';
    } catch (error) {
      if (version !== previewVersion) return;
      message.textContent = '无法导入。' + error.message;
      file.value = '';
    }
  });
  return element('section', { class: 'panel backup-panel' },
    element('h2', null, '备份与恢复'),
    element('p', { class: 'muted' }, '进度保存在当前浏览器。可以导出 JSON，再到其他设备手动导入。'),
    element('div', { class: 'button-row' },
      button('导出学习记录', () => download(JSON.stringify(store.data, null, 2), 'progress-backup.json')),
      store.damagedRaw !== null
        ? button('下载损坏的原始记录', () => download(store.damagedRaw, 'progress-backup-damaged.json')) : null,
      store.previousRaw !== null
        ? button('下载导入前的记录', () => download(store.previousRaw, 'progress-backup-before-import.json')) : null),
    element('div', { class: 'field file-field' }, element('label', { for: 'backup-file' }, '选择备份文件'), file),
    preview, message);
}

export function renderRecords(course, store, onImported, imported = false) {
  const progress = store.data;
  const totals = summarize(progress, course);
  const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short' });
  const mistakes = [...course.questions.entries()].filter(([id]) => {
    const stats = progress.questionStats[id];
    return stats && stats.attempts > stats.correct;
  }).sort(([first], [second]) =>
    Date.parse(progress.questionStats[second].lastAnsweredAt) - Date.parse(progress.questionStats[first].lastAnsweredAt));
  const recent = [...course.questions.entries()].filter(([id]) => progress.questionStats[id]?.attempts > 0)
    .sort(([first], [second]) =>
      Date.parse(progress.questionStats[second].lastAnsweredAt) - Date.parse(progress.questionStats[first].lastAnsweredAt));
  const answerRow = ([id, { lessonId, question }], showMistakes) => {
    const stats = progress.questionStats[id];
    return element('li', null,
      element('div', null, element('p', null, mixed(question.question)),
        element('p', { class: 'muted' },
          (showMistakes ? '累计答错 ' + (stats.attempts - stats.correct) : '累计答对 ' + stats.correct + ' / ' + stats.attempts) +
          ' 次 · 最近一次' + (stats.lastCorrect ? '答对' : '答错') + ' · ',
          element('time', { datetime: stats.lastAnsweredAt }, dateFormat.format(new Date(stats.lastAnsweredAt))))),
      link('重做', '#/quiz/' + lessonId + '/' + id, 'button'));
  };

  return element('div', { class: 'records-page' },
    heading('学习记录', '回顾阅读进度、练习正确率和错题。'),
    imported ? element('p', { class: 'notice success', role: 'status' }, '学习记录已导入。') : null,
    element('dl', { class: 'stats-grid panel' }, stat(totals.completed + ' / 10', '已完成课程'),
      stat(totals.visited + ' / ' + course.sections.size, '已浏览章节'), stat(accuracy(totals), '累计正确率'),
      stat(totals.attempts, '作答次数')),
    totals.unknown ? element('p', { class: 'notice warning' },
      '记录中有 ' + totals.unknown + ' 个当前课程未收录的 ID，导出时仍会保留。') : null,
    element('section', { class: 'panel record-panel' },
      element('div', { class: 'section-title' },
        element('h2', null, '错题记录'), element('span', { class: 'muted' }, mistakes.length + ' 题')),
      mistakes.length ? element('ul', { class: 'record-list' }, ...mistakes.map(item => answerRow(item, true))) :
        element('p', { class: 'muted' }, '答错的题目会出现在这里。'),
      mistakes.length ? element('div', { class: 'button-row' },
        ...[...new Set(mistakes.map(([, item]) => item.lessonId))].map(id =>
          link('重练第 ' + course.lessons.get(id).lesson.number + ' 课错题', '#/review/' + id, 'button primary'))) : null),
    element('details', { class: 'panel record-panel' },
      element('summary', null, '答题历史 · ' + totals.answered + ' 题'),
      recent.length ? element('ul', { class: 'record-list' }, ...recent.map(item => answerRow(item, false))) :
        element('p', { class: 'muted' }, '提交答案后可在这里查看各题的累计作答。')),
    backupControls(course, store, onImported));
}
