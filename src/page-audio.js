(() => {
  if (window.__BNX_VOICE_PAGE__) return;
  window.__BNX_VOICE_PAGE__ = true;

  const UI_SOURCE = 'bnxyung7-voice-ui';
  const PAGE_SOURCE = 'bnxyung7-voice-page';
  const DEFAULT_SETTINGS = Object.freeze({
    female: true,
    semitones: 4,
    monitor: false,
    boost: 1.6,
  });

  let settings = { ...DEFAULT_SETTINGS };
  let workletSource = null;
  let context = null;
  let workletLoaded = false;
  let workletLoading = null;
  let workletError = null;
  let lastError = null;
  let sessions = new Set();
  let uiActive = false;
  let meterRunning = false;
  let meterLast = 0;
  let readyTimer = null;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const ratioFor = (semitones) => 2 ** (semitones / 12);

  function sanitizeSettings(input) {
    const source = input && typeof input === 'object' ? input : {};
    const semitones = Number(source.semitones);
    const boost = Number(source.boost);
    return {
      female: Boolean(source.female),
      semitones: Number.isFinite(semitones) ? clamp(semitones, 2, 7) : DEFAULT_SETTINGS.semitones,
      monitor: Boolean(source.monitor),
      boost: Number.isFinite(boost) ? clamp(boost, 0.5, 3) : DEFAULT_SETTINGS.boost,
    };
  }

  function post(payload) {
    try {
      window.postMessage({ source: PAGE_SOURCE, ...payload }, '*');
    } catch (_) {}
  }

  function postStatus() {
    post({
      type: 'status',
      active: sessions.size > 0,
      error: lastError || workletError || null,
      pitchReady: workletLoaded,
      sampleRate: context ? context.sampleRate : null,
    });
  }

  function postReady() {
    post({ type: 'ready' });
  }

  function getContext() {
    if (!context) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      context = new AudioContextClass({ latencyHint: 'interactive' });
    }
    if (context.state === 'suspended') {
      context.resume().catch(() => {});
    }
    return context;
  }

  async function ensureWorklet() {
    if (workletLoaded) return true;
    if (workletLoading) return workletLoading;
    if (!workletSource) return false;
    const ctx = getContext();
    if (!ctx.audioWorklet) {
      workletError = 'Procesador de voz no disponible en este navegador';
      return false;
    }
    workletLoading = (async () => {
      let url = null;
      try {
        url = URL.createObjectURL(new Blob([workletSource], { type: 'application/javascript' }));
        await ctx.audioWorklet.addModule(url);
        workletLoaded = true;
        workletError = null;
        return true;
      } catch (_) {
        workletError = 'No se pudo iniciar el procesador de voz';
        return false;
      } finally {
        if (url) URL.revokeObjectURL(url);
        workletLoading = null;
      }
    })();
    return workletLoading;
  }

  function waitForWorkletSource(timeoutMs) {
    if (workletSource) return Promise.resolve(true);
    return new Promise((resolve) => {
      const started = Date.now();
      const check = () => {
        if (workletSource) {
          resolve(true);
        } else if (Date.now() - started >= timeoutMs) {
          resolve(false);
        } else {
          setTimeout(check, 25);
        }
      };
      check();
    });
  }

  function setParam(param, value, ctx, timeConstant = 0.02) {
    if (!param) return;
    try {
      param.setTargetAtTime(value, ctx.currentTime, timeConstant);
    } catch (_) {
      try {
        param.value = value;
      } catch (_) {}
    }
  }

  function createBiquad(ctx, type, frequency, q, gain) {
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    if (typeof q === 'number') filter.Q.value = q;
    if (typeof gain === 'number') filter.gain.value = gain;
    return filter;
  }

  function applySessionSettings(session) {
    const ctx = session.ctx;
    if (session.worklet) {
      session.worklet.port.postMessage({
        type: 'config',
        enabled: settings.female,
        ratio: ratioFor(settings.semitones),
      });
    }
    setParam(session.highpass.frequency, settings.female ? 85 : 20, ctx);
    setParam(session.lowShelf.gain, settings.female ? -2.5 : 0, ctx);
    setParam(session.presence.gain, settings.female ? 2.8 : 0, ctx);
    setParam(session.air.gain, settings.female ? 2.2 : 0, ctx);
    setParam(session.monitorGain.gain, settings.monitor ? settings.boost : 0, ctx, 0.025);
  }

  function applySettings() {
    sessions.forEach((session) => applySessionSettings(session));
  }

  function buildSession(raw, ctx, useWorklet) {
    const rawAudio = raw.getAudioTracks()[0];
    if (!rawAudio) throw new Error('No audio track');

    const source = ctx.createMediaStreamSource(new MediaStream([rawAudio]));
    let head = source;
    let worklet = null;

    if (useWorklet) {
      try {
        worklet = new AudioWorkletNode(ctx, 'bnx-voice-processor', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [1],
          channelCount: 1,
          channelCountMode: 'explicit',
          channelInterpretation: 'speakers',
        });
        source.connect(worklet);
        head = worklet;
      } catch (_) {
        worklet = null;
        head = source;
        workletError = 'No se pudo iniciar el procesador de voz';
      }
    }

    const highpass = createBiquad(ctx, 'highpass', 85, 0.7);
    const lowShelf = createBiquad(ctx, 'lowshelf', 220, null, -2.5);
    const presence = createBiquad(ctx, 'peaking', 3200, 0.9, 2.8);
    const air = createBiquad(ctx, 'highshelf', 7000, null, 2.2);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.18;

    let destination;
    try {
      destination = new MediaStreamAudioDestinationNode(ctx, {
        channelCount: 1,
        channelCountMode: 'explicit',
        channelInterpretation: 'speakers',
      });
    } catch (_) {
      destination = ctx.createMediaStreamDestination();
    }

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.65;
    const analyserSink = ctx.createGain();
    analyserSink.gain.value = 0;

    const monitorGain = ctx.createGain();
    monitorGain.gain.value = settings.monitor ? settings.boost : 0;
    const monitorLimiter = ctx.createDynamicsCompressor();
    monitorLimiter.threshold.value = -3;
    monitorLimiter.knee.value = 4;
    monitorLimiter.ratio.value = 14;
    monitorLimiter.attack.value = 0.002;
    monitorLimiter.release.value = 0.12;

    head.connect(highpass);
    highpass.connect(lowShelf);
    lowShelf.connect(presence);
    presence.connect(air);
    air.connect(compressor);

    compressor.connect(destination);
    compressor.connect(analyser);
    analyser.connect(analyserSink);
    analyserSink.connect(ctx.destination);
    compressor.connect(monitorGain);
    monitorGain.connect(monitorLimiter);
    monitorLimiter.connect(ctx.destination);

    const processedStream = destination.stream;
    const processedTrack = processedStream.getAudioTracks()[0];
    if (!processedTrack) throw new Error('No processed track');

    const output = new MediaStream();
    output.addTrack(processedTrack);
    raw.getVideoTracks().forEach((track) => output.addTrack(track));

    const session = {
      ctx,
      raw,
      source,
      worklet,
      highpass,
      lowShelf,
      presence,
      air,
      compressor,
      destination,
      analyser,
      analyserSink,
      monitorGain,
      monitorLimiter,
      processedTrack,
      buffer: new Float32Array(analyser.fftSize),
      nativeStop: processedTrack.stop.bind(processedTrack),
      nodes: [
        source,
        worklet,
        highpass,
        lowShelf,
        presence,
        air,
        compressor,
        destination,
        analyser,
        analyserSink,
        monitorGain,
        monitorLimiter,
      ].filter(Boolean),
      cleaned: false,
    };

    applySessionSettings(session);

    const stopOwned = () => cleanupSession(session);
    try {
      Object.defineProperty(processedTrack, 'stop', {
        value: stopOwned,
        configurable: true,
        writable: true,
      });
    } catch (_) {
      try {
        processedTrack.stop = stopOwned;
      } catch (_) {}
    }
    try {
      processedTrack.addEventListener('ended', stopOwned);
    } catch (_) {}
    try {
      rawAudio.addEventListener('ended', stopOwned);
    } catch (_) {}

    session.output = output;
    return session;
  }

  function cleanupSession(session) {
    if (!session || session.cleaned) return;
    session.cleaned = true;
    sessions.delete(session);
    try {
      session.nativeStop();
    } catch (_) {}
    try {
      session.raw.getTracks().forEach((track) => track.stop());
    } catch (_) {}
    session.nodes.forEach((node) => {
      try {
        node.disconnect();
      } catch (_) {}
    });
    if (sessions.size === 0) {
      stopMeter();
    }
    postStatus();
  }

  async function processStream(raw) {
    if (!raw || raw.getAudioTracks().length === 0) return raw;
    const ctx = getContext();
    await ctx.resume().catch(() => {});
    await waitForWorkletSource(1200);

    let useWorklet = false;
    if (workletSource) {
      useWorklet = await ensureWorklet();
    }

    const session = buildSession(raw, ctx, useWorklet);
    sessions.add(session);
    lastError = null;
    postStatus();
    if (uiActive) startMeter();
    return session.output;
  }

  function postMeter(level) {
    post({ type: 'level', value: Math.round(clamp(level, 0, 1) * 100) / 100 });
  }

  function startMeter() {
    if (meterRunning || !uiActive) return;
    meterRunning = true;
    const tick = (time) => {
      if (!meterRunning || !uiActive) {
        meterRunning = false;
        return;
      }
      if (sessions.size === 0) {
        meterRunning = false;
        postMeter(0);
        return;
      }
      if (time - meterLast >= 50) {
        meterLast = time;
        let peak = 0;
        sessions.forEach((session) => {
          try {
            const data = session.buffer;
            session.analyser.getFloatTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i += 2) sum += data[i] * data[i];
            const rms = Math.sqrt(sum / (data.length / 2));
            const db = 20 * Math.log10(rms + 1e-7);
            const level = clamp((db + 55) / 45, 0, 1);
            if (level > peak) peak = level;
          } catch (_) {}
        });
        postMeter(peak);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function stopMeter() {
    if (!meterRunning) return;
    meterRunning = false;
    if (uiActive) postMeter(0);
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== UI_SOURCE) return;

    if (data.type === 'config') {
      settings = sanitizeSettings(data.settings);
      if (typeof data.workletSource === 'string' && data.workletSource.length > 0) {
        workletSource = data.workletSource;
      }
      if (readyTimer) {
        clearInterval(readyTimer);
        readyTimer = null;
      }
      applySettings();
      postStatus();
      return;
    }

    if (data.type === 'ui') {
      uiActive = Boolean(data.active);
      if (uiActive) {
        startMeter();
        postStatus();
      } else {
        stopMeter();
      }
    }
  });

  let hooked = false;

  function hookGetUserMedia() {
    if (hooked) return true;
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') return false;

    const original = mediaDevices.getUserMedia.bind(mediaDevices);
    const wrapped = async function (constraints) {
      const stream = await original(constraints);
      try {
        const wantsAudio = Boolean(constraints && constraints.audio);
        if (!wantsAudio || !stream || stream.getAudioTracks().length === 0) return stream;
        return await processStream(stream);
      } catch (_) {
        lastError = 'No se pudo procesar el micrófono';
        postStatus();
        return stream;
      }
    };

    try {
      mediaDevices.getUserMedia = wrapped;
    } catch (_) {
      try {
        Object.defineProperty(mediaDevices, 'getUserMedia', {
          value: wrapped,
          configurable: true,
        });
      } catch (_) {
        return false;
      }
    }
    hooked = true;
    return true;
  }

  if (!hookGetUserMedia()) {
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      if (hookGetUserMedia() || attempts >= 40) clearInterval(timer);
    }, 50);
  }

  postReady();
  readyTimer = setInterval(() => {
    if (workletSource) {
      clearInterval(readyTimer);
      readyTimer = null;
      return;
    }
    postReady();
  }, 300);
  setTimeout(() => {
    if (readyTimer) {
      clearInterval(readyTimer);
      readyTimer = null;
    }
  }, 4000);
})();
