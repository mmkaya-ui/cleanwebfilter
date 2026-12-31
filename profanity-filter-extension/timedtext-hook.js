// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 mmkaya-ui. Dual-licensed: AGPL-3.0 or commercial (see COMMERCIAL-LICENSE.md).
/**
 * CleanWeb - MV3 MAIN-World TimedText Network Hook (YouTube / YouTube-Nocookie)
 *
 * Intercepts `window.fetch` and `XMLHttpRequest` for `/api/timedtext*` at `document_start`,
 * forwarding payloads to the ISOLATED-world content script over a per-document private
 * `MessageChannel` with a strict 1500 ms fail-open timeout so playback never stalls.
 */

(function () {
  'use strict';

  if (typeof window === 'undefined' || window.__cleanwebTimedTextHookInstalled) return;
  window.__cleanwebTimedTextHookInstalled = true;

  const BRIDGE_TIMEOUT_MS = 1500;
  const MAX_PAYLOAD_BYTES = 10 * 1024 * 1024;
  let bridgePort = null;
  let nextReqId = 1;
  const pendingRequests = new Map();
  const preHandshakeQueue = [];

  function isTimedTextUrl(urlStr) {
    if (!urlStr) return false;
    try {
      const base = (typeof location !== 'undefined' && location.href) ? location.href : 'https://www.youtube.com';
      const u = new URL(String(urlStr), base);
      const host = u.hostname.toLowerCase();
      const isYtHost = (
        host === 'youtube.com' ||
        host.endsWith('.youtube.com') ||
        host === 'youtube-nocookie.com' ||
        host.endsWith('.youtube-nocookie.com')
      );
      return isYtHost && u.pathname.startsWith('/api/timedtext');
    } catch (e) {
      return false;
    }
  }

  function onBridgeReply(ev) {
    const data = ev && ev.data;
    if (!data || typeof data.id !== 'number') return;
    const req = pendingRequests.get(data.id);
    if (!req) return;
    pendingRequests.delete(data.id);
    clearTimeout(req.timer);
    req.resolve(typeof data.filteredText === 'string' ? data.filteredText : req.rawText);
  }

  function sendOverPort(entry) {
    const id = nextReqId++;
    pendingRequests.set(id, entry);
    try {
      bridgePort.postMessage({ id, url: entry.url, rawText: entry.rawText });
    } catch (e) {
      pendingRequests.delete(id);
      clearTimeout(entry.timer);
      entry.resolve(entry.rawText);
    }
  }

  function acceptPort(ev) {
    if (
      !ev ||
      ev.source !== window ||
      !ev.data ||
      ev.data.type !== '__cleanweb_port__' ||
      !ev.ports ||
      !ev.ports[0]
    ) {
      return;
    }
    try { ev.stopImmediatePropagation(); } catch (e) {}
    window.removeEventListener('message', acceptPort, true);

    bridgePort = ev.ports[0];
    bridgePort.onmessage = onBridgeReply;
    if (typeof bridgePort.start === 'function') bridgePort.start();
    try {
      bridgePort.postMessage({ type: '__cleanweb_port_ack__' });
    } catch (e) {}

    while (preHandshakeQueue.length > 0) {
      const entry = preHandshakeQueue.shift();
      if (!entry.settled) {
        sendOverPort(entry);
      }
    }
  }

  window.addEventListener('message', acceptPort, true);
  try {
    window.dispatchEvent(new CustomEvent('__cleanweb_hook_ready__'));
  } catch (e) {}

  function processViaBridge(rawText, url) {
    if (typeof rawText !== 'string' || !rawText || rawText.length > MAX_PAYLOAD_BYTES) {
      return Promise.resolve(rawText);
    }
    if (typeof MessageChannel !== 'function') {
      return Promise.resolve(rawText);
    }

    return new Promise((resolve) => {
      const entry = {
        url: String(url || ''),
        rawText,
        settled: false,
        timer: null,
        resolve(val) {
          if (entry.settled) return;
          entry.settled = true;
          resolve(val);
        }
      };

      entry.timer = setTimeout(() => {
        if (!entry.settled) {
          const idx = preHandshakeQueue.indexOf(entry);
          if (idx !== -1) preHandshakeQueue.splice(idx, 1);
          for (const [k, v] of pendingRequests.entries()) {
            if (v === entry) {
              pendingRequests.delete(k);
              break;
            }
          }
          entry.resolve(rawText);
        }
      }, BRIDGE_TIMEOUT_MS);

      if (bridgePort) {
        sendOverPort(entry);
      } else {
        preHandshakeQueue.push(entry);
      }
    });
  }

  // =========================================================================
  // 1. window.fetch Interceptor
  // =========================================================================
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = async function (input) {
      const reqUrl = (typeof input === 'string')
        ? input
        : (input && typeof input === 'object' ? (input.url || input.href || '') : '');

      if (!isTimedTextUrl(reqUrl)) {
        return origFetch.apply(this, arguments);
      }

      const response = await origFetch.apply(this, arguments);
      if (!response || !response.ok) return response;

      try {
        const contentLen = Number(response.headers && response.headers.get && response.headers.get('content-length'));
        if (Number.isFinite(contentLen) && contentLen > MAX_PAYLOAD_BYTES) {
          return response;
        }
        const cloned = response.clone();
        const rawText = await cloned.text();
        if (!rawText || rawText.length > MAX_PAYLOAD_BYTES) return response;

        const filteredText = await processViaBridge(rawText, response.url || reqUrl);
        if (typeof filteredText !== 'string' || filteredText === rawText) {
          return response;
        }

        const headers = new Headers(response.headers);
        headers.delete('content-length');
        return new Response(filteredText, {
          status: response.status,
          statusText: response.statusText,
          headers
        });
      } catch (e) {
        return response;
      }
    };
  }

  // =========================================================================
  // 2. XMLHttpRequest Interceptor
  // =========================================================================
  if (typeof XMLHttpRequest === 'function' && XMLHttpRequest.prototype) {
    const proto = XMLHttpRequest.prototype;
    const origOpen = proto.open;
    const origSend = proto.send;
    const origAbort = proto.abort;
    const origAddEventListener = proto.addEventListener;
    const origRemoveEventListener = proto.removeEventListener;

    const origReadyStateDesc = Object.getOwnPropertyDescriptor(proto, 'readyState');
    const origResponseTextDesc = Object.getOwnPropertyDescriptor(proto, 'responseText');
    const origResponseDesc = Object.getOwnPropertyDescriptor(proto, 'response');
    const origResponseXMLDesc = Object.getOwnPropertyDescriptor(proto, 'responseXML');
    const origOnRscDesc = Object.getOwnPropertyDescriptor(proto, 'onreadystatechange');
    const origOnLoadDesc = Object.getOwnPropertyDescriptor(proto, 'onload');
    const origOnLoadendDesc = Object.getOwnPropertyDescriptor(proto, 'onloadend');

    const DEFERRED_TYPES = new Set(['readystatechange', 'load', 'loadend']);
    const xhrStates = new WeakMap();
    const preOpenListeners = new WeakMap();

    function wrapInstancePropsIfOwn(xhr, st) {
      if (xhr._cwInstancePropsWrapped) return;
      xhr._cwInstancePropsWrapped = true;

      if (Object.prototype.hasOwnProperty.call(xhr, 'readyState')) {
        st.mockReadyState = xhr.readyState;
        Object.defineProperty(xhr, 'readyState', {
          configurable: true,
          get() {
            const cur = xhrStates.get(this);
            if (cur && cur.active && cur.holdReadyState !== null) return cur.holdReadyState;
            return cur ? cur.mockReadyState : 0;
          },
          set(val) {
            const cur = xhrStates.get(this);
            if (cur) cur.mockReadyState = val;
          }
        });
      }

      for (const type of DEFERRED_TYPES) {
        const prop = 'on' + type;
        if (Object.prototype.hasOwnProperty.call(xhr, prop)) {
          st.onHandlers[type] = (typeof xhr[prop] === 'function') ? xhr[prop] : null;
          Object.defineProperty(xhr, prop, {
            configurable: true,
            get() {
              const cur = xhrStates.get(this);
              if (!cur || !cur.active) return cur ? cur.onHandlers[type] : null;
              if (!cur.done && cur.mockReadyState === 4) return null;
              return cur.onHandlers[type];
            },
            set(val) {
              const cur = xhrStates.get(this);
              if (cur) cur.onHandlers[type] = (typeof val === 'function') ? val : null;
            }
          });
        }
      }
    }

    function dispatchListeners(xhr, state, type, eventObj) {
      const ev = eventObj || new Event(type);
      const onFn = state.onHandlers[type];
      if (typeof onFn === 'function') {
        try { onFn.call(xhr, ev); } catch (e) {}
      }
      const list = state.listeners[type];
      if (list && list.length > 0) {
        const snapshot = list.slice();
        for (let i = 0; i < snapshot.length; i++) {
          const item = snapshot[i];
          if (item.once) {
            const idx = list.indexOf(item);
            if (idx !== -1) list.splice(idx, 1);
          }
          try {
            if (typeof item.fn === 'function') {
              item.fn.call(xhr, ev);
            } else if (item.fn && typeof item.fn.handleEvent === 'function') {
              item.fn.handleEvent(ev);
            }
          } catch (e) {}
        }
      }
    }

    function readRawTextFromXhr(xhr) {
      const rt = xhr.responseType || '';
      try {
        if (rt === '' || rt === 'text') {
          const text = origResponseTextDesc && origResponseTextDesc.get ? origResponseTextDesc.get.call(xhr) : '';
          return (typeof text === 'string' && text.length <= MAX_PAYLOAD_BYTES) ? text : '';
        }
        if (rt === 'json') {
          const obj = origResponseDesc && origResponseDesc.get ? origResponseDesc.get.call(xhr) : null;
          if (obj === null || obj === undefined) return '';
          const json = JSON.stringify(obj);
          return (typeof json === 'string' && json.length <= MAX_PAYLOAD_BYTES) ? json : '';
        }
        if (rt === 'arraybuffer') {
          const buf = origResponseDesc && origResponseDesc.get ? origResponseDesc.get.call(xhr) : null;
          if (!buf || buf.byteLength > MAX_PAYLOAD_BYTES) return '';
          return new TextDecoder('utf-8').decode(buf);
        }
        if (rt === 'document') {
          const doc = (origResponseXMLDesc && origResponseXMLDesc.get ? origResponseXMLDesc.get.call(xhr) : null)
            || (origResponseDesc && origResponseDesc.get ? origResponseDesc.get.call(xhr) : null);
          if (!doc) return '';
          if (typeof doc.parsedText === 'string') {
            return doc.parsedText.length <= MAX_PAYLOAD_BYTES ? doc.parsedText : '';
          }
          if (typeof XMLSerializer === 'function') {
            const xml = new XMLSerializer().serializeToString(doc);
            return xml.length <= MAX_PAYLOAD_BYTES ? xml : '';
          }
          return '';
        }
      } catch (e) {}
      return '';
    }

    function applyOverrideToState(xhr, state, filteredText) {
      const rt = xhr.responseType || '';
      state.overrideText = filteredText;
      if (rt === '' || rt === 'text') {
        state.overrideResponse = filteredText;
        state.overriding = true;
      } else if (rt === 'json') {
        try {
          state.overrideResponse = JSON.parse(filteredText);
          state.overriding = true;
        } catch (e) {
          state.overriding = false;
        }
      } else if (rt === 'arraybuffer') {
        state.overrideResponse = new TextEncoder().encode(filteredText).buffer;
        state.overriding = true;
      } else if (rt === 'document') {
        try {
          const doc = new DOMParser().parseFromString(filteredText, 'text/xml');
          state.overrideResponse = doc;
          state.overrideXML = doc;
          state.overriding = true;
        } catch (e) {
          state.overriding = false;
        }
      }
    }

    function createHookedOnProp(type, origDesc) {
      if (!origDesc) return;
      Object.defineProperty(proto, 'on' + type, {
        configurable: true,
        enumerable: origDesc.enumerable,
        get() {
          const st = xhrStates.get(this);
          if (st && st.active) return st.onHandlers[type];
          return origDesc.get ? origDesc.get.call(this) : null;
        },
        set(val) {
          const st = xhrStates.get(this);
          if (st && st.active) {
            st.onHandlers[type] = (typeof val === 'function') ? val : null;
            return;
          }
          if (origDesc.set) origDesc.set.call(this, val);
        }
      });
    }

    createHookedOnProp('readystatechange', origOnRscDesc);
    createHookedOnProp('load', origOnLoadDesc);
    createHookedOnProp('loadend', origOnLoadendDesc);

    if (origReadyStateDesc && origReadyStateDesc.get) {
      Object.defineProperty(proto, 'readyState', {
        configurable: true,
        enumerable: origReadyStateDesc.enumerable,
        get() {
          const st = xhrStates.get(this);
          if (st && st.active && st.holdReadyState !== null) {
            return st.holdReadyState;
          }
          return origReadyStateDesc.get.call(this);
        }
      });
    }

    if (origResponseTextDesc && origResponseTextDesc.get) {
      Object.defineProperty(proto, 'responseText', {
        configurable: true,
        enumerable: origResponseTextDesc.enumerable,
        get() {
          const st = xhrStates.get(this);
          if (st && st.active && st.overriding && (this.responseType === '' || this.responseType === 'text')) {
            return st.overrideText;
          }
          return origResponseTextDesc.get.call(this);
        }
      });
    }

    if (origResponseDesc && origResponseDesc.get) {
      Object.defineProperty(proto, 'response', {
        configurable: true,
        enumerable: origResponseDesc.enumerable,
        get() {
          const st = xhrStates.get(this);
          if (st && st.active && st.overriding) {
            return st.overrideResponse;
          }
          return origResponseDesc.get.call(this);
        }
      });
    }

    if (origResponseXMLDesc && origResponseXMLDesc.get) {
      Object.defineProperty(proto, 'responseXML', {
        configurable: true,
        enumerable: origResponseXMLDesc.enumerable,
        get() {
          const st = xhrStates.get(this);
          if (st && st.active && st.overriding && this.responseType === 'document') {
            return st.overrideXML;
          }
          return origResponseXMLDesc.get.call(this);
        }
      });
    }

    proto.addEventListener = function (type, fn, options) {
      const st = xhrStates.get(this);
      if (st && st.active && DEFERRED_TYPES.has(type)) {
        if (!fn) return;
        const capture = typeof options === 'boolean' ? options : Boolean(options && options.capture);
        const once = Boolean(options && typeof options === 'object' && options.once);
        const list = st.listeners[type];
        if (!list.some(item => item.fn === fn && item.capture === capture)) {
          list.push({ fn, capture, once });
        }
        return;
      }
      if (!st && !this._cwNonTimedText && DEFERRED_TYPES.has(type) && fn) {
        const capture = typeof options === 'boolean' ? options : Boolean(options && options.capture);
        const once = Boolean(options && typeof options === 'object' && options.once);
        let pre = preOpenListeners.get(this);
        if (!pre) {
          pre = [];
          preOpenListeners.set(this, pre);
        }
        if (!pre.some(item => item.type === type && item.fn === fn && item.capture === capture)) {
          pre.push({ type, fn, options, capture, once });
        }
      }
      return origAddEventListener.apply(this, arguments);
    };

    proto.removeEventListener = function (type, fn, options) {
      const st = xhrStates.get(this);
      if (st && st.active && DEFERRED_TYPES.has(type)) {
        const capture = typeof options === 'boolean' ? options : Boolean(options && options.capture);
        const list = st.listeners[type];
        for (let i = list.length - 1; i >= 0; i--) {
          if (list[i].fn === fn && list[i].capture === capture) {
            list.splice(i, 1);
          }
        }
        return;
      }
      const pre = preOpenListeners.get(this);
      if (pre && DEFERRED_TYPES.has(type)) {
        const capture = typeof options === 'boolean' ? options : Boolean(options && options.capture);
        for (let i = pre.length - 1; i >= 0; i--) {
          if (pre[i].type === type && pre[i].fn === fn && pre[i].capture === capture) {
            pre.splice(i, 1);
          }
        }
      }
      return origRemoveEventListener.apply(this, arguments);
    };

    proto.open = function (method, url) {
      const prev = xhrStates.get(this);
      if (prev) prev.active = false;

      if (!isTimedTextUrl(url)) {
        this._cwNonTimedText = true;
        preOpenListeners.delete(this);
        xhrStates.delete(this);
        return origOpen.apply(this, arguments);
      }
      this._cwNonTimedText = false;

      const resolvedUrl = (() => {
        try {
          const base = (typeof location !== 'undefined' && location.href) ? location.href : 'https://www.youtube.com';
          return new URL(String(url), base).href;
        } catch (e) {
          return String(url || '');
        }
      })();

      const st = {
        active: true,
        url: resolvedUrl,
        aborted: false,
        processing: false,
        done: false,
        mockReadyState: 0,
        holdReadyState: null,
        overriding: false,
        overrideText: '',
        overrideResponse: null,
        overrideXML: null,
        deferredRscEvent: null,
        deferredLoadEvent: null,
        deferredLoadendEvent: null,
        onHandlers: {
          readystatechange: origOnRscDesc && origOnRscDesc.get ? origOnRscDesc.get.call(this) : (typeof this.onreadystatechange === 'function' ? this.onreadystatechange : null),
          load: origOnLoadDesc && origOnLoadDesc.get ? origOnLoadDesc.get.call(this) : (typeof this.onload === 'function' ? this.onload : null),
          loadend: origOnLoadendDesc && origOnLoadendDesc.get ? origOnLoadendDesc.get.call(this) : (typeof this.onloadend === 'function' ? this.onloadend : null)
        },
        listeners: {
          readystatechange: [],
          load: [],
          loadend: []
        }
      };

      wrapInstancePropsIfOwn(this, st);

      const pre = preOpenListeners.get(this);
      if (pre && pre.length > 0) {
        for (let i = 0; i < pre.length; i++) {
          const item = pre[i];
          try { origRemoveEventListener.call(this, item.type, item.fn, item.options); } catch (e) {}
          const list = st.listeners[item.type];
          if (list && !list.some(x => x.fn === item.fn && x.capture === item.capture)) {
            list.push({ fn: item.fn, capture: item.capture, once: item.once });
          }
        }
        preOpenListeners.delete(this);
      }

      if (origOnRscDesc && origOnRscDesc.set) origOnRscDesc.set.call(this, null);
      if (origOnLoadDesc && origOnLoadDesc.set) origOnLoadDesc.set.call(this, null);
      if (origOnLoadendDesc && origOnLoadendDesc.set) origOnLoadendDesc.set.call(this, null);

      xhrStates.set(this, st);

      if (!this._cwNativeListenersAttached) {
        this._cwNativeListenersAttached = true;

        origAddEventListener.call(this, 'readystatechange', (ev) => {
          const cur = xhrStates.get(this);
          if (!cur || !cur.active) return;

          const nativeRs = origReadyStateDesc && origReadyStateDesc.get ? origReadyStateDesc.get.call(this) : this.readyState;
          if (nativeRs < 4) {
            dispatchListeners(this, cur, 'readystatechange', ev);
            return;
          }

          if (cur.aborted) return;
          if (cur.done) {
            dispatchListeners(this, cur, 'readystatechange', ev);
            return;
          }

          if (this.status < 200 || this.status >= 300) {
            cur.holdReadyState = null;
            cur.done = true;
            dispatchListeners(this, cur, 'readystatechange', ev);
            if (cur.deferredLoadEvent) {
              const loadEv = cur.deferredLoadEvent;
              cur.deferredLoadEvent = null;
              dispatchListeners(this, cur, 'load', loadEv);
            }
            if (cur.deferredLoadendEvent) {
              const leEv = cur.deferredLoadendEvent;
              cur.deferredLoadendEvent = null;
              dispatchListeners(this, cur, 'loadend', leEv);
            }
            return;
          }

          cur.deferredRscEvent = ev;
          if (cur.processing) return;
          cur.processing = true;
          cur.holdReadyState = 3;

          const rawText = readRawTextFromXhr(this);
          const reqUrl = this.responseURL || cur.url;

          processViaBridge(rawText, reqUrl).then((filteredText) => {
            if (cur.aborted || !cur.active) return;
            if (typeof filteredText === 'string' && filteredText !== rawText && rawText) {
              applyOverrideToState(this, cur, filteredText);
            }
            cur.holdReadyState = null;
            cur.done = true;

            if (cur.deferredRscEvent) {
              const rscEv = cur.deferredRscEvent;
              cur.deferredRscEvent = null;
              dispatchListeners(this, cur, 'readystatechange', rscEv);
            }
            if (cur.deferredLoadEvent) {
              const loadEv = cur.deferredLoadEvent;
              cur.deferredLoadEvent = null;
              dispatchListeners(this, cur, 'load', loadEv);
            }
            if (cur.deferredLoadendEvent) {
              const leEv = cur.deferredLoadendEvent;
              cur.deferredLoadendEvent = null;
              dispatchListeners(this, cur, 'loadend', leEv);
            }
          });
        });

        origAddEventListener.call(this, 'load', (ev) => {
          const cur = xhrStates.get(this);
          if (!cur || !cur.active) return;
          if (cur.aborted) return;
          if (cur.done) {
            dispatchListeners(this, cur, 'load', ev);
          } else {
            cur.deferredLoadEvent = ev;
          }
        });

        origAddEventListener.call(this, 'loadend', (ev) => {
          const cur = xhrStates.get(this);
          if (!cur || !cur.active) return;
          if (cur.aborted) return;
          if (cur.done) {
            dispatchListeners(this, cur, 'loadend', ev);
          } else {
            cur.deferredLoadendEvent = ev;
          }
        });
      }

      return origOpen.apply(this, arguments);
    };

    proto.send = function () {
      const st = xhrStates.get(this);
      if (st && st.active) {
        st.aborted = false;
        st.processing = false;
        st.done = false;
        st.holdReadyState = null;
        st.overriding = false;
        st.deferredRscEvent = null;
        st.deferredLoadEvent = null;
        st.deferredLoadendEvent = null;
      }
      return origSend.apply(this, arguments);
    };

    proto.abort = function () {
      const st = xhrStates.get(this);
      if (st && st.active) {
        st.aborted = true;
        st.holdReadyState = null;
        st.deferredRscEvent = null;
        st.deferredLoadEvent = null;
        st.deferredLoadendEvent = null;
      }
      return origAbort.apply(this, arguments);
    };
  }
})();
