export const PROGRESS_KEY = 'ko-grammar-10:progress';
export const PREVIOUS_KEY = 'ko-grammar-10:progress-before-import';
const courseId = 'ko-grammar-10';
const idPatterns = {
  lesson: /^L[0-9]{2}$/,
  section: /^L[0-9]{2}-S[0-9]{2,}$/,
  question: /^L[0-9]{2}-Q[0-9]{2,}$/,
  word: /^V[0-9]{4,}$/,
};

export function emptyProgress() {
  return {
    schemaVersion: 3,
    courseId,
    completedLessonIds: [],
    bookmarkedVocabularyIds: [],
    questionStats: {},
    visitedSectionIds: [],
    resumeSectionId: null,
    resumePage: null,
  };
}

function hasKeys(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function validIds(values, pattern) {
  return Array.isArray(values) && new Set(values).size === values.length &&
    values.every(id => typeof id === 'string' && pattern.test(id));
}

function validTime(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match || !Number.isFinite(Date.parse(value)) || value.slice(11, 13) > '23') return false;
  const [, year, month, day] = match;
  const date = new Date(year + '-' + month + '-' + day + 'T00:00:00Z');
  return date.getUTCDate() === Number(day);
}

export function parseProgress(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('学习记录不是有效的 JSON。');
  }
  if (![1, 2, 3].includes(data?.schemaVersion) || data.courseId !== courseId) {
    throw new Error('备份的版本或课程不受支持。');
  }
  const baseKeys = ['schemaVersion', 'courseId', 'completedLessonIds', 'bookmarkedVocabularyIds', 'questionStats'];
  const keys = data.schemaVersion === 1 ? baseKeys : [...baseKeys, 'visitedSectionIds', 'resumeSectionId'];
  if (data.schemaVersion === 3) keys.push('resumePage');
  if (!hasKeys(data, keys) ||
      !validIds(data.completedLessonIds, idPatterns.lesson) ||
      !validIds(data.bookmarkedVocabularyIds, idPatterns.word) ||
      !data.questionStats || typeof data.questionStats !== 'object' || Array.isArray(data.questionStats)) {
    throw new Error('学习记录缺少必要字段，或包含无效的 ID。');
  }
  for (const [id, stat] of Object.entries(data.questionStats)) {
    if (!idPatterns.question.test(id) ||
        !hasKeys(stat, ['attempts', 'correct', 'lastCorrect', 'lastAnsweredAt']) ||
        !Number.isSafeInteger(stat.attempts) || !Number.isSafeInteger(stat.correct) ||
        stat.correct < 0 || stat.attempts < stat.correct || typeof stat.lastCorrect !== 'boolean' ||
        (stat.attempts > 0 && (stat.lastCorrect ? stat.correct === 0 : stat.correct === stat.attempts)) ||
        !validTime(stat.lastAnsweredAt)) {
      throw new Error('题目 ' + id + ' 的统计或时间无效。');
    }
  }
  if (data.schemaVersion === 1) return { ...emptyProgress(), ...data, schemaVersion: 3 };
  if (!validIds(data.visitedSectionIds, idPatterns.section) ||
      (data.resumeSectionId !== null && !data.visitedSectionIds.includes(data.resumeSectionId))) {
    throw new Error('阅读章节或继续学习位置无效。');
  }
  if (data.schemaVersion === 2) {
    return { ...data, schemaVersion: 3, resumePage: data.resumeSectionId === null ? null : 1 };
  }
  if (data.resumeSectionId === null ? data.resumePage !== null
    : !Number.isSafeInteger(data.resumePage) || data.resumePage < 1) {
    throw new Error('继续阅读页码无效。');
  }
  return data;
}

