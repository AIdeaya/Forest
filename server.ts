import "dotenv/config";
import crypto from "crypto";
import { spawn } from "child_process";
import express from "express";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { MANUAL_DATA } from "./src/data/manualData.ts";
import { buildNaturalKoreanScript, getManualAudioCacheKey } from "./src/utils/ttsScript.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getCliArg(flag: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === flag && args[i + 1]) {
      return args[i + 1];
    }
    if (args[i].startsWith(`${flag}=`)) {
      return args[i].slice(flag.length + 1);
    }
  }
  return undefined;
}

function resolvePort(): number {
  const cliPort = Number(getCliArg("--port"));
  if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;

  const envPort = process.env.PORT;
  const nginxPort = process.env.NGINX_PORT;
  if (envPort && envPort !== nginxPort) {
    const parsed = Number(envPort);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }

  const defaultPort = Number(process.env.DEFAULT_APP_PORT);
  if (Number.isFinite(defaultPort) && defaultPort > 0) return defaultPort;

  return 3000;
}

const PORT = resolvePort();
const HOST = getCliArg("--host") || "0.0.0.0";
const TTS_CACHE_DIR = path.resolve(__dirname, ".tts-cache");
const STATIC_MANUAL_AUDIO_DIRS = [
  path.resolve(__dirname, "public", "audio", "manuals"),
  path.resolve(__dirname, "dist", "audio", "manuals"),
];

interface CachedAudioEntry {
  buffer: Buffer;
  mimeType: string;
}

// Lazy Gemini client initialization so heavy SDK load and missing env keys never delay server startup
let cachedAiClient: InstanceType<typeof import("@google/genai").GoogleGenAI> | null = null;
let cachedApiKey: string | undefined;

async function getAiClient(apiKey: string) {
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    const { GoogleGenAI } = await import("@google/genai");
    cachedApiKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        apiVersion: "v1alpha",
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedAiClient;
}

// Fast in-memory cache + persistent disk cache + deduplicated in-flight promises
const ttsMemoryCache = new Map<string, CachedAudioEntry>();
const inFlightTts = new Map<string, Promise<CachedAudioEntry>>();

function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as { status?: number; statusCode?: number; code?: number; message?: string };
  if (anyErr.status === 429 || anyErr.statusCode === 429 || anyErr.code === 429) {
    return true;
  }
  const msg = typeof anyErr.message === "string" ? anyErr.message : "";
  return msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("Quota exceeded");
}

function getHttpStatusFromError(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const anyErr = err as { status?: number; statusCode?: number };
  return anyErr.statusCode ?? anyErr.status;
}

function getSafeCacheBaseName(cacheKey: string): string {
  const slug = cacheKey.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40) || "clip";
  const hash = crypto.createHash("sha256").update(cacheKey).digest("hex").slice(0, 12);
  return `${slug}_${hash}`;
}

async function readStaticManualAudio(manualId: string): Promise<CachedAudioEntry | null> {
  const safeId = manualId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeId) return null;

  for (const dir of STATIC_MANUAL_AUDIO_DIRS) {
    try {
      const buffer = await fs.readFile(path.join(dir, `${safeId}.mp3`));
      if (buffer.length > 0) {
        return { buffer, mimeType: "audio/mpeg" };
      }
    } catch {
      // Static file not in this directory
    }
  }
  return null;
}

async function readDiskCache(cacheKey: string): Promise<CachedAudioEntry | null> {
  const baseName = getSafeCacheBaseName(cacheKey);
  const candidates: Array<{ filePath: string; mimeType: string }> = [
    { filePath: path.join(TTS_CACHE_DIR, `${baseName}.mp3`), mimeType: "audio/mpeg" },
    { filePath: path.join(TTS_CACHE_DIR, `${baseName}.wav`), mimeType: "audio/wav" },
  ];

  for (const candidate of candidates) {
    try {
      const buffer = await fs.readFile(candidate.filePath);
      if (buffer.length > 0) {
        return { buffer, mimeType: candidate.mimeType };
      }
    } catch {
      // Cache miss for this extension
    }
  }
  return null;
}

