(() => {
  'use strict';

  const MIN_SPEED = 0.25;
  const MAX_SPEED = 10.0;
  const STEP_SPEED = 0.25;
  const PRESETS = [1, 1.5, 2, 3, 5, 8, 10];

  const DEFAULT_SETTINGS = {
    speed: 1.0,
    lastNonOneSpeed: 2.0,
    rememberSpeed: true,
    showOverlay: true,
    shortcutsEnabled: true,
  };

  let settings = { ...DEFAULT_SETTINGS };
  let isApplyingSpeed = false;
  let enforceUntil = 0;
  let osdTimer = null;
  let attachedVideos = new WeakSet();
  let playerRoot = null;
  let shadowUI = null;
  let osdRoot = null;
  let osdShadow = null;
  let popoverOpen = false;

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

  function getVideo() {
    const videos = Array.from(document.querySelectorAll('video'));
    if (videos.length === 0) return null;
    return (
      videos.find((v) => v.classList.contains('html5-main-video') && Number.isFinite(v.duration) && v.duration > 0) ||
      videos.find((v) => Number.isFinite(v.duration) && v.duration > 0) ||
      document.querySelector('video.html5-main-video') ||
      document.querySelector('#movie_player video') ||
      videos[0]
    );
  }

  function getPlayer() {
    return (
      document.querySelector('#movie_player') ||
      document.querySelector('.html5-video-player')
    );
  }

  async function loadSettings() {
    try {
      const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
      settings = {
        ...DEFAULT_SETTINGS,
        ...stored,
        speed: clampSpeed(stored.speed),
        lastNonOneSpeed: clampSpeed(stored.lastNonOneSpeed || 2.0),
      };
    } catch {
      settings = { ...DEFAULT_SETTINGS };
    }
  }

  async function saveSettings(partial) {
    settings = { ...settings, ...partial };
    try {
      await chrome.storage.local.set(settings);
    } catch {
      // Ignore storage errors if extension context is invalidated
    }
  }

  function applySpeedToVideo(targetSpeed, { persist = true, showOsdToast = false } = {}) {
    const nextSpeed = clampSpeed(targetSpeed);
    const video = getVideo();

    if (video) {
      isApplyingSpeed = true;
      try {
        video.playbackRate = nextSpeed;
      } catch {
        // Ignore if browser rejects rate on unready media
      }
      queueMicrotask(() => {
        isApplyingSpeed = false;
      });
    }

    const updates = { speed: nextSpeed };
    if (nextSpeed !== 1.0) {
      updates.lastNonOneSpeed = nextSpeed;
    }

    if (persist) {
      saveSettings(updates);
    } else {
      settings = { ...settings, ...updates };
    }

    updateOverlayUI();
    if (showOsdToast) {
      showOSD(formatSpeed(nextSpeed));
    }
    return nextSpeed;
  }

  function showOSD(text) {
    const player = getPlayer();
    if (!player) return;

    if (!osdRoot || !osdRoot.isConnected) {
      osdRoot = document.createElement('div');
      osdRoot.id = 'speedex-osd-root';
      osdShadow = osdRoot.attachShadow({ mode: 'open' });
      osdShadow.innerHTML = `
        <style>
          .osd {
            padding: 8px 16px;
            border-radius: 999px;
            background: rgba(15, 15, 15, 0.85);
            color: #fff;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            font-size: 16px;
            font-weight: 700;
            font-variant-numeric: tabular-nums;
            letter-spacing: 0.02em;
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
            opacity: 0;
            transform: scale(0.95);
            transition: opacity 0.15s ease, transform 0.15s ease;
          }
          .osd.visible {
            opacity: 1;
            transform: scale(1);
          }
        </style>
        <div class="osd" role="status" aria-live="polite"></div>
      `;
      player.appendChild(osdRoot);
    }

    const el = osdShadow.querySelector('.osd');
    if (!el) return;
    el.textContent = text;
    el.classList.add('visible');
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => {
      el.classList.remove('visible');
    }, 900);
  }

  function updateOverlayUI() {
    if (!playerRoot) return;
    playerRoot.style.display = settings.showOverlay ? '' : 'none';
    playerRoot.dataset.open = popoverOpen ? 'true' : 'false';

    if (!shadowUI) return;
    const badge = shadowUI.querySelector('.speedex-badge');
    if (badge) {
      badge.textContent = formatSpeed(settings.speed);
    }

    const popover = shadowUI.querySelector('.speedex-popover');
    if (popover) {
      popover.hidden = !popoverOpen;
      popover.querySelectorAll('.speedex-preset').forEach((btn) => {
        const val = Number(btn.dataset.speed);
        btn.classList.toggle('active', Math.abs(val - settings.speed) < 0.01);
      });
    }
  }

  function ensurePlayerOverlay() {
    const player = getPlayer();
    if (!player) return;

    if (playerRoot && playerRoot.isConnected && player.contains(playerRoot)) {
      updateOverlayUI();
      return;
    }

    playerRoot = document.createElement('div');
    playerRoot.id = 'speedex-player-root';
    if (window.self !== window.top || location.pathname.startsWith('/embed/')) {
      playerRoot.dataset.embed = 'true';
    }
    shadowUI = playerRoot.attachShadow({ mode: 'open' });

    shadowUI.innerHTML = `
      <style>
        :host {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          font-size: 12px;
          color: #fff;
        }
        .speedex-wrap {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 6px;
        }
        .speedex-pill {
          display: inline-flex;
          align-items: center;
          gap: 2px;
          padding: 3px;
          border-radius: 999px;
          background: rgba(15, 15, 15, 0.78);
          backdrop-filter: blur(8px);
          border: 1px solid rgba(255, 255, 255, 0.14);
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35);
          user-select: none;
        }
        button {
          all: unset;
          box-sizing: border-box;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: #fff;
          border-radius: 999px;
          transition: background-color 0.15s ease, transform 0.1s ease;
        }
        button:focus-visible {
          outline: 2px solid #ff4e45;
          outline-offset: 2px;
        }
        .speedex-step {
          width: 22px;
          height: 22px;
          font-size: 14px;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.9);
        }
        .speedex-step:hover {
          background: rgba(255, 255, 255, 0.16);
        }
        .speedex-step:active {
          transform: scale(0.92);
        }
        .speedex-badge {
          min-width: 44px;
          height: 22px;
          padding: 0 6px;
          font-size: 12px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          letter-spacing: 0.01em;
        }
        .speedex-badge:hover {
          background: rgba(255, 255, 255, 0.14);
        }
        .speedex-popover {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 4px;
          padding: 6px;
          border-radius: 12px;
          background: rgba(18, 18, 18, 0.92);
          backdrop-filter: blur(10px);
          border: 1px solid rgba(255, 255, 255, 0.14);
          box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
        }
        .speedex-popover[hidden] {
          display: none;
        }
        .speedex-preset {
          padding: 5px 8px;
          border-radius: 7px;
          font-size: 11px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          background: rgba(255, 255, 255, 0.08);
          color: rgba(255, 255, 255, 0.9);
        }
        .speedex-preset:hover {
          background: rgba(255, 255, 255, 0.18);
        }
        .speedex-preset.active {
          background: #ff0033;
          color: #fff;
        }
      </style>
      <div class="speedex-wrap">
        <div class="speedex-pill" role="group" aria-label="Playback speed controls">
          <button type="button" class="speedex-step" data-action="slower" title="Slower ([)" aria-label="Decrease speed">−</button>
          <button type="button" class="speedex-badge" data-action="toggle-menu" title="Click for presets, double-click to reset 1x" aria-label="Current playback speed">1×</button>
          <button type="button" class="speedex-step" data-action="faster" title="Faster (])" aria-label="Increase speed">+</button>
        </div>
        <div class="speedex-popover" hidden>
          ${PRESETS.map(
            (p) => `<button type="button" class="speedex-preset" data-speed="${p}">${p}×</button>`
          ).join('')}
        </div>
      </div>
    `;

    // Prevent clicks inside the overlay from toggling YouTube play/pause
    playerRoot.addEventListener('click', (e) => e.stopPropagation());
    playerRoot.addEventListener('dblclick', (e) => e.stopPropagation());

    shadowUI.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const action = btn.dataset.action;

      if (action === 'slower') {
        applySpeedToVideo(settings.speed - STEP_SPEED, { showOsdToast: false });
      } else if (action === 'faster') {
        applySpeedToVideo(settings.speed + STEP_SPEED, { showOsdToast: false });
      } else if (action === 'toggle-menu') {
        popoverOpen = !popoverOpen;
        updateOverlayUI();
      } else if (btn.dataset.speed) {
        applySpeedToVideo(Number(btn.dataset.speed), { showOsdToast: false });
        popoverOpen = false;
        updateOverlayUI();
      }
    });

    shadowUI.addEventListener('dblclick', (e) => {
      const btn = e.target.closest('[data-action="toggle-menu"]');
      if (!btn) return;
      popoverOpen = false;
      applySpeedToVideo(1.0, { showOsdToast: true });
    });

    player.appendChild(playerRoot);
    updateOverlayUI();
  }

  function attachVideoListeners(video) {
    if (!video || attachedVideos.has(video)) return;
    attachedVideos.add(video);

    const enforceIfNeeded = () => {
      if (settings.rememberSpeed && settings.speed !== 1.0) {
        enforceUntil = Date.now() + 1500;
        applySpeedToVideo(settings.speed, { persist: false });
      }
    };

    video.addEventListener('loadedmetadata', enforceIfNeeded);
    video.addEventListener('play', () => {
      if (settings.rememberSpeed && Math.abs(video.playbackRate - settings.speed) > 0.01) {
        applySpeedToVideo(settings.speed, { persist: false });
      }
    });

    video.addEventListener('ratechange', () => {
      if (isApplyingSpeed) return;
      const currentRate = clampSpeed(video.playbackRate);

      // If YouTube resets speed to 1.0 right after navigation/load, restore user's speed
      if (settings.rememberSpeed && Date.now() < enforceUntil && currentRate === 1.0 && settings.speed !== 1.0) {
        applySpeedToVideo(settings.speed, { persist: false });
        return;
      }

      if (Math.abs(currentRate - settings.speed) > 0.01) {
        const updates = { speed: currentRate };
        if (currentRate !== 1.0) updates.lastNonOneSpeed = currentRate;
        saveSettings(updates);
        updateOverlayUI();
      }
    });
  }

  function syncPlayerAndVideo() {
    const video = getVideo();
    if (video) {
      attachVideoListeners(video);
      if (settings.rememberSpeed && Math.abs(video.playbackRate - settings.speed) > 0.01) {
        applySpeedToVideo(settings.speed, { persist: false });
      }
    }
    ensurePlayerOverlay();
  }

  function isTypingTarget(target) {
    if (!target) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (target.isContentEditable) return true;
    return false;
  }

  function handleKeydown(e) {
    if (!settings.shortcutsEnabled) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isTypingTarget(e.target)) return;

    if (e.key === '[') {
      e.preventDefault();
      applySpeedToVideo(settings.speed - STEP_SPEED, { showOsdToast: true });
    } else if (e.key === ']') {
      e.preventDefault();
      applySpeedToVideo(settings.speed + STEP_SPEED, { showOsdToast: true });
    } else if (e.key === '\\') {
      e.preventDefault();
      const target =
        Math.abs(settings.speed - 1.0) < 0.01
          ? settings.lastNonOneSpeed || 2.0
          : 1.0;
      applySpeedToVideo(target, { showOsdToast: true });
    }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return false;

    if (message.type === 'GET_STATE') {
      const video = getVideo();
      if (!video) return false;
      const hasValidDuration =
        Number.isFinite(video.duration) && video.duration > 0;
      sendResponse({
        ...settings,
        hasVideo: true,
        duration: hasValidDuration ? video.duration : null,
        currentTime: hasValidDuration ? video.currentTime : 0,
      });
      return false;
    }

    if (message.type === 'SET_SPEED') {
      const speed = applySpeedToVideo(message.speed, { persist: true, showOsdToast: false });
      sendResponse({ speed });
      return false;
    }

    if (message.type === 'UPDATE_SETTINGS') {
      (async () => {
        const next = {};
        if (typeof message.rememberSpeed === 'boolean') next.rememberSpeed = message.rememberSpeed;
        if (typeof message.showOverlay === 'boolean') next.showOverlay = message.showOverlay;
        if (typeof message.shortcutsEnabled === 'boolean') next.shortcutsEnabled = message.shortcutsEnabled;
        await saveSettings(next);
        updateOverlayUI();
        sendResponse({ ...settings });
      })();
      return true;
    }

    return false;
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    let speedChanged = false;
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (key in settings) {
        settings[key] = key === 'speed' ? clampSpeed(newValue) : newValue;
        if (key === 'speed') speedChanged = true;
      }
    }
    if (speedChanged) {
      applySpeedToVideo(settings.speed, { persist: false });
    } else {
      updateOverlayUI();
    }
  });

  document.addEventListener('click', () => {
    if (popoverOpen) {
      popoverOpen = false;
      updateOverlayUI();
    }
  });

  async function init() {
    await loadSettings();
    syncPlayerAndVideo();

    window.addEventListener('keydown', handleKeydown, true);

    window.addEventListener('yt-navigate-finish', () => {
      enforceUntil = Date.now() + 1500;
      syncPlayerAndVideo();
    });

    const observer = new MutationObserver(() => {
      const video = getVideo();
      const player = getPlayer();
      if (video && !attachedVideos.has(video)) {
        attachVideoListeners(video);
        if (settings.rememberSpeed) {
          enforceUntil = Date.now() + 1500;
          applySpeedToVideo(settings.speed, { persist: false });
        }
      }
      if (player && (!playerRoot || !playerRoot.isConnected)) {
        ensurePlayerOverlay();
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  }

  init();
})();
