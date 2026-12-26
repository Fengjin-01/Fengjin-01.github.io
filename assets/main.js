/* Fengjin_ · What about me — 交互脚本（无依赖，defer 加载） */
(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  initSplash();
  initReveal();
  initScrollUI();
  initCardSpotlights();
  initCursorGlow();
  initCopyButtons();

  /* 开屏：最多占用 0.9 秒，只等开屏小图（或超时），不等背景图。
     点击任意处 / 跳过按钮 / Esc 可立即关闭。 */
  function initSplash() {
    const splash = $("#splash");
    if (!splash) return;

    const MIN_VISIBLE = 350;
    const MAX_VISIBLE = 900;
    const FADE_MS = 220;
    const shownAt = performance.now();
    let closed = false;

    const close = () => {
      if (closed) return;
      closed = true;
      splash.classList.add("is-leaving");
      splash.setAttribute("aria-hidden", "true");

      const remove = () => splash.remove();
      splash.addEventListener("transitionend", (event) => {
        if (event.target === splash) remove();
      }, { once: true });
      window.setTimeout(remove, reducedMotion ? 60 : FADE_MS + 120);
    };

    splash.addEventListener("click", close);
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });

    const art = $(".splash-art", splash);
    const artReady = art && typeof art.decode === "function"
      ? art.decode().catch(() => {})
      : Promise.resolve();
    const timeout = new Promise((resolve) => window.setTimeout(resolve, MAX_VISIBLE));

    Promise.race([artReady, timeout]).then(() => {
      const wait = Math.max(0, MIN_VISIBLE - (performance.now() - shownAt));
      window.setTimeout(() => window.requestAnimationFrame(close), wait);
    });
  }

  /* 滚动入场：只在元素进入视口时加 .in，不隐藏未滚动到的内容。 */
  function initReveal() {
    if (reducedMotion || !("IntersectionObserver" in window)) return;
    const els = $$(".reveal");
    const observer = new IntersectionObserver((entries) => {
      let order = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.style.animationDelay = `${order++ * 70}ms`;
        entry.target.classList.add("in");
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    els.forEach((el) => observer.observe(el));
  }

  /* 滚动进度条 + 回到顶部按钮
     支持滚动驱动动画的浏览器由 CSS 画进度条，JS 只负责按钮显隐。 */
  function initScrollUI() {
    const docEl = document.documentElement;
    const progress = $(".progress");
    const toTop = $("#toTop");
    const cssTimeline = Boolean(window.CSS && CSS.supports && CSS.supports("animation-timeline", "scroll()"));
    let frame = 0;

    const update = () => {
      frame = 0;
      const max = docEl.scrollHeight - docEl.clientHeight;
      if (progress && !cssTimeline) {
        const p = max > 0 ? Math.min(1, Math.max(0, docEl.scrollTop / max)) : 0;
        progress.style.setProperty("--scroll-progress", p.toFixed(4));
      }
      if (toTop) {
        // 原阈值固定 480px；短页面整页只能滚 200~400px，按钮永远不会出现。
        const showAt = Math.min(480, Math.max(0, max) / 2);
        toTop.classList.toggle("show", docEl.scrollTop > showAt);
      }
    };
    const requestUpdate = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate, { passive: true });
    update();

    if (toTop) {
      toTop.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
      });
    }
  }

  /* 卡片鼠标高光：每帧最多写一次样式，矩形坐标按需缓存。 */
  function initCardSpotlights() {
    if (!finePointer) return;

    for (const card of $$(".glass")) {
      const spot = document.createElement("span");
      spot.className = "spot";
      spot.setAttribute("aria-hidden", "true");
      card.prepend(spot);

      let rect = null;
      let frame = 0;
      let x = 0;
      let y = 0;

      const invalidate = () => { rect = null; };
      const paint = () => {
        frame = 0;
        if (!rect) return;
        card.style.setProperty("--mx", `${((x - rect.left) / rect.width) * 100}%`);
        card.style.setProperty("--my", `${((y - rect.top) / rect.height) * 100}%`);
      };

      card.addEventListener("pointerenter", (event) => {
        if (event.pointerType === "mouse") rect = card.getBoundingClientRect();
      });
      card.addEventListener("pointermove", (event) => {
        if (event.pointerType !== "mouse") return;
        if (!rect) rect = card.getBoundingClientRect();
        x = event.clientX;
        y = event.clientY;
        if (!frame) frame = window.requestAnimationFrame(paint);
      }, { passive: true });
      card.addEventListener("pointerleave", invalidate);
      window.addEventListener("scroll", invalidate, { passive: true });
      window.addEventListener("resize", invalidate, { passive: true });
    }
  }

  /* 鼠标光晕：每帧最多更新一次 transform。触屏 / 减少动态效果时直接移除。 */
  function initCursorGlow() {
    const glow = $("#cursorGlow");
    if (!glow) return;
    if (!finePointer || reducedMotion) {
      glow.remove();
      return;
    }

    let x = 0;
    let y = 0;
    let frame = 0;
    window.addEventListener("pointermove", (event) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      x = event.clientX;
      y = event.clientY;
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        glow.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        glow.style.opacity = "1";
      });
    }, { passive: true });
  }

  /* 复制邮箱：优先 Clipboard API，失败时回退到 execCommand。 */
  function initCopyButtons() {
    for (const button of $$("[data-copy]")) {
      const label = button.textContent;
      let timer = 0;

      const feedback = (ok) => {
        window.clearTimeout(timer);
        button.textContent = ok ? "已复制" : "复制失败";
        button.classList.toggle("done", ok);
        timer = window.setTimeout(() => {
          button.textContent = label;
          button.classList.remove("done");
        }, 1500);
      };

      const fallback = () => {
        const textarea = document.createElement("textarea");
        textarea.value = button.dataset.copy || "";
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        textarea.style.pointerEvents = "none";
        document.body.appendChild(textarea);
        textarea.select();
        textarea.setSelectionRange(0, textarea.value.length);

        let ok = false;
        try { ok = document.execCommand("copy"); } catch (error) { ok = false; }
        textarea.remove();
        feedback(ok);
      };

      button.addEventListener("click", () => {
        const text = button.dataset.copy || "";
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(() => feedback(true), fallback);
        } else {
          fallback();
        }
      });
    }
  }
})();
