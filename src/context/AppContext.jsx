import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import aiEngine, { AI_STATUS, MODEL_ID } from '../services/aiEngine';
import { loadDataset } from '../services/datasetLoader';
import { searchByEmbedding, searchByExifGps } from '../services/imageSearch';
import {
  loadHistory,
  saveHistoryItem,
  deleteHistoryItem,
  clearHistory,
} from '../services/historyStorage';
import { extractExifGps } from '../utils/exifParser';
import {
  validateImageFile,
  inspectImageQuality,
  createThumbnailDataUrl,
} from '../utils/imageValidation';
import { formatCoords } from '../utils/geoUtils';
import {
  AnalysisRateLimiter,
  sanitizeFilename,
  sanitizeUserError,
  logSecurityEvent,
} from '../utils/security';

const AppContext = createContext(null);
const analysisRateLimiter = new AnalysisRateLimiter({
  maxRequests: 8,
  windowMs: 60_000,
  cooldownMs: 15_000,
});

const INITIAL_ANALYSIS_STATE = {
  status: 'idle', // 'idle' | 'running' | 'completed' | 'error'
  error: null,
  elapsedMs: 0,
  steps: {
    validate: { state: 'pending', detail: '' },
    exif: { state: 'pending', detail: '' },
    dataset: { state: 'pending', detail: '' },
    model: { state: 'pending', detail: '' },
    embed: { state: 'pending', detail: '' },
    search: { state: 'pending', detail: '' },
  },
};

