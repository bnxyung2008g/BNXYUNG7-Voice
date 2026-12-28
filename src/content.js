(() => {
  if (window.__BNX_VOICE_UI__) return;
  window.__BNX_VOICE_UI__ = true;

  const UI_SOURCE = 'bnxyung7-voice-ui';
  const PAGE_SOURCE = 'bnxyung7-voice-page';
  const STORAGE_KEY = 'bnxyung7VoiceSettings';
  const DEFAULTS = Object.freeze({
    open: true,
    female: true,
    semitones: 4,
    monitor: false,
    boost: 1.6,
  });

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const hasChrome = typeof chrome !== 'undefined' && chrome && chrome.runtime;
  const storage = hasChrome && chrome.storage && chrome.storage.local ? chrome.storage.local : null;

  let settings = { ...DEFAULTS };
  let pageStatus = { active: false, error: null };
  let workletSource = null;
  let els = null;
  let saveTimer = null;

  function sanitizeSettings(input) {
    const source = input && typeof input === 'object' ? input : {};
    const semitones = Number(source.semitones);
    const boost = Number(source.boost);
    return {
      open: typeof source.open === 'boolean' ? source.open : DEFAULTS.open,
      female: typeof source.female === 'boolean' ? source.female : DEFAULTS.female,
      semitones: Number.isFinite(semitones)
        ? clamp(Math.round(semitones * 2) / 2, 2, 7)
        : DEFAULTS.semitones,
      monitor: typeof source.monitor === 'boolean' ? source.monitor : DEFAULTS.monitor,
      boost: Number.isFinite(boost) ? clamp(Math.round(boost * 100) / 100, 0.5, 3) : DEFAULTS.boost,
    };
  }

  function sendConfig(includeSource) {
    const payload = {
      source: UI_SOURCE,
      type: 'config',
      settings: {
        female: settings.female,
        semitones: settings.semitones,
        monitor: settings.monitor,
        boost: settings.boost,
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
          if (stored) settings = sanitizeSettings({ ...settings, ...stored });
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
        storage.set({ [STORAGE_KEY]: settings }, () => {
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

  function renderSettings() {
    if (!els) return;
    const root = els.root;
    root.dataset.open = settings.open ? 'true' : 'false';
    root.dataset.active = pageStatus.active ? 'true' : 'false';

    els.panel.setAttribute('aria-hidden', settings.open ? 'false' : 'true');
    els.launcher.setAttribute('aria-expanded', settings.open ? 'true' : 'false');

    els.femaleBtn.setAttribute('aria-checked', settings.female ? 'true' : 'false');
    els.femaleCard.dataset.on = settings.female ? 'true' : 'false';
    els.pitch.disabled = !settings.female;
    els.pitch.value = String(settings.semitones);
    els.pitch.style.setProperty('--fill', `${((settings.semitones - 2) / 5) * 100}%`);
    els.pitchVal.textContent = `${settings.semitones > 0 ? '+' : ''}${settings.semitones.toFixed(1)} st`;

    els.monitorBtn.setAttribute('aria-checked', settings.monitor ? 'true' : 'false');
    els.monitorCard.dataset.on = settings.monitor ? 'true' : 'false';
    els.boost.disabled = !settings.monitor;
    const boostPercent = Math.round(settings.boost * 100);
    els.boost.value = String(boostPercent);
    els.boost.style.setProperty('--fill', `${((settings.boost - 0.5) / 2.5) * 100}%`);
    els.boostVal.textContent = `${boostPercent}%`;
  }

  function renderStatus() {
    if (!els) return;
    els.root.dataset.active = pageStatus.active ? 'true' : 'false';
    let text;
    if (pageStatus.error) {
      text = pageStatus.error;
    } else if (pageStatus.active) {
      text = settings.female ? 'Voz en vivo · procesando en tiempo real' : 'Micrófono activo · sin efectos';
    } else {
      text = 'Entra en una llamada para activar tu micrófono';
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

  function mountUI() {
    if (els) return;
    const root = document.createElement('div');
    root.id = 'bnx-voice-root';
    root.dataset.open = settings.open ? 'true' : 'false';
    root.dataset.active = 'false';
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
                <div class="bnx-sub">VOICE LAB · v1.0.0</div>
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
                  <h3>Voz femenina</h3>
                  <p>Tono más agudo y brillante en tiempo real.</p>
                </div>
                <button id="bnx-female" class="bnx-switch" type="button" role="switch" aria-checked="true" aria-label="Activar voz femenina"><span></span></button>
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-pitch">Tono</label>
                  <output id="bnx-pitch-val" for="bnx-pitch">+4.0 st</output>
                </div>
                <input id="bnx-pitch" class="bnx-range" type="range" min="2" max="7" step="0.5" value="4">
              </div>
            </section>

            <section class="bnx-card" id="bnx-card-monitor" data-on="false">
              <div class="bnx-card-top">
                <span class="bnx-card-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5l4.5 3.5V6L7.5 9.5H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18.5 6.5a8 8 0 0 1 0 11"/></svg>
                </span>
                <div class="bnx-card-copy">
                  <h3>Escucharme duro</h3>
                  <p>Monitor con ganancia y compresión. Usa auriculares.</p>
                </div>
                <button id="bnx-monitor" class="bnx-switch" type="button" role="switch" aria-checked="false" aria-label="Activar monitor fuerte"><span></span></button>
              </div>
              <div class="bnx-control">
                <div class="bnx-control-head">
                  <label for="bnx-boost">Volumen monitor</label>
                  <output id="bnx-boost-val" for="bnx-boost">160%</output>
                </div>
                <input id="bnx-boost" class="bnx-range" type="range" min="50" max="300" step="10" value="160">
              </div>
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

    const launcher = root.querySelector('#bnx-launcher');
    const panel = root.querySelector('#bnx-panel');
    const closeBtn = root.querySelector('#bnx-close');
    const status = root.querySelector('#bnx-status');
    const meterFill = root.querySelector('#bnx-meter-fill');
    const femaleBtn = root.querySelector('#bnx-female');
    const femaleCard = root.querySelector('#bnx-card-female');
    const pitch = root.querySelector('#bnx-pitch');
    const pitchVal = root.querySelector('#bnx-pitch-val');
    const monitorBtn = root.querySelector('#bnx-monitor');
    const monitorCard = root.querySelector('#bnx-card-monitor');
    const boost = root.querySelector('#bnx-boost');
    const boostVal = root.querySelector('#bnx-boost-val');

    els = {
      root,
      launcher,
      panel,
      closeBtn,
      status,
      meterFill,
      femaleBtn,
      femaleCard,
      pitch,
      pitchVal,
      monitorBtn,
      monitorCard,
      boost,
      boostVal,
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

    monitorBtn.addEventListener('click', () => {
      settings.monitor = !settings.monitor;
      renderSettings();
      sendConfig();
      persist();
    });

    pitch.addEventListener('input', () => {
      const value = Number(pitch.value);
      if (!Number.isFinite(value)) return;
      settings.semitones = clamp(Math.round(value * 2) / 2, 2, 7);
      renderSettings();
      sendConfig();
      persist();
    });

    boost.addEventListener('input', () => {
      const value = Number(boost.value);
      if (!Number.isFinite(value)) return;
      settings.boost = clamp(Math.round(value) / 100, 0.5, 3);
      renderSettings();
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
      };
      renderStatus();
      return;
    }

    if (data.type === 'level') {
      setMeter(data.value);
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
