import { resizeImageForModel } from '../utils/imageValidation';
import { sanitizeUserError, logSecurityEvent } from '../utils/security';

export const MODEL_ID = 'Xenova/siglip-base-patch16-224';

export const AI_STATUS = {
  NOT_LOADED: 'Model Not Loaded',
  LOADING: 'Loading Model',
  READY: 'Model Ready',
  ANALYZING: 'Analyzing',
  COMPLETED: 'Completed',
  FAILED: 'Failed',
};

let transformersModule = null;

async function getTransformers() {
  if (!transformersModule) {
    transformersModule = await import('@huggingface/transformers');
    transformersModule.env.allowLocalModels = false;
    transformersModule.env.useBrowserCache = true;
  }
  return transformersModule;
}

function l2Normalize(arr) {
  const vec = new Float32Array(arr.length);
  let normSq = 0;
  for (let i = 0; i < arr.length; i++) {
    vec[i] = arr[i];
    normSq += arr[i] * arr[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < vec.length; i++) {
      vec[i] /= norm;
    }
  }
  return vec;
}

class AIEngine {
  constructor() {
    this.status = AI_STATUS.NOT_LOADED;
    this.backend = null; // 'webgpu' | 'wasm'
    this.processor = null;
    this.visionModel = null;
    this.loadPromise = null;
    this.lastError = null;
    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  emit(progress = null) {
    const snap = this.getSnapshot(progress);
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {
        // ignore listener errors
      }
    }
  }

  getSnapshot(progress = null) {
    return {
      status: this.status,
      backend: this.backend,
      modelId: MODEL_ID,
      error: this.lastError,
      progress,
    };
  }

  setStatus(status, progress = null) {
    this.status = status;
    this.emit(progress);
  }

  async detectBackend() {
    if (typeof navigator !== 'undefined' && 'gpu' in navigator && navigator.gpu) {
      try {
        const adapter = await navigator.gpu.requestAdapter();
        if (adapter) {
          return 'webgpu';
        }
      } catch {
        // Fallback cleanly to WASM
      }
    }
    return 'wasm';
  }

  /**
   * Load SigLIP-B/16 processor & vision model once per session and cache in memory.
   * Uses consistent `dtype: 'q8'` (~93 MB) matching the precomputed index to avoid
   * fp32/q8 quantization drift, trying WebGPU first and falling back cleanly to WASM.
   */
  async init(onProgress) {
    if (this.visionModel && this.processor) {
      if (this.status !== AI_STATUS.ANALYZING) {
        this.setStatus(AI_STATUS.READY);
      }
      return { backend: this.backend, modelId: MODEL_ID };
    }

    if (this.loadPromise) {
      return this.loadPromise;
    }

    this.lastError = null;
    this.setStatus(AI_STATUS.LOADING, { status: 'initiate', progress: 0 });

    const progressCallback = (info) => {
      const normalized = {
        status: info?.status || 'loading',
        file: info?.file || info?.name || '',
        progress: typeof info?.progress === 'number' ? info.progress : null,
        loaded: info?.loaded ?? null,
        total: info?.total ?? null,
      };
      this.emit(normalized);
      if (typeof onProgress === 'function') {
        onProgress(normalized);
      }
    };

    this.loadPromise = (async () => {
      const preferredBackend = await this.detectBackend();

      try {
        const { AutoProcessor, SiglipVisionModel } = await getTransformers();

        const processor = await AutoProcessor.from_pretrained(MODEL_ID, {
          progress_callback: progressCallback,
        });

        let visionModel = null;
        let activeBackend = preferredBackend;

        if (preferredBackend === 'webgpu') {
          try {
            visionModel = await SiglipVisionModel.from_pretrained(MODEL_ID, {
              device: 'webgpu',
              dtype: 'q8',
              progress_callback: progressCallback,
            });
          } catch (webgpuErr) {
            console.warn('[WhereInTH] WebGPU q8 load failed, falling back to WASM q8:', webgpuErr);
            activeBackend = 'wasm';
          }
        }

        if (!visionModel) {
          activeBackend = 'wasm';
          visionModel = await SiglipVisionModel.from_pretrained(MODEL_ID, {
            device: 'wasm',
            dtype: 'q8',
            progress_callback: progressCallback,
          });
        }

        this.processor = processor;
        this.visionModel = visionModel;
        this.backend = activeBackend;
        this.setStatus(AI_STATUS.READY, { status: 'ready', progress: 100 });
        return { backend: this.backend, modelId: MODEL_ID };
      } catch (err) {
        this.processor = null;
        this.visionModel = null;
        this.backend = null;
        this.lastError = sanitizeUserError(
          err,
          'ไม่สามารถโหลดโมเดล SigLIP ONNX ได้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่'
        );
        logSecurityEvent('ai_model_load_failed', 'low', { backend: preferredBackend });
        this.setStatus(AI_STATUS.FAILED);
        throw new Error(this.lastError, { cause: err });
      } finally {
        this.loadPromise = null;
      }
    })();

    return this.loadPromise;
  }

  /**
   * Extract a unit L2-normalized 768-dim SigLIP-B/16 embedding using multi-crop averaging
   * (full frame 0.65 + 80% center crop 0.35) for higher landmark matching robustness.
   */
  async extractImageEmbedding(file, onProgress) {
    await this.init(onProgress);

    this.setStatus(AI_STATUS.ANALYZING);
    try {
      const { RawImage } = await getTransformers();
      const { blob, centerCropBlob } = await resizeImageForModel(file, 512);

      const embedBlob = async (b) => {
        const rawImage = await RawImage.fromBlob(b);
        const imageInputs = await this.processor(rawImage);
        const output = await this.visionModel(imageInputs);
        const tensor = output.pooler_output || output.image_embeds;
        return l2Normalize(tensor.data);
      };

      const fullVec = await embedBlob(blob);
      let finalVec = fullVec;

      if (centerCropBlob) {
        const cropVec = await embedBlob(centerCropBlob);
        const blended = new Float32Array(fullVec.length);
        for (let i = 0; i < fullVec.length; i++) {
          blended[i] = fullVec[i] * 0.65 + cropVec[i] * 0.35;
        }
        finalVec = l2Normalize(blended);
      }

      this.setStatus(AI_STATUS.COMPLETED);
      return {
        embedding: finalVec,
        dimensions: finalVec.length,
        backend: this.backend,
        modelId: MODEL_ID,
      };
    } catch (err) {
      this.lastError = sanitizeUserError(
        err,
        'เกิดข้อผิดพลาดระหว่างการแปลงภาพเป็น Embedding กรุณาลองใช้ภาพอื่น'
      );
      logSecurityEvent('ai_inference_failed', 'low', { backend: this.backend || 'unknown' });
      this.setStatus(AI_STATUS.FAILED);
      throw new Error(this.lastError, { cause: err });
    }
  }

  resetError() {
    if (this.status === AI_STATUS.FAILED) {
      this.lastError = null;
      this.setStatus(this.visionModel ? AI_STATUS.READY : AI_STATUS.NOT_LOADED);
    }
  }
}

export const aiEngine = new AIEngine();
export default aiEngine;
