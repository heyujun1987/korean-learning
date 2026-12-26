import { button } from './dom.js';

let active;
let hideTimer;

function announce(message, transient = false) {
  const live = document.querySelector('#speech-status');
  clearTimeout(hideTimer);
  live.textContent = message;
  if (transient) hideTimer = setTimeout(() => { live.textContent = ''; }, 3500);
}

function clearActive() {
  if (active) {
    active.control.textContent = '朗读';
    active.control.setAttribute('aria-label', '朗读 ' + active.text);
    active = undefined;
  }
}

export function stopSpeech() {
  clearActive();
  window.speechSynthesis?.cancel();
  announce('');
}

export function speechButton(text) {
  const control = button('朗读', () => {
    if (active?.control === control) {
      stopSpeech();
      announce('已停止朗读。', true);
      return;
    }
    const engine = window.speechSynthesis;
    if (!engine || !window.SpeechSynthesisUtterance) {
      announce('当前浏览器不支持系统朗读。', true);
      return;
    }
    const voices = engine.getVoices().filter(voice => /^ko(?:[-_]|$)/i.test(voice.lang) && voice.localService);
    const voice = voices.find(item => /^ko[-_]kr$/i.test(item.lang)) ?? voices[0];
    if (!voice) {
      announce('暂未找到设备上的韩语声音。请在系统朗读设置中下载韩语声音，或稍后重试。', true);
      return;
    }
    stopSpeech();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = 'ko-KR';
    utterance.rate = 0.9;
    active = { control, text, utterance };
    control.textContent = '停止';
    control.setAttribute('aria-label', '停止朗读 ' + text);
    utterance.onend = () => {
      if (active?.utterance !== utterance) return;
      clearActive();
      announce('朗读结束。', true);
    };
    utterance.onerror = () => {
      if (active?.utterance !== utterance) return;
      clearActive();
      announce('韩语声音暂时无法播放，请检查系统语音设置后重试。', true);
    };
    try {
      engine.speak(utterance);
      announce('正在朗读。');
    } catch {
      clearActive();
      announce('韩语声音暂时无法播放。', true);
    }
  }, 'button quiet speech-button');
  control.setAttribute('aria-label', '朗读 ' + text);
  return control;
}
