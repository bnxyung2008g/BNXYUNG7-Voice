const GRAIN_SECONDS = 0.04;
const SEARCH_SECONDS = 0.006;
const MIN_RATIO = 0.5;
const MAX_RATIO = 2;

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
        const previousSamples = new Float32Array(points);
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

    if (output > 1) return 1;
    if (output < -1) return -1;
    return output;
  }
}

class BnxVoiceProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.kernel = new BnxVoiceKernel(sampleRate);
    this.enabled = false;
    this.port.onmessage = (event) => {
      const message = event.data;
      if (!message || message.type !== 'config') return;
      const nextEnabled = Boolean(message.enabled);
      const rawRatio = Number(message.ratio);
      const ratio = Number.isFinite(rawRatio) ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, rawRatio)) : 1;
      if (nextEnabled && !this.enabled) this.kernel.reset();
      this.enabled = nextEnabled;
      this.kernel.setRatio(ratio);
    };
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
        firstOut.set(inputChannel.subarray(0, firstOut.length));
      }
      for (let channel = 1; channel < output.length; channel += 1) {
        output[channel].set(firstOut);
      }
      return true;
    }

    if (!inputChannel) {
      for (let i = 0; i < firstOut.length; i += 1) {
        firstOut[i] = this.kernel.processSample(0);
      }
    } else {
      const frames = Math.min(inputChannel.length, firstOut.length);
      for (let i = 0; i < frames; i += 1) {
        firstOut[i] = this.kernel.processSample(inputChannel[i]);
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
