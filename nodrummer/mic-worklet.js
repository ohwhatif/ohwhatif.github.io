/* ==========================================================================
   NoDrummer — Zero-Dropout Real-Time Mic Capture AudioWorkletProcessor
   ==========================================================================
   Runs on the browser's dedicated off-main-thread Web Audio rendering thread
   so main-thread WASM compilation, BeatNet inference, or Canvas repaints
   NEVER drop live microphone PCM samples or introduce timing splices.
   ========================================================================== */
class MicCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buf = new Float32Array(2048);
    this._off = 0;
  }

  process(inputs) {
    const ch = inputs && inputs[0] && inputs[0][0];
    if (!ch || !ch.length) return true;
    let srcOff = 0;
    while (srcOff < ch.length) {
      const take = Math.min(ch.length - srcOff, this._buf.length - this._off);
      this._buf.set(ch.subarray(srcOff, srcOff + take), this._off);
      this._off += take;
      srcOff += take;
      if (this._off >= this._buf.length) {
        const out = this._buf;
        this.port.postMessage(out, [out.buffer]);
        this._buf = new Float32Array(2048);
        this._off = 0;
      }
    }
    return true;
  }
}

registerProcessor("nodrummer-mic-capture", MicCaptureProcessor);
