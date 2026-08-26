"use strict";

(() => {
  const PACKAGE_URL = "CONTENT_PACKAGE.json";
  const STORAGE_KEY = "dpro_tutorial_haishoku_first10_v1_1";
  const SAFE_PROTECTED_ROUTES = new Set([
    "member.html", "reception.html", "owner-ipad.html", "staff.html", "owner.html"
  ]);
  const NEVER_ROUTES = /(?:system-check|demo_prepare|diagnostic|raw)/i;

  const $ = (s) => document.querySelector(s);
  const els = {};
  const state = {
    pkg: null,
    steps: [],
    index: 0,
    running: false,
    iframeRoute: "",
    target: null,
    frameStyle: null,
    cardPos: null,
    dragging: null,
  };

  function cacheElements() {
    Object.assign(els, {
      landing: $("#tutorial-landing"),
      stage: $("#tutorial-stage"),
      launcher: $("#tutorial-launcher"),
      resumeNote: $("#resume-note"),
      resumeFab: $("#tutorial-resume-fab"),
      frame: $("#tutorial-frame"),
      frameLoading: $("#frame-loading"),
      stageRole: $("#stage-role"),
      stageRoute: $("#stage-route"),
      stageExit: $("#stage-exit"),
      card: $("#tutorial-card"),
      handle: $("#tutorial-drag-handle"),
      stepId: $("#tutorial-step-id"),
      stepCount: $("#tutorial-step-count"),
      stepTitle: $("#tutorial-step-title"),
      stepCopy: $("#tutorial-step-copy"),
      fallbackNote: $("#tutorial-fallback-note"),
      back: $("#tutorial-back"),
      next: $("#tutorial-next"),
      skip: $("#tutorial-skip"),
      close: $("#tutorial-close"),
      complete: $("#tutorial-complete"),
      replay: $("#tutorial-replay"),
    });
  }

  function safeParse(raw) {
    try { return JSON.parse(raw); } catch { return null; }
  }

  function readProgress() {
    const value = safeParse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!value || value.version !== "1.1") {
      return { version: "1.1", stepId: null, completed: false, skipped: false };
    }
    return value;
  }

  function writeProgress(patch) {
    const next = { ...readProgress(), ...patch, version: "1.1" };
    // Only tutorial state is persisted. No business/customer values are stored.
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: next.version,
      stepId: next.stepId || null,
      completed: Boolean(next.completed),
      skipped: Boolean(next.skipped),
    }));
    return next;
  }

  function routeName() {
    return state.steps[state.index]?.route || "";
  }

  function roleLabel(role) {
    const map = {
      public: "公開閲覧",
      member_self_or_family: "ご本人・ご家族",
      management_admin: "事業所管理",
      kitchen: "厨房",
      delivery: "配達",
    };
    return map[role] || role || "ガイド";
  }

  function safePreviewUrl(step) {
    const root = new URL(state.pkg.system.pagesRoot);
    const raw = step.previewRoute || step.route || "";
    if (!raw || NEVER_ROUTES.test(raw)) throw new Error("安全対象外の画面です。");
    const url = new URL(raw, root);
    if (url.origin !== root.origin) throw new Error("対象外のURLです。");
    if (SAFE_PROTECTED_ROUTES.has(step.route)) {
      url.searchParams.set("demo", "1");
      url.searchParams.set("preview", "1");
    }
    return url.href;
  }

  function cleanTarget() {
    try {
      if (state.target) state.target.classList.remove("dpro-tutorial-target");
    } catch {}
    state.target = null;
  }

  function installFrameHighlightStyle(doc) {
    if (!doc || doc.getElementById("dpro-tutorial-highlight-style")) return;
    const style = doc.createElement("style");
    style.id = "dpro-tutorial-highlight-style";
    style.textContent = `
      .dpro-tutorial-target{
        position:relative!important;
        z-index:2147483000!important;
        outline:4px solid #f0a000!important;
        outline-offset:5px!important;
        border-radius:8px!important;
        box-shadow:0 0 0 10px rgba(240,160,0,.18)!important;
        scroll-margin:100px!important;
      }
    `;
    doc.head?.append(style);
  }

  function isVisible(el) {
    if (!el) return false;
    const win = el.ownerDocument?.defaultView;
    if (!win) return false;
    const style = win.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function bindTarget(step) {
    cleanTarget();
    let doc;
    try { doc = els.frame.contentDocument; } catch { doc = null; }
    if (!doc) return { fallback: true, text: step.fallback?.copy || "対象位置を案内できませんでした。" };
    installFrameHighlightStyle(doc);

    let found = null;
    for (const selector of step.selectorCandidates || []) {
      try {
        const node = doc.querySelector(selector);
        if (node && isVisible(node)) { found = node; break; }
      } catch {}
    }

    let fallbackUsed = false;
    if (!found && step.fallback?.selector) {
      try {
        const node = doc.querySelector(step.fallback.selector);
        if (node && isVisible(node)) found = node;
      } catch {}
      fallbackUsed = true;
    }
    if (!found) {
      found = doc.querySelector("main") || doc.body;
      fallbackUsed = true;
    }

    if (found) {
      state.target = found;
      found.classList.add("dpro-tutorial-target");
      try { found.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" }); } catch {}
    }
    return { fallback: fallbackUsed, text: fallbackUsed ? (step.fallback?.copy || "画面全体を確認してください。") : "" };
  }

  function clampCard(left, top) {
    const margin = 12;
    const rect = els.card.getBoundingClientRect();
    const maxLeft = Math.max(margin, window.innerWidth - rect.width - margin);
    const maxTop = Math.max(margin, window.innerHeight - rect.height - margin);
    return {
      left: Math.min(Math.max(margin, left), maxLeft),
      top: Math.min(Math.max(margin, top), maxTop),
    };
  }

  function applyCardPos(left, top) {
    const p = clampCard(left, top);
    state.cardPos = p;
    els.card.style.left = `${p.left}px`;
    els.card.style.top = `${p.top}px`;
  }

  function defaultCardPos() {
    const width = els.card.getBoundingClientRect().width || 360;
    const left = Math.max(12, window.innerWidth - width - 22);
    applyCardPos(left, Math.max(84, Math.min(120, window.innerHeight * .16)));
  }

  function ensureCardInViewport() {
    const rect = els.card.getBoundingClientRect();
    applyCardPos(rect.left, rect.top);
  }

  function setupDrag() {
    els.handle.addEventListener("pointerdown", (event) => {
      if (event.button != null && event.button !== 0) return;
      const rect = els.card.getBoundingClientRect();
      state.dragging = { id: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top };
      els.handle.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    });
    els.handle.addEventListener("pointermove", (event) => {
      if (!state.dragging || state.dragging.id !== event.pointerId) return;
      applyCardPos(event.clientX - state.dragging.dx, event.clientY - state.dragging.dy);
      event.preventDefault();
    });
    const stopDrag = (event) => {
      if (!state.dragging || state.dragging.id !== event.pointerId) return;
      try { els.handle.releasePointerCapture?.(event.pointerId); } catch {}
      state.dragging = null;
    };
    els.handle.addEventListener("pointerup", stopDrag);
    els.handle.addEventListener("pointercancel", stopDrag);

    els.handle.addEventListener("keydown", (event) => {
      const amount = event.shiftKey ? 28 : 10;
      const rect = els.card.getBoundingClientRect();
      const move = { ArrowLeft:[-amount,0], ArrowRight:[amount,0], ArrowUp:[0,-amount], ArrowDown:[0,amount] }[event.key];
      if (!move) return;
      applyCardPos(rect.left + move[0], rect.top + move[1]);
      event.preventDefault();
    });

    window.addEventListener("resize", ensureCardInViewport);
  }

  function routeChanged(step) {
    return state.iframeRoute !== (step.previewRoute || step.route);
  }

  function renderStep(afterFrameLoad = false) {
    const step = state.steps[state.index];
    if (!step) return finish(false);
    writeProgress({ stepId: step.id, completed: false, skipped: false });
    els.stepId.textContent = step.id;
    els.stepCount.textContent = `${state.index + 1} / ${state.steps.length}`;
    els.stepTitle.textContent = step.title;
    els.stepCopy.textContent = step.copy;
    els.stageRole.textContent = roleLabel(step.role);
    els.stageRoute.textContent = step.route;
    els.back.disabled = state.index === 0;
    els.next.textContent = state.index === state.steps.length - 1 ? "完了" : "次へ";
    els.fallbackNote.hidden = true;
    els.fallbackNote.textContent = "";
    els.card.hidden = false;
    els.resumeFab.hidden = true;

    if (!afterFrameLoad && routeChanged(step)) {
      state.iframeRoute = step.previewRoute || step.route;
      els.frameLoading.hidden = false;
      cleanTarget();
      try {
        els.frame.src = safePreviewUrl(step);
      } catch (error) {
        els.frameLoading.hidden = true;
        els.fallbackNote.hidden = false;
        els.fallbackNote.textContent = error.message;
      }
      return;
    }

    const binding = bindTarget(step);
    if (binding.fallback) {
      els.fallbackNote.hidden = false;
      els.fallbackNote.textContent = binding.text;
    }
    if (!state.cardPos) defaultCardPos(); else ensureCardInViewport();
    els.next.focus({ preventScroll: true });
  }

  function startAt(index) {
    state.index = Math.max(0, Math.min(index, state.steps.length - 1));
    state.running = true;
    els.landing.hidden = true;
    els.stage.hidden = false;
    els.complete.hidden = true;
    els.card.hidden = false;
    renderStep(false);
  }

  function startOrResume(forceReplay = false) {
    if (forceReplay) {
      writeProgress({ stepId: state.steps[0]?.id || null, completed: false, skipped: false });
      state.iframeRoute = "";
      state.cardPos = null;
      startAt(0);
      return;
    }
    const progress = readProgress();
    const idx = progress.stepId ? state.steps.findIndex((s) => s.id === progress.stepId) : 0;
    startAt(idx >= 0 ? idx : 0);
  }

  function temporarilyClose() {
    if (!state.running) return;
    els.card.hidden = true;
    els.resumeFab.hidden = false;
    cleanTarget();
  }

  function resume() {
    if (!state.running) {
      startOrResume(false);
      return;
    }
    els.card.hidden = false;
    els.resumeFab.hidden = true;
    renderStep(true);
  }

  function skipRemaining() {
    const step = state.steps[state.index];
    writeProgress({ stepId: step?.id || null, completed: true, skipped: true });
    state.running = false;
    cleanTarget();
    els.card.hidden = true;
    els.stage.hidden = true;
    els.landing.hidden = false;
    els.resumeFab.hidden = true;
    updateLanding();
  }

  function finish(skipped) {
    const last = state.steps[state.steps.length - 1];
    writeProgress({ stepId: last?.id || null, completed: true, skipped: Boolean(skipped) });
    state.running = false;
    cleanTarget();
    els.card.hidden = true;
    els.stage.hidden = true;
    els.complete.hidden = false;
    els.resumeFab.hidden = true;
    els.replay.focus();
  }

  function move(delta) {
    const next = state.index + delta;
    if (next < 0) return;
    if (next >= state.steps.length) return finish(false);
    state.index = next;
    renderStep(false);
  }

  function updateLanding() {
    const p = readProgress();
    if (p.completed) {
      els.launcher.textContent = "First10をもう一度見る";
      els.resumeNote.hidden = false;
      els.resumeNote.textContent = p.skipped ? "前回は途中でスキップしました。最初から再生できます。" : "First10は完了済みです。いつでも再生できます。";
    } else if (p.stepId) {
      els.launcher.textContent = "操作ガイドを再開";
      els.resumeNote.hidden = false;
      els.resumeNote.textContent = `${p.stepId} から再開できます。`;
    } else {
      els.launcher.textContent = "操作ガイドを開始";
      els.resumeNote.hidden = true;
    }
  }

  function bindUi() {
    els.launcher.addEventListener("click", () => {
      const p = readProgress();
      startOrResume(Boolean(p.completed));
    });
    els.resumeFab.addEventListener("click", resume);
    els.stageExit.addEventListener("click", temporarilyClose);
    els.close.addEventListener("click", temporarilyClose);
    els.skip.addEventListener("click", skipRemaining);
    els.back.addEventListener("click", () => move(-1));
    els.next.addEventListener("click", () => move(1));
    els.replay.addEventListener("click", () => startOrResume(true));
    els.frame.addEventListener("load", () => {
      els.frameLoading.hidden = true;
      window.setTimeout(() => renderStep(true), 450);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && state.running && !els.card.hidden) {
        temporarilyClose();
        event.preventDefault();
      }
    });
  }

  async function loadPackage() {
    const response = await fetch(PACKAGE_URL, { cache: "no-store" });
    if (!response.ok) throw new Error("CONTENT_PACKAGE.json を読み込めません。");
    const pkg = await response.json();
    if (!Array.isArray(pkg.first10) || pkg.first10.length !== 10) throw new Error("First10定義が10件ではありません。");
    if (pkg.standard?.name !== "DPRO TUTORIAL STANDARD V1.1") throw new Error("STANDARD V1.1定義を確認できません。");
    state.pkg = pkg;
    state.steps = [...pkg.first10].sort((a,b) => Number(a.order) - Number(b.order));
  }

  async function boot() {
    cacheElements();
    setupDrag();
    bindUi();
    try {
      await loadPackage();
      updateLanding();
      const params = new URLSearchParams(location.search);
      if (params.get("replay") === "1") startOrResume(true);
      else if (params.get("start") === "1") startOrResume(false);
    } catch (error) {
      els.launcher.disabled = true;
      els.launcher.textContent = "操作ガイドを開始できません";
      els.resumeNote.hidden = false;
      els.resumeNote.textContent = error.message;
    }
  }

  document.addEventListener("DOMContentLoaded", boot, { once: true });
})();
