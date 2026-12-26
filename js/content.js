const base = new URL('../', import.meta.url);

async function read(path) {
  const url = new URL(path, base);
  if (!url.href.startsWith(base.href)) throw new Error('课程路径超出应用目录。');
  const response = await fetch(url);
  if (!response.ok) throw new Error('课程文件暂时无法读取（HTTP ' + response.status + '）。');
  return response.json();
}

async function loadSnapshot() {
  const [curriculum, vocabulary] = await Promise.all([
    read('content/curriculum.json'),
    read('content/vocabulary.json'),
  ]);
  if (curriculum.schemaVersion !== 1 || curriculum.courseId !== 'ko-grammar-10' ||
      !Array.isArray(curriculum.lessons) || !Array.isArray(vocabulary.entries) ||
      vocabulary.schemaVersion !== 1) {
    throw new Error('课程文件的格式与当前应用不匹配。');
  }

  const ready = await Promise.all(curriculum.lessons.filter(item => item.status === 'ready').map(async item => {
    const [lesson, quiz] = await Promise.all([read(item.lessonPath), read(item.quizPath)]);
    if (lesson.schemaVersion !== 1 || quiz.schemaVersion !== 1 || lesson.id !== item.id ||
        quiz.lessonId !== item.id || !lesson.sections?.length || !quiz.questions?.length ||
        !Array.isArray(lesson.vocabularyIds)) {
      throw new Error('课文与题库版本不匹配。');
    }
    return [item.id, { lesson, quiz }];
  }));
  const lessons = new Map(ready);
  const sections = new Map();
  const questions = new Map();
  for (const { lesson, quiz } of lessons.values()) {
    for (const section of lesson.sections) sections.set(section.id, { lessonId: lesson.id, section });
    for (const question of quiz.questions) questions.set(question.id, { lessonId: lesson.id, question });
  }
  const words = new Map(vocabulary.entries.map(entry => [entry.id, entry]));
  for (const { lesson } of lessons.values()) {
    if (lesson.vocabularyIds.some(id => !words.has(id))) throw new Error('缺少课程引用的词条。');
  }
  return { curriculum, lessons, sections, questions, words };
}

export async function loadCourse() {
  const worker = navigator.serviceWorker;
  const controller = worker?.controller;
  try {
    const course = await loadSnapshot();
    if (controller === worker?.controller) return course;
  } catch (error) {
    if (controller === worker?.controller) throw error;
  }
  return loadSnapshot();
}
