/* ==========================================================================
   NoDrummer — Zero-Dropout Full-Duplex Mic + Master-Bus Reference Worklet
   ==========================================================================
   Runs on the browser's dedicated off-main-thread Web Audio rendering thread
   so main-thread WASM compilation, inference, or Canvas repaints NEVER drop
   live microphone PCM samples.
   - Input 0: Live microphone stream (after linear preamp gain node)
   - Input 1 (optional): Sample-synchronous tap of engine.master (post-volume)
     so PBFDAF Acoustic Echo Cancellation sees the EXACT drum waveform sent to
     the speaker, invariant to kit switches, volume changes, topper, or fills!
   - Stamps hardware-exact `currentTime` on each 512-sample (~10.7-11.6ms)
     chunk (zero main-thread IPC timestamp jitter).
   ========================================================================== */
class MicCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buf = new Float32Array(512);
    this._refBuf = new Float32Array(512);
    this._hasRef = false;
    this._off = 0;
  }

  process(inputs) {
    const ch = inputs && inputs[0] && inputs[0][0];
    if (!ch || !ch.length) return true;
    const refIn = inputs && inputs[1];
    const refL = refIn && refIn[0];
    const refR = refIn && refIn[1];
    const hasRefBlock = Boolean(refL && refL.length === ch.length);
    if (hasRefBlock) this._hasRef = true;

    const blockEndSec = currentTime + ch.length / sampleRate;
    let srcOff = 0;
    while (srcOff < ch.length) {
      const take = Math.min(ch.length - srcOff, this._buf.length - this._off);
      this._buf.set(ch.subarray(srcOff, srcOff + take), this._off);
      if (hasRefBlock) {
        if (refR && refR.length === ch.length) {
          for (let i = 0; i < take; i += 1) {
            this._refBuf[this._off + i] = 0.5 * (refL[srcOff + i] + refR[srcOff + i]);
          }
        } else {
          this._refBuf.set(refL.subarray(srcOff, srcOff + take), this._off);
        }
      }
      this._off += take;
      srcOff += take;
      if (this._off >= this._buf.length) {
        const out = this._buf;
        const remainingInBlock = ch.length - srcOff;
        const chunkEndTime = blockEndSec - remainingInBlock / sampleRate;
        if (this._hasRef) {
          const refOut = this._refBuf;
          this.port.postMessage(
            { pcm: out, ref: refOut, endTime: chunkEndTime },
            [out.buffer, refOut.buffer]
          );
          this._refBuf = new Float32Array(512);
        } else {
          this.port.postMessage({ pcm: out, endTime: chunkEndTime }, [out.buffer]);
        }
        this._buf = new Float32Array(512);
        this._off = 0;
      }
    }
    return true;
  }
}

registerProcessor("nodrummer-mic-capture", MicCaptureProcessor);
