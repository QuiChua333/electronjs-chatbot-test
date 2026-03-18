import { app, BrowserWindow, ipcMain, shell } from "electron";
import { join } from "path";
import { ACCESS_TOKEN, BACKEND_URL } from "./config";
import { is } from "@electron-toolkit/utils";


// ─── Config ───────────────────────────────────────────────────────────────────

const BE_URL = BACKEND_URL.replace(/\/$/, "");
const SHOULD_LOG_API = is.dev;

function logApi(
  level: "info" | "error",
  message: string,
  data?: Record<string, unknown>,
): void {
  if (!SHOULD_LOG_API) return;
  const logger = level === "error" ? console.error : console.info;
  if (data) {
    logger(`[mainApi] ${message}`, data);
    return;
  }
  logger(`[mainApi] ${message}`);
}

function toHttpError(
  err: unknown,
  url: string,
): {
  status: number;
  body: string;
} {
  const asError = err instanceof Error ? err : new Error(String(err));
  const cause =
    typeof asError.cause === "object" && asError.cause !== null
      ? (asError.cause as { code?: string; message?: string })
      : undefined;
  const code = cause?.code;

  if (code === "UND_ERR_CONNECT_TIMEOUT") {
    return {
      status: 504,
      body: `Connect timeout while reaching backend: ${url}`,
    };
  }

  if (code === "ECONNREFUSED") {
    return {
      status: 503,
      body: `Backend connection refused: ${url}`,
    };
  }

  return {
    status: 503,
    body: `Backend request failed for ${url}: ${asError.message}`,
  };
}

function shouldOpenInExternalBrowser(url: string, appOrigin?: string): boolean {
  try {
    const parsed = new URL(url);

    if (parsed.protocol === "mailto:") return true;
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }

    if (appOrigin && parsed.origin === appOrigin) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

// ─── Window ───────────────────────────────────────────────────────────────────

function createWindow(): void {
  const rendererUrl = process.env["ELECTRON_RENDERER_URL"];
  const appOrigin = rendererUrl ? new URL(rendererUrl).origin : undefined;

  const mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.on("ready-to-show", () => {
    mainWindow.show();
  });

  // Open external links in the system browser
  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (shouldOpenInExternalBrowser(details.url, appOrigin)) {
      shell.openExternal(details.url);
    }
    return { action: "deny" };
  });

  // Handle normal anchor clicks (same-window navigation) as external URLs.
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!shouldOpenInExternalBrowser(url, appOrigin)) return;
    event.preventDefault();
    shell.openExternal(url);
  });

  // Handle backend/HTTP redirects that could otherwise navigate inside app.
  mainWindow.webContents.on("will-redirect", (event, url) => {
    if (!shouldOpenInExternalBrowser(url, appOrigin)) return;
    event.preventDefault();
    shell.openExternal(url);
  });

  // Load renderer
  if (is.dev && process.env["ELECTRON_RENDERER_URL"]) {
    mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
}

// ─── IPC Handlers ─────────────────────────────────────────────────────────────

/** Generic HTTP fetch proxy */
ipcMain.handle(
  "api:fetch",
  async (
    _event,
    args: {
      path: string;
      method?: string;
      body?: string;
      headers?: Record<string, string>;
    },
  ) => {
    const url = `${BE_URL}${args.path}`;
    const startedAt = Date.now();
    logApi("info", "fetch:request", {
      method: args.method ?? "GET",
      path: args.path,
      url,
      hasBody: Boolean(args.body),
    });
    try {
      const res = await fetch(url, {
        method: args.method ?? "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ACCESS_TOKEN}`,
          ...args.headers,
        },
        body: args.body,
      });
      const text = await res.text();
      logApi(res.ok ? "info" : "error", "fetch:response", {
        method: args.method ?? "GET",
        path: args.path,
        status: res.status,
        ok: res.ok,
        elapsedMs: Date.now() - startedAt,
      });
      return { status: res.status, ok: res.ok, body: text };
    } catch (err) {
      const mapped = toHttpError(err, url);
      logApi("error", "fetch:error", {
        method: args.method ?? "GET",
        path: args.path,
        status: mapped.status,
        elapsedMs: Date.now() - startedAt,
        error: mapped.body,
      });
      return { status: mapped.status, ok: false, body: mapped.body };
    }
  },
);

