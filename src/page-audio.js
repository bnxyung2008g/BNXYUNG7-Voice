(() => {
  if (window.__BNX_VOICE_PAGE__) return;
  window.__BNX_VOICE_PAGE__ = true;

  const UI_SOURCE = 'bnxyung7-voice-ui';
  const PAGE_SOURCE = 'bnxyung7-voice-page';
  const DEFAULT_SETTINGS = Object.freeze({
    female: true,
    semitones: 7,
    formant: 1.3,
    body: -3.5,
    brightness: 5,
    hardness: 0.55,
    voiceVolume: 2.2,
    compression: 0.6,
    inputBoost: 1.6,
    saturation: 0.5,
    bassBoost: 2,
    clarity: 3,
    autoLevel: true,
    gateEnabled: true,
    double: false,
    monitor: false,
    boost: 2.2,
    audioVolume: 1,
    audioLoop: true,
    audioPlaying: false,
  });
  const DRIVE_CURVE = (() => {
    const size = 1024;
    const curve = new Float32Array(size);
    const drive = 2.4;
    const norm = Math.tanh(drive);
    for (let i = 0; i < size; i += 1) {
      const x = (i / (size - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * drive) / norm;
    }
    return curve;
  })();
  const MAXIMIZER_CURVE = (() => {
    const size = 2048;
    const curve = new Float32Array(size);
    const threshold = 0.55;
    const span = 1 - threshold;
    const norm = Math.tanh(2.4);
    for (let i = 0; i < size; i += 1) {
      const x = (i / (size - 1)) * 2 - 1;
      const magnitude = Math.abs(x);
      if (magnitude <= threshold) {
        curve[i] = x;
      } else {
        const shaped = threshold + span * (Math.tanh(((magnitude - threshold) / span) * 2.4) / norm);
        curve[i] = x < 0 ? -shaped : shaped;
      }
    }
    return curve;
  })();

  let settings = { ...DEFAULT_SETTINGS };
  let workletSource = null;
  let context = null;
  let workletLoaded = false;
  let workletLoading = null;
  let workletError = null;
  let lastError = null;
  let sessions = new Set();
  let audioBuffer = null;
  let audioName = '';
  let audioLoadToken = 0;
  let uiActive = false;
  let meterRunning = false;
  let meterLast = 0;
  let readyTimer = null;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const ratioFor = (semitones) => 2 ** (semitones / 12);

  function numberOr(value, fallback, min, max) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? clamp(parsed, min, max) : fallback;
  }

  function boolOr(source, key) {
    return typeof source[key] === 'boolean' ? source[key] : DEFAULT_SETTINGS[key];
  }

  function sanitizeSettings(input) {
    const source = input && typeof input === 'object' ? input : {};
    return {
      female: boolOr(source, 'female'),
      semitones: numberOr(source.semitones, DEFAULT_SETTINGS.semitones, 0, 12),
      formant: numberOr(source.formant, DEFAULT_SETTINGS.formant, 0.85, 1.5),
      body: numberOr(source.body, DEFAULT_SETTINGS.body, -8, 5),
      brightness: numberOr(source.brightness, DEFAULT_SETTINGS.brightness, -6, 14),
      hardness: numberOr(source.hardness, DEFAULT_SETTINGS.hardness, 0, 1),
      voiceVolume: numberOr(source.voiceVolume, DEFAULT_SETTINGS.voiceVolume, 0.5, 8),
      compression: numberOr(source.compression, DEFAULT_SETTINGS.compression, 0, 1),
      inputBoost: numberOr(source.inputBoost, DEFAULT_SETTINGS.inputBoost, 1, 4),
      saturation: numberOr(source.saturation, DEFAULT_SETTINGS.saturation, 0, 1),
      bassBoost: numberOr(source.bassBoost, DEFAULT_SETTINGS.bassBoost, -6, 12),
      clarity: numberOr(source.clarity, DEFAULT_SETTINGS.clarity, -6, 12),
      autoLevel: boolOr(source, 'autoLevel'),
      gateEnabled: boolOr(source, 'gateEnabled'),
      double: boolOr(source, 'double'),
      monitor: boolOr(source, 'monitor'),
      boost: numberOr(source.boost, DEFAULT_SETTINGS.boost, 0.5, 5),
      audioVolume: numberOr(source.audioVolume, DEFAULT_SETTINGS.audioVolume, 0, 3),
      audioLoop: boolOr(source, 'audioLoop'),
      audioPlaying: boolOr(source, 'audioPlaying'),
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
      audioReady: Boolean(audioBuffer),
      audioName,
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

  function createLimiter(ctx, threshold, ratio) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = threshold;
    limiter.knee.value = 2;
    limiter.ratio.value = ratio;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.08;
    return limiter;
  }

  function applySessionSettings(session) {
    const ctx = session.ctx;
    const active = settings.female;
    const power = settings.compression;
    const hard = active ? settings.hardness : 0;
    if (session.worklet) {
      session.worklet.port.postMessage({
        type: 'config',
        enabled: active,
        ratio: ratioFor(settings.semitones),
        formant: settings.formant,
        gate: settings.gateEnabled,
      });
    }
    setParam(session.preGain.gain, settings.inputBoost, ctx);
    setParam(session.eqBass.gain, settings.bassBoost, ctx);
    setParam(session.eqAir.gain, settings.clarity, ctx);
    setParam(session.highpass.frequency, active ? 95 : 20, ctx);
    setParam(session.lowShelf.gain, active ? settings.body : 0, ctx);
    setParam(session.presence.gain, active ? settings.brightness * 0.65 : 0, ctx);
    setParam(session.air.gain, active ? settings.brightness : 0, ctx);
    setParam(session.driveGain.gain, settings.saturation * 0.9 + (active ? hard * 0.35 : 0) + power * 0.15, ctx);
    const compress = active || power > 0.005;
    setParam(session.compressor.threshold, compress ? -18 - power * 16 - hard * 6 : 0, ctx);
    setParam(session.compressor.ratio, compress ? 3 + power * 8 + hard * 4 : 1, ctx);
    setParam(session.compressor.knee, compress ? 6 : 0, ctx);
    const auto = settings.autoLevel;
    setParam(session.autoComp.threshold, auto ? -36 : 0, ctx, 0.03);
    setParam(session.autoComp.ratio, auto ? 12 : 1, ctx, 0.03);
    setParam(session.autoComp.knee, auto ? 24 : 0, ctx, 0.03);
    const baseGain = active ? 1.05 + hard * 0.6 : 1;
    setParam(session.micOutput.gain, baseGain * settings.voiceVolume * (1 + power * 0.6), ctx);
    setParam(session.doubleGain.gain, active && settings.double ? 0.38 : 0, ctx);
    setParam(session.monitorGain.gain, settings.monitor ? settings.boost : 0, ctx, 0.025);
    setParam(session.musicGain.gain, audioBuffer ? settings.audioVolume : 0, ctx);
    setParam(session.musicPreviewGain.gain, audioBuffer ? settings.audioVolume * 0.75 : 0, ctx);
    if (session.musicSource) session.musicSource.loop = settings.audioLoop;
  }

  function applySettings() {
    sessions.forEach((session) => applySessionSettings(session));
    syncMusicSources();
  }

  function stopMusicSource(session) {
    if (!session || !session.musicSource) return;
    const source = session.musicSource;
    session.musicSource = null;
    try {
      source.onended = null;
      source.stop();
    } catch (_) {}
    try {
      source.disconnect();
    } catch (_) {}
  }

  function startMusicSource(session) {
    if (!audioBuffer) return;
    stopMusicSource(session);
    const source = session.ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.loop = settings.audioLoop;
    source.connect(session.musicGain);
    source.onended = () => {
      if (session.musicSource !== source) return;
      session.musicSource = null;
      try {
        source.disconnect();
      } catch (_) {}
      if (!settings.audioLoop) {
        settings.audioPlaying = false;
        post({ type: 'audio-ended' });
        postStatus();
      }
    };
    session.musicSource = source;
    try {
      source.start(0);
    } catch (_) {
      session.musicSource = null;
      try {
        source.disconnect();
      } catch (_) {}
    }
  }

  function syncMusicSources() {
    sessions.forEach((session) => {
      if (settings.audioPlaying && audioBuffer) {
        if (!session.musicSource) startMusicSource(session);
        else session.musicSource.loop = settings.audioLoop;
      } else {
        stopMusicSource(session);
      }
    });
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

    const preGain = ctx.createGain();
    preGain.gain.value = DEFAULT_SETTINGS.inputBoost;
    const highpass = createBiquad(ctx, 'highpass', 95, 0.7);
    const eqBass = createBiquad(ctx, 'lowshelf', 160, null, DEFAULT_SETTINGS.bassBoost);
    const lowShelf = createBiquad(ctx, 'lowshelf', 200, null, -3.5);
    const presence = createBiquad(ctx, 'peaking', 3200, 0.9, 3);
    const air = createBiquad(ctx, 'highshelf', 7800, null, 5);
    const eqAir = createBiquad(ctx, 'highshelf', 6000, null, DEFAULT_SETTINGS.clarity);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -25;
    compressor.knee.value = 14;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.002;
    compressor.release.value = 0.14;

    const autoComp = ctx.createDynamicsCompressor();
    autoComp.threshold.value = -36;
    autoComp.knee.value = 24;
    autoComp.ratio.value = 12;
    autoComp.attack.value = 0.004;
    autoComp.release.value = 0.25;

    const micSum = ctx.createGain();
    micSum.gain.value = 1;

    const driveShaper = ctx.createWaveShaper();
    driveShaper.curve = DRIVE_CURVE;
    driveShaper.oversample = '2x';
    const driveGain = ctx.createGain();
    driveGain.gain.value = 0;

    const doubleDelay = ctx.createDelay(0.08);
    doubleDelay.delayTime.value = 0.018;
    const doubleGain = ctx.createGain();
    doubleGain.gain.value = 0;
    const doubleLfo = ctx.createOscillator();
    doubleLfo.type = 'sine';
    doubleLfo.frequency.value = 0.32;
    const doubleLfoGain = ctx.createGain();
    doubleLfoGain.gain.value = 0.0035;
    doubleLfo.connect(doubleLfoGain);
    doubleLfoGain.connect(doubleDelay.delayTime);
    doubleLfo.start();

    const micOutput = ctx.createGain();
    micOutput.gain.value = 1;
    const maximizer = ctx.createWaveShaper();
    maximizer.curve = MAXIMIZER_CURVE;
    maximizer.oversample = '2x';
    const mixBus = ctx.createGain();
    mixBus.gain.value = 1;
    const outputLimiter = createLimiter(ctx, -0.6, 20);

    const monitorGain = ctx.createGain();
    monitorGain.gain.value = 0;
    const monitorLimiter = createLimiter(ctx, -0.5, 20);

    const musicGain = ctx.createGain();
    musicGain.gain.value = 0;
    const musicPreviewGain = ctx.createGain();
    musicPreviewGain.gain.value = 0;
    const musicPreviewLimiter = createLimiter(ctx, -2, 16);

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

    head.connect(preGain);
    preGain.connect(highpass);
    highpass.connect(eqBass);
    eqBass.connect(lowShelf);
    lowShelf.connect(presence);
    presence.connect(air);
    air.connect(eqAir);
    eqAir.connect(compressor);

    compressor.connect(autoComp);
    autoComp.connect(micSum);
    autoComp.connect(driveShaper);
    driveShaper.connect(driveGain);
    driveGain.connect(micSum);

    autoComp.connect(doubleDelay);
    doubleDelay.connect(doubleGain);
    doubleGain.connect(micSum);

    micSum.connect(micOutput);
    micOutput.connect(analyser);
    analyser.connect(analyserSink);
    analyserSink.connect(ctx.destination);
    micOutput.connect(maximizer);
    maximizer.connect(mixBus);
    maximizer.connect(monitorGain);
    monitorGain.connect(monitorLimiter);
    monitorLimiter.connect(ctx.destination);

    musicGain.connect(mixBus);
    musicGain.connect(musicPreviewGain);
    musicPreviewGain.connect(musicPreviewLimiter);
    musicPreviewLimiter.connect(ctx.destination);
    mixBus.connect(outputLimiter);
    outputLimiter.connect(destination);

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
      preGain,
      highpass,
      eqBass,
      lowShelf,
      presence,
      air,
      eqAir,
      compressor,
      autoComp,
      micSum,
      driveShaper,
      driveGain,
      doubleDelay,
      doubleGain,
      doubleLfo,
      doubleLfoGain,
      micOutput,
      maximizer,
      mixBus,
      outputLimiter,
      destination,
      analyser,
      analyserSink,
      monitorGain,
      monitorLimiter,
      musicGain,
      musicPreviewGain,
      musicPreviewLimiter,
      musicSource: null,
      processedTrack,
      buffer: new Float32Array(analyser.fftSize),
      nativeStop: processedTrack.stop.bind(processedTrack),
      nodes: [
        source,
        worklet,
        preGain,
        highpass,
        eqBass,
        lowShelf,
        presence,
        air,
        eqAir,
        compressor,
        autoComp,
        micSum,
        driveShaper,
        driveGain,
        doubleDelay,
        doubleGain,
        doubleLfoGain,
        micOutput,
        maximizer,
        mixBus,
        outputLimiter,
        destination,
        analyser,
        analyserSink,
        monitorGain,
        monitorLimiter,
        musicGain,
        musicPreviewGain,
        musicPreviewLimiter,
      ].filter(Boolean),
      cleaned: false,
    };

    applySessionSettings(session);
    if (settings.audioPlaying && audioBuffer) startMusicSource(session);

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
    stopMusicSource(session);
    try {
      session.doubleLfo.stop();
    } catch (_) {}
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

  async function handleAudioLoad(data) {
    const token = ++audioLoadToken;
    sessions.forEach((session) => stopMusicSource(session));
    audioBuffer = null;
    audioName = typeof data.name === 'string' && data.name ? data.name : 'Audio';
    lastError = null;
    postStatus();
    try {
      const ctx = getContext();
      await ctx.resume().catch(() => {});
      let raw = data.buffer;
      if (!raw || typeof raw.byteLength !== 'number') throw new Error('empty');
      if (raw instanceof ArrayBuffer) raw = raw.slice(0);
      const decoded = await ctx.decodeAudioData(raw);
      if (token !== audioLoadToken) return;
      audioBuffer = decoded;
      audioName = typeof data.name === 'string' && data.name ? data.name : 'Audio';
      lastError = null;
      applySettings();
      postStatus();
    } catch (_) {
      if (token !== audioLoadToken) return;
      audioBuffer = null;
      audioName = '';
      settings.audioPlaying = false;
      lastError = 'No se pudo reproducir ese archivo de audio';
      post({ type: 'audio-error' });
      postStatus();
    }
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
      if (context && context.state === 'suspended' && (settings.audioPlaying || settings.monitor)) {
        context.resume().catch(() => {});
      }
      applySettings();
      postStatus();
      return;
    }

    if (data.type === 'audio-load') {
      handleAudioLoad(data);
      return;
    }

    if (data.type === 'audio-clear') {
      audioLoadToken += 1;
      sessions.forEach((session) => stopMusicSource(session));
      audioBuffer = null;
      audioName = '';
      settings.audioPlaying = false;
      lastError = null;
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
