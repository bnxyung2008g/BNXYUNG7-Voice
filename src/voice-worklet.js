const GRAIN_SECONDS = 0.04;
const SEARCH_SECONDS = 0.006;
const MIN_RATIO = 0.5;
const MAX_RATIO = 2;
const FORMANT_SIZE = 1024;
const FORMANT_HOP = FORMANT_SIZE >> 1;
const MIN_WARP = 0.55;
const MAX_WARP = 1.6;

function softLimit(value) {
  const magnitude = Math.abs(value);
  if (magnitude <= 0.85) return value;
  const limited = 0.85 + 0.35 * Math.tanh((magnitude - 0.85) / 0.35);
  return value < 0 ? -limited : limited;
}

class BnxVoiceKernel {
  constructor(sampleRate) {
    this.grainSize = Math.max(512, Math.round(sampleRate * GRAIN_SECONDS));
    if (this.grainSize % 2 !== 0) this.grainSize += 1;
    this.hop = this.grainSize >> 1;

    this.hann = new Float32Array(this.grainSize);
    for (let i = 0; i < this.grainSize; i += 1) {
      this.hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / this.grainSize);
    }

    let ringSize = 1;
    while (ringSize < this.grainSize * 8) ringSize <<= 1;
    this.ringSize = ringSize;
    this.ringMask = ringSize - 1;
    this.ring = new Float32Array(ringSize);
    this.searchRange = Math.min(this.hop, Math.max(48, Math.round(sampleRate * SEARCH_SECONDS)));
    this.corrLength = Math.min(128, this.hop);
    this.prevSamples = new Float32Array(this.corrLength >> 1);
    this.ratio = 1;
    this.reset();
  }

  reset() {
    this.ring.fill(0);
    this.writeAbs = 0;
    this.grains = [];
    this.framesUntilSpawn = 0;
  }

  setRatio(ratio) {
    this.ratio = Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio));
  }

  sampleAt(position) {
    if (position < 0 || position > this.writeAbs - 1) return 0;
    const index = Math.floor(position);
    const fraction = position - index;
    const a = this.ring[index & this.ringMask];
    if (fraction < 1e-5) return a;
    const nextPosition = index + 1;
    const b = nextPosition <= this.writeAbs - 1 ? this.ring[nextPosition & this.ringMask] : 0;
    return a + (b - a) * fraction;
  }

  spawnGrain(writeAbs, previous) {
    const ratio = this.ratio;
    const lookahead = ratio > 1 ? (this.grainSize - 1) * (ratio - 1) : 0;
    const maxStart = writeAbs - lookahead;
    let start = maxStart;

    if (previous && this.searchRange > 0) {
      const previousRead = previous.start + previous.elapsed * previous.ratio;
      const available = this.writeAbs - 1 - previousRead;
      const maxFrames = Math.floor(available / previous.ratio);
      const points = Math.min(this.corrLength >> 1, Math.floor(maxFrames / 2) + 1);
      if (points >= 8) {
        const previousSamples = this.prevSamples;
        const previousStep = 2 * previous.ratio;
        let position = previousRead;
        for (let p = 0; p < points; p += 1) {
          previousSamples[p] = this.sampleAt(position);
          position += previousStep;
        }

        let bestScore = -Infinity;
        const candidateStep = 2 * ratio;
        for (let offset = 0; offset <= this.searchRange * 2; offset += 2) {
          const candidate = maxStart - offset;
          let correlation = 0;
          let energy = 1e-9;
          let candidatePosition = candidate;
          for (let p = 0; p < points; p += 1) {
            const sample = this.sampleAt(candidatePosition);
            correlation += previousSamples[p] * sample;
            energy += sample * sample;
            candidatePosition += candidateStep;
          }
          const score = correlation / Math.sqrt(energy);
          if (score > bestScore + 1e-6) {
            bestScore = score;
            start = candidate;
          }
        }
      }
    }

    this.grains.push({ start, elapsed: 0, ratio });
  }

  processSample(sample) {
    this.ring[this.writeAbs & this.ringMask] = sample;
    this.writeAbs += 1;

    let output = 0;
    const grains = this.grains;
    for (let index = grains.length - 1; index >= 0; index -= 1) {
      const grain = grains[index];
      const position = grain.start + grain.elapsed * grain.ratio;
      output += this.sampleAt(position) * this.hann[grain.elapsed];
      grain.elapsed += 1;
      if (grain.elapsed >= this.grainSize) grains.splice(index, 1);
    }

    this.framesUntilSpawn -= 1;
    if (this.framesUntilSpawn <= 0) {
      const previous = grains.length > 0 ? grains[grains.length - 1] : null;
      this.spawnGrain(this.writeAbs, previous);
      this.framesUntilSpawn = this.hop;
    }

    if (output > 8) return 8;
    if (output < -8) return -8;
    return output;
  }
}