async function writeDiskCache(cacheKey: string, entry: CachedAudioEntry): Promise<void> {
  try {
    await fs.mkdir(TTS_CACHE_DIR, { recursive: true });
    const ext = entry.mimeType === "audio/mpeg" ? "mp3" : "wav";
    const baseName = getSafeCacheBaseName(cacheKey);
    const targetPath = path.join(TTS_CACHE_DIR, `${baseName}.${ext}`);
    const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tempPath, entry.buffer);
    await fs.rename(tempPath, targetPath);
  } catch (err) {
    console.warn("Failed to persist TTS audio to disk cache:", err);
  }
}

function compressWavToMp3(wavBuffer: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-f",
      "wav",
      "-i",
      "pipe:0",
      "-vn",
      "-ac",
      "1",
      "-ar",
      "24000",
      "-c:a",
      "libmp3lame",
      "-b:a",
      "64k",
      "-f",
      "mp3",
      "pipe:1",
    ]);

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];

    ffmpeg.stdout.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
    ffmpeg.stderr.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
    ffmpeg.on("error", (err) => reject(err));
    ffmpeg.on("close", (code) => {
      if (code === 0) {
        const out = Buffer.concat(stdoutChunks);
        if (out.length > 0) {
          resolve(out);
          return;
        }
      }
      reject(new Error(`ffmpeg exited with code ${code}: ${Buffer.concat(stderrChunks).toString()}`));
    });

    ffmpeg.stdin.on("error", () => {
      // Ignore EPIPE if ffmpeg exits early; close handler reports the error
    });
    ffmpeg.stdin.end(wavBuffer);
  });
}

