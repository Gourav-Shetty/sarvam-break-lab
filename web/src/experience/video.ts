/**
 * Lazy video engine for the experience (adapted from the dkton.at DktonVideo pattern).
 * Every <video> is disarmed on adoption, loaded only near the viewport (150% margin, max 2 at once),
 * played only within 10% of the viewport, paused when the tab is hidden, and left alone under reduced motion.
 * Videos marked [data-video-managed] (the lightbox player) are never touched.
 */

const LOAD_MARGIN = "150% 0px";
const PLAY_MARGIN = "10% 0px";
const MAX_CONCURRENT = 2;
const IDLE_WARM = 1;

interface Item {
  el: HTMLVideoElement;
  url: string;
  loaded: boolean;
  queued: boolean;
  settled: boolean;
  near: boolean;
  wantPlay: boolean;
}

export interface VideoStats {
  total: number;
  loaded: number;
  playing: number;
  decoded: number;
  inflight: number;
  queued: number;
}

export class ExperienceVideo {
  private items: Item[] = [];
  private known = new WeakSet<HTMLVideoElement>();
  private byEl = new WeakMap<HTMLVideoElement, Item>();
  private queue: Item[] = [];
  private inflight = 0;
  private reduced = false;
  private loadIO: IntersectionObserver | null = null;
  private playIO: IntersectionObserver | null = null;
  private mo: MutationObserver | null = null;
  private gateObserver: MutationObserver | null = null;
  private warmTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor() {
    if (typeof window === "undefined") return;
    this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if ("IntersectionObserver" in window) {
      this.loadIO = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            const item = this.byEl.get(e.target as HTMLVideoElement);
            if (item && e.isIntersecting) this.request(item);
          }
        },
        { rootMargin: LOAD_MARGIN },
      );
      this.playIO = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            const item = this.byEl.get(e.target as HTMLVideoElement);
            if (!item) continue;
            item.near = e.isIntersecting;
            if (e.isIntersecting) this.play(item);
            else this.pause(item);
          }
        },
        { rootMargin: PLAY_MARGIN },
      );
    }
    this.refresh();
    this.mo = new MutationObserver((records) => {
      for (const r of records) {
        r.addedNodes.forEach((n) => {
          if (n.nodeType === 1) this.sweep(n as Element);
        });
      }
    });
    this.mo.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("load", this.onLoad, { once: true });
  }

  private disarm(v: HTMLVideoElement): boolean {
    const src = v.getAttribute("src");
    if (src && !v.hasAttribute("data-src")) v.setAttribute("data-src", src);
    if (src) {
      v.removeAttribute("src");
      if (v.networkState === 2) v.load();
    }
    v.removeAttribute("autoplay");
    v.preload = "none";
    return true;
  }

  private request(item: Item): void {
    if (item.loaded || item.queued || this.destroyed) return;
    item.queued = true;
    this.queue.push(item);
    this.pump();
  }

  private pump(): void {
    while (this.inflight < MAX_CONCURRENT && this.queue.length > 0) {
      const item = this.queue.shift()!;
      item.queued = false;
      this.begin(item);
    }
  }

  private begin(item: Item): void {
    item.loaded = true;
    this.inflight++;
    const done = () => {
      if (item.settled) return;
      item.settled = true;
      this.inflight = Math.max(0, this.inflight - 1);
      this.pump();
    };
    item.el.addEventListener(
      "loadeddata",
      () => {
        done();
        if (item.wantPlay) this.start(item);
      },
      { once: true },
    );
    item.el.addEventListener("error", done, { once: true });
    setTimeout(done, 4000);
    item.el.preload = "auto";
    item.el.src = item.url;
    item.el.load();
  }

  private start(item: Item): void {
    if (this.reduced || this.destroyed) return;
    const p = item.el.play();
    if (p && typeof p.catch === "function") p.catch(() => undefined);
  }

  private play(item: Item): void {
    item.wantPlay = true;
    if (!item.loaded) {
      this.request(item);
      return;
    }
    if (item.el.readyState >= 2) this.start(item);
  }

  private pause(item: Item): void {
    item.wantPlay = false;
    if (!item.el.paused) item.el.pause();
  }

  private adopt(v: HTMLVideoElement): void {
    if (this.known.has(v) || v.hasAttribute("data-video-managed")) return;
    this.disarm(v);
    const url = v.getAttribute("data-src");
    this.known.add(v);
    if (!url) return;
    const item: Item = { el: v, url, loaded: false, queued: false, settled: false, near: false, wantPlay: false };
    this.items.push(item);
    this.byEl.set(v, item);
    if (this.loadIO) this.loadIO.observe(v);
    else this.request(item);
    if (this.playIO) this.playIO.observe(v);
    else this.play(item);
  }

  private sweep(node: Element): void {
    if (node.tagName === "VIDEO") {
      this.adopt(node as HTMLVideoElement);
      return;
    }
    node.querySelectorAll?.("video").forEach((v) => this.adopt(v));
  }

  refresh(): void {
    document.querySelectorAll("video").forEach((v) => this.adopt(v));
  }

  private onVisibility = (): void => {
    if (document.hidden) {
      this.items.forEach((i) => this.pause(i));
    } else {
      this.items.forEach((i) => {
        if (i.near) this.play(i);
      });
    }
  };

  private onLoad = (): void => {
    if (this.destroyed) return;
    const fine = !window.matchMedia("(pointer: coarse)").matches && window.innerWidth >= 768;
    if (!fine || IDLE_WARM <= 0) return;
    const go = () => {
      if (this.destroyed) return;
      this.items
        .filter((i) => !i.el.closest("[data-no-warm]"))
        .map((i) => ({ i, r: i.el.getBoundingClientRect() }))
        .filter((o) => o.r.width > 0 || o.r.height > 0)
        .sort((a, b) => a.r.top - b.r.top)
        .slice(0, IDLE_WARM)
        .forEach((o) => this.request(o.i));
    };
    const schedule = () => {
      this.warmTimer = setTimeout(go, 1200);
    };
    const root = document.documentElement;
    if (root.hasAttribute("data-xp-done")) {
      schedule();
      return;
    }
    this.gateObserver = new MutationObserver(() => {
      if (root.hasAttribute("data-xp-done")) {
        this.gateObserver?.disconnect();
        this.gateObserver = null;
        schedule();
      }
    });
    this.gateObserver.observe(root, { attributes: true, attributeFilter: ["data-xp-done"] });
  };

  stats(): VideoStats {
    return {
      total: this.items.length,
      loaded: this.items.filter((i) => i.loaded).length,
      playing: this.items.filter((i) => !i.el.paused).length,
      decoded: this.items.filter((i) => i.el.readyState === 4).length,
      inflight: this.inflight,
      queued: this.queue.length,
    };
  }

  destroy(): void {
    this.destroyed = true;
    this.loadIO?.disconnect();
    this.playIO?.disconnect();
    this.mo?.disconnect();
    this.gateObserver?.disconnect();
    if (this.warmTimer) clearTimeout(this.warmTimer);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("load", this.onLoad);
    this.items.forEach((i) => {
      try {
        i.el.pause();
      } catch {
        /* ignore */
      }
    });
    this.items = [];
    this.queue = [];
    this.inflight = 0;
  }
}
