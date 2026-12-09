# Model & Runtime Licenses & Attribution

## `beat-this-small{0,1,2}-int8.onnx` (Primary `v15.0-trinity` 3-Seed Engine)
- **Upstream Models**: Beat This! (`small0.ckpt`, `small1.ckpt`, `small2.ckpt`, GTZAN-out Band-Split RoFormer Transformers) — https://github.com/CPJKU/beat_this
- **Authors**: Francesco Foscarin, Jan Schlüter, and Gerhard Widmer (Institute of Computational Perception, Johannes Kepler University Linz, *Beat This! Accurate Beat Tracking Without DBN Postprocessing*, ISMIR 2024, `arXiv:2407.21658`)
- **License**: MIT License
- **Architecture**: Three independent random seeds of the Band-Split Rotary-Position Transformer (`small0/1/2`, 50 fps independent Beat & Downbeat logit heads) quantized via dynamic INT8 (`4.55 MiB / 4.77 MB` each; `small0` loads immediately for `<1s` instant drop-in, while `small1` & `small2` lazy-load silently in the background for zero-redundant-FFT 3-Seed Trinity fusion).
- **Local Modifications**: Extracted the exact sparse `[513 x 128]` Mel filterbank (1,004 non-zero float32 weights, 4.5 KB) into `neural-beatthis.js` with a pure-JS base-4 Radix-4 1024-pt FFT frontend (`maxAbsDiff = 6.39e-5` vs `4.47 MB logmel.onnx`), Soft-Peak Probability-Space 3-Seed Fusion (`alpha = 0.28`), and our `v15.0` Rubato Bernoulli Viterbi HMM with Penalized Bar-Phase Re-Anchor, Anti-`N/3` Downbeat Floor, Sub-Frame Parabolic Interpolation, and Hypermeter-Verified Compound 12/8 Folding (`decodeSharpTransformerDBN`) in `audio-analyzer.js`.

## `beatnet-m1-int8.bin` (Instant Zero-Dependency Fallback Engine)
- **Upstream Model**: BeatNet (`model_1_weights.pt`, GTZAN-out & GuitarSet-out trained model) — https://github.com/mjhydri/BeatNet
- **Authors**: Mojtaba Heydari, Frank Cwitkowitz, and Zhiyao Duan (University of Rochester, *BeatNet: CRNN and Particle Filtering for Online Joint Beat Downbeat and Meter Tracking*, ISMIR 2021)
- **License**: Creative Commons Attribution 4.0 International (CC BY 4.0)
- **Architecture**: Causal CRNN (`Conv1d + MaxPool1d + Linear + 2-layer LSTM(150) + Linear(3)`, 402,325 parameters) predicting joint frame-level Beat and Downbeat probabilities at 50 fps.
- **Local Modifications**: Folded LSTM `bias_ih + bias_hh` and quantized linear/LSTM weight matrices to per-row symmetric INT8 (`407.1 KB`) for zero-dependency client-side browser inference via `neural-beatnet.js`.

## `vendor/ort.wasm.min.js`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm`
- **Upstream Runtime**: ONNX Runtime Web (`onnxruntime-web`) — https://github.com/microsoft/onnxruntime
- **Authors**: Microsoft Corporation & Contributors
- **License**: MIT License
- **Usage**: Bundled locally under `vendor/` for 100% offline single-threaded WASM SIMD inference (zero CDN, zero COOP/COEP headers, zero audio upload).