/** Streaming HTTP proxy — sends chunks back to renderer via event.sender */
ipcMain.handle(
  "api:stream",
  async (
    event,
    args: { path: string; method?: string; body?: string; streamId: string },
  ) => {
    const url = `${BE_URL}${args.path}`;
    const startedAt = Date.now();
    logApi("info", "stream:request", {
      method: args.method ?? "POST",
      path: args.path,
      url,
      streamId: args.streamId,
      hasBody: Boolean(args.body),
    });
    try {
      const res = await fetch(url, {
        method: args.method ?? "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ACCESS_TOKEN}`,
        },
        body: args.body,
      });

      if (!res.ok) {
        const errorBody = await res.text().catch(() => res.statusText);
        logApi("error", "stream:response", {
          method: args.method ?? "POST",
          path: args.path,
          streamId: args.streamId,
          status: res.status,
          ok: false,
          elapsedMs: Date.now() - startedAt,
        });
        event.sender.send("api:stream-error", {
          streamId: args.streamId,
          error: `${res.status} — ${errorBody}`,
        });
        return { ok: false, status: res.status };
      }

      if (!res.body) {
        event.sender.send("api:stream-end", { streamId: args.streamId });
        return { ok: true, status: res.status };
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          event.sender.send("api:stream-chunk", {
            streamId: args.streamId,
            chunk,
          });
        }
      } finally {
        reader.releaseLock();
      }

      event.sender.send("api:stream-end", { streamId: args.streamId });
      logApi("info", "stream:response", {
        method: args.method ?? "POST",
        path: args.path,
        streamId: args.streamId,
        status: res.status,
        ok: true,
        elapsedMs: Date.now() - startedAt,
      });
      return { ok: true, status: res.status };
    } catch (err) {
      const mapped = toHttpError(err, url);
      logApi("error", "stream:error", {
        method: args.method ?? "POST",
        path: args.path,
        streamId: args.streamId,
        status: mapped.status,
        elapsedMs: Date.now() - startedAt,
        error: mapped.body,
      });
      event.sender.send("api:stream-error", {
        streamId: args.streamId,
        error: mapped.body,
      });
      return { ok: false, status: mapped.status };
    }
  },
);

/** Multipart upload proxy */
ipcMain.handle(
  "api:upload",
  async (
    _event,
    args: {
      path: string;
      fileName: string;
      fileBuffer: ArrayBuffer;
      fileType: string;
      fields?: Record<string, string>;
    },
  ) => {
    const formData = new FormData();

    const blob = new Blob([args.fileBuffer], { type: args.fileType });
    formData.append("file", blob, args.fileName);

    if (args.fields) {
      for (const [key, value] of Object.entries(args.fields)) {
        formData.append(key, value);
      }
    }

    const url = `${BE_URL}${args.path}`;
    const startedAt = Date.now();
    logApi("info", "upload:request", {
      path: args.path,
      url,
      fileName: args.fileName,
      fileType: args.fileType,
      fileSize: args.fileBuffer.byteLength,
    });
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ACCESS_TOKEN}`,
        },
        body: formData,
      });

      const text = await res.text();
      logApi(res.ok ? "info" : "error", "upload:response", {
        path: args.path,
        status: res.status,
        ok: res.ok,
        elapsedMs: Date.now() - startedAt,
      });
      return { status: res.status, ok: res.ok, body: text };
    } catch (err) {
      const mapped = toHttpError(err, url);
      logApi("error", "upload:error", {
        path: args.path,
        status: mapped.status,
        elapsedMs: Date.now() - startedAt,
        error: mapped.body,
      });
      return { status: mapped.status, ok: false, body: mapped.body };
    }
  },
);

/** Config getter */
ipcMain.handle("config:get", () => ({
  backendUrl: BE_URL,
  accessToken: ACCESS_TOKEN,
}));

// ─── App lifecycle ────────────────────────────────────────────────────────────

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
