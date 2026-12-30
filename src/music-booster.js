(() => {
  if (window.__BNX_MUSIC_BOOSTER__) return;
  window.__BNX_MUSIC_BOOSTER__ = true;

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

  const SOFT_CLIP_CURVE = (() => {
    const size = 2048;
    const curve = new Float32Array(size);
    const threshold = 0.8;
    const span = 1 - threshold;
    const norm = Math.tanh(2.2);
    for (let i = 0; i < size; i += 1) {
      const x = (i / (size - 1)) * 2 - 1;
      const magnitude = Math.abs(x);
      if (magnitude <= threshold) {
        curve[i] = x;
      } else {
        const y = threshold + span * (Math.tanh(((magnitude - threshold) / span) * 2.2) / norm);
        curve[i] = x < 0 ? -y : y;
      }
    }
    return curve;
  })();

  const SAT_CURVE = (() => {
    const size = 2048;
    const curve = new Float32Array(size);
    const k = 2.2;
    const norm = Math.tanh(k);
    for (let i = 0; i < size; i += 1) {
      const x = (i / (size - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * k) / norm;
    }
    return curve;
  })();

  const CHIP_CURVE = (() => {
    const size = 2048;
    const curve = new Float32Array(size);
    const steps = 12;
    for (let i = 0; i < size; i += 1) {
      const x = (i / (size - 1)) * 2 - 1;
      curve[i] = Math.round(x * steps) / steps;
    }
    return curve;
  })();

  function applyEntry(entry) {
    if (!ctx) return;
    const on = settings.enabled;
    setParam(entry.preGain.gain, on ? settings.boost : 1);
    setParam(entry.bass.gain, on ? settings.bass : 0);
    setParam(entry.mid.gain, on ? settings.mid : 0);
    setParam(entry.treble.gain, on ? settings.treble : 0);
    setParam(entry.satDrive.gain, on ? 1 + settings.saturation * 6 : 1);
    setParam(entry.satWet.gain, on ? settings.saturation * 0.6 : 0);
    setParam(entry.chipWet.gain, on ? settings.chip * 0.95 : 0);
    setParam(entry.chorusWet.gain, on ? settings.dobleTono * 0.7 : 0);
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
      const mid = ctx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1000;
      mid.Q.value = 1;
      const treble = ctx.createBiquadFilter();
      treble.type = 'highshelf';
      treble.frequency.value = 5500;

      const satDrive = ctx.createGain();
      const satShaper = ctx.createWaveShaper();
      satShaper.curve = SAT_CURVE;
      satShaper.oversample = '2x';
      const satWet = ctx.createGain();
      satWet.gain.value = 0;
      const mixSat = ctx.createGain();

      const chipShaper = ctx.createWaveShaper();
      chipShaper.curve = CHIP_CURVE;
      chipShaper.oversample = 'none';
      const chipWet = ctx.createGain();
      chipWet.gain.value = 0;
      const mixChip = ctx.createGain();

      const chorusDelay = ctx.createDelay(0.08);
      chorusDelay.delayTime.value = 0.017;
      const chorusWet = ctx.createGain();
      chorusWet.gain.value = 0;
      const chorusLfo = ctx.createOscillator();
      chorusLfo.type = 'sine';
      chorusLfo.frequency.value = 0.55;
      const chorusLfoGain = ctx.createGain();
      chorusLfoGain.gain.value = 0.0035;
      chorusLfo.connect(chorusLfoGain);
      chorusLfoGain.connect(chorusDelay.delayTime);
      chorusLfo.start();
      const mixChorus = ctx.createGain();

      const finalMax = ctx.createWaveShaper();
      finalMax.curve = SOFT_CLIP_CURVE;
      finalMax.oversample = '2x';
      const output = ctx.createGain();
      output.gain.value = 1;

      source.connect(preGain);
      preGain.connect(bass);
      bass.connect(mid);
      mid.connect(treble);
      treble.connect(mixSat);
      treble.connect(satDrive);
      satDrive.connect(satShaper);
      satShaper.connect(satWet);
      satWet.connect(mixSat);
      mixSat.connect(mixChip);
      mixSat.connect(chipShaper);
      chipShaper.connect(chipWet);
      chipWet.connect(mixChip);
      mixChip.connect(mixChorus);
      mixChip.connect(chorusDelay);
      chorusDelay.connect(chorusWet);
      chorusWet.connect(mixChorus);
      mixChorus.connect(finalMax);
      finalMax.connect(output);
      output.connect(ctx.destination);

      const entry = {
        source,
        preGain,
        bass,
        mid,
        treble,
        satDrive,
        satShaper,
        satWet,
        mixSat,
        chipShaper,
        chipWet,
        mixChip,
        chorusDelay,
        chorusWet,
        chorusLfo,
        chorusLfoGain,
        mixChorus,
        finalMax,
        output,
      };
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

  function disconnectEntry(entry) {
    try {
      entry.chorusLfo.stop();
    } catch (_) {}
    Object.keys(entry).forEach((key) => {
      const node = entry[key];
      if (node && typeof node.disconnect === 'function') {
        try {
          node.disconnect();
        } catch (_) {}
      }
    });
  }

  function pruneDetached() {
    ctxNodes.forEach((entry, el) => {
      if (el.isConnected) return;
      disconnectEntry(entry);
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
    els.mid.disabled = !settings.enabled;
    els.treble.disabled = !settings.enabled;
    els.saturation.disabled = !settings.enabled;
    els.chip.disabled = !settings.enabled;
    els.dobleTono.disabled = !settings.enabled;
    els.boost.value = String(boostPercent);
    els.boost.style.setProperty('--fill', `${((boostPercent - 100) / 1900) * 100}%`);
    els.boostVal.textContent = `${boostPercent}%`;
    els.bass.value = String(settings.bass);
    els.bass.style.setProperty('--fill', `${((settings.bass + 6) / 24) * 100}%`);
    els.bassVal.textContent = signed(settings.bass, ' dB');
    els.mid.value = String(settings.mid);
    els.mid.style.setProperty('--fill', `${((settings.mid + 12) / 24) * 100}%`);
    els.midVal.textContent = signed(settings.mid, ' dB');
    els.treble.value = String(settings.treble);
    els.treble.style.setProperty('--fill', `${((settings.treble + 6) / 24) * 100}%`);
    els.trebleVal.textContent = signed(settings.treble, ' dB');
    const satPercent = Math.round(settings.saturation * 100);
    els.saturation.value = String(satPercent);
    els.saturation.style.setProperty('--fill', `${satPercent}%`);
    els.saturationVal.textContent = `${satPercent}%`;
    const chipPercent = Math.round(settings.chip * 100);
    els.chip.value = String(chipPercent);
    els.chip.style.setProperty('--fill', `${chipPercent}%`);
    els.chipVal.textContent = `${chipPercent}%`;
    const doblePercent = Math.round(settings.dobleTono * 100);
    els.dobleTono.value = String(doblePercent);
    els.dobleTono.style.setProperty('--fill', `${doblePercent}%`);
    els.dobleTonoVal.textContent = `${doblePercent}%`;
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
    settings.mid = preset.mid;
    settings.treble = preset.treble;
    settings.saturation = preset.saturation;
    settings.chip = preset.chip;
    settings.dobleTono = preset.dobleTono;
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
                <div class="bnv-sub">MÚSICA / CAJÓN · BETA 1.3.0</div>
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

          <div class="bnv-hero" aria-hidden="true">
            <svg class="bnx-car" viewBox="0 0 300 118" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M10 106h280" stroke="rgba(255,255,255,.2)" stroke-width="2" stroke-linecap="round"/>
              <path class="bn-car-line l1" d="M2 70h22" stroke="rgba(255,255,255,.55)" stroke-width="2.4" stroke-linecap="round"/>
              <path class="bn-car-line l2" d="M-2 84h14" stroke="rgba(255,255,255,.32)" stroke-width="2.4" stroke-linecap="round"/>
              <path class="bn-car-wave w1" d="M236 54c9 9 9 27 0 36" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>
              <path class="bn-car-wave w2" d="M250 44c15 14 15 42 0 56" stroke="rgba(255,255,255,.7)" stroke-width="2.6" stroke-linecap="round"/>
              <path class="bn-car-wave w3" d="M264 34c21 19 21 57 0 76" stroke="rgba(255,255,255,.42)" stroke-width="2.6" stroke-linecap="round"/>
              <g class="bn-car-eq">
                <rect x="186" y="24" width="4" height="22" rx="2" fill="#fff"/>
                <rect x="193" y="18" width="4" height="28" rx="2" fill="#fff"/>
                <rect x="200" y="28" width="4" height="18" rx="2" fill="#fff"/>
                <rect x="207" y="14" width="4" height="32" rx="2" fill="#fff"/>
                <rect x="214" y="26" width="4" height="20" rx="2" fill="#fff"/>
              </g>
              <path d="M22 96c-5 0-9-4-9-9V70c0-5 4-9 9-10l22-4 16-13c5-4 11-6 17-6h56c6 0 12 3 16 7l16 14 28 4c8 1 13 7 13 15v10c0 4-3 9-9 9H22z" fill="#fff"/>
              <path d="M62 54l12-10c3-3 7-4 11-4h22v14H62z" fill="#0a0a0d"/>
              <path d="M113 40h30c4 0 8 2 11 5l11 9h-52V40z" fill="#0a0a0d"/>
              <path d="M104 52h12M154 52h12" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
              <g class="bn-car-bocina">
                <rect x="96" y="12" width="78" height="38" rx="9" fill="#0a0a0d" stroke="#fff" stroke-width="2.5"/>
                <circle cx="119" cy="31" r="13" fill="#17171d" stroke="#fff" stroke-width="2.5"/>
                <circle cx="119" cy="31" r="6" fill="#fff"/>
                <circle cx="119" cy="31" r="2.4" fill="#0a0a0d"/>
                <circle cx="153" cy="25" r="6" fill="#17171d" stroke="#fff" stroke-width="2.2"/>
                <circle cx="146" cy="38" r="3" fill="#fff"/>
                <rect x="160" y="33" width="8" height="9" rx="2" fill="#fff"/>
              </g>
              <circle cx="84" cy="96" r="15" fill="#0a0a0d" stroke="#fff" stroke-width="4"/>
              <circle cx="84" cy="96" r="6" fill="#fff"/>
              <circle cx="204" cy="96" r="15" fill="#0a0a0d" stroke="#fff" stroke-width="4"/>
              <circle cx="204" cy="96" r="6" fill="#fff"/>
              <rect x="258" y="68" width="8" height="6" rx="3" fill="#0a0a0d"/>
            </svg>
            <div class="bnv-hero-copy">
              <strong>CAJÓN DE MÚSICA</strong>
              <span>Carro con bocina: sube, satura, chipea y dobla el tono.</span>
            </div>
          </div>

          <div class="bnv-cards">
            <section class="bnv-card" id="bnv-card-boost" data-on="true">
              <div class="bnv-card-top">
                <span class="bnv-card-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 14V10M9 17V7M13 15V9M17 18V6M21 13v-2"/></svg>
                </span>
                <div class="bnv-card-copy">
                  <h3>Subir volumen</h3>
                  <p>YouTube Music, YouTube, Spotify y más. Hasta 2000%, sin límite de volumen.</p>
                </div>
                <button id="bnv-enabled" class="bnv-switch" type="button" role="switch" aria-checked="true" aria-label="Activar volumen extra"><span></span></button>
              </div>
              <div class="bnv-presets" id="bnv-presets" role="group" aria-label="Presets de volumen">
                ${presetMarkup}
              </div>
              <div class="bnv-control">
                <div class="bnv-control-head">
                  <label for="bnv-boost">Volumen</label>
                  <output id="bnv-boost-val" for="bnv-boost">220%</output>
                </div>
                <input id="bnv-boost" class="bnv-range" type="range" min="100" max="2000" step="10" value="220">
              </div>
              <div class="bnv-control">
                <div class="bnv-control-head">
                  <label for="bnv-bass">Graves / Bass</label>
                  <output id="bnv-bass-val" for="bnv-bass">+3 dB</output>
                </div>
                <input id="bnv-bass" class="bnv-range" type="range" min="-6" max="18" step="1" value="3">
              </div>
              <div class="bnv-control">
                <div class="bnv-control-head">
                  <label for="bnv-mid">Medios</label>
                  <output id="bnv-mid-val" for="bnv-mid">0 dB</output>
                </div>
                <input id="bnv-mid" class="bnv-range" type="range" min="-12" max="12" step="1" value="0">
              </div>
              <div class="bnv-control">
                <div class="bnv-control-head">
                  <label for="bnv-treble">Agudos / Claridad</label>
                  <output id="bnv-treble-val" for="bnv-treble">+3 dB</output>
                </div>
                <input id="bnv-treble" class="bnv-range" type="range" min="-6" max="18" step="1" value="3">
              </div>
            </section>

            <section class="bnv-card" id="bnv-card-fx" data-on="true">
              <div class="bnv-card-top">
                <span class="bnv-card-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>
                </span>
                <div class="bnv-card-copy">
                  <h3>Efectos del cajón</h3>
                  <p>Saturación duro, chip 8-bit y doble tono para escuchar la música más dura.</p>
                </div>
              </div>
              <div class="bnv-control">
                <div class="bnv-control-head">
                  <label for="bnv-saturation">Saturación / Duro</label>
                  <output id="bnv-saturation-val" for="bnv-saturation">8%</output>
                </div>
                <input id="bnv-saturation" class="bnv-range" type="range" min="0" max="100" step="1" value="8">
              </div>
              <div class="bnv-control">
                <div class="bnv-control-head">
                  <label for="bnv-chip">Chip / 8-bit</label>
                  <output id="bnv-chip-val" for="bnv-chip">0%</output>
                </div>
                <input id="bnv-chip" class="bnv-range" type="range" min="0" max="100" step="1" value="0">
              </div>
              <div class="bnv-control">
                <div class="bnv-control-head">
                  <label for="bnv-doble">Doble tono</label>
                  <output id="bnv-doble-val" for="bnv-doble">5%</output>
                </div>
                <input id="bnv-doble" class="bnv-range" type="range" min="0" max="100" step="1" value="5">
              </div>
            </section>
          </div>

          <p class="bnv-note">Pulsa play en la música. Sin límite de volumen: sube hasta 2000% con maximizador suave que protege tus oídos sin bajar el volumen. En reproductores con audio protegido por el sitio puede no aplicarse.</p>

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
    const mid = query('#bnv-mid');
    const midVal = query('#bnv-mid-val');
    const saturation = query('#bnv-saturation');
    const saturationVal = query('#bnv-saturation-val');
    const chip = query('#bnv-chip');
    const chipVal = query('#bnv-chip-val');
    const dobleTono = query('#bnv-doble');
    const dobleTonoVal = query('#bnv-doble-val');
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
      mid,
      midVal,
      saturation,
      saturationVal,
      chip,
      chipVal,
      dobleTono,
      dobleTonoVal,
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
      settings.boost = clamp(Math.round(value / 10) / 10, 1, 20);
      settings.preset = detectPreset(settings);
      applyAll();
      render();
      updateStatus();
      persist();
    });

    bass.addEventListener('input', () => {
      const value = Number(bass.value);
      if (!Number.isFinite(value)) return;
      settings.bass = clamp(Math.round(value), -6, 18);
      settings.preset = detectPreset(settings);
      applyAll();
      render();
      updateStatus();
      persist();
    });

    mid.addEventListener('input', () => {
      const value = Number(mid.value);
      if (!Number.isFinite(value)) return;
      settings.mid = clamp(Math.round(value), -12, 12);
      settings.preset = detectPreset(settings);
      applyAll();
      render();
      updateStatus();
      persist();
    });

    treble.addEventListener('input', () => {
      const value = Number(treble.value);
      if (!Number.isFinite(value)) return;
      settings.treble = clamp(Math.round(value), -6, 18);
      settings.preset = detectPreset(settings);
      applyAll();
      render();
      updateStatus();
      persist();
    });

    saturation.addEventListener('input', () => {
      const value = Number(saturation.value);
      if (!Number.isFinite(value)) return;
      settings.saturation = clamp(Math.round(value) / 100, 0, 1);
      settings.preset = detectPreset(settings);
      applyAll();
      render();
      updateStatus();
      persist();
    });

    chip.addEventListener('input', () => {
      const value = Number(chip.value);
      if (!Number.isFinite(value)) return;
      settings.chip = clamp(Math.round(value) / 100, 0, 1);
      settings.preset = detectPreset(settings);
      applyAll();
      render();
      updateStatus();
      persist();
    });

    dobleTono.addEventListener('input', () => {
      const value = Number(dobleTono.value);
      if (!Number.isFinite(value)) return;
      settings.dobleTono = clamp(Math.round(value) / 100, 0, 1);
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