class BnxFFT {
  constructor(size) {
    this.size = size;
    const bits = Math.round(Math.log2(size));
    this.rev = new Uint16Array(size);
    for (let i = 0; i < size; i += 1) {
      let reversed = 0;
      for (let bit = 0; bit < bits; bit += 1) {
        reversed = (reversed << 1) | ((i >> bit) & 1);
      }
      this.rev[i] = reversed;
    }
    const half = size >> 1;
    this.cos = new Float32Array(half);
    this.sin = new Float32Array(half);
    for (let i = 0; i < half; i += 1) {
      const angle = (2 * Math.PI * i) / size;
      this.cos[i] = Math.cos(angle);
      this.sin[i] = Math.sin(angle);
    }
  }

  transform(re, im, inverse) {
    const n = this.size;
    const rev = this.rev;
    for (let i = 0; i < n; i += 1) {
      const j = rev[i];
      if (j > i) {
        const tr = re[i];
        re[i] = re[j];
        re[j] = tr;
        const ti = im[i];
        im[i] = im[j];
        im[j] = ti;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1;
      const step = n / len;
      for (let base = 0; base < n; base += len) {
        for (let j = 0, k = 0; j < half; j += 1, k += step) {
          const c = this.cos[k];
          const s = inverse ? this.sin[k] : -this.sin[k];
          const a = base + j;
          const b = a + half;
          const xr = re[b] * c - im[b] * s;
          const xi = re[b] * s + im[b] * c;
          re[b] = re[a] - xr;
          im[b] = im[a] - xi;
          re[a] += xr;
          im[a] += xi;
        }
      }
    }
    if (inverse) {
      const scale = 1 / n;
      for (let i = 0; i < n; i += 1) {
        re[i] *= scale;
        im[i] *= scale;
      }
    }
  }
}

class BnxFormantStage {
  constructor(sampleRate) {
    const n = FORMANT_SIZE;
    this.size = n;
    this.hop = FORMANT_HOP;
    this.mask = n - 1;
    this.window = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      this.window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    }
    this.fft = new BnxFFT(n);
    this.inRing = new Float32Array(n);
    this.outAccum = new Float32Array(n);
    this.outReady = new Float32Array(this.hop);
    this.frameRe = new Float32Array(n);
    this.frameIm = new Float32Array(n);
    this.mag = new Float32Array((n >> 1) + 1);
    this.logRe = new Float32Array(n);
    this.logIm = new Float32Array(n);
    this.env = new Float32Array((n >> 1) + 1);
    this.gain = new Float32Array((n >> 1) + 1);
    this.warp = 1;
    this.cutoff = Math.max(32, Math.round(0.0025 * sampleRate));
    const maxCutoff = (n >> 1) - 8;
    if (this.cutoff > maxCutoff) this.cutoff = maxCutoff;
    this.reset();
  }

  reset() {
    this.inRing.fill(0);
    this.outAccum.fill(0);
    this.outReady.fill(0);
    this.inPos = 0;
    this.hopCount = 0;
    this.outPos = this.hop;
  }

  setWarp(warp) {
    this.warp = Math.min(MAX_WARP, Math.max(MIN_WARP, warp));
  }

  process(sample) {
    let output = 0;
    if (this.outPos < this.hop) {
      output = this.outReady[this.outPos];
      this.outPos += 1;
    }
    this.inRing[this.inPos] = sample;
    this.inPos = (this.inPos + 1) & this.mask;
    this.hopCount += 1;
    if (this.hopCount >= this.hop) {
      this.hopCount = 0;
      this.processFrame();
    }
    if (output > 8) return 8;
    if (output < -8) return -8;
    return output;
  }

