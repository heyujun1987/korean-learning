// Bump this version whenever a precached program or data file changes.
const RELEASE = '0.5.2';
const prefix = 'ko-grammar-10:' + self.registration.scope + ':';
const cacheName = prefix + RELEASE;
const scopedUrl = path => new URL(path, self.registration.scope).href;
const shell = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './js/app.js', './js/content.js', './js/dom.js', './js/lesson.js', './js/progress.js',
  './js/pwa.js', './js/quiz.js', './js/records.js', './js/speech.js', './js/vocabulary.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './content/curriculum.json', './content/vocabulary.json',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const fetchFresh = path => new Request(scopedUrl(path), { cache: 'reload' });
    try {
      await cache.addAll(shell.map(fetchFresh));
      const curriculum = await (await cache.match(scopedUrl('./content/curriculum.json'))).json();
      if (curriculum.schemaVersion !== 1 || curriculum.courseId !== 'ko-grammar-10') {
        throw new Error('Invalid curriculum version');
      }
      const published = curriculum.lessons.filter(item => item.status === 'ready');
      const paths = published.flatMap(item => [item.lessonPath, item.quizPath]);
      if (!paths.every(path => /^content\/(?:lessons\/lesson|quizzes\/quiz)-\d{2}\.json$/.test(path))) {
        throw new Error('Invalid curriculum path');
      }
      await cache.addAll(paths.map(fetchFresh));
      for (const item of published) {
        const lesson = await (await cache.match(scopedUrl(item.lessonPath))).json();
        const quiz = await (await cache.match(scopedUrl(item.quizPath))).json();
        if (lesson.schemaVersion !== 1 || quiz.schemaVersion !== 1 ||
            lesson.id !== item.id || quiz.lessonId !== item.id) throw new Error('Invalid course snapshot');
      }
      const vocabulary = await (await cache.match(scopedUrl('./content/vocabulary.json'))).json();
      if (vocabulary.schemaVersion !== 1 || !Array.isArray(vocabulary.entries)) throw new Error('Invalid vocabulary');
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (!url.href.startsWith(self.registration.scope)) return;
  url.search = '';
  url.hash = '';
  const path = url.href.slice(self.registration.scope.length);
  const isShell = shell.includes('./' + path);
  const isCourse = /^content\/(?:lessons\/lesson|quizzes\/quiz)-\d{2}\.json$/.test(path);
  if (!isShell && !isCourse) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const response = await cache.match(url.href);
    return response ?? fetch(event.request);
  })());
});