async function generateCompressedTts(text: string): Promise<CachedAudioEntry> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error(
      "Gemini API 키가 설정되지 않았습니다. Settings > Secrets 패널에서 GEMINI_API_KEY를 확인해 주세요."
    );
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  const ai = await getAiClient(apiKey);
  const requestPayload = {
    model: "gemini-3.8-flash-lite-tts",
    contents: [
      {
        role: "user",
        parts: [
          {
            text: text.trim(),
            speechMetadata: {
              style:
                "Warm, gentle, calm, and friendly Korean female safety instructor speaking clearly at a comfortable, unhurried pace for senior members",
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: "Kore" },
        },
      },
    },
  };

  let response;
  try {
    response = await ai.models.generateContent(requestPayload);
  } catch (firstErr) {
    if (isQuotaExceededError(firstErr)) {
      const quotaErr = new Error(
        "오늘의 AI 음성 생성 무료 한도(1일 10회)에 도달했습니다."
      );
      (quotaErr as Error & { statusCode?: number }).statusCode = 429;
      throw quotaErr;
    }

    const status = getHttpStatusFromError(firstErr);
    if (status && status >= 400 && status < 500) {
      throw firstErr;
    }

    await new Promise((r) => setTimeout(r, 1200));
    try {
      response = await ai.models.generateContent(requestPayload);
    } catch (retryErr) {
      if (isQuotaExceededError(retryErr)) {
        const quotaErr = new Error(
          "오늘의 AI 음성 생성 무료 한도(1일 10회)에 도달했습니다."
        );
        (quotaErr as Error & { statusCode?: number }).statusCode = 429;
        throw quotaErr;
      }
      throw retryErr;
    }
  }

  const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  const base64Audio = inlineData?.data;
  if (!base64Audio) {
    const err = new Error("음성 데이터를 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    (err as Error & { statusCode?: number }).statusCode = 502;
    throw err;
  }

  const wavBuffer = Buffer.from(base64Audio, "base64");
  const isWav = wavBuffer.length > 12 && wavBuffer.subarray(0, 4).toString("ascii") === "RIFF";

  if (isWav) {
    try {
      const mp3Buffer = await compressWavToMp3(wavBuffer);
      return { buffer: mp3Buffer, mimeType: "audio/mpeg" };
    } catch (compressionErr) {
      console.warn("MP3 compression failed, falling back to WAV:", compressionErr);
    }
  }

  return {
    buffer: wavBuffer,
    mimeType: inlineData?.mimeType || "audio/wav",
  };
}

async function getOrCreateTtsAudio(
  cacheKey: string,
  text: string
): Promise<{ entry: CachedAudioEntry; cacheStatus: "memory" | "disk" | "generated" }> {
  const memHit = ttsMemoryCache.get(cacheKey);
  if (memHit) {
    return { entry: memHit, cacheStatus: "memory" };
  }

  const diskHit = await readDiskCache(cacheKey);
  if (diskHit) {
    if (ttsMemoryCache.size > 40) {
      const firstKey = ttsMemoryCache.keys().next().value;
      if (firstKey) ttsMemoryCache.delete(firstKey);
    }
    ttsMemoryCache.set(cacheKey, diskHit);
    return { entry: diskHit, cacheStatus: "disk" };
  }

  let pending = inFlightTts.get(cacheKey);
  if (!pending) {
    pending = generateCompressedTts(text)
      .then(async (entry) => {
        if (ttsMemoryCache.size > 40) {
          const firstKey = ttsMemoryCache.keys().next().value;
          if (firstKey) ttsMemoryCache.delete(firstKey);
        }
        ttsMemoryCache.set(cacheKey, entry);
        await writeDiskCache(cacheKey, entry);
        return entry;
      })
      .finally(() => {
        inFlightTts.delete(cacheKey);
      });
    inFlightTts.set(cacheKey, pending);
  }

  const entry = await pending;
  return { entry, cacheStatus: "generated" };
}

function sendBinaryAudio(
  res: express.Response,
  entry: CachedAudioEntry,
  cacheStatus: string
): void {
  res.setHeader("Content-Type", entry.mimeType);
  res.setHeader("Content-Length", String(entry.buffer.length));
  res.setHeader("Cache-Control", "public, max-age=604800");
  res.setHeader("X-Audio-Cache", cacheStatus);
  res.status(200).send(entry.buffer);
}

async function prewarmManualAudios(): Promise<void> {
  if (!process.env.GEMINI_API_KEY) return;
  for (const category of MANUAL_DATA) {
    const cacheKey = getManualAudioCacheKey(category.id);
    try {
      const staticHit = await readStaticManualAudio(category.id);
      if (staticHit) {
        ttsMemoryCache.set(cacheKey, staticHit);
        continue;
      }
      const existingDisk = await readDiskCache(cacheKey);
      if (existingDisk) {
        ttsMemoryCache.set(cacheKey, existingDisk);
        continue;
      }
      await getOrCreateTtsAudio(cacheKey, buildNaturalKoreanScript(category));
    } catch (err) {
      if (isQuotaExceededError(err) || getHttpStatusFromError(err) === 429) {
        console.warn("TTS prewarm stopped: daily Gemini TTS quota reached.");
        break;
      }
      console.warn(`Background TTS prewarm skipped for ${category.id}`);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Fixed 5-Manual Pre-compressed Binary MP3 Endpoint (Bundled static MP3 -> Disk cache -> Gemini)
  app.get("/api/tts/manual/:id", async (req, res) => {
    try {
      const category = MANUAL_DATA.find((item) => item.id === req.params.id);
      if (!category) {
        res.status(404).json({ error: "해당 작업 매뉴얼 분야를 찾을 수 없습니다." });
        return;
      }

      const cacheKey = getManualAudioCacheKey(category.id);
      const memHit = ttsMemoryCache.get(cacheKey);
      if (memHit) {
        sendBinaryAudio(res, memHit, "memory");
        return;
      }

      const staticHit = await readStaticManualAudio(category.id);
      if (staticHit) {
        ttsMemoryCache.set(cacheKey, staticHit);
        sendBinaryAudio(res, staticHit, "static");
        return;
      }

      const { entry, cacheStatus } = await getOrCreateTtsAudio(
        cacheKey,
        buildNaturalKoreanScript(category)
      );
      sendBinaryAudio(res, entry, cacheStatus);
    } catch (error) {
      const statusCode = isQuotaExceededError(error)
        ? 429
        : getHttpStatusFromError(error) || 500;
      const message =
        error instanceof Error ? error.message : "음성 생성 중 오류가 발생했습니다.";

      if (statusCode === 429) {
        console.warn("Manual TTS quota limit reached (429).");
        res.status(429).json({ error: message, code: "QUOTA_EXCEEDED" });
        return;
      }

      console.error("Manual TTS error:", message);
      res.status(statusCode).json({
        error:
          statusCode === 503 || statusCode === 502
            ? message
            : `AI 음성을 불러오는 중 문제가 발생했습니다. (${message})`,
      });
    }
  });

  // General AI Natural Korean TTS Binary MP3 Endpoint (used for pledge confirmations & dynamic scripts)
  app.post("/api/tts", async (req, res) => {
    try {
      const { cacheKey, text } = req.body ?? {};
      if (typeof text !== "string" || !text.trim()) {
        res.status(400).json({ error: "읽을 안내 문구가 비어 있습니다." });
        return;
      }

      if (text.length > 4000) {
        res.status(400).json({ error: "음성 변환 길이가 허용 범위를 초과했습니다." });
        return;
      }

      const key =
        typeof cacheKey === "string" && cacheKey.trim()
          ? cacheKey.trim()
          : `text_${text.trim()}`;
      const { entry, cacheStatus } = await getOrCreateTtsAudio(key, text.trim());
      sendBinaryAudio(res, entry, cacheStatus);
    } catch (error) {
      const statusCode = isQuotaExceededError(error)
        ? 429
        : getHttpStatusFromError(error) || 500;
      const message =
        error instanceof Error ? error.message : "음성 생성 중 오류가 발생했습니다.";

      if (statusCode === 429) {
        console.warn("TTS daily quota limit reached (429).");
        res.status(429).json({ error: message, code: "QUOTA_EXCEEDED" });
        return;
      }

      console.error("TTS generation error:", message);
      res.status(statusCode).json({
        error:
          statusCode === 503 || statusCode === 502
            ? message
            : `AI 음성을 불러오는 중 문제가 발생했습니다. (${message})`,
      });
    }
  });

  let vitePromise: Promise<import("vite").ViteDevServer> | null = null;
  const getViteServer = () => {
    if (!vitePromise) {
      vitePromise = import("vite").then(({ createServer: createViteServer }) =>
        createViteServer({
          server: { middlewareMode: true, hmr: false, watch: null },
          appType: "spa",
        })
      );
    }
    return vitePromise;
  };

  if (process.env.NODE_ENV === "production") {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    app.get("/@vite/client", async (_req, res, next) => {
      try {
        const vite = await getViteServer();
        const result = await vite.transformRequest("/@vite/client");
        if (result?.code) {
          const patchedCode = result.code.replace(
            "transport.connect(createHMRHandler(handleMessage));",
            "/* HMR WebSocket connection disabled */"
          );
          res.setHeader("Content-Type", "application/javascript; charset=utf-8");
          res.status(200).send(patchedCode);
          return;
        }
        next();
      } catch (err) {
        next(err);
      }
    });

    app.use(async (req, res, next) => {
      try {
        const vite = await getViteServer();
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);
    if (process.env.NODE_ENV !== "production") {
      void getViteServer();
    }
    setTimeout(() => {
      void prewarmManualAudios();
    }, 2500);
  });
}

startServer();
