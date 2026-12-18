(() => {
  'use strict';

  const MIN_SPEED = 0.25;
  const MAX_SPEED = 10.0;

  const DEFAULT_SETTINGS = {
    speed: 1.0,
    rememberSpeed: true,
    showOverlay: true,
    shortcutsEnabled: true,
  };

  const slider = document.getElementById('speed-slider');
  const output = document.getElementById('speed-output');
  const statusText = document.getElementById('status-text');
  const resetBtn = document.getElementById('reset-btn');
  const optRemember = document.getElementById('opt-remember');
  const optOverlay = document.getElementById('opt-overlay');
  const optShortcuts = document.getElementById('opt-shortcuts');
  const presetBtns = Array.from(document.querySelectorAll('.preset-btn'));
  const stepBtns = Array.from(document.querySelectorAll('.step-btn'));
  const predictorRemaining = document.getElementById('predictor-remaining');
  const predictorMeta = document.getElementById('predictor-meta');
  const pred2x = document.getElementById('pred-2x');
  const pred3x = document.getElementById('pred-3x');
  const pred5x = document.getElementById('pred-5x');
  const compareChips = Array.from(document.querySelectorAll('.predictor-chip'));

  let activeTabId = null;
  let currentSpeed = 1.0;
  let videoTiming = { duration: null, currentTime: 0 };

  function clampSpeed(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 1.0;
    const clamped = Math.min(MAX_SPEED, Math.max(MIN_SPEED, num));
    return Math.round(clamped * 100) / 100;
  }

  function formatSpeed(value) {
    const rounded = clampSpeed(value);
    if (Number.isInteger(rounded)) return `${rounded}×`;
    return `${Number(rounded.toFixed(2))}×`;
  }

  function formatDuration(totalSeconds) {
    const secs = Math.max(0, Math.round(totalSeconds));
    const hours = Math.floor(secs / 3600);
    const minutes = Math.floor((secs % 3600) / 60);
    const seconds = secs % 60;
    const pad = (n) => String(n).padStart(2, '0');
    if (hours > 0) {
      return `${hours}:${pad(minutes)}:${pad(seconds)}`;
    }
    return `${minutes}:${pad(seconds)}`;
  }

  function renderPredictor(speed) {
    if (!videoTiming.duration || videoTiming.duration <= 0) {
      predictorRemaining.textContent = '—';
      predictorMeta.textContent = 'Open a YouTube video to predict completion time';
      pred2x.textContent = '—';
      pred3x.textContent = '—';
      pred5x.textContent = '—';
      compareChips.forEach((chip) => chip.classList.remove('active'));
      return;
    }

    const rawRemaining = Math.max(0, videoTiming.duration - videoTiming.currentTime);
    const scaledRemaining = rawRemaining / speed;
    const scaledTotal = videoTiming.duration / speed;
    const diff = rawRemaining - scaledRemaining;

    predictorRemaining.textContent = formatDuration(scaledRemaining);
    pred2x.textContent = formatDuration(rawRemaining / 2);
    pred3x.textContent = formatDuration(rawRemaining / 3);
    pred5x.textContent = formatDuration(rawRemaining / 5);

    compareChips.forEach((chip) => {
      const val = Number(chip.dataset.compare);
      chip.classList.toggle('active', Math.abs(val - speed) < 0.01);
    });

    if (Math.abs(diff) < 1) {
      predictorMeta.textContent = `Total at ${formatSpeed(speed)}: ${formatDuration(scaledTotal)}`;
    } else if (diff > 0) {
      predictorMeta.textContent = `Total: ${formatDuration(scaledTotal)} · Saves ${formatDuration(diff)}`;
    } else {
      predictorMeta.textContent = `Total: ${formatDuration(scaledTotal)} · +${formatDuration(Math.abs(diff))} longer`;
    }
  }

  function syncSliderVisuals(speed) {
    slider.value = String(speed);
    slider.style.setProperty('--attr-min', slider.min || '0.25');
    slider.style.setProperty('--attr-max', slider.max || '10');
    slider.style.setProperty('--control-value', String(speed));
    slider.setAttribute('aria-valuetext', `${speed}x speed`);
  }

  function renderSpeed(speed) {
    currentSpeed = clampSpeed(speed);
    output.textContent = formatSpeed(currentSpeed);
    syncSliderVisuals(currentSpeed);

    presetBtns.forEach((btn) => {
      const presetVal = Number(btn.dataset.speed);
      btn.classList.toggle('active', Math.abs(presetVal - currentSpeed) < 0.01);
    });

    renderPredictor(currentSpeed);
  }

  async function sendToActiveTab(message) {
    if (activeTabId === null) return null;
    try {
      return await chrome.tabs.sendMessage(activeTabId, message);
    } catch {
      return null;
    }
  }

  async function setSpeed(nextSpeed) {
    const clamped = clampSpeed(nextSpeed);
    renderSpeed(clamped);

    const updates = { speed: clamped };
    if (clamped !== 1.0) {
      updates.lastNonOneSpeed = clamped;
    }
    await chrome.storage.local.set(updates);
    await sendToActiveTab({ type: 'SET_SPEED', speed: clamped });
  }

  async function updateSetting(key, value) {
    await chrome.storage.local.set({ [key]: value });
    await sendToActiveTab({ type: 'UPDATE_SETTINGS', [key]: value });
  }

  async function init() {
    const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
    renderSpeed(stored.speed);
    optRemember.checked = Boolean(stored.rememberSpeed);
    optOverlay.checked = Boolean(stored.showOverlay);
    optShortcuts.checked = Boolean(stored.shortcutsEnabled);

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && typeof tab.id === 'number') {
      activeTabId = tab.id;
      const state = await sendToActiveTab({ type: 'GET_STATE' });
      if (state) {
        videoTiming = {
          duration: state.duration ?? null,
          currentTime: state.currentTime ?? 0,
        };
        renderSpeed(state.speed);
        optRemember.checked = Boolean(state.rememberSpeed);
        optOverlay.checked = Boolean(state.showOverlay);
        optShortcuts.checked = Boolean(state.shortcutsEnabled);
        statusText.textContent = state.hasVideo
          ? 'Connected to YouTube video'
          : 'YouTube tab (no video playing)';
        statusText.classList.toggle('active', Boolean(state.hasVideo));
      } else {
        statusText.textContent = 'Open a YouTube video to control';
        statusText.classList.remove('active');
      }
    }
  }

  slider.addEventListener('input', () => {
    setSpeed(slider.value);
  });

  resetBtn.addEventListener('click', () => {
    setSpeed(1.0);
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setSpeed(Number(btn.dataset.speed));
    });
  });

  stepBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = Number(btn.dataset.delta);
      setSpeed(currentSpeed + delta);
    });
  });

  optRemember.addEventListener('change', () => {
    updateSetting('rememberSpeed', optRemember.checked);
  });

  optOverlay.addEventListener('change', () => {
    updateSetting('showOverlay', optOverlay.checked);
  });

  optShortcuts.addEventListener('change', () => {
    updateSetting('shortcutsEnabled', optShortcuts.checked);
  });

  init();
})();
