"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const A = window.DPRO_ADMIN;
  const $ = (selector) => document.querySelector(selector);
  const create = (tag, className = "", text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const elements = {
    message: $("#page-message"),
    loginPanel: $("#login-panel"),
    loginForm: $("#admin-login-form"),
    facilityCode: $("#facility-code"),
    managementCode: $("#management-code"),
    loginButton: $("#login-button"),
    clearCodeButton: $("#clear-code-button"),
    logoutButton: $("#logout-button"),
    checkApp: $("#check-app"),
    runCheckButton: $("#run-check-button"),
    results: $("#check-results"),
    summaryStatus: $("#summary-status"),
    summaryWorker: $("#summary-worker"),
    summaryDatabase: $("#summary-database"),
    summaryCheckedAt: $("#summary-checked-at"),
    recipientNo: $("#recipient-no"),
    notificationType: $("#notification-type"),
    notificationMessage: $("#notification-message"),
    previewButton: $("#preview-button"),
    testNotificationButton: $("#test-notification-button"),
    notificationPreview: $("#notification-preview"),
    prepareDemoButton: $("#prepare-demo-button"),
    version: $("#version"),
  };

  const state = { token: A.getToken(), running: false };

  const CHECK_LABELS = Object.freeze({
    worker: "Worker",
    supabaseProject: "Supabaseプロジェクト",
    database: "データベース",
    facility: "事業所設定",
    phoneNormalization: "電話番号正規化",
    duplicatePrevention: "重複防止",
    storage: "献立画像Storage",
    demoData: "デモデータ",
    productionGuard: "本番ガード",
    browserCors: "ブラウザCORS",
    demoPrepare: "デモ再準備",
    lineMemberAuthentication: "LINE本人確認",
    lineNotifications: "LINE通知",
    rateLimiting: "レート制限",
  });

  function setAuthenticated(authenticated) {
    elements.loginPanel.hidden = authenticated;
    elements.checkApp.hidden = !authenticated;
    elements.logoutButton.hidden = !authenticated;
  }

  function invalidateSession(error) {
    if ([401, 403].includes(error?.status)) {
      A.clearToken();
      state.token = "";
      setAuthenticated(false);
    }
  }

  function statusText(status) {
    return {
      pass: "合格",
      fail: "要確認",
      pending: "未設定",
      recommended: "推奨",
    }[status] || "確認中";
  }

  function detailText(key, value) {
    if (!value || typeof value !== "object") return "詳細情報なし";
    if (key === "worker") return value.version || "—";
    if (key === "supabaseProject") {
      return `実際: ${value.actualRef || "不明"} / 期待: ${value.expectedRef || "不明"}`;
    }
    if (key === "database") {
      const missing = [
        ...(value.missingTables || []),
        ...(value.missingFunctions || []),
        ...(value.missingIndexes || []),
      ];
      return missing.length
        ? `不足: ${missing.join("、")}`
        : `${value.version || "—"} / 必須 ${value.requiredVersion || "—"}`;
    }
    if (key === "facility") {
      return `${value.facilityName || "—"} / ${value.environment || "—"} / 停車間隔 ${value.defaultStopIntervalMinutes ?? "—"}分`;
    }
    if (key === "phoneNormalization") return value.normalizedValue || "—";
    if (key === "duplicatePrevention") return `有効注文重複 ${value.duplicateActiveOrders ?? "—"}件`;
    if (key === "storage") return value.bucket || "—";
    if (key === "demoData") return `注文 ${value.orders ?? "—"}件 / 配達便 ${value.runs ?? "—"}件`;
    if (key === "browserCors") return (value.allowedOrigins || []).join("、") || "未設定";
    if (key === "lineNotifications") {
      return `モード: ${value.mode || "—"} / 承認済み連携 ${value.approvedLinkCount ?? 0}件 / Token ${value.accessTokenConfigured ? "設定済み" : "未設定"}`;
    }
    if (key === "rateLimiting") return value.bindingName || "RATE_LIMITER";
    return Object.entries(value)
      .filter(([, item]) => ["string", "number", "boolean"].includes(typeof item))
      .map(([name, item]) => `${name}: ${String(item)}`)
      .join(" / ") || "設定を確認しました。";
  }

  function renderCheck(check) {
    elements.results.replaceChildren();
    Object.entries(CHECK_LABELS).forEach(([key, label]) => {
      const value = check[key] || { status: "unknown" };
      const status = value.status || "unknown";
      const card = create("article", "check-card");
      const top = create("div", "check-card__top");
      top.append(
        create("h3", "", label),
        create("span", `check-status check-status--${status}`, statusText(status))
      );
      card.append(top, create("p", "check-detail", detailText(key, value)));
      elements.results.append(card);
    });
    elements.summaryStatus.textContent = check.ok ? "合格" : "要確認";
    elements.summaryWorker.textContent = check.worker?.version || "—";
    elements.summaryDatabase.textContent = check.database?.version || "—";
    elements.summaryCheckedAt.textContent = A.formatDateTime(check.checkedAt);
  }

  async function login() {
    if (!elements.loginForm.reportValidity()) return;
    elements.loginButton.disabled = true;
    try {
      const data = await A.api("/v1/auth/admin", {
        method: "POST",
        body: {
          facilityCode: elements.facilityCode.value.trim(),
          managementCode: elements.managementCode.value,
        },
      });
      state.token = data.token;
      A.setToken(data.token);
      elements.managementCode.value = "";
      setAuthenticated(true);
      A.showMessage(elements.message, "管理者認証が完了しました。", "success");
      await runCheck();
    } catch (error) {
      A.showMessage(elements.message, error.message, "error");
    } finally {
      elements.loginButton.disabled = false;
    }
  }

  async function runCheck() {
    if (state.running) return;
    state.running = true;
    elements.runCheckButton.disabled = true;
    elements.runCheckButton.textContent = "検査しています…";
    try {
      const data = await A.api("/v1/system/check", {
        method: "POST",
        token: state.token,
        body: {},
      });
      renderCheck(data.systemCheck);
      A.showMessage(
        elements.message,
        data.systemCheck?.ok
          ? "営業前システム検査はすべて合格しました。"
          : "要確認の項目があります。検査結果をご確認ください。",
        data.systemCheck?.ok ? "success" : "error"
      );
    } catch (error) {
      invalidateSession(error);
      A.showMessage(elements.message, error.message, "error");
    } finally {
      state.running = false;
      elements.runCheckButton.disabled = false;
      elements.runCheckButton.textContent = "一括検査を実行";
    }
  }

  function notificationBody() {
    return {
      recipientNo: elements.recipientNo.value.trim(),
      notificationType: elements.notificationType.value,
      message: elements.notificationMessage.value.trim() || null,
      eventType:
        elements.notificationType.value === "delivery_attention"
          ? "not_home"
          : null,
      decision:
        elements.notificationType.value === "change_request_decision"
          ? "approved"
          : null,
    };
  }

  async function previewNotification() {
    elements.previewButton.disabled = true;
    try {
      const data = await A.api("/v1/admin/notifications/preview", {
        method: "POST",
        token: state.token,
        body: notificationBody(),
      });
      const preview = data.notificationPreview;
      elements.notificationPreview.textContent =
        `${preview.message}\n\n送信対象：${preview.targetCount}件（${(preview.targetRoles || []).join("・") || "連携なし"}）`;
      A.hideMessage(elements.message);
    } catch (error) {
      invalidateSession(error);
      A.showMessage(elements.message, error.message, "error");
    } finally {
      elements.previewButton.disabled = false;
    }
  }

  async function testNotification() {
    elements.testNotificationButton.disabled = true;
    try {
      const data = await A.api("/v1/admin/notifications/test", {
        method: "POST",
        token: state.token,
        idempotencyKey: A.idempotencyKey("line-notification-test"),
        body: notificationBody(),
      });
      const result = data.notification || {};
      elements.notificationPreview.textContent =
        `${result.message || "通知文面を検査しました。"}\n\n結果：${result.status || "—"} / 対象 ${result.targetCount ?? 0}件 / 実送信 ${result.sentCount ?? 0}件`;
      A.showMessage(
        elements.message,
        result.status === "simulated"
          ? "デモ通知検査に合格しました。LINEへの実送信はしていません。"
          : "LINE通知検査を実行しました。",
        "success"
      );
    } catch (error) {
      invalidateSession(error);
      A.showMessage(elements.message, error.message, "error");
    } finally {
      elements.testNotificationButton.disabled = false;
    }
  }

  async function prepareDemo() {
    const confirmed = window.confirm(
      "デモ注文・配達便・配達先を基準状態へ再準備します。続けますか？"
    );
    if (!confirmed) return;
    elements.prepareDemoButton.disabled = true;
    try {
      const data = await A.api("/v1/demo/prepare", {
        method: "POST",
        token: state.token,
        idempotencyKey: A.idempotencyKey("demo-prepare"),
        body: { facilityCode: A.CONFIG.facilityCode },
      });
      A.showMessage(
        elements.message,
        data.idempotency?.replayed
          ? "同じデモ再準備処理はすでに完了しています。"
          : "デモデータを基準状態へ再準備しました。",
        "success"
      );
      await runCheck();
    } catch (error) {
      invalidateSession(error);
      A.showMessage(elements.message, error.message, "error");
    } finally {
      elements.prepareDemoButton.disabled = false;
    }
  }

  elements.loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    login();
  });
  elements.clearCodeButton.addEventListener("click", () => {
    elements.managementCode.value = "";
    elements.managementCode.focus();
  });
  elements.logoutButton.addEventListener("click", () => {
    A.clearToken();
    state.token = "";
    setAuthenticated(false);
    A.hideMessage(elements.message);
  });
  elements.runCheckButton.addEventListener("click", runCheck);
  elements.previewButton.addEventListener("click", previewNotification);
  elements.testNotificationButton.addEventListener("click", testNotification);
  elements.prepareDemoButton.addEventListener("click", prepareDemo);

  elements.version.textContent = A.CONFIG.version;
  elements.facilityCode.value = A.CONFIG.facilityCode;
  if (new URLSearchParams(location.search).get("demo") === "1") {
    elements.managementCode.value = "1234";
  }
  if (state.token) {
    setAuthenticated(true);
    runCheck();
  } else {
    setAuthenticated(false);
  }
});
