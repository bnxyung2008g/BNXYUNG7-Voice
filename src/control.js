(() => {
  const STORAGE_KEY = 'bnxyung7MusicSettings';
  const SETTINGS_VERSION = 3;

  const PRESETS = {
    normal: { label: 'Normal', boost: 1, bass: 0, mid: 0, treble: 0, saturation: 0, chip: 0, dobleTono: 0 },
    fuerte: { label: 'Fuerte', boost: 2.2, bass: 3, mid: 0, treble: 3, saturation: 0.08, chip: 0, dobleTono: 0.05 },
    maximo: { label: 'Máximo', boost: 4.5, bass: 5, mid: 0, treble: 5, saturation: 0.15, chip: 0, dobleTono: 0.1 },
    ultra: { label: 'Ultra', boost: 7, bass: 6, mid: 0, treble: 6, saturation: 0.25, chip: 0, dobleTono: 0.15 },
    sistema: { label: 'Sistema', boost: 10, bass: 7, mid: 1, treble: 7, saturation: 0.35, chip: 0, dobleTono: 0.2 },
    bass: { label: 'Bass', boost: 3, bass: 12, mid: -2, treble: 2, saturation: 0.1, chip: 0, dobleTono: 0.1 },
    voz: { label: 'Voz', boost: 3, bass: -2, mid: 2, treble: 8, saturation: 0.05, chip: 0, dobleTono: 0 },
    duro: { label: 'Duro', boost: 9, bass: 8, mid: 1, treble: 7, saturation: 0.7, chip: 0, dobleTono: 0.15 },
    saturado: { label: 'Saturado', boost: 12, bass: 9, mid: 0, treble: 8, saturation: 0.95, chip: 0.15, dobleTono: 0.2 },
    chip: { label: 'Chip', boost: 7, bass: 4, mid: 0, treble: 9, saturation: 0.4, chip: 0.9, dobleTono: 0 },
    doble: { label: 'Doble tono', boost: 6, bass: 6, mid: 0, treble: 6, saturation: 0.2, chip: 0, dobleTono: 0.8 },
    fiesta: { label: 'Fiesta', boost: 14, bass: 10, mid: 1, treble: 8, saturation: 0.6, chip: 0.1, dobleTono: 0.6 },
  };

  const DEFAULTS = Object.freeze({
    version: SETTINGS_VERSION,
    open: false,
    enabled: true,
    preset: 'fuerte',
    boost: 2.2,
    bass: 3,
    mid: 0,
    treble: 3,
    saturation: 0.08,
    chip: 0,
    dobleTono: 0.05,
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
      boost: clamp(Math.round(numberOr(source.boost, DEFAULTS.boost, 1, 20) * 10) / 10, 1, 20),
      bass: clamp(Math.round(numberOr(source.bass, DEFAULTS.bass, -6, 18)), -6, 18),
      mid: clamp(Math.round(numberOr(source.mid, DEFAULTS.mid, -12, 12)), -12, 12),
      treble: clamp(Math.round(numberOr(source.treble, DEFAULTS.treble, -6, 18)), -6, 18),
      saturation: clamp(Math.round(numberOr(source.saturation, DEFAULTS.saturation, 0, 1) * 100) / 100, 0, 1),
      chip: clamp(Math.round(numberOr(source.chip, DEFAULTS.chip, 0, 1) * 100) / 100, 0, 1),
      dobleTono: clamp(Math.round(numberOr(source.dobleTono, DEFAULTS.dobleTono, 0, 1) * 100) / 100, 0, 1),
    };
  }

  function detectPreset(current) {
    for (const [id, preset] of Object.entries(PRESETS)) {
      if (
        Math.abs(current.boost - preset.boost) < 0.05 &&
        Math.abs(current.bass - preset.bass) < 0.5 &&
        Math.abs(current.mid - preset.mid) < 0.5 &&
        Math.abs(current.treble - preset.treble) < 0.5 &&
        Math.abs(current.saturation - preset.saturation) < 0.02 &&
        Math.abs(current.chip - preset.chip) < 0.02 &&
        Math.abs(current.dobleTono - preset.dobleTono) < 0.02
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
  const mid = query('#mid');
  const midVal = query('#mid-val');
  const treble = query('#treble');
  const trebleVal = query('#treble-val');
  const saturation = query('#saturation');
  const saturationVal = query('#saturation-val');
  const chip = query('#chip');
  const chipVal = query('#chip-val');
  const dobleTono = query('#doble');
  const dobleTonoVal = query('#doble-val');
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
    setRangeFill(boost, ((boostPercent - 100) / 1900) * 100);
    boostVal.textContent = `${boostPercent}%`;
    bass.value = String(settings.bass);
    setRangeFill(bass, ((settings.bass + 6) / 24) * 100);
    bassVal.textContent = signed(settings.bass, ' dB');
    mid.value = String(settings.mid);
    setRangeFill(mid, ((settings.mid + 12) / 24) * 100);
    midVal.textContent = signed(settings.mid, ' dB');
    treble.value = String(settings.treble);
    setRangeFill(treble, ((settings.treble + 6) / 24) * 100);
    trebleVal.textContent = signed(settings.treble, ' dB');
    const satPercent = Math.round(settings.saturation * 100);
    saturation.value = String(satPercent);
    setRangeFill(saturation, satPercent);
    saturationVal.textContent = `${satPercent}%`;
    const chipPercent = Math.round(settings.chip * 100);
    chip.value = String(chipPercent);
    setRangeFill(chip, chipPercent);
    chipVal.textContent = `${chipPercent}%`;
    const doblePercent = Math.round(settings.dobleTono * 100);
    dobleTono.value = String(doblePercent);
    setRangeFill(dobleTono, doblePercent);
    dobleTonoVal.textContent = `${doblePercent}%`;
    [boost, bass, mid, treble, saturation, chip, dobleTono].forEach((input) => {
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
    settings.mid = preset.mid;
    settings.treble = preset.treble;
    settings.saturation = preset.saturation;
    settings.chip = preset.chip;
    settings.dobleTono = preset.dobleTono;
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
    settings.boost = clamp(Math.round(value / 10) / 10, 1, 20);
    settings.preset = detectPreset(settings);
    render();
    persist();
  });

  bass.addEventListener('input', () => {
    const value = Number(bass.value);
    if (!Number.isFinite(value)) return;
    settings.bass = clamp(Math.round(value), -6, 18);
    settings.preset = detectPreset(settings);
    render();
    persist();
  });

  mid.addEventListener('input', () => {
    const value = Number(mid.value);
    if (!Number.isFinite(value)) return;
    settings.mid = clamp(Math.round(value), -12, 12);
    settings.preset = detectPreset(settings);
    render();
    persist();
  });

  treble.addEventListener('input', () => {
    const value = Number(treble.value);
    if (!Number.isFinite(value)) return;
    settings.treble = clamp(Math.round(value), -6, 18);
    settings.preset = detectPreset(settings);
    render();
    persist();
  });

  function bindEffectSlider(input, key) {
    input.addEventListener('input', () => {
      const value = Number(input.value);
      if (!Number.isFinite(value)) return;
      settings[key] = clamp(Math.round(value) / 100, 0, 1);
      settings.preset = detectPreset(settings);
      render();
      persist();
    });
  }

  bindEffectSlider(saturation, 'saturation');
  bindEffectSlider(chip, 'chip');
  bindEffectSlider(dobleTono, 'dobleTono');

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
