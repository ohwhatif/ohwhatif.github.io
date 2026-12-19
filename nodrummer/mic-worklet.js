/* ==========================================================================
   NoDrummer — Zero-Allocation Full-Duplex Mic + Reference AudioWorklet (v30.0)
   ==========================================================================
   Runs on the browser's dedicated off-main-thread Web Audio rendering thread
   so main-thread UI, WASM inference, or Canvas repaints NEVER drop live PCM.
   - Input 0: Live microphone stream (after linear preamp gain node).
   - Input 1 (optional): Sample-synchronous tap of engine.master (post-volume)
     so PBFDAF Acoustic Echo Cancellation sees the exact drum waveform sent to
     the speaker.
   - Zero-allocation steady state: recycles transferred 512-sample Float32Array
     buffers returned by the consumer via `{ recycle: [ArrayBuffer, ...] }`.
   - Zeroes missing reference blocks per chunk so recycled buffers NEVER leak
     stale audio into PBFDAF, and supports `{ stop: true }` clean teardown.
   ========================================================================== */
const CHUNK_LEN = 512;
const MAX_POOL = 24;

class MicCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._pool = [];
    this._buf = new Float32Array(CHUNK_LEN);
    this._refBuf = new Float32Array(CHUNK_LEN);
    this._chunkHasRef = false;
    this._stopped = false;
    this._off = 0;

    this.port.onmessage = (ev) => {
      const d = ev && ev.data;
      if (!d) return;
      if (d.stop) {
        this._stopped = true;
        return;
      }
      if (!Array.isArray(d.recycle)) return;
      for (let i = 0; i < d.recycle.length; i += 1) {
        const ab = d.recycle[i];
        if (this._pool.length < MAX_POOL && ab && ab.byteLength === CHUNK_LEN * 4) {
          this._pool.push(new Float32Array(ab));
        }
      }
    };
  }

  _acquire() {
    return this._pool.length > 0 ? this._pool.pop() : new Float32Array(CHUNK_LEN);
  }

  process(inputs) {
    if (this._stopped) return false;
    const ch = inputs && inputs[0] && inputs[0][0];
    if (!ch || !ch.length) return true;
    const refIn = inputs && inputs[1];
    const refL = refIn && refIn[0];
    const refR = refIn && refIn[1];
    const hasRefBlock = Boolean(refL && refL.length === ch.length);

    const blockEndSec = currentTime + ch.length / sampleRate;
    let srcOff = 0;
    while (srcOff < ch.length) {
      const take = Math.min(ch.length - srcOff, CHUNK_LEN - this._off);
      this._buf.set(ch.subarray(srcOff, srcOff + take), this._off);
      if (hasRefBlock) {
        if (!this._chunkHasRef && this._off > 0) {
          this._refBuf.fill(0, 0, this._off);
        }
        this._chunkHasRef = true;
        if (refR && refR.length === ch.length) {
          for (let i = 0; i < take; i += 1) {
            this._refBuf[this._off + i] = 0.5 * (refL[srcOff + i] + refR[srcOff + i]);
          }
        } else {
          this._refBuf.set(refL.subarray(srcOff, srcOff + take), this._off);
        }
      } else if (this._chunkHasRef) {
        this._refBuf.fill(0, this._off, this._off + take);
      }
      this._off += take;
      srcOff += take;
      if (this._off >= CHUNK_LEN) {
        const out = this._buf;
        const remainingInBlock = ch.length - srcOff;
        const chunkEndTime = blockEndSec - remainingInBlock / sampleRate;
        if (this._chunkHasRef) {
          const refOut = this._refBuf;
          this.port.postMessage(
            { pcm: out, ref: refOut, endTime: chunkEndTime },
            [out.buffer, refOut.buffer]
          );
          this._refBuf = this._acquire();
        } else {
          this.port.postMessage({ pcm: out, endTime: chunkEndTime }, [out.buffer]);
        }
        this._buf = this._acquire();
        this._chunkHasRef = false;
        this._off = 0;
      }
    }
    return true;
  }
}

registerProcessor("nodrummer-mic-capture", MicCaptureProcessor);
