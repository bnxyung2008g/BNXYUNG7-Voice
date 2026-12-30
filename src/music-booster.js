(() => {
  if (window.__BNX_MUSIC_BOOSTER__) return;
  window.__BNX_MUSIC_BOOSTER__ = true;

  const STORAGE_KEY = 'bnxyung7MusicSettings';
  const SETTINGS_VERSION = 2;

  const PRESETS = {
    normal: { label: 'Normal', boost: 1, bass: 0, treble: 0 },
    fuerte: { label: 'Fuerte', boost: 1.8, bass: 2, treble: 2 },
    maximo: { label: 'Máximo', boost: 3.5, bass: 4, treble: 4 },
    ultra: { label: 'Ultra', boost: 5, bass: 5, treble: 5 },
    sistema: { label: 'Sistema', boost: 6.5, bass: 6, treble: 6 },
    bass: { label: 'Bass', boost: 2.4, bass: 10, treble: 1 },
    voz: { label: 'Voz', boost: 2.5, bass: -2, treble: 7 },
  };

  const DEFAULTS = Object.freeze({
    version: SETTINGS_VERSION,
    open: false,
    enabled: true,
    preset: 'fuerte',
    boost: 1.8,
    bass: 2,
    treble: 2,
  });

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const hasChrome = typeof chrome !== 'undefined' && chrome && chrome.runtime;
  const storage = hasChrome && chrome.storage && chrome.storage.local ? chrome.storage.local : null;

  let settings = { ...DEFAULTS };
  let ctx = null;
  let ctxNodes = new Map();
  let els = null;
  let saveTimer = null;
  let scanTimer = null;
  let statusTimer = null;
  let mounted = false;

  function numberOr(value, fallback, min, max) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? clamp(parsed, min, max) : fallback;
  }

  function boolOr(source, key) {
    return typeof source[key] === 'boolean' ? source[key] : DEFAULTS[key];
  }

  function sanitizeSettings(input) {
    const source = input && typeof input === 'object' ? input : {};
    const presetRaw = typeof source.preset === 'string' ? source.preset : '';
    const preset = presetRaw === 'custom' || PRESETS[presetRaw] ? presetRaw : 'custom';
    return {
      version: SETTINGS_VERSION,
      open: boolOr(source, 'open'),
      enabled: boolOr(source, 'enabled'),
      preset,
      boost: clamp(Math.round(numberOr(source.boost, DEFAULTS.boost, 1, 8) * 10) / 10, 1, 8),
      bass: clamp(Math.round(numberOr(source.bass, DEFAULTS.bass, -6, 12)), -6, 12),
      treble: clamp(Math.round(numberOr(source.treble, DEFAULTS.treble, -6, 12)), -6, 12),
    };
  }

  function detectPreset(current) {
    for (const [id, preset] of Object.entries(PRESETS)) {
      if (
        Math.abs(current.boost - preset.boost) < 0.05 &&
        Math.abs(current.bass - preset.bass) < 0.5 &&
        Math.abs(current.treble - preset.treble) < 0.5
      ) {
        return id;
      }
    }
    return 'custom';
  }

  function loadSettings() {
    return new Promise((resolve) => {
      if (!storage) {
        resolve();
        return;
      }
      try {
        storage.get([STORAGE_KEY], (data) => {
          try {
            void chrome.runtime.lastError;
          } catch (_) {}
          const stored = data && data[STORAGE_KEY];
          if (stored) settings = sanitizeSettings(stored);
          resolve();
        });
      } catch (_) {
        resolve();
      }
    });
  }

  function persist() {
    if (!storage) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        storage.set({ [STORAGE_KEY]: { ...settings } }, () => {
          try {
            void chrome.runtime.lastError;
          } catch (_) {}
        });
      } catch (_) {}
    }, 160);
  }

  function ensureAudio() {
    if (!settings.enabled && !ctx) return false;
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      try {
        ctx = new Ctx({ latencyHint: 'playback' });
      } catch (_) {
        ctx = null;
        return false;
      }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return true;
  }

  function isSafeSource(el, src) {
    if (!src) return false;
    if (src.startsWith('blob:') || src.startsWith('data:')) return true;
    try {
      const url = new URL(src, location.href);
      if (url.origin === location.origin) return true;
      return Boolean(el.crossOrigin);
    } catch (_) {
      return false;
    }
  }

  function setParam(param, value, timeConstant = 0.02) {
    if (!param || !ctx) return;
    try {
      param.setTargetAtTime(value, ctx.currentTime, timeConstant);
    } catch (_) {
      try {
        param.value = value;
      } catch (_) {}
    }
  }

  function applyEntry(entry) {
    if (!ctx) return;
    const on = settings.enabled;
    setParam(entry.preGain.gain, on ? settings.boost : 1);
    setParam(entry.bass.gain, on ? settings.bass : 0);
    setParam(entry.treble.gain, on ? settings.treble : 0);
    if (on) {
      setParam(entry.limiter.threshold, -1);
      setParam(entry.limiter.knee, 2);
      setParam(entry.limiter.ratio, 16);
      setParam(entry.limiter.attack, 0.002);
      setParam(entry.limiter.release, 0.08);
    } else {
      setParam(entry.limiter.threshold, 0);
      setParam(entry.limiter.knee, 0);
      setParam(entry.limiter.ratio, 1);
    }
  }

  function applyAll() {
    ctxNodes.forEach((entry) => applyEntry(entry));
  }

  function attachMedia(el) {
    if (!(el instanceof HTMLMediaElement)) return false;
    if (ctxNodes.has(el)) {
      applyEntry(ctxNodes.get(el));
      return true;
    }
    if (!ctx || !settings.enabled) return false;
    const src = el.currentSrc || el.src || '';
    if (!isSafeSource(el, src)) return false;
    let source;
    try {
      source = ctx.createMediaElementSource(el);
    } catch (_) {
      return false;
    }
    try {
      const preGain = ctx.createGain();
      const bass = ctx.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = 130;
      const treble = ctx.createBiquadFilter();
      treble.type = 'highshelf';
      treble.frequency.value = 5500;
      const limiter = ctx.createDynamicsCompressor();
      const output = ctx.createGain();
      output.gain.value = 1;
      source.connect(preGain);
      preGain.connect(bass);
      bass.connect(treble);
      treble.connect(limiter);
      limiter.connect(output);
      output.connect(ctx.destination);
      const entry = { source, preGain, bass, treble, limiter, output };
      ctxNodes.set(el, entry);
      applyEntry(entry);
      return true;
    } catch (_) {
      try {
        source.connect(ctx.destination);
      } catch (_) {}
      return false;
    }
  }

  function attachAllMedia() {
    if (!ctx || !settings.enabled) return;
    const media = document.querySelectorAll('audio,video');
    media.forEach((el) => {
      if (!(el instanceof HTMLMediaElement)) return;
      const src = el.currentSrc || el.src || '';
      if (isSafeSource(el, src)) attachMedia(el);
    });
  }

  function pruneDetached() {
    ctxNodes.forEach((entry, el) => {
      if (el.isConnected) return;
      entry.source.disconnect();
      entry.preGain.disconnect();
      entry.bass.disconnect();
      entry.treble.disconnect();
      entry.limiter.disconnect();
      entry.output.disconnect();
      ctxNodes.delete(el);
    });
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      if (settings.enabled && ctx) attachAllMedia();
      updateStatus();
    }, 500);
  }

  let lastGestureScan = 0;

  function activateFromGesture() {
    if (settings.enabled) {
      if (ensureAudio()) {
        const now = Date.now();
        if (ctxNodes.size === 0 || now - lastGestureScan > 1500) {
          lastGestureScan = now;
          attachAllMedia();
          updateStatus();
        }
      }
    } else if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  document.addEventListener(
    'play',
    (event) => {
      const el = event.target;
      if (!(el instanceof HTMLMediaElement)) return;
      if (!settings.enabled) return;
      if (!ensureAudio()) return;
      attachAllMedia();
      attachMedia(el);
      updateStatus();
    },
    true
  );

  document.addEventListener('pointerdown', activateFromGesture, true);
  document.addEventListener('keydown', activateFromGesture, true);

  function signed(value, unit) {
    const sign = value > 0 ? '+' : '';
    return `${sign}${value}${unit}`;
  }

  function render() {
    if (!els) return;
    els.root.dataset.open = settings.open ? 'true' : 'false';
    els.root.dataset.enabled = settings.enabled ? 'true' : 'false';
    els.card.dataset.on = settings.enabled ? 'true' : 'false';
    els.panel.setAttribute('aria-hidden', settings.open ? 'false' : 'true');
    els.launcher.setAttribute('aria-expanded', settings.open ? 'true' : 'false');
    els.enabledBtn.setAttribute('aria-checked', settings.enabled ? 'true' : 'false');
    els.presetButtons.forEach((button) => {
      const id = button.dataset.preset;
      button.dataset.active = settings.preset === id ? 'true' : 'false';
      button.setAttribute('aria-pressed', settings.preset === id ? 'true' : 'false');
    });
    const boostPercent = Math.round(settings.boost * 100);
    els.boost.disabled = !settings.enabled;
    els.bass.disabled = !settings.enabled;
    els.treble.disabled = !settings.enabled;
    els.boost.value = String(boostPercent);
    els.boost.style.setProperty('--fill', `${((boostPercent - 100) / 700) * 100}%`);
    els.boostVal.textContent = `${boostPercent}%`;
    els.bass.value = String(settings.bass);
    els.bass.style.setProperty('--fill', `${((settings.bass + 6) / 18) * 100}%`);
    els.bassVal.textContent = signed(settings.bass, ' dB');
    els.treble.value = String(settings.treble);
    els.treble.style.setProperty('--fill', `${((settings.treble + 6) / 18) * 100}%`);
    els.trebleVal.textContent = signed(settings.treble, ' dB');
  }

  function updateStatus() {
    if (!els) return;
    pruneDetached();
    const activeCount = ctxNodes.size;
    let text;
    let active = false;
    if (!settings.enabled) {
      text = 'Volumen extra apagado';
    } else if (!ctx) {
      text = 'Pulsa play en la música para activar';
    } else if (activeCount > 0 && ctx.state === 'running') {
      text = `Amplificando · ${activeCount} audio${activeCount === 1 ? '' : 's'}`;
      active = true;
    } else if (activeCount > 0) {
      text = 'Toca la página para reanudar el audio';
    } else {
      text = 'Pulsa play en la música';
    }
    els.root.dataset.active = active ? 'true' : 'false';
    if (els.status.textContent !== text) els.status.textContent = text;
  }

  function setOpen(open, focusPanel) {
    if (settings.open === open) return;
    settings.open = open;
    render();
    persist();
    if (open) {
      activateFromGesture();
      if (focusPanel) {
        try {
          els.panel.focus({ preventScroll: true });
        } catch (_) {}
      }
    }
  }

  function applyPreset(id) {
    const preset = PRESETS[id];
    if (!preset) return;
    settings.preset = id;
    settings.enabled = true;
    settings.boost = preset.boost;
    settings.bass = preset.bass;
    settings.treble = preset.treble;
    if (ensureAudio()) attachAllMedia();
    applyAll();
    render();
    updateStatus();
    persist();
  }

  function mountUI() {
    if (mounted) return;
    mounted = true;
    const root = document.createElement('div');
    root.id = 'bnx-vol-root';
    root.dataset.open = settings.open ? 'true' : 'false';
    root.dataset.enabled = settings.enabled ? 'true' : 'false';
    root.dataset.active = 'false';
    const presetMarkup = Object.entries(PRESETS)
      .map(([id, preset]) => `<button class="bnv-preset" type="button" data-preset="${id}" aria-pressed="false">${preset.label}</button>`)
      .join('');
    root.innerHTML = `
      <button id="bnv-launcher" class="bnv-launcher" type="button" aria-label="Abrir BNXYUNG7 Volumen" aria-expanded="false" aria-controls="bnv-panel">
        <span class="bnv-launcher-ring" aria-hidden="true"></span>
        <span class="bnv-launcher-mark" aria-hidden="true">VOL</span>
        <span class="bnv-launcher-dot" aria-hidden="true"></span>
      </button>
      <section id="bnv-panel" class="bnv-panel" role="dialog" aria-label="BNXYUNG7 Música y Volumen" aria-hidden="true" tabindex="-1">
        <div class="bnv-panel-bg" aria-hidden="true">
          <span class="bnv-orb bnv-orb-a"></span>
          <span class="bnv-orb bnv-orb-b"></span>
          <span class="bnv-ring"></span>
          <span class="bnv-grid"></span>
          <span class="bnv-scan"></span>
        </div>
        <div class="bnv-inner">
          <header class="bnv-head">
            <div class="bnv-brand">
              <span class="bnv-logo" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5l4.5 3.5V6L7.5 9.5H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18.5 6.5a8 8 0 0 1 0 11"/></svg>
              </span>
              <div class="bnv-brand-text">
                <div class="bnv-title">BNXYUNG7</div>
                <div class="bnv-sub">MÚSICA / VOLUMEN · BETA 1.2.2</div>
              </div>
            </div>
            <button id="bnv-close" class="bnv-icon-btn" type="button" aria-label="Cerrar panel">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
          </header>

          <div class="bnv-live">
            <span class="bnv-live-dot" aria-hidden="true"></span>
            <span id="bnv-status" class="bnv-status" role="status" aria-live="polite">Pulsa play en la música</span>
            <span class="bnv-live-tag">EQ</span>
          </div>

          <div class="bnv-cards">
            <section class="bnv-card" id="bnv-card-boost" data-on="true">
              <div class="bnv-card-top">
                <span class="bnv-card-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 14V10M9 17V7M13 15V9M17 18V6M21 13v-2"/></svg>
                </span>
                <div class="bnv-card-copy">
                  <h3>Subir volumen</h3>
                  <p>YouTube Music, YouTube, Spotify y más. Hasta 800% con limitador.</p>
                </div>
                <button id="bnv-enabled" class="bnv-switch" type="button" role="switch" aria-checked="true" aria-label="Activar volumen extra"><span></span></button>
              </div>
              <div class="bnv-presets" id="bnv-presets" role="group" aria-label="Presets de volumen">
                ${presetMarkup}
              </div>
              <div class="bnv-control">
                <div class="bnv-control-head">
                  <label for="bnv-boost">Volumen</label>
                  <output id="bnv-boost-val" for="bnv-boost">180%</output>
                </div>
                <input id="bnv-boost" class="bnv-range" type="range" min="100" max="800" step="10" value="180">
              </div>
              <div class="bnv-control">
                <div class="bnv-control-head">
                  <label for="bnv-bass">Graves / Bass</label>
                  <output id="bnv-bass-val" for="bnv-bass">+2 dB</output>
                </div>
                <input id="bnv-bass" class="bnv-range" type="range" min="-6" max="12" step="1" value="2">
              </div>
              <div class="bnv-control">
                <div class="bnv-control-head">
                  <label for="bnv-treble">Agudos / Claridad</label>
                  <output id="bnv-treble-val" for="bnv-treble">+2 dB</output>
                </div>
                <input id="bnv-treble" class="bnv-range" type="range" min="-6" max="12" step="1" value="2">
              </div>
            </section>
          </div>

          <p class="bnv-note">Pulsa play en la música. El limitador protege tus oídos y evita distorsión. En reproductores con audio protegido por el sitio puede no aplicarse.</p>

          <footer class="bnv-foot">
            <span>100% local · sin servidores</span>
            <span class="bnv-sign">by BNXYUNG7</span>
          </footer>
        </div>
      </section>
    `;

    document.body.appendChild(root);

    const query = (selector) => root.querySelector(selector);
    const launcher = query('#bnv-launcher');
    const panel = query('#bnv-panel');
    const closeBtn = query('#bnv-close');
    const status = query('#bnv-status');
    const enabledBtn = query('#bnv-enabled');
    const card = query('#bnv-card-boost');
    const boost = query('#bnv-boost');
    const boostVal = query('#bnv-boost-val');
    const bass = query('#bnv-bass');
    const bassVal = query('#bnv-bass-val');
    const treble = query('#bnv-treble');
    const trebleVal = query('#bnv-treble-val');
    const presetButtons = Array.from(root.querySelectorAll('.bnv-preset'));

    els = {
      root,
      launcher,
      panel,
      closeBtn,
      status,
      enabledBtn,
      card,
      boost,
      boostVal,
      bass,
      bassVal,
      treble,
      trebleVal,
      presetButtons,
    };

    launcher.addEventListener('click', () => setOpen(!settings.open, true));
    closeBtn.addEventListener('click', () => {
      setOpen(false, false);
      try {
        launcher.focus({ preventScroll: true });
      } catch (_) {}
    });

    enabledBtn.addEventListener('click', () => {
      settings.enabled = !settings.enabled;
      if (settings.enabled) {
        if (ensureAudio()) attachAllMedia();
      }
      applyAll();
      render();
      updateStatus();
      persist();
    });

    presetButtons.forEach((button) => {
      button.addEventListener('click', () => applyPreset(button.dataset.preset));
    });

    boost.addEventListener('input', () => {
      const value = Number(boost.value);
      if (!Number.isFinite(value)) return;
      settings.boost = clamp(Math.round(value / 10) / 10, 1, 8);
      settings.preset = detectPreset(settings);
      applyAll();
      render();
      updateStatus();
      persist();
    });

    bass.addEventListener('input', () => {
      const value = Number(bass.value);
      if (!Number.isFinite(value)) return;
      settings.bass = clamp(Math.round(value), -6, 12);
      settings.preset = detectPreset(settings);
      applyAll();
      render();
      updateStatus();
      persist();
    });

    treble.addEventListener('input', () => {
      const value = Number(treble.value);
      if (!Number.isFinite(value)) return;
      settings.treble = clamp(Math.round(value), -6, 12);
      settings.preset = detectPreset(settings);
      applyAll();
      render();
      updateStatus();
      persist();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && settings.open) {
        setOpen(false, false);
        try {
          launcher.focus({ preventScroll: true });
        } catch (_) {}
      }
    });

    render();
    updateStatus();
  }

  function whenBodyReady() {
    return new Promise((resolve) => {
      if (document.body) {
        resolve();
        return;
      }
      document.addEventListener('DOMContentLoaded', () => resolve(), { once: true });
    });
  }

  if (storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
      const incoming = changes[STORAGE_KEY].newValue;
      if (!incoming) return;
      const next = sanitizeSettings(incoming);
      next.open = settings.open;
      settings = next;
      if (settings.enabled) {
        if (ensureAudio()) attachAllMedia();
      }
      applyAll();
      render();
      updateStatus();
    });
  }

  if (hasChrome && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!message || message.type !== 'bnx-music-status') return;
      sendResponse({
        supported: true,
        enabled: settings.enabled,
        attached: ctxNodes.size,
        active: Boolean(settings.enabled && ctx && ctx.state === 'running' && ctxNodes.size > 0),
        host: location.hostname,
      });
    });
  }

  (async () => {
    await loadSettings();
    await whenBodyReady();
    mountUI();
    const observer = new MutationObserver(() => {
      if (settings.enabled) scheduleScan();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    statusTimer = setInterval(() => {
      updateStatus();
    }, 1200);
  })();
})();