export function AppProvider({ children }) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  const [aiStatus, setAiStatus] = useState(AI_STATUS.NOT_LOADED);
  const [aiBackend, setAiBackend] = useState(null);
  const [modelProgress, setModelProgress] = useState(null);

  const [datasetStatus, setDatasetStatus] = useState({
    loading: true,
    available: false,
    reason: null,
    meta: {
      locationCount: 0,
      imageCount: 0,
      provinceCount: 0,
      modelId: null,
      generatedAt: null,
    },
  });

  const [analysisState, setAnalysisState] = useState(INITIAL_ANALYSIS_STATE);
  const [lastResult, setLastResult] = useState(null);
  const [history, setHistory] = useState(() => loadHistory());

  const previewUrlRef = useRef(null);

  // Subscribe to AI Engine status updates
  useEffect(() => {
    const unsubscribe = aiEngine.subscribe((snap) => {
      setAiStatus(snap.status);
      setAiBackend(snap.backend);
      if (snap.progress) {
        setModelProgress(snap.progress);
      }
    });
    return unsubscribe;
  }, []);

  // Load dataset metadata lazily on startup
  useEffect(() => {
    let active = true;
    loadDataset().then((ds) => {
      if (!active) return;
      setDatasetStatus({
        loading: false,
        available: ds.available,
        reason: ds.reason,
        meta: ds.meta,
      });
    });
    return () => {
      active = false;
    };
  }, []);

  // Cleanup object URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const selectFile = useCallback((file) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setSelectedFile(file);
    setPreviewUrl(url);
    setAnalysisState(INITIAL_ANALYSIS_STATE);
  }, []);

  const clearSelectedFile = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setAnalysisState(INITIAL_ANALYSIS_STATE);
  }, []);

  const updateStep = useCallback((stepId, patch) => {
    setAnalysisState((prev) => ({
      ...prev,
      steps: {
        ...prev.steps,
        [stepId]: {
          ...prev.steps[stepId],
          ...patch,
        },
      },
    }));
  }, []);

  const startAnalysis = useCallback(
    async (fileToAnalyze) => {
      const file = fileToAnalyze || selectedFile;
      if (!file) return;

      const rateCheck = analysisRateLimiter.checkAndRecord();
      if (!rateCheck.allowed) {
        setAnalysisState({
          ...INITIAL_ANALYSIS_STATE,
          status: 'error',
          error: rateCheck.message,
        });
        return;
      }

      const totalStart = performance.now();
      aiEngine.resetError();
      setAnalysisState({
        status: 'running',
        error: null,
        elapsedMs: 0,
        steps: {
          validate: { state: 'active', detail: 'กำลังตรวจสอบ MIME type และขนาดไฟล์...' },
          exif: { state: 'pending', detail: '' },
          dataset: { state: 'pending', detail: '' },
          model: { state: 'pending', detail: '' },
          embed: { state: 'pending', detail: '' },
          search: { state: 'pending', detail: '' },
        },
      });

      try {
        // Step 1: File Validation & Quality Inspection
        let stepStart = performance.now();
        const validation = await validateImageFile(file);
        if (!validation.valid) {
          updateStep('validate', { state: 'error', detail: validation.error });
          throw new Error(validation.error);
        }
        const [quality, thumbnailUrl] = await Promise.all([
          inspectImageQuality(file),
          createThumbnailDataUrl(file).catch(() => null),
        ]);
        updateStep('validate', {
          state: 'done',
          durationMs: performance.now() - stepStart,
          detail: `${quality.width}×${quality.height} px • Sharpness ${quality.sharpnessScore}${
            quality.isBlurry ? ' (ภาพอาจเบลอ)' : ''
          }`,
        });

        // Step 2: EXIF GPS Extraction
        stepStart = performance.now();
        updateStep('exif', { state: 'active', detail: 'กำลังอ่าน EXIF Metadata ภายในเครื่อง...' });
        const exif = await extractExifGps(file);
        updateStep('exif', {
          state: 'done',
          durationMs: performance.now() - stepStart,
          detail: exif.hasGps
            ? `พบพิกัด GPS: ${formatCoords(exif.gps.lat, exif.gps.lng, 4)}`
            : 'ไม่พบพิกัด EXIF GPS — จะดำเนินการวิเคราะห์ด้วย AI Model',
        });

        // Step 3: Load Reference Dataset
        stepStart = performance.now();
        updateStep('dataset', {
          state: 'active',
          detail: 'กำลังโหลดฐานข้อมูล Vector Embeddings สถานที่ในประเทศไทย...',
        });
        const dataset = await loadDataset();
        setDatasetStatus({
          loading: false,
          available: dataset.available,
          reason: dataset.reason,
          meta: dataset.meta,
        });
        updateStep('dataset', {
          state: 'done',
          durationMs: performance.now() - stepStart,
          detail: dataset.available
            ? `พร้อมใช้งาน: ${dataset.meta.locationCount} สถานที่ / ${dataset.meta.imageCount} ภาพอ้างอิง`
            : dataset.reason || 'ยังไม่มีไฟล์ฐานข้อมูลอ้างอิง',
        });

        let searchOutcome = null;
        let method = 'clip_embedding';
        let usedBackend = aiEngine.backend;
        let usedModelId = MODEL_ID;

        if (exif.hasGps) {
          // GPS path: prioritize EXIF GPS verification
          method = 'exif_gps';
          updateStep('model', {
            state: 'skipped',
            detail: 'ข้ามการโหลด AI Model เนื่องจากพบพิกัด EXIF GPS ในไฟล์ภาพแล้ว',
          });
          updateStep('embed', {
            state: 'skipped',
            detail: 'ใช้พิกัด GPS โดยตรงจากข้อมูล EXIF',
          });
          stepStart = performance.now();
          updateStep('search', {
            state: 'active',
            detail: 'กำลังจับคู่พิกัด EXIF GPS กับสถานที่ใกล้เคียงในประเทศไทย...',
          });
          searchOutcome = searchByExifGps(exif.gps, dataset, 3);
          updateStep('search', {
            state: 'done',
            durationMs: performance.now() - stepStart,
            detail: searchOutcome.statusMessage,
          });
          usedModelId = null;
        } else {
          // Visual AI Path: Load CLIP ONNX Model -> Extract Embedding -> Vector Search
          stepStart = performance.now();
          updateStep('model', {
            state: 'active',
            detail: 'กำลังตรวจสอบ WebGPU / WASM และเตรียมโมเดล SigLIP-B/16 ONNX...',
          });
          const initRes = await aiEngine.init((p) => {
            if (p?.file && typeof p?.progress === 'number') {
              updateStep('model', {
                state: 'active',
                detail: `กำลังโหลด ${p.file} (${Math.round(p.progress)}%)`,
              });
            }
          });
          usedBackend = initRes.backend;
          usedModelId = initRes.modelId;
          updateStep('model', {
            state: 'done',
            durationMs: performance.now() - stepStart,
            detail: `พร้อมใช้งานผ่าน ${initRes.backend.toUpperCase()} (${initRes.modelId})`,
          });

          stepStart = performance.now();
          updateStep('embed', {
            state: 'active',
            detail: 'กำลังแปลงภาพ (Full + Center Crop) เป็น 768-dim SigLIP Embedding...',
          });
          const embedResult = await aiEngine.extractImageEmbedding(file);
          updateStep('embed', {
            state: 'done',
            durationMs: performance.now() - stepStart,
            detail: `สร้าง Vector ขนาด ${embedResult.dimensions} มิติสำเร็จ`,
          });

          stepStart = performance.now();
          updateStep('search', {
            state: 'active',
            detail: 'กำลังคำนวณ Cosine Similarity กับฐานข้อมูลภาพอ้างอิง...',
          });
          searchOutcome = searchByEmbedding(embedResult.embedding, dataset, {
            topK: 3,
            quality,
          });
          updateStep('search', {
            state: 'done',
            durationMs: performance.now() - stepStart,
            detail: `จัดอันดับเสร็จสิ้น (${searchOutcome.results.length} รายการ)`,
          });
        }

        const totalMs = Math.round(performance.now() - totalStart);
        if (searchOutcome.status === 'outside_thailand') {
          logSecurityEvent('exif_gps_outside_thailand', 'low', { fileName: sanitizeFilename(file.name) });
        }
        const resultRecord = {
          id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          fileName: sanitizeFilename(file.name),
          imageUrl: previewUrlRef.current,
          thumbnailUrl,
          method,
          status: searchOutcome.status,
          statusMessage: searchOutcome.statusMessage,
          exif,
          quality,
          results: searchOutcome.results,
          topResult: searchOutcome.results[0] || null,
          processingTimeMs: totalMs,
          backend: usedBackend,
          modelId: usedModelId,
          datasetStats: {
            locationCount: dataset.meta.locationCount,
            imageCount: dataset.meta.imageCount,
          },
          analyzedAt: new Date().toISOString(),
        };

        setLastResult(resultRecord);

        // Save lightweight copy to LocalStorage (without transient blob URL)
        const persistedRecord = { ...resultRecord, imageUrl: null };
        const updatedHistory = saveHistoryItem(persistedRecord);
        setHistory(updatedHistory);

        setAnalysisState((prev) => ({
          ...prev,
          status: 'completed',
          elapsedMs: totalMs,
        }));
      } catch (err) {
        const totalMs = Math.round(performance.now() - totalStart);
        setAnalysisState((prev) => ({
          ...prev,
          status: 'error',
          error: sanitizeUserError(
            err,
            'เกิดข้อผิดพลาดระหว่างวิเคราะห์ภาพ กรุณาลองใหม่อีกครั้ง'
          ),
          elapsedMs: totalMs,
        }));
      }
    },
    [selectedFile, updateStep]
  );

  const retryAnalysis = useCallback(() => {
    if (selectedFile) {
      startAnalysis(selectedFile);
    }
  }, [selectedFile, startAnalysis]);

  const openHistoryRecord = useCallback((record) => {
    setLastResult(record);
  }, []);

  const removeHistoryItem = useCallback((id) => {
    setHistory(deleteHistoryItem(id));
  }, []);

  const clearAllHistory = useCallback(() => {
    setHistory(clearHistory());
  }, []);

  return (
    <AppContext.Provider
      value={{
        selectedFile,
        previewUrl,
        selectFile,
        clearSelectedFile,
        aiStatus,
        aiBackend,
        modelProgress,
        datasetStatus,
        analysisState,
        startAnalysis,
        retryAnalysis,
        lastResult,
        history,
        openHistoryRecord,
        removeHistoryItem,
        clearAllHistory,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
