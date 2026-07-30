"use strict";

(() => {
  const params = new URLSearchParams(window.location.search);
  const previewEnabled =
    params.get("demo") === "1" &&
    params.get("preview") === "1";

  if (!previewEnabled) return;

  const pageName =
    window.location.pathname.split("/").filter(Boolean).pop() || "index.html";

  const pageSettings = {
    "owner.html": {
      formId: "admin-login-form",
      appId: "owner-app",
      values: {
        "facility-code": "dpro_haishoku_demo",
        "management-code": "1234",
      },
    },
    "reception.html": {
      formId: "admin-login-form",
      appId: "reception-app",
      values: {
        "facility-code": "dpro_haishoku_demo",
        "management-code": "1234",
      },
      enrich: "recipient-search",
    },
    "system-check.html": {
      formId: "admin-login-form",
      appId: "check-app",
      values: {
        "facility-code": "dpro_haishoku_demo",
        "management-code": "1234",
      },
    },
    "owner-ipad.html": {
      formId: "staff-login-form",
      appId: "staff-app",
      values: {
        "staff-code": "DEMO-KITCHEN-001",
        "access-code": "1234",
      },
    },
    "staff.html": {
      formId: "staff-login-form",
      appId: "staff-app",
      values: {
        "staff-code": "DEMO-DELIVERY-001",
        "access-code": "1234",
      },
    },
    "member.html": {
      formId: "demo-login-form",
      appId: "member-app",
      values: {
        "demo-access-code": "1234",
      },
    },
  };

  const setting = pageSettings[pageName];
  if (!setting) return;

  const originalFetch = window.fetch.bind(window);

  function requestMethod(input, init = {}) {
    if (init.method) return String(init.method).toUpperCase();
    if (input instanceof Request) return input.method.toUpperCase();
    return "GET";
  }

  function requestUrl(input) {
    if (input instanceof Request) return input.url;
    return new URL(String(input), window.location.href).href;
  }

  function isAllowedRequest(input, init = {}) {
    const method = requestMethod(input, init);
    const url = requestUrl(input);

    if (["GET", "HEAD", "OPTIONS"].includes(method)) return true;

    if (
      method === "POST" &&
      /\/v1\/auth\/(?:admin|staff|member)(?:\?|$)/.test(url)
    ) {
      return true;
    }

    if (
      method === "POST" &&
      /\/v1\/system\/check(?:\?|$)/.test(url)
    ) {
      return true;
    }

    return false;
  }

  window.fetch = (input, init = {}) => {
    if (isAllowedRequest(input, init)) {
      return originalFetch(input, init);
    }

    return Promise.resolve(
      new Response(
        JSON.stringify({
          ok: false,
          error: {
            code: "PREVIEW_READ_ONLY",
            message:
              "紹介サイトの閲覧用プレビューでは、登録・変更・通知送信は実行できません。",
          },
        }),
        {
          status: 403,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
          },
        }
      )
    );
  };

  const style = document.createElement("style");
  style.textContent = `
    body.preview-mode {
      padding-top: 52px;
    }

    .preview-mode-banner {
      position: fixed;
      z-index: 10000;
      inset: 0 0 auto 0;
      min-height: 52px;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.65rem;
      padding: 0.7rem 1rem;
      border-bottom: 1px solid #b9d5ca;
      background: #e9f7f0;
      color: #174d3e;
      font-weight: 800;
      text-align: center;
      box-shadow: 0 8px 22px rgba(25, 72, 58, 0.1);
    }

    .preview-mode-banner span {
      display: inline-flex;
      align-items: center;
      padding: 0.18rem 0.55rem;
      border-radius: 999px;
      background: #236d57;
      color: #fff;
      font-size: 0.75rem;
      letter-spacing: 0.08em;
    }

    body.preview-mode.preview-ready #logout-button {
      display: none !important;
    }

    body.preview-mode.preview-ready input,
    body.preview-mode.preview-ready select,
    body.preview-mode.preview-ready textarea {
      pointer-events: none;
      caret-color: transparent;
    }

    body.preview-mode.preview-ready button:not([role="tab"]),
    body.preview-mode.preview-ready a {
      cursor: default;
    }

    @media (max-width: 640px) {
      body.preview-mode {
        padding-top: 66px;
      }

      .preview-mode-banner {
        min-height: 66px;
        align-items: flex-start;
        flex-direction: column;
        gap: 0.22rem;
        font-size: 0.8rem;
      }
    }
  `;
  document.head.append(style);

  let ready = false;
  let locked = false;
  let timer = 0;

  function addBanner() {
    if (document.querySelector(".preview-mode-banner")) return;
    const banner = document.createElement("div");
    banner.className = "preview-mode-banner";
    banner.setAttribute("role", "status");
    banner.innerHTML =
      '<span>READ ONLY</span> 認証後の完成画面です。登録・変更・通知送信はできません。';
    document.body.prepend(banner);
  }

  function showBlockedMessage() {
    const message = document.querySelector("#page-message");
    if (!message) return;
    message.hidden = false;
    message.className = "message message--warning";
    message.textContent =
      "閲覧用プレビューです。実際の操作は紹介ページの「実際のデモを開く」から確認してください。";
  }

  function isAllowedButton(button) {
    return (
      button.matches('[role="tab"]') ||
      button.id === "reload-button" ||
      button.id === "reload-history-button"
    );
  }

  function installReadOnlyLock() {
    if (locked) return;
    locked = true;

    document.addEventListener(
      "submit",
      (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        showBlockedMessage();
      },
      true
    );

    document.addEventListener(
      "click",
      (event) => {
        const button = event.target.closest("button");
        if (button && !isAllowedButton(button)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          showBlockedMessage();
          return;
        }

        const link = event.target.closest("a");
        if (link) {
          event.preventDefault();
          event.stopImmediatePropagation();
          showBlockedMessage();
        }
      },
      true
    );

    document
      .querySelectorAll(
        'input:not([type="hidden"]), select, textarea, button:not([role="tab"]), a'
      )
      .forEach((element) => {
        if (
          element.id === "reload-button" ||
          element.id === "reload-history-button"
        ) {
          return;
        }
        element.setAttribute("tabindex", "-1");
        element.setAttribute("aria-disabled", "true");
      });
  }

  function enrichReception() {
    if (setting.enrich !== "recipient-search") return;
    const query = document.querySelector("#search-query");
    const form = document.querySelector("#search-form");
    if (!query || !form || form.dataset.previewLoaded === "1") return;

    form.dataset.previewLoaded = "1";
    query.value = "山田 太郎";
    form.requestSubmit();
  }

  function markReady() {
    if (ready) return;
    ready = true;
    document.body.classList.add("preview-ready");

    window.setTimeout(enrichReception, 350);
    window.setTimeout(
      installReadOnlyLock,
      setting.enrich ? 1400 : 700
    );
  }

  function appIsVisible() {
    const app = document.getElementById(setting.appId);
    return app && !app.hidden;
  }

  function waitForApp() {
    if (appIsVisible()) {
      markReady();
      return;
    }
    window.clearTimeout(timer);
    timer = window.setTimeout(waitForApp, 120);
  }

  function fillCredentials() {
    Object.entries(setting.values).forEach(([id, value]) => {
      const input = document.getElementById(id);
      if (input) input.value = value;
    });
  }

  function start() {
    document.body.classList.add("preview-mode");
    addBanner();

    if (appIsVisible()) {
      markReady();
      return;
    }

    fillCredentials();

    const form = document.getElementById(setting.formId);
    if (!form) return;

    if (form.dataset.previewSubmitted !== "1") {
      form.dataset.previewSubmitted = "1";
      form.requestSubmit();
    }

    waitForApp();
  }

  document.addEventListener(
    "DOMContentLoaded",
    () => window.setTimeout(start, 160),
    { once: true }
  );
})();
