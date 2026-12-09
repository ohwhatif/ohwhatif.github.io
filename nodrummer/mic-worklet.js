/* ==========================================================================
   NoDrummer — Zero-Dropout Real-Time Mic Capture AudioWorkletProcessor
   ==========================================================================
   Runs on the browser's dedicated off-main-thread Web Audio rendering thread
   so main-thread WASM compilation, inference, or Canvas repaints NEVER drop
   live microphone PCM samples. Stamps hardware-exact `currentTime` on each
   buffer (Red Team P0-2 fix: eliminates main-thread IPC timestamp jitter).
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
    const blockEndSec = currentTime + ch.length / sampleRate;
    let srcOff = 0;
    while (srcOff < ch.length) {
      const take = Math.min(ch.length - srcOff, this._buf.length - this._off);
      this._buf.set(ch.subarray(srcOff, srcOff + take), this._off);
      this._off += take;
      srcOff += take;
      if (this._off >= this._buf.length) {
        const out = this._buf;
        const remainingInBlock = ch.length - srcOff;
        const chunkEndTime = blockEndSec - remainingInBlock / sampleRate;
        this.port.postMessage({ pcm: out, endTime: chunkEndTime }, [out.buffer]);
        this._buf = new Float32Array(2048);
        this._off = 0;
      }
    }
    return true;
  }
}

registerProcessor("nodrummer-mic-capture", MicCaptureProcessor);
