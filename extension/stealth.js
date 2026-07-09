// Hermes Chrome Fingerprint Hardening — v1
// Runs in the page's own JS context (world: MAIN, document_start), before
// page scripts. Ceiling: this only touches JS-observable, page-context
// tells. It cannot fix anything at the CDP protocol layer (how the browser
// was attached to) — that is out of scope by design, see APPLY_PATCH.md.

(() => {
  // Seeded once per page load, not persisted across reloads. A fresh seed
  // per navigation is intentional for this v1 (see chrome-stealth/verify/NOTES.md);
  // cross-reload persistence would need a background worker + storage and is
  // deferred.
  const SEED = Math.random() * 65536;

  function seededNoise(x, y, channel) {
    const n = Math.sin(x * 12.9898 + y * 78.233 + channel * 37.719 + SEED) * 43758.5453;
    return n - Math.floor(n);
  }

  // --- navigator.webdriver -------------------------------------------------
  // A plain `Object.defineProperty(navigator, 'webdriver', {value: false})`
  // still leaves the descriptor visible on Navigator.prototype, which is what
  // most detection scripts actually check. Remove it from the prototype.
  try {
    const proto = Navigator.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, "webdriver");
    if (desc && desc.configurable) {
      delete proto.webdriver;
    } else if (desc) {
      Object.defineProperty(proto, "webdriver", {
        get: () => undefined,
        configurable: true,
      });
    }
  } catch (_) {}

  // --- navigator.plugins / mimeTypes ---------------------------------------
  try {
    if (navigator.plugins.length === 0) {
      const pluginData = [
        { name: "PDF Viewer", filename: "internal-pdf-viewer", description: "Portable Document Format" },
        { name: "Chrome PDF Viewer", filename: "internal-pdf-viewer", description: "Portable Document Format" },
        { name: "Chromium PDF Viewer", filename: "internal-pdf-viewer", description: "Portable Document Format" },
        { name: "Microsoft Edge PDF Viewer", filename: "internal-pdf-viewer", description: "Portable Document Format" },
        { name: "WebKit built-in PDF", filename: "internal-pdf-viewer", description: "Portable Document Format" },
      ];

      const makeArrayLike = (items) => {
        const arr = items.slice();
        arr.namedItem = (name) => arr.find((i) => i.name === name) || null;
        arr.item = (i) => arr[i] || null;
        return arr;
      };

      const plugins = makeArrayLike(
        pluginData.map((p) => ({ ...p, length: 1 }))
      );
      const mimeTypes = makeArrayLike(
        pluginData.map((p) => ({
          type: "application/pdf",
          suffixes: "pdf",
          description: p.description,
          enabledPlugin: p,
        }))
      );

      Object.defineProperty(navigator, "plugins", { get: () => plugins, configurable: true });
      Object.defineProperty(navigator, "mimeTypes", { get: () => mimeTypes, configurable: true });
    }
  } catch (_) {}

  // --- window.chrome presence -----------------------------------------------
  try {
    if (!window.chrome) window.chrome = {};
    if (!window.chrome.runtime) window.chrome.runtime = {};
    if (typeof window.chrome.loadTimes !== "function") {
      window.chrome.loadTimes = () => ({
        requestTime: performance.timeOrigin / 1000,
        startLoadTime: performance.timeOrigin / 1000,
        commitLoadTime: performance.timeOrigin / 1000,
        finishDocumentLoadTime: performance.timeOrigin / 1000,
        finishLoadTime: performance.timeOrigin / 1000,
        firstPaintTime: performance.timeOrigin / 1000,
        navigationType: "Other",
      });
    }
    if (typeof window.chrome.csi !== "function") {
      window.chrome.csi = () => ({
        startE: performance.timeOrigin,
        onloadT: performance.timeOrigin,
        pageT: performance.now(),
        tran: 15,
      });
    }
  } catch (_) {}

  // --- hardwareConcurrency / deviceMemory -----------------------------------
  // Only override values that look VM/headless-flavored; a real Mac mini's
  // honest values are already plausible, so this is mostly a defensive no-op.
  try {
    if (navigator.hardwareConcurrency <= 2) {
      Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 8, configurable: true });
    }
    if (!navigator.deviceMemory || navigator.deviceMemory < 4) {
      Object.defineProperty(navigator, "deviceMemory", { get: () => 8, configurable: true });
    }
  } catch (_) {}

  // --- Notification.permission vs Permissions.query consistency ------------
  try {
    const origQuery = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (params) => {
      if (params && params.name === "notifications") {
        return Promise.resolve({
          state: Notification.permission === "default" ? "prompt" : Notification.permission,
          onchange: null,
        });
      }
      return origQuery(params);
    };
  } catch (_) {}

  // --- Canvas noise ----------------------------------------------------------
  // Noise must be seeded once per page load (SEED above), not re-randomized
  // per call — repeated reads within one load must match, or the
  // inconsistency itself becomes a detectable tell.
  try {
    const origGetImageData = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = function (...args) {
      const imageData = origGetImageData.apply(this, args);
      const data = imageData.data;
      for (let i = 0; i < data.length; i += 4) {
        const px = (i / 4) % imageData.width;
        const py = Math.floor(i / 4 / imageData.width);
        if (seededNoise(px, py, 0) < 0.02) {
          data[i] = Math.min(255, Math.max(0, data[i] + (seededNoise(px, py, 1) > 0.5 ? 1 : -1)));
        }
      }
      return imageData;
    };

    const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (...args) {
      try {
        const ctx = this.getContext("2d");
        if (ctx) ctx.getImageData(0, 0, Math.max(1, this.width), Math.max(1, this.height));
      } catch (_) {}
      return origToDataURL.apply(this, args);
    };
  } catch (_) {}

  // --- AudioContext noise -----------------------------------------------------
  try {
    const origGetChannelData = AudioBuffer.prototype.getChannelData;
    AudioBuffer.prototype.getChannelData = function (...args) {
      const data = origGetChannelData.apply(this, args);
      for (let i = 0; i < data.length; i += 100) {
        data[i] = data[i] + (seededNoise(i, 0, 2) - 0.5) * 1e-7;
      }
      return data;
    };
  } catch (_) {}

  // --- WebGL vendor/renderer --------------------------------------------------
  // Only fake the two UNMASKED_* params, and only when the honest value looks
  // like a software renderer (SwiftShader/ANGLE-software) rather than a real
  // GPU — on this machine (real Apple Silicon/Intel GPU) the honest string is
  // usually already plausible, so leave it alone unless it isn't.
  try {
    const SOFTWARE_RENDERER_RE = /swiftshader|software|llvmpipe/i;
    const UNMASKED_VENDOR_WEBGL = 0x9245;
    const UNMASKED_RENDERER_WEBGL = 0x9246;
    const REPLACEMENT_VENDOR = "Apple Inc.";
    const REPLACEMENT_RENDERER = "Apple GPU";

    for (const proto of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      if (!proto) continue;
      const origGetParameter = proto.prototype.getParameter;
      proto.prototype.getParameter = function (param) {
        const value = origGetParameter.call(this, param);
        if (param === UNMASKED_VENDOR_WEBGL && SOFTWARE_RENDERER_RE.test(value)) {
          return REPLACEMENT_VENDOR;
        }
        if (param === UNMASKED_RENDERER_WEBGL && SOFTWARE_RENDERER_RE.test(value)) {
          return REPLACEMENT_RENDERER;
        }
        return value;
      };
    }
  } catch (_) {}
})();