  processFrame() {
    const n = this.size;
    const hop = this.hop;
    const half = n >> 1;
    const mask = this.mask;
    const re = this.frameRe;
    const im = this.frameIm;
    const win = this.window;
    const ring = this.inRing;

    for (let i = 0; i < n; i += 1) {
      re[i] = ring[(this.inPos + i) & mask] * win[i];
      im[i] = 0;
    }

    this.fft.transform(re, im, false);

    const mag = this.mag;
    for (let k = 0; k <= half; k += 1) {
      const r = re[k];
      const i = im[k];
      mag[k] = Math.log(Math.sqrt(r * r + i * i) + 1e-5);
    }

    const logRe = this.logRe;
    const logIm = this.logIm;
    logRe[0] = mag[0];
    logIm[0] = 0;
    for (let k = 1; k < half; k += 1) {
      logRe[k] = mag[k];
      logRe[n - k] = mag[k];
      logIm[k] = 0;
      logIm[n - k] = 0;
    }
    logRe[half] = mag[half];
    logIm[half] = 0;

    this.fft.transform(logRe, logIm, true);

    const cutoff = this.cutoff;
    for (let k = 0; k < n; k += 1) logIm[k] = 0;
    for (let k = cutoff + 1; k < n - cutoff; k += 1) logRe[k] = 0;
    this.fft.transform(logRe, logIm, false);

    const env = this.env;
    for (let k = 0; k <= half; k += 1) {
      let value = logRe[k];
      if (value < -12) value = -12;
      else if (value > 12) value = 12;
      env[k] = Math.exp(value);
    }

    const gain = this.gain;
    const warp = this.warp;
    for (let k = 0; k <= half; k += 1) {
      const source = k / warp;
      let target;
      if (source <= 0) {
        target = env[0];
      } else if (source >= half) {
        target = env[half];
      } else {
        const i0 = Math.floor(source);
        const fraction = source - i0;
        target = env[i0] * (1 - fraction) + env[i0 + 1] * fraction;
      }
      const base = env[k] > 1e-4 ? env[k] : 1e-4;
      let value = target / base;
      if (value < 0.2) value = 0.2;
      else if (value > 5) value = 5;
      gain[k] = value;
    }

    for (let k = 0; k <= half; k += 1) {
      const value = gain[k];
      re[k] *= value;
      im[k] *= value;
      if (k > 0 && k < half) {
        const mirror = n - k;
        re[mirror] = re[k];
        im[mirror] = -im[k];
      }
    }

    this.fft.transform(re, im, true);

    const accum = this.outAccum;
    for (let i = 0; i < n; i += 1) accum[i] += re[i];
    const ready = this.outReady;
    for (let i = 0; i < hop; i += 1) ready[i] = accum[i];
    accum.copyWithin(0, hop);
    accum.fill(0, n - hop);
    this.outPos = 0;
  }
}

class BnxVoiceProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.kernel = new BnxVoiceKernel(sampleRate);
    this.formant = new BnxFormantStage(sampleRate);
    this.enabled = false;
    this.gateEnabled = false;
    this.gateThreshold = 0.005;
    this.gateHoldMax = Math.round(sampleRate * 0.14);
    this.gateHold = 0;
    this.gateGain = 1;
    this.port.onmessage = (event) => {
      const message = event.data;
      if (!message || message.type !== 'config') return;
      const nextEnabled = Boolean(message.enabled);
      const rawRatio = Number(message.ratio);
      const ratio = Number.isFinite(rawRatio) ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, rawRatio)) : 1;
      const rawFormant = Number(message.formant);
      const formant = Number.isFinite(rawFormant) ? Math.min(1.5, Math.max(0.85, rawFormant)) : 1.3;
      if (nextEnabled && !this.enabled) {
        this.kernel.reset();
        this.formant.reset();
      }
      this.enabled = nextEnabled;
      this.kernel.setRatio(ratio);
      this.formant.setWarp(Math.min(MAX_WARP, Math.max(MIN_WARP, formant / ratio)));
      const nextGate = Boolean(message.gate);
      if (nextGate !== this.gateEnabled) {
        this.gateHold = 0;
        this.gateGain = 1;
      }
      this.gateEnabled = nextGate;
    };
  }

  gateSample(sample) {
    if (!this.gateEnabled) return sample;
    const level = Math.abs(sample);
    if (level >= this.gateThreshold) this.gateHold = this.gateHoldMax;
    else if (this.gateHold > 0) this.gateHold -= 1;
    const open = this.gateHold > 0;
    const coeff = open ? 0.035 : 0.0006;
    this.gateGain += ((open ? 1 : 0) - this.gateGain) * coeff;
    return sample * this.gateGain;
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const firstOut = output[0];
    const inputChannel = input && input.length > 0 ? input[0] : null;

    if (!this.enabled) {
      if (!inputChannel) {
        firstOut.fill(0);
      } else {
        const frames = Math.min(inputChannel.length, firstOut.length);
        for (let i = 0; i < frames; i += 1) {
          firstOut[i] = this.gateSample(inputChannel[i]);
        }
        if (frames < firstOut.length) firstOut.fill(0, frames);
      }
      for (let channel = 1; channel < output.length; channel += 1) {
        output[channel].set(firstOut);
      }
      return true;
    }

    if (!inputChannel) {
      for (let i = 0; i < firstOut.length; i += 1) {
        firstOut[i] = softLimit(this.formant.process(this.kernel.processSample(0)));
      }
    } else {
      const frames = Math.min(inputChannel.length, firstOut.length);
      for (let i = 0; i < frames; i += 1) {
        firstOut[i] = softLimit(this.formant.process(this.kernel.processSample(this.gateSample(inputChannel[i]))));
      }
      if (frames < firstOut.length) firstOut.fill(0, frames);
    }
    for (let channel = 1; channel < output.length; channel += 1) {
      output[channel].set(firstOut);
    }
    return true;
  }
}

registerProcessor('bnx-voice-processor', BnxVoiceProcessor);
