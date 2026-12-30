(() => {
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
  const numberOr = (value, fallback, min, max) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? clamp(parsed, min, max) : fallback;
  };
  const boolOr = (source, key) => (typeof source[key] === 'boolean' ? source[key] : DEFAULTS[key]);

  function sanitize(input) {
    const source = input && typeof input === 'object' ? input : {};
    const presetRaw = typeof source.preset === 'string' ? source.preset : '';
    const preset = presetRaw === 'custom' || PRESETS[presetRaw] ? presetRaw : 'custom';
    return {
      version: SETTINGS_VERSION,
      open: boolOr(source, 'open'),
      enabled: boolOr(source, 'enabled'),
      preset,
      boost: clamp(Math.round(numberOr(source.boost, DEFAULTS.boost, 1,8) * 10) / 10, 1, 8),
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

  const params = new URLSearchParams(location.search);
  if (params.get('full') === '1') {
    document.body.dataset.view = 'tab';
  }

  const query = (selector) => document.querySelector(selector);
  const tabButtons = Array.from(document.querySelectorAll('.tab'));
  const panels = Array.from(document.querySelectorAll('.panel'));
  const presetWrap = query('#presets');
  const enabledBtn = query('#enabled');
  const boost = query('#boost');
  const boostVal = query('#boost-val');
  const bass = query('#bass');
  const bassVal = query('#bass-val');
  const treble = query('#treble');
  const trebleVal = query('#treble-val');
  const statusBox = query('.live');
  const statusDot = query('#status-dot');
  const statusText = query('#status-text');
  const siteBadge = query('#site-badge');
  const openTabBtn = query('#open-tab');
  const openDiscordBtn = query('#open-discord');

  let settings = { ...DEFAULTS };
  let saveTimer = null;

  const hasChrome = typeof chrome !== 'undefined' && chrome && chrome.runtime;
  const storage = hasChrome && chrome.storage && chrome.storage.local ? chrome.storage.local : null;

  function signed(value, unit) {
    const sign = value > 0 ? '+' : '';
    return `${sign}${value}${unit}`;
  }

  function setRangeFill(input, percent) {
    input.style.setProperty('--fill', `${clamp(percent, 0, 100)}%`);
  }

  function render() {
    enabledBtn.setAttribute('aria-checked', settings.enabled ? 'true' : 'false');
    presetWrap.querySelectorAll('.preset').forEach((button) => {
      const active = settings.preset === button.dataset.preset;
      button.dataset.active = active ? 'true' : 'false';
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const boostPercent = Math.round(settings.boost * 100);
    boost.value = String(boostPercent);
    setRangeFill(boost, ((boostPercent - 100) / 700) * 100);
    boostVal.textContent = `${boostPercent}%`;
    bass.value = String(settings.bass);
    setRangeFill(bass, ((settings.bass + 6) / 18) * 100);
    bassVal.textContent = signed(settings.bass, ' dB');
    treble.value = String(settings.treble);
    setRangeFill(treble, ((settings.treble + 6) / 18) * 100);
    trebleVal.textContent = signed(settings.treble, ' dB');
    [boost, bass, treble].forEach((input) => {
      input.disabled = !settings.enabled;
      input.closest('.control').dataset.disabled = settings.enabled ? 'false' : 'true';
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
    }, 80);
  }

  function load() {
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
          if (data && data[STORAGE_KEY]) settings = sanitize(data[STORAGE_KEY]);
          resolve();
        });
      } catch (_) {
        resolve();
      }
    });
  }

  function setStatus(active, text) {
    statusBox.dataset.active = active ? 'true' : 'false';
    if (statusText.textContent !== text) statusText.textContent = text;
    if (statusDot) statusDot.setAttribute('aria-hidden', 'true');
  }

  function refreshStatus() {
    if (!hasChrome || !chrome.tabs || !chrome.tabs.query) {
      setStatus(false, 'Abre YouTube o YouTube Music y pulsa play');
      return;
    }
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || typeof tab.id !== 'number') {
        setStatus(false, 'Abre YouTube o YouTube Music y pulsa play');
        return;
      }
      chrome.tabs.sendMessage(tab.id, { type: 'bnx-music-status' }, (response) => {
        const error = chrome.runtime.lastError;
        if (error || !response || !response.supported) {
          setStatus(false, 'Abre YouTube, YouTube Music o Spotify y pulsa play');
          return;
        }
        if (siteBadge) siteBadge.textContent = response.host.split('.').slice(-2, -1)[0]?.toUpperCase() || 'MÚSICA';
        if (!response.enabled) {
          setStatus(false, 'Volumen extra apagado');
        } else if (response.active) {
          setStatus(true, `Amplificando en ${response.host}`);
        } else if (response.attached > 0) {
          setStatus(false, `Conectado en ${response.host} · pulsa play o toca la página`);
        } else {
          setStatus(false, `Listo en ${response.host} · pulsa play para amplificar`);
        }
      });
    });
  }

  function switchTab(tabId) {
    tabButtons.forEach((button) => {
      const active = button.dataset.tab === tabId;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    panels.forEach((panel) => {
      panel.hidden = panel.id !== `panel-${tabId}`;
    });
    if (siteBadge) siteBadge.textContent = tabId === 'voice' ? 'VOZ' : 'MÚSICA';
    if (tabId === 'music') refreshStatus();
  }

  function applyPreset(id) {
    const preset = PRESETS[id];
    if (!preset) return;
    settings.preset = id;
    settings.enabled = true;
    settings.boost = preset.boost;
    settings.bass = preset.bass;
    settings.treble = preset.treble;
    render();
    persist();
    refreshStatus();
  }

  Object.entries(PRESETS).forEach(([id, preset]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'preset';
    button.dataset.preset = id;
    button.textContent = preset.label;
    button.addEventListener('click', () => applyPreset(id));
    presetWrap.appendChild(button);
  });

  tabButtons.forEach((button) => {
    button.addEventListener('click', () => switchTab(button.dataset.tab));
  });

  enabledBtn.addEventListener('click', () => {
    settings.enabled = !settings.enabled;
    render();
    persist();
    refreshStatus();
  });

  boost.addEventListener('input', () => {
    const value = Number(boost.value);
    if (!Number.isFinite(value)) return;
    settings.boost = clamp(Math.round(value / 10) / 10, 1, 8);
    settings.preset = detectPreset(settings);
    render();
    persist();
  });

  bass.addEventListener('input', () => {
    const value = Number(bass.value);
    if (!Number.isFinite(value)) return;
    settings.bass = clamp(Math.round(value), -6, 12);
    settings.preset = detectPreset(settings);
    render();
    persist();
  });

  treble.addEventListener('input', () => {
    const value = Number(treble.value);
    if (!Number.isFinite(value)) return;
    settings.treble = clamp(Math.round(value), -6, 12);
    settings.preset = detectPreset(settings);
    render();
    persist();
  });

  if (openTabBtn) {
    openTabBtn.addEventListener('click', () => {
      if (!hasChrome || !chrome.tabs || !chrome.tabs.create) return;
      chrome.tabs.create({ url: chrome.runtime.getURL('src/control.html?tab=music&full=1') });
    });
  }

  if (openDiscordBtn) {
    openDiscordBtn.addEventListener('click', () => {
      if (!hasChrome || !chrome.tabs || !chrome.tabs.create) return;
      chrome.tabs.create({ url: 'https://discord.com/channels/@me' });
    });
  }

  if (storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
      const next = sanitize(changes[STORAGE_KEY].newValue);
      settings = next;
      render();
      refreshStatus();
    });
  }

  (async () => {
    await load();
    render();
    switchTab(params.get('tab') === 'voice' ? 'voice' : 'music');
  })();
})();