export function summarize(progress, course) {
  let attempts = 0;
  let correct = 0;
  let answered = 0;
  let mistakes = 0;
  let unknown = 0;
  for (const [id, stat] of Object.entries(progress.questionStats)) {
    if (!course.questions.has(id)) {
      unknown++;
      continue;
    }
    attempts += stat.attempts;
    correct += stat.correct;
    answered += Number(stat.attempts > 0);
    mistakes += Number(stat.correct < stat.attempts);
  }
  const completed = progress.completedLessonIds.filter(id => course.lessons.has(id)).length;
  const visited = progress.visitedSectionIds.filter(id => course.sections.has(id)).length;
  const bookmarks = progress.bookmarkedVocabularyIds.filter(id => course.words.has(id)).length;
  unknown += progress.completedLessonIds.length - completed;
  unknown += progress.visitedSectionIds.length - visited;
  unknown += progress.bookmarkedVocabularyIds.length - bookmarks;
  return { attempts, correct, answered, mistakes, completed, visited, bookmarks, unknown };
}

export function mergeProgress(current, incoming) {
  const questionStats = { ...current.questionStats };
  for (const [id, stat] of Object.entries(incoming.questionStats)) {
    const saved = questionStats[id];
    if (!saved || stat.attempts > saved.attempts ||
        (stat.attempts === saved.attempts && Date.parse(stat.lastAnsweredAt) > Date.parse(saved.lastAnsweredAt))) {
      questionStats[id] = stat;
    }
  }
  return {
    ...current,
    completedLessonIds: [...new Set([...current.completedLessonIds, ...incoming.completedLessonIds])],
    bookmarkedVocabularyIds: [...new Set([...current.bookmarkedVocabularyIds, ...incoming.bookmarkedVocabularyIds])],
    visitedSectionIds: [...new Set([...current.visitedSectionIds, ...incoming.visitedSectionIds])],
    resumeSectionId: current.resumeSectionId ?? incoming.resumeSectionId,
    resumePage: current.resumeSectionId === null ? incoming.resumePage : current.resumePage,
    questionStats,
  };
}

export function recordAnswer(progress, id, correct, time = new Date().toISOString()) {
  const previous = progress.questionStats[id] ?? { attempts: 0, correct: 0 };
  if (previous.attempts === Number.MAX_SAFE_INTEGER) throw new Error('该题作答次数已达上限。');
  progress.questionStats[id] = {
    attempts: previous.attempts + 1,
    correct: previous.correct + Number(correct),
    lastCorrect: correct,
    lastAnsweredAt: time,
  };
}

export function createProgressStore(storage, onStatus = () => {}) {
  let state = emptyProgress();
  let mode = 'ready';
  let previousRaw = null;
  let damagedRaw = null;

  function status(next) {
    mode = next;
    onStatus(next);
  }

  function read() {
    try {
      const raw = storage.getItem(PROGRESS_KEY);
      try {
        return { raw, data: raw === null ? emptyProgress() : parseProgress(raw) };
      } catch {
        damagedRaw = raw;
        status('damaged');
      }
    } catch {
      status('unavailable');
    }
    return null;
  }

  function sync() {
    if (mode !== 'ready') return;
    const saved = read();
    if (saved) state = saved.data;
  }

  sync();

  return {
    get data() { return state; },
    get damagedRaw() { return damagedRaw; },
    get previousRaw() {
      try {
        return storage.getItem(PREVIOUS_KEY) ?? previousRaw;
      } catch {
        return previousRaw;
      }
    },
    sync,
    update(edit) {
      sync();
      const next = structuredClone(state);
      edit(next);
      if (mode === 'ready') {
        try {
          storage.setItem(PROGRESS_KEY, JSON.stringify(next));
        } catch {
          status('unavailable');
        }
      }
      state = next;
      return mode === 'ready';
    },
    import(incoming, strategy) {
      const validated = parseProgress(JSON.stringify(incoming));
      if (!['merge', 'replace'].includes(strategy)) throw new Error('请选择导入方式。');
      const saved = read();
      const current = mode === 'ready' && saved ? saved.data : state;
      const next = strategy === 'merge' ? mergeProgress(current, validated) : validated;
      const original = saved?.raw ?? damagedRaw ?? JSON.stringify(current);
      try {
        storage.setItem(PREVIOUS_KEY, original);
        storage.setItem(PROGRESS_KEY, JSON.stringify(next));
      } catch {
        throw new Error('无法保存导入结果。请检查浏览器存储后重试。');
      }
      previousRaw = original;
      damagedRaw = null;
      state = next;
      status('ready');
    },
  };
}
