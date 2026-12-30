// Feed 100 ms mono windows to the captioner. Output remains silent.
class MicChunks extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Float32Array(1600);
    this.position = 0;
  }
  process(inputs) {
    for (const sample of inputs[0]?.[0] || []) {
      this.samples[this.position++] = sample;
      if (this.position === this.samples.length) {
        this.port.postMessage(this.samples,[this.samples.buffer]);
        this.samples = new Float32Array(1600);
        this.position = 0;
      }
    }
    return true;
  }
}
registerProcessor("mic-chunks", MicChunks);
