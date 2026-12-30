(() => {
  if (window.__BNX_VOICE_UI__) return;
  window.__BNX_VOICE_UI__ = true;

  const UI_SOURCE = 'bnxyung7-voice-ui';
  const PAGE_SOURCE = 'bnxyung7-voice-page';
  const STORAGE_KEY = 'bnxyung7VoiceSettings';
  const SETTINGS_VERSION = 5;
  const MAX_AUDIO_BYTES = 80 * 1024 * 1024;

  const PRESETS = {
    mujer100: {
      label: 'Mujer 100%',
      hint: 'Tono y resonancia femenina completa',
      semitones: 7,
      formant: 1.3,
      body: -3.5,
      brightness: 5,
      hardness: 0.55,
      double: false,
      voiceVolume: 2.2,
      compression: 0.6,
      inputBoost: 1.5,
      saturation: 0.45,
      bassBoost: 1.5,
      clarity: 3,
      autoLevel: true,
    },
    mujerFull: {
      label: 'Mujer Full',
      hint: 'Doble voz y formante alta, suena más llena',
      semitones: 7.5,
      formant: 1.38,
      body: -3,
      brightness: 6,
      hardness: 0.7,
      double: true,
      voiceVolume: 2.5,
      compression: 0.7,
      inputBoost: 1.6,
      saturation: 0.55,
      bassBoost: 2,
      clarity: 3.5,
      autoLevel: true,
    },
    mujerDura: {
      label: 'Mujer Dura',
      hint: 'Voz firme con más fuerza y presencia',
      semitones: 5.5,
      formant: 1.24,
      body: -1.5,
      brightness: 7,
      hardness: 0.9,
      double: false,
      voiceVolume: 3.4,
      compression: 0.85,
      inputBoost: 1.9,
      saturation: 0.75,
      bassBoost: 3,
      clarity: 4.5,
      autoLevel: true,
    },
    duraMax: {
      label: 'Dura Max',
      hint: 'Máxima fuerza, cuerpo y presencia',
      semitones: 5,
      formant: 1.28,
      body: 0.5,
      brightness: 9,
      hardness: 1,
      double: false,
      voiceVolume: 4.6,
      compression: 0.95,
      inputBoost: 2.2,
      saturation: 0.9,
      bassBoost: 4,
      clarity: 5,
      autoLevel: true,
    },
    duraBeta: {
      label: 'Dura Beta',
      hint: 'Beta: voz dura con volumen alto y potencia',
      semitones: 5,
      formant: 1.26,
      body: 0.5,
      brightness: 9.5,
      hardness: 1,
      double: false,
      voiceVolume: 5.6,
      compression: 1,
      inputBoost: 2.4,
      saturation: 0.95,
      bassBoost: 4,
      clarity: 5.5,
      autoLevel: true,
    },
    loudMax: {
      label: 'Loud Max',
      hint: 'Máximo volumen y potencia para que te oigan duro',
      semitones: 5.5,
      formant: 1.28,
      body: 0.5,
      brightness: 10,
      hardness: 1,
      double: false,
      voiceVolume: 7.5,
      compression: 1,
      inputBoost: 2.8,
      saturation: 1,
      bassBoost: 5,
      clarity: 6,
      autoLevel: true,
    },
    mujerSuave: {
      label: 'Suave',
      hint: 'Femenina natural y aireada',
      semitones: 6.5,
      formant: 1.24,
      body: -4,
      brightness: 3.5,
      hardness: 0.25,
      double: false,
      voiceVolume: 1.5,
      compression: 0.35,
      inputBoost: 1.2,
      saturation: 0.15,
      bassBoost: 0,
      clarity: 2,
      autoLevel: false,
    },
    chica: {
      label: 'Chica',
      hint: 'Aguda y brillante',
      semitones: 8.5,
      formant: 1.36,
      body: -5,
      brightness: 7,
      hardness: 0.45,
      double: false,
      voiceVolume: 1.7,
      compression: 0.5,
      inputBoost: 1.3,
      saturation: 0.35,
      bassBoost: -1,
      clarity: 4,
      autoLevel: true,
    },
    natural: {
      label: 'Natural',
      hint: 'Cambio sutil',
      semitones: 4.5,
      formant: 1.12,
      body: -2,
      brightness: 2,
      hardness: 0.25,
      double: false,
      voiceVolume: 1.3,
      compression: 0.3,
      inputBoost: 1.1,
      saturation: 0.15,
      bassBoost: 0,
      clarity: 1.5,
      autoLevel: false,
    },
  };

  const DEFAULTS = Object.freeze({
    version: SETTINGS_VERSION,
    open: true,
    preset: 'mujer100',
    female: true,
    semitones: PRESETS.mujer100.semitones,
    formant: PRESETS.mujer100.formant,
    body: PRESETS.mujer100.body,
    brightness: PRESETS.mujer100.brightness,
    hardness: PRESETS.mujer100.hardness,
    voiceVolume: PRESETS.mujer100.voiceVolume,
    compression: PRESETS.mujer100.compression,
    inputBoost: PRESETS.mujer100.inputBoost,
    saturation: PRESETS.mujer100.saturation,
    bassBoost: PRESETS.mujer100.bassBoost,
    clarity: PRESETS.mujer100.clarity,
    autoLevel: PRESETS.mujer100.autoLevel,
    gateEnabled: true,
    double: PRESETS.mujer100.double,
    monitor: false,
    boost: 2.2,
    audioVolume: 1,
    audioLoop: true,
    audioPlaying: false,
  });

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const hasChrome = typeof chrome !== 'undefined' && chrome && chrome.runtime;
  const storage = hasChrome && chrome.storage && chrome.storage.local ? chrome.storage.local : null;

  let settings = { ...DEFAULTS };
  let pageStatus = { active: false, error: null, audioReady: false };
  let audioName = '';
  let audioPlaying = false;
  let audioMessage = '';
  let workletSource = null;
  let els = null;
  let saveTimer = null;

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
    const presetSource = PRESETS[preset] || PRESETS.mujer100;
    const fallbackVoiceVolume = presetSource.voiceVolume ?? DEFAULTS.voiceVolume;
    const fallbackCompression = presetSource.compression ?? DEFAULTS.compression;
    const fallbackInput = presetSource.inputBoost ?? DEFAULTS.inputBoost;
    const fallbackSaturation = presetSource.saturation ?? DEFAULTS.saturation;
    const fallbackBass = presetSource.bassBoost ?? DEFAULTS.bassBoost;
    const fallbackClarity = presetSource.clarity ?? DEFAULTS.clarity;
    return {
      version: SETTINGS_VERSION,
      open: boolOr(source, 'open'),
      preset,
      female: boolOr(source, 'female'),
      semitones: clamp(Math.round(numberOr(source.semitones, DEFAULTS.semitones, 0, 12) * 2) / 2, 0, 12),
      formant: clamp(Math.round(numberOr(source.formant, DEFAULTS.formant, 0.85, 1.5) * 100) / 100, 0.85, 1.5),
      body: clamp(Math.round(numberOr(source.body, DEFAULTS.body, -8, 5) * 2) / 2, -8, 5),
      brightness: clamp(Math.round(numberOr(source.brightness, DEFAULTS.brightness, -6, 14) * 2) / 2, -6, 14),
      hardness: clamp(Math.round(numberOr(source.hardness, DEFAULTS.hardness, 0, 1) * 100) / 100, 0, 1),
      voiceVolume: clamp(Math.round(numberOr(source.voiceVolume, fallbackVoiceVolume, 0.5, 8) * 100) / 100, 0.5, 8),
      compression: clamp(Math.round(numberOr(source.compression, fallbackCompression, 0, 1) * 100) / 100, 0, 1),
      inputBoost: clamp(Math.round(numberOr(source.inputBoost, fallbackInput, 1, 4) * 100) / 100, 1, 4),
      saturation: clamp(Math.round(numberOr(source.saturation, fallbackSaturation, 0, 1) * 100) / 100, 0, 1),
      bassBoost: clamp(Math.round(numberOr(source.bassBoost, fallbackBass, -6, 12) * 2) / 2, -6, 12),
      clarity: clamp(Math.round(numberOr(source.clarity, fallbackClarity, -6, 12) * 2) / 2, -6, 12),
      autoLevel: typeof source.autoLevel === 'boolean' ? source.autoLevel : presetSource.autoLevel ?? DEFAULTS.autoLevel,
      gateEnabled: typeof source.gateEnabled === 'boolean' ? source.gateEnabled : DEFAULTS.gateEnabled,
      double: boolOr(source, 'double'),
      monitor: boolOr(source, 'monitor'),
      boost: clamp(Math.round(numberOr(source.boost, DEFAULTS.boost, 0.5, 5) * 100) / 100, 0.5, 5),
      audioVolume: clamp(Math.round(numberOr(source.audioVolume, DEFAULTS.audioVolume, 0, 3) * 100) / 100, 0, 3),
      audioLoop: boolOr(source, 'audioLoop'),
      audioPlaying: false,
    };
  }

  function detectPreset(current) {
    for (const [id, preset] of Object.entries(PRESETS)) {
      if (
        Math.abs(current.semitones - preset.semitones) < 0.01 &&
        Math.abs(current.formant - preset.formant) < 0.005 &&
        Math.abs(current.body - preset.body) < 0.01 &&
        Math.abs(current.brightness - preset.brightness) < 0.01 &&
        Math.abs(current.hardness - preset.hardness) < 0.005 &&
        Math.abs(current.voiceVolume - preset.voiceVolume) < 0.01 &&
        Math.abs(current.compression - preset.compression) < 0.005 &&
        Math.abs(current.inputBoost - preset.inputBoost) < 0.01 &&
        Math.abs(current.saturation - preset.saturation) < 0.005 &&
        Math.abs(current.bassBoost - preset.bassBoost) < 0.01 &&
        Math.abs(current.clarity - preset.clarity) < 0.01 &&
        Boolean(current.autoLevel) === Boolean(preset.autoLevel) &&
        Boolean(current.double) === Boolean(preset.double)
      ) {
        return id;
      }
    }
    return 'custom';
  }

  function sendConfig(includeSource) {
    const payload = {
      source: UI_SOURCE,
      type: 'config',
      settings: {
        female: settings.female,
        semitones: settings.semitones,
        formant: settings.formant,
        body: settings.body,
        brightness: settings.brightness,
        hardness: settings.hardness,
        voiceVolume: settings.voiceVolume,
        compression: settings.compression,
        inputBoost: settings.inputBoost,
        saturation: settings.saturation,
        bassBoost: settings.bassBoost,
        clarity: settings.clarity,
        autoLevel: settings.autoLevel,
        gateEnabled: settings.gateEnabled,
        double: settings.double,
        monitor: settings.monitor,
        boost: settings.boost,
        audioVolume: settings.audioVolume,
        audioLoop: settings.audioLoop,
        audioPlaying,
      },
    };
    if (includeSource) payload.workletSource = workletSource || null;
    window.postMessage(payload, '*');
  }

  function sendUiState() {
    window.postMessage(
      {
        source: UI_SOURCE,
        type: 'ui',
        active: settings.open,
      },
      '*'
    );
  }

  function sendAudioLoad(buffer, name) {
    window.postMessage(
      {
        source: UI_SOURCE,
        type: 'audio-load',
        name,
        buffer,
      },
      '*',
      [buffer]
    );
  }

  function sendAudioClear() {
    window.postMessage({ source: UI_SOURCE, type: 'audio-clear' }, '*');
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
          if (stored && stored.version === SETTINGS_VERSION) settings = sanitizeSettings(stored);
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
        const stored = { ...settings, version: SETTINGS_VERSION, audioPlaying: false };
        storage.set({ [STORAGE_KEY]: stored }, () => {
          try {
            void chrome.runtime.lastError;
          } catch (_) {}
        });
      } catch (_) {}
    }, 160);
  }

  function requestWorkletSource() {
    return new Promise((resolve) => {
      if (!hasChrome || typeof chrome.runtime.sendMessage !== 'function') {
        resolve('');
        return;
      }
      try {
        chrome.runtime.sendMessage({ type: 'bnx-worklet' }, (reply) => {
          try {
            void chrome.runtime.lastError;
          } catch (_) {}
          resolve(reply && typeof reply.source === 'string' ? reply.source : '');
        });
      } catch (_) {
        resolve('');
      }
    });
  }

  async function fetchWorkletSource() {
    const text = await requestWorkletSource();
    if (text) {
      workletSource = text;
      sendConfig(true);
    }
  }

  function setMeter(value) {
    if (!els) return;
    const level = clamp(Number(value) || 0, 0, 1);
    els.meterFill.style.transform = `scaleX(${level})`;
  }

  function signed(value, digits, unit) {
    const sign = value > 0 ? '+' : '';
    return `${sign}${value.toFixed(digits)}${unit}`;
  }

  function renderAudio() {
    if (!els) return;
    els.audioCard.dataset.on = audioPlaying ? 'true' : 'false';
    els.audioName.textContent = audioName || 'Ningún audio cargado';
    els.audioName.title = audioName || '';
    els.audioPlay.disabled = !audioName;
    els.audioPlay.textContent = audioPlaying ? 'Pausar' : 'Reproducir';
    els.audioPlay.dataset.playing = audioPlaying ? 'true' : 'false';
    els.audioClear.disabled = !audioName;
    els.audioLoop.setAttribute('aria-checked', settings.audioLoop ? 'true' : 'false');
    const volumePercent = Math.round(settings.audioVolume * 100);
    els.audioVol.disabled = !audioName;
    els.audioVol.value = String(volumePercent);
    els.audioVol.style.setProperty('--fill', `${(volumePercent / 300) * 100}%`);
    els.audioVolVal.textContent = `${volumePercent}%`;
    if (audioMessage) {
      els.audioNote.textContent = audioMessage;
    } else if (audioName) {
      els.audioNote.textContent = 'Se oirá en la llamada junto a tu voz. Si Discord la baja, desactiva la reducción de ruido.';
    } else {
      els.audioNote.textContent = 'Sube un audio para que todos lo oigan por tu micrófono.';
    }
  }

  function renderSettings() {
    if (!els) return;
    const root = els.root;
    root.dataset.open = settings.open ? 'true' : 'false';
    root.dataset.active = pageStatus.active ? 'true' : 'false';

    els.panel.setAttribute('aria-hidden', settings.open ? 'false' : 'true');
    els.launcher.setAttribute('aria-expanded', settings.open ? 'true' : 'false');

    const active = settings.female;
    els.femaleBtn.setAttribute('aria-checked', active ? 'true' : 'false');
    els.femaleCard.dataset.on = active ? 'true' : 'false';
    els.presetButtons.forEach((button) => {
      const id = button.dataset.preset;
      button.dataset.active = settings.preset === id ? 'true' : 'false';
      button.setAttribute('aria-pressed', settings.preset === id ? 'true' : 'false');
    });

    els.pitch.disabled = !active;
    els.formant.disabled = !active;
    els.body.disabled = !active;
    els.brightness.disabled = !active;
    els.hardness.disabled = !active;
    els.doubleBtn.disabled = !active;

    els.pitch.value = String(settings.semitones);
    els.pitch.style.setProperty('--fill', `${(settings.semitones / 12) * 100}%`);
    els.pitchVal.textContent = settings.semitones > 0
      ? `+${settings.semitones.toFixed(1)} st`
      : `${settings.semitones.toFixed(1)} st`;

    const formantPercent = Math.round(settings.formant * 100);
    els.formant.value = String(formantPercent);
    els.formant.style.setProperty('--fill', `${((formantPercent - 85) / (150 - 85)) * 100}%`);
    els.formantVal.textContent = `${formantPercent}%`;

    els.body.value = String(settings.body);
    els.body.style.setProperty('--fill', `${((settings.body + 8) / 13) * 100}%`);
    els.bodyVal.textContent = signed(settings.body, 1, ' dB');

    els.brightness.value = String(settings.brightness);
    els.brightness.style.setProperty('--fill', `${((settings.brightness + 6) / 20) * 100}%`);
    els.brightnessVal.textContent = signed(settings.brightness, 1, ' dB');

    const hardnessPercent = Math.round(settings.hardness * 100);
    els.hardness.value = String(hardnessPercent);
    els.hardness.style.setProperty('--fill', `${hardnessPercent}%`);
    els.hardnessVal.textContent = `${hardnessPercent}%`;

    const voicePercent = Math.round(settings.voiceVolume * 100);
    els.voiceVol.value = String(voicePercent);
    els.voiceVol.style.setProperty('--fill', `${((settings.voiceVolume - 0.5) / 7.5) * 100}%`);
    els.voiceVolVal.textContent = `${voicePercent}%`;

    const compressionPercent = Math.round(settings.compression * 100);
    els.compression.value = String(compressionPercent);
    els.compression.style.setProperty('--fill', `${compressionPercent}%`);
    els.compressionVal.textContent = `${compressionPercent}%`;

    const inputPercent = Math.round(settings.inputBoost * 100);
    els.inputBoost.value = String(inputPercent);
    els.inputBoost.style.setProperty('--fill', `${((settings.inputBoost - 1) / 3) * 100}%`);
    els.inputBoostVal.textContent = `${inputPercent}%`;

    const saturationPercent = Math.round(settings.saturation * 100);
    els.saturation.value = String(saturationPercent);
    els.saturation.style.setProperty('--fill', `${saturationPercent}%`);
    els.saturationVal.textContent = `${saturationPercent}%`;

    els.bassBoost.value = String(settings.bassBoost);
    els.bassBoost.style.setProperty('--fill', `${((settings.bassBoost + 6) / 18) * 100}%`);
    els.bassBoostVal.textContent = signed(settings.bassBoost, 1, ' dB');

    els.clarity.value = String(settings.clarity);
    els.clarity.style.setProperty('--fill', `${((settings.clarity + 6) / 18) * 100}%`);
    els.clarityVal.textContent = signed(settings.clarity, 1, ' dB');

    els.autoBtn.setAttribute('aria-checked', settings.autoLevel ? 'true' : 'false');
    els.gateBtn.setAttribute('aria-checked', settings.gateEnabled ? 'true' : 'false');

    els.doubleBtn.setAttribute('aria-checked', settings.double ? 'true' : 'false');

    els.monitorBtn.setAttribute('aria-checked', settings.monitor ? 'true' : 'false');
    els.monitorCard.dataset.on = settings.monitor ? 'true' : 'false';
    els.boost.disabled = !settings.monitor;
    const boostPercent = Math.round(settings.boost * 100);
    els.boost.value = String(boostPercent);
    els.boost.style.setProperty('--fill', `${((settings.boost - 0.5) / 4.5) * 100}%`);
    els.boostVal.textContent = `${boostPercent}%`;

    renderAudio();
  }

  function renderStatus() {
    if (!els) return;
    els.root.dataset.active = pageStatus.active ? 'true' : 'false';
    let text;
    if (pageStatus.error) {
      text = pageStatus.error;
    } else if (pageStatus.active) {
      const presetLabel = settings.female
        ? (PRESETS[settings.preset] ? PRESETS[settings.preset].label : 'Personalizada')
        : 'Sin efecto';
      const musicTag = audioPlaying ? ' · música al mic' : '';
      text = `Voz en vivo · ${presetLabel}${musicTag}`;
    } else {
      const audioTag = audioName ? ' · audio listo' : '';
      text = `Entra en una llamada para activar tu micrófono${audioTag}`;
    }
    if (els.status.textContent !== text) els.status.textContent = text;
    if (!pageStatus.active) setMeter(0);
  }

  function setOpen(open, focusPanel) {
    if (settings.open === open) return;
    settings.open = open;
    renderSettings();
    sendUiState();
    persist();
    if (open) {
      if (focusPanel) {
        try {
          els.panel.focus({ preventScroll: true });
        } catch (_) {}
      }
    } else {
      setMeter(0);
    }
  }

  function applyPreset(id) {
    const preset = PRESETS[id];
    if (!preset) return;
    settings.preset = id;
    settings.female = true;
    settings.semitones = preset.semitones;
    settings.formant = preset.formant;
    settings.body = preset.body;
    settings.brightness = preset.brightness;
    settings.hardness = preset.hardness;
    settings.voiceVolume = preset.voiceVolume;
    settings.compression = preset.compression;
    settings.inputBoost = preset.inputBoost;
    settings.saturation = preset.saturation;
    settings.bassBoost = preset.bassBoost;
    settings.clarity = preset.clarity;
    settings.autoLevel = preset.autoLevel;
    settings.double = preset.double;
    renderSettings();
    renderStatus();
    sendConfig();
    persist();
  }

  function markCustom() {
    settings.preset = detectPreset(settings);
  }

  async function handleAudioFile(file) {
    if (!file) return;
    if (file.size > MAX_AUDIO_BYTES) {
      audioMessage = 'El audio es demasiado grande (máximo 80 MB).';
      renderAudio();
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      audioMessage = '';
      audioName = file.name || 'Audio';
      audioPlaying = true;
      sendAudioLoad(buffer, audioName);
      sendConfig();
      renderAudio();
      renderStatus();
    } catch (_) {
      audioMessage = 'No se pudo leer el archivo de audio.';
      renderAudio();
    }
  }

  function mountUI() {
    if (els) return;
    const root = document.createElement('div');
    root.id = 'bnx-voice-root';
    root.dataset.open = settings.open ? 'true' : 'false';
    root.dataset.active = 'false';
    const presetMarkup = Object.entries(PRESETS)
      .map(([id, preset]) => `<button class="bnx-preset" type="button" data-preset="${id}" title="${preset.hint}" aria-pressed="false">${preset.label}</button>`)
      .join('');
    root.innerHTML = `
      <button id="bnx-launcher" class="bnx-launcher" type="button" aria-label="Abrir BNXYUNG7 Voice" aria-expanded="false" aria-controls="bnx-panel">
        <span class="bnx-launcher-ring" aria-hidden="true"></span>
        <span class="bnx-launcher-mark" aria-hidden="true">B7</span>
        <span class="bnx-launcher-dot" aria-hidden="true"></span>
      </button>
      <section id="bnx-panel" class="bnx-panel" role="dialog" aria-label="BNXYUNG7 Voice Lab" aria-hidden="true" tabindex="-1">
        <div class="bnx-panel-bg" aria-hidden="true">
          <span class="bnx-orb bnx-orb-a"></span>
          <span class="bnx-orb bnx-orb-b"></span>
          <span class="bnx-ring"></span>
          <span class="bnx-grid"></span>
          <span class="bnx-scan"></span>
        </div>
        <div class="bnx-inner">
          <header class="bnx-head">
            <div class="bnx-brand">
              <span class="bnx-logo" aria-hidden="true">
                <svg viewBox="0 0 26 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M3 10v4M8 7v10M13 3v18M18 8v8M23 10v4"/></svg>
              </span>
              <div class="bnx-brand-text">
                <div class="bnx-title">BNXYUNG7</div>
                <div class="bnx-sub">VOICE LAB · BETA 1.3.0</div>
              </div>
            </div>
            <button id="bnx-close" class="bnx-icon-btn" type="button" aria-label="Cerrar panel">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
          </header>

          <div class="bnx-live">
            <span class="bnx-live-dot" aria-hidden="true"></span>
            <span id="bnx-status" class="bnx-status" role="status" aria-live="polite">Micrófono en espera</span>
            <span class="bnx-live-tag">LOCAL</span>
          </div>

          <div class="bnx-meter" aria-hidden="true">
            <span class="bnx-meter-track"><span id="bnx-meter-fill" class="bnx-meter-fill"></span></span>
            <span class="bnx-meter-label">MIC</span>
          </div>

          <div class="bnx-cards">
            <section class="bnx-card" id="bnx-card-female" data-on="true">
              <div class="bnx-card-top">
                <span class="bnx-card-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4"/></svg>
                </span>
                <div class="bnx-card-copy">
                  <h3>Voz femenina 100%</h3>
                  <p>Tono, formante y fuerza. Presets de mujer y voz dura.</p>
                </div>
                <button id="bnx-female" class="bnx-switch" type="button" role="switch" aria-checked="true" aria-label="Activar voz femenina"><span></span></button>
              </div>
              <div class="bnx-presets" id="bnx-presets" role="group" aria-label="Presets de voz">
                ${presetMarkup}
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-pitch">Tono</label>
                  <output id="bnx-pitch-val" for="bnx-pitch">+7.0 st</output>
                </div>
                <input id="bnx-pitch" class="bnx-range" type="range" min="0" max="12" step="0.5" value="7">
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-formant">Formante mujer</label>
                  <output id="bnx-formant-val" for="bnx-formant">130%</output>
                </div>
                <input id="bnx-formant" class="bnx-range" type="range" min="85" max="150" step="1" value="130">
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-hardness">Dureza / fuerza</label>
                  <output id="bnx-hardness-val" for="bnx-hardness">55%</output>
                </div>
                <input id="bnx-hardness" class="bnx-range" type="range" min="0" max="100" step="5" value="55">
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-brightness">Brillo</label>
                  <output id="bnx-brightness-val" for="bnx-brightness">+5.0 dB</output>
                </div>
                <input id="bnx-brightness" class="bnx-range" type="range" min="-6" max="14" step="0.5" value="5">
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-body">Cuerpo</label>
                  <output id="bnx-body-val" for="bnx-body">-3.5 dB</output>
                </div>
                <input id="bnx-body" class="bnx-range" type="range" min="-8" max="5" step="0.5" value="-3.5">
              </div>
              <div class="bnx-option-row">
                <div class="bnx-option-copy">
                  <strong>Doble voz</strong>
                  <span>Capa extra para que suene más llena.</span>
                </div>
                <button id="bnx-double" class="bnx-switch" type="button" role="switch" aria-checked="false" aria-label="Activar doble voz"><span></span></button>
              </div>
            </section>

            <section class="bnx-card" id="bnx-card-system" data-on="true">
              <div class="bnx-card-top">
                <span class="bnx-card-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20V7"/><path d="M2 20h20"/></svg>
                </span>
                <div class="bnx-card-copy">
                  <h3>Sistema de voz</h3>
                  <p>Volumen de salida hasta 800%, entrada, saturación y EQ. Se aplica al micrófono y al monitor; el limitador protege el audio.</p>
                </div>
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-voice-vol">Volumen de voz</label>
                  <output id="bnx-voice-vol-val" for="bnx-voice-vol">220%</output>
                </div>
                <input id="bnx-voice-vol" class="bnx-range" type="range" min="50" max="800" step="10" value="220">
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-compression">Potencia / compresión</label>
                  <output id="bnx-compression-val" for="bnx-compression">55%</output>
                </div>
                <input id="bnx-compression" class="bnx-range" type="range" min="0" max="100" step="5" value="55">
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-input">Entrada / Input Boost</label>
                  <output id="bnx-input-val" for="bnx-input">150%</output>
                </div>
                <input id="bnx-input" class="bnx-range" type="range" min="100" max="400" step="10" value="150">
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-saturation">Saturación / Duro</label>
                  <output id="bnx-saturation-val" for="bnx-saturation">45%</output>
                </div>
                <input id="bnx-saturation" class="bnx-range" type="range" min="0" max="100" step="5" value="45">
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-bass">Graves / Bass Boost</label>
                  <output id="bnx-bass-val" for="bnx-bass">+1.5 dB</output>
                </div>
                <input id="bnx-bass" class="bnx-range" type="range" min="-6" max="12" step="0.5" value="1.5">
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-clarity">Agudos / Aire</label>
                  <output id="bnx-clarity-val" for="bnx-clarity">+3.0 dB</output>
                </div>
                <input id="bnx-clarity" class="bnx-range" type="range" min="-6" max="12" step="0.5" value="3">
              </div>
              <div class="bnx-option-row">
                <div class="bnx-option-copy">
                  <strong>Nivel automático (AGC)</strong>
                  <span>Sube los momentos bajos y nivela la voz.</span>
                </div>
                <button id="bnx-auto" class="bnx-switch" type="button" role="switch" aria-checked="true" aria-label="Activar nivel automático"><span></span></button>
              </div>
              <div class="bnx-option-row">
                <div class="bnx-option-copy">
                  <strong>Puerta de ruido</strong>
                  <span>Corta el ruido de fondo cuando no hablas.</span>
                </div>
                <button id="bnx-gate" class="bnx-switch" type="button" role="switch" aria-checked="true" aria-label="Activar puerta de ruido"><span></span></button>
              </div>
            </section>

            <section class="bnx-card" id="bnx-card-monitor" data-on="false">
              <div class="bnx-card-top">
                <span class="bnx-card-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5l4.5 3.5V6L7.5 9.5H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18.5 6.5a8 8 0 0 1 0 11"/></svg>
                </span>
                <div class="bnx-card-copy">
                  <h3>Escucharme duro</h3>
                  <p>Monitor con ganancia hasta 500% y compresión. Usa auriculares.</p>
                </div>
                <button id="bnx-monitor" class="bnx-switch" type="button" role="switch" aria-checked="false" aria-label="Activar monitor fuerte"><span></span></button>
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-boost">Volumen monitor</label>
                  <output id="bnx-boost-val" for="bnx-boost">220%</output>
                </div>
                <input id="bnx-boost" class="bnx-range" type="range" min="50" max="500" step="10" value="220">
              </div>
            </section>

            <section class="bnx-card" id="bnx-card-audio" data-on="false">
              <div class="bnx-card-top">
                <span class="bnx-card-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l10-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/></svg>
                </span>
                <div class="bnx-card-copy">
                  <h3>Música al micrófono</h3>
                  <p>Sube un audio y se mezcla con tu voz en la llamada.</p>
                </div>
              </div>
              <div class="bnx-audio-row">
                <input id="bnx-audio-file" type="file" accept="audio/*" hidden>
                <button id="bnx-audio-pick" class="bnx-btn" type="button">Elegir audio</button>
                <button id="bnx-audio-clear" class="bnx-btn bnx-btn-ghost" type="button" disabled>Quitar</button>
              </div>
              <div id="bnx-audio-name" class="bnx-audio-name">Ningún audio cargado</div>
              <div class="bnx-audio-actions">
                <button id="bnx-audio-play" class="bnx-btn bnx-btn-play" type="button" disabled>Reproducir</button>
                <div class="bnx-loop-row">
                  <label for="bnx-audio-loop">Repetir</label>
                  <button id="bnx-audio-loop" class="bnx-switch bnx-switch-sm" type="button" role="switch" aria-checked="true" aria-label="Repetir audio"><span></span></button>
                </div>
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-audio-vol">Volumen música</label>
                  <output id="bnx-audio-vol-val" for="bnx-audio-vol">100%</output>
                </div>
                <input id="bnx-audio-vol" class="bnx-range" type="range" min="0" max="300" step="10" value="100" disabled>
              </div>
              <div id="bnx-audio-note" class="bnx-audio-note">Sube un audio para que todos lo oigan por tu micrófono.</div>
            </section>
          </div>

          <footer class="bnx-foot">
            <span>100% local · sin servidores</span>
            <span class="bnx-sign">by BNXYUNG7</span>
          </footer>
        </div>
      </section>
    `;

    document.body.appendChild(root);

    const query = (selector) => root.querySelector(selector);
    const launcher = query('#bnx-launcher');
    const panel = query('#bnx-panel');
    const closeBtn = query('#bnx-close');
    const status = query('#bnx-status');
    const meterFill = query('#bnx-meter-fill');
    const femaleBtn = query('#bnx-female');
    const femaleCard = query('#bnx-card-female');
    const presetButtons = Array.from(root.querySelectorAll('.bnx-preset'));
    const pitch = query('#bnx-pitch');
    const pitchVal = query('#bnx-pitch-val');
    const formant = query('#bnx-formant');
    const formantVal = query('#bnx-formant-val');
    const hardness = query('#bnx-hardness');
    const hardnessVal = query('#bnx-hardness-val');
    const brightness = query('#bnx-brightness');
    const brightnessVal = query('#bnx-brightness-val');
    const body = query('#bnx-body');
    const bodyVal = query('#bnx-body-val');
    const voiceVol = query('#bnx-voice-vol');
    const voiceVolVal = query('#bnx-voice-vol-val');
    const compression = query('#bnx-compression');
    const compressionVal = query('#bnx-compression-val');
    const inputBoost = query('#bnx-input');
    const inputBoostVal = query('#bnx-input-val');
    const saturation = query('#bnx-saturation');
    const saturationVal = query('#bnx-saturation-val');
    const bassBoost = query('#bnx-bass');
    const bassBoostVal = query('#bnx-bass-val');
    const clarity = query('#bnx-clarity');
    const clarityVal = query('#bnx-clarity-val');
    const autoBtn = query('#bnx-auto');
    const gateBtn = query('#bnx-gate');
    const doubleBtn = query('#bnx-double');
    const monitorBtn = query('#bnx-monitor');
    const monitorCard = query('#bnx-card-monitor');
    const boost = query('#bnx-boost');
    const boostVal = query('#bnx-boost-val');
    const audioCard = query('#bnx-card-audio');
    const audioFile = query('#bnx-audio-file');
    const audioPick = query('#bnx-audio-pick');
    const audioClear = query('#bnx-audio-clear');
    const audioNameEl = query('#bnx-audio-name');
    const audioPlay = query('#bnx-audio-play');
    const audioLoop = query('#bnx-audio-loop');
    const audioVol = query('#bnx-audio-vol');
    const audioVolVal = query('#bnx-audio-vol-val');
    const audioNote = query('#bnx-audio-note');

    els = {
      root,
      launcher,
      panel,
      closeBtn,
      status,
      meterFill,
      femaleBtn,
      femaleCard,
      presetButtons,
      pitch,
      pitchVal,
      formant,
      formantVal,
      hardness,
      hardnessVal,
      brightness,
      brightnessVal,
      body,
      bodyVal,
      voiceVol,
      voiceVolVal,
      compression,
      compressionVal,
      inputBoost,
      inputBoostVal,
      saturation,
      saturationVal,
      bassBoost,
      bassBoostVal,
      clarity,
      clarityVal,
      autoBtn,
      gateBtn,
      doubleBtn,
      monitorBtn,
      monitorCard,
      boost,
      boostVal,
      audioCard,
      audioFile,
      audioPick,
      audioClear,
      audioName: audioNameEl,
      audioPlay,
      audioLoop,
      audioVol,
      audioVolVal,
      audioNote,
    };

    launcher.addEventListener('click', () => setOpen(!settings.open, true));
    closeBtn.addEventListener('click', () => {
      setOpen(false, false);
      try {
        launcher.focus({ preventScroll: true });
      } catch (_) {}
    });

    femaleBtn.addEventListener('click', () => {
      settings.female = !settings.female;
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    presetButtons.forEach((button) => {
      button.addEventListener('click', () => applyPreset(button.dataset.preset));
    });

    pitch.addEventListener('input', () => {
      const value = Number(pitch.value);
      if (!Number.isFinite(value)) return;
      settings.semitones = clamp(Math.round(value * 2) / 2, 0, 12);
      markCustom();
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    formant.addEventListener('input', () => {
      const value = Number(formant.value);
      if (!Number.isFinite(value)) return;
      settings.formant = clamp(Math.round(value) / 100, 0.85, 1.5);
      markCustom();
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    hardness.addEventListener('input', () => {
      const value = Number(hardness.value);
      if (!Number.isFinite(value)) return;
      settings.hardness = clamp(Math.round(value) / 100, 0, 1);
      markCustom();
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    brightness.addEventListener('input', () => {
      const value = Number(brightness.value);
      if (!Number.isFinite(value)) return;
      settings.brightness = clamp(Math.round(value * 2) / 2, -6, 14);
      markCustom();
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    body.addEventListener('input', () => {
      const value = Number(body.value);
      if (!Number.isFinite(value)) return;
      settings.body = clamp(Math.round(value * 2) / 2, -8, 5);
      markCustom();
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    voiceVol.addEventListener('input', () => {
      const value = Number(voiceVol.value);
      if (!Number.isFinite(value)) return;
      settings.voiceVolume = clamp(Math.round(value) / 100, 0.5, 8);
      markCustom();
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    compression.addEventListener('input', () => {
      const value = Number(compression.value);
      if (!Number.isFinite(value)) return;
      settings.compression = clamp(Math.round(value) / 100, 0, 1);
      markCustom();
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    inputBoost.addEventListener('input', () => {
      const value = Number(inputBoost.value);
      if (!Number.isFinite(value)) return;
      settings.inputBoost = clamp(Math.round(value) / 100, 1, 4);
      markCustom();
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    saturation.addEventListener('input', () => {
      const value = Number(saturation.value);
      if (!Number.isFinite(value)) return;
      settings.saturation = clamp(Math.round(value) / 100, 0, 1);
      markCustom();
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    bassBoost.addEventListener('input', () => {
      const value = Number(bassBoost.value);
      if (!Number.isFinite(value)) return;
      settings.bassBoost = clamp(Math.round(value * 2) / 2, -6, 12);
      markCustom();
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    clarity.addEventListener('input', () => {
      const value = Number(clarity.value);
      if (!Number.isFinite(value)) return;
      settings.clarity = clamp(Math.round(value * 2) / 2, -6, 12);
      markCustom();
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    autoBtn.addEventListener('click', () => {
      settings.autoLevel = !settings.autoLevel;
      markCustom();
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    gateBtn.addEventListener('click', () => {
      settings.gateEnabled = !settings.gateEnabled;
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    doubleBtn.addEventListener('click', () => {
      settings.double = !settings.double;
      markCustom();
      renderSettings();
      renderStatus();
      sendConfig();
      persist();
    });

    monitorBtn.addEventListener('click', () => {
      settings.monitor = !settings.monitor;
      renderSettings();
      sendConfig();
      persist();
    });

    boost.addEventListener('input', () => {
      const value = Number(boost.value);
      if (!Number.isFinite(value)) return;
      settings.boost = clamp(Math.round(value) / 100, 0.5, 5);
      renderSettings();
      sendConfig();
      persist();
    });

    audioPick.addEventListener('click', () => {
      audioFile.click();
    });

    audioFile.addEventListener('change', () => {
      const file = audioFile.files && audioFile.files[0];
      audioFile.value = '';
      handleAudioFile(file);
    });

    audioPlay.addEventListener('click', () => {
      if (!audioName) return;
      audioPlaying = !audioPlaying;
      renderAudio();
      renderStatus();
      sendConfig();
    });

    audioClear.addEventListener('click', () => {
      if (!audioName) return;
      audioName = '';
      audioPlaying = false;
      audioMessage = '';
      sendAudioClear();
      sendConfig();
      renderAudio();
      renderStatus();
    });

    audioLoop.addEventListener('click', () => {
      settings.audioLoop = !settings.audioLoop;
      renderAudio();
      sendConfig();
      persist();
    });

    audioVol.addEventListener('input', () => {
      const value = Number(audioVol.value);
      if (!Number.isFinite(value)) return;
      settings.audioVolume = clamp(Math.round(value) / 100, 0, 3);
      renderAudio();
      sendConfig();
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

    renderSettings();
    renderStatus();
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

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== PAGE_SOURCE) return;

    if (data.type === 'ready') {
      sendConfig(true);
      sendUiState();
      return;
    }

    if (data.type === 'status') {
      pageStatus = {
        active: Boolean(data.active),
        error: typeof data.error === 'string' && data.error ? data.error : null,
        audioReady: Boolean(data.audioReady),
      };
      renderStatus();
      return;
    }

    if (data.type === 'level') {
      setMeter(data.value);
      return;
    }

    if (data.type === 'audio-ended') {
      audioPlaying = false;
      renderAudio();
      renderStatus();
      return;
    }

    if (data.type === 'audio-error') {
      audioPlaying = false;
      audioName = '';
      audioMessage = 'No se pudo reproducir ese audio. Prueba con MP3, WAV, OGG o M4A.';
      renderAudio();
      renderStatus();
    }
  });

  fetchWorkletSource();

  (async () => {
    await loadSettings();
    sendConfig(Boolean(workletSource));
    await whenBodyReady();
    mountUI();
    sendUiState();
  })();
})();
