import { button, element, heading, lessonUrl, link, mixed } from './dom.js';

const letters = 'ABCDEF';

export function gradeQuestion(question, selection) {
  if (!Number.isInteger(selection) || selection < 0 || selection >= question.options.length) {
    throw new Error('请先选择一个选项。');
  }
  return selection === question.correctIndex;
}

export function createQuizSession(questions) {
  return { questions, index: 0, selections: new Map(), results: new Map() };
}

export function renderQuiz({ title, lesson, session, record, repeat }) {
  const root = element('div', null,
    heading(title, '选择一项并提交，即可查看答案和解析。'),
    link('← 返回课文', lessonUrl(lesson.id), 'button quiet return-link'));
  const panel = element('section', { class: 'panel quiz-panel', 'aria-label': '作答区' });
  root.append(panel);

  function draw(focus) {
    if (session.index === session.questions.length) {
      const correct = [...session.results.values()].filter(Boolean).length;
      const summary = element('h2', { tabindex: -1 }, '练习完成');
      panel.replaceChildren(summary,
        element('p', { class: 'score' }, correct + ' / ' + session.questions.length),
        element('p', null, '本轮答对 ' + correct + ' 题，答错 ' + (session.questions.length - correct) + ' 题。'),
        element('div', { class: 'button-row' },
          button('查看本轮作答', () => { session.index = 0; draw(true); }),
          button('重新做题', repeat, 'button primary'),
          link('查看错题', '#/progress', 'button')));
      if (focus) summary.focus();
      return;
    }

    const question = session.questions[session.index];
    const answered = session.results.has(question.id);
    const selection = session.selections.get(question.id);
    const position = element('p', { class: 'section-kicker', tabindex: -1 },
      '第 ' + (session.index + 1) + ' 题 / 共 ' + session.questions.length + ' 题');
    const form = element('form', { class: 'quiz-form' });
    const fieldset = element('fieldset', { disabled: answered ? '' : null },
      element('legend', null, mixed(question.question)));
    const error = element('p', { class: 'warning', role: 'alert', hidden: '' });
    const submit = element('button', { type: 'submit', class: 'button primary', disabled: selection == null ? '' : null }, '提交答案');
    const choices = question.options.map((option, index) => {
      const radio = element('input', { type: 'radio', name: 'choice', value: index, checked: selection === index ? '' : null });
      const indicator = answered && index === question.correctIndex ? '正确答案' :
        answered && index === selection ? '你的选择' : null;
      const label = element('label', { class: 'choice' },
        radio,
        element('span', { class: 'choice-letter', 'aria-hidden': 'true' }, letters[index]),
        element('span', { class: 'choice-text' }, mixed(option)),
        indicator ? element('span', { class: 'choice-note' }, indicator) : null);
      if (indicator) label.classList.add(index === question.correctIndex ? 'correct-choice' : 'wrong-choice');
      radio.addEventListener('change', () => {
        session.selections.set(question.id, index);
        submit.disabled = false;
        error.hidden = true;
      });
      return label;
    });
    fieldset.append(...choices);
    const actions = element('div', { class: 'button-row quiz-actions' });
    if (session.index > 0) {
      actions.append(button('← 上一题', () => { session.index--; draw(true); }));
    }
    if (answered) {
      const final = session.index === session.questions.length - 1;
      actions.append(button(final ? '查看得分 →' : '下一题 →', () => {
        session.index++;
        draw(true);
      }, 'button primary'));
    } else {
      actions.append(submit);
    }
    form.append(fieldset, error, actions);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (session.results.has(question.id)) return;
      try {
        const correct = gradeQuestion(question, session.selections.get(question.id));
        record(question.id, correct);
        session.results.set(question.id, correct);
        draw(false);
        panel.querySelector('.quiz-feedback h3').focus();
      } catch (problem) {
        error.textContent = problem.message;
        error.hidden = false;
      }
    });
    panel.replaceChildren(position, form);
    if (answered) {
      const correct = session.results.get(question.id);
      form.insertBefore(element('div', { class: 'quiz-feedback ' + (correct ? 'correct' : 'incorrect') },
        element('h3', { tabindex: -1 }, correct ? '答对了' : '这道题答错了'),
        element('p', null, '正确答案　' + letters[question.correctIndex] + ' · ', mixed(question.options[question.correctIndex])),
        element('p', null, mixed(question.explanation))), actions);
    }
    if (focus) position.focus();
  }

  root.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const key = event.key.toUpperCase();
    if (key.length !== 1 || !letters.includes(key)) return;
    const radio = panel.querySelectorAll('fieldset:not([disabled]) input')[letters.indexOf(key)];
    if (radio) {
      event.preventDefault();
      radio.focus();
      radio.click();
    }
  });
  draw(false);
  return root;
}
