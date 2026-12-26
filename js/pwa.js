const status = document.querySelector('#app-status');
const banner = document.querySelector('#update-banner');
const message = document.querySelector('#update-message');
const update = document.querySelector('#update-button');

function setStatus(text) {
  status.textContent = text;
  status.hidden = false;
}

export async function registerPwa() {
  if (!window.isSecureContext || !navigator.serviceWorker) {
    setStatus('离线缓存需要 HTTPS 或 localhost');
    return;
  }
  const workers = navigator.serviceWorker;
  let controller = workers.controller;
  let approved = false;
  let timeout;
  workers.addEventListener('controllerchange', () => {
    clearTimeout(timeout);
    if (approved) {
      location.reload();
      return;
    }
    if (controller && controller !== workers.controller) {
      banner.hidden = false;
      message.textContent = '本应用已在另一页面更新。';
      update.disabled = false;
      update.textContent = '刷新到新版本';
      update.onclick = () => location.reload();
    }
    controller = workers.controller;
  });
  const showConnection = () => {
    if (!navigator.onLine) setStatus('离线');
    else if (workers.controller) setStatus('可离线学习');
    else setStatus('正在准备离线课程');
  };
  window.addEventListener('online', showConnection);
  window.addEventListener('offline', showConnection);
  showConnection();
  try {
    const registration = await workers.register(new URL('../sw.js', import.meta.url), { updateViaCache: 'none' });
    function showUpdate() {
      if (!registration.waiting || !workers.controller) return;
      banner.hidden = false;
      message.textContent = '新版本已准备好。';
      update.textContent = '刷新到新版本';
      update.disabled = false;
      update.onclick = () => {
        if (!registration.waiting) {
          location.reload();
          return;
        }
        approved = true;
        update.disabled = true;
        message.textContent = '正在切换版本…';
        registration.waiting.postMessage({ type: 'ACTIVATE_UPDATE' });
        timeout = setTimeout(() => {
          approved = false;
          update.disabled = false;
          message.textContent = '切换暂未完成，可以重试。';
        }, 10000);
      };
    }
    function watchInstall(worker) {
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed') showUpdate();
        if (worker.state === 'redundant' && !workers.controller) setStatus('离线缓存准备失败');
      });
    }
    watchInstall(registration.installing);
    registration.addEventListener('updatefound', () => watchInstall(registration.installing));
    workers.addEventListener('controllerchange', showConnection);
    showUpdate();
    showConnection();
  } catch {
    if (!navigator.onLine || workers.controller) showConnection();
    else setStatus('离线缓存准备失败');
  }
}
