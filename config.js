"use strict";

(() => {
  const CONFIG = Object.freeze({
    systemName: "DPRO 高齢者配食・宅配弁当 LINE",
    systemCode: "HAISHOKU",
    version: "HAISHOKU-12-R1-FRONTEND-20260730",
    environment: "demo",
    facilityCode: "dpro_haishoku_demo",
    workerUrl:
      "https://dpro-senior-meal-delivery-line-api.dpromstk2000.workers.dev",
    liffId: "2010890409-5cFixLPR",
    timezone: "Asia/Tokyo",
    requestTimeoutMs: 15000,
  });

  const PREVIEW_TOKEN_SUFFIX =
    new URLSearchParams(window.location.search).get("preview") === "1"
      ? `_${window.location.pathname.split("/").pop() || "member"}`
      : "";
  const TOKEN_KEY =
    `dpro_haishoku_member_token${PREVIEW_TOKEN_SUFFIX}`;

  class ApiError extends Error {
    constructor(message, status = 0, code = "NETWORK_ERROR", requestId = "") {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
      this.requestId = requestId;
    }
  }

  function buildUrl(path, query = {}) {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const url = new URL(`${CONFIG.workerUrl}${normalizedPath}`);
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    });
    return url;
  }

  async function api(path, options = {}) {
    const {
      method = "GET",
      body,
      token,
      query,
      idempotencyKey,
      timeoutMs = CONFIG.requestTimeoutMs,
    } = options;

    const headers = new Headers({ Accept: "application/json" });
    if (body !== undefined) headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey);

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(buildUrl(path, query), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || data?.ok !== true) {
        throw new ApiError(
          data?.error?.message ||
            "通信に失敗しました。時間をおいて、もう一度お試しください。",
          response.status,
          data?.error?.code || "HTTP_ERROR",
          data?.requestId || response.headers.get("x-request-id") || ""
        );
      }
      return data;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error?.name === "AbortError") {
        throw new ApiError(
          "通信がタイムアウトしました。電波状況を確認して、もう一度お試しください。",
          0,
          "TIMEOUT"
        );
      }
      throw new ApiError(
        "サービスへ接続できません。通信環境を確認して、もう一度お試しください。",
        0,
        "NETWORK_ERROR"
      );
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY) || "";
  }

  function setToken(token) {
    if (typeof token === "string" && token.length >= 20) {
      sessionStorage.setItem(TOKEN_KEY, token);
    }
  }

  function clearToken() {
    sessionStorage.removeItem(TOKEN_KEY);
  }

  function idempotencyKey(scope = "request") {
    const id =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) =>
            value.toString(16).padStart(2, "0")
          ).join("");
    return `${scope}-${id}`;
  }

  function formatDate(value, options = {}) {
    if (!value) return "—";
    const date =
      /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.includes("T")
        ? new Date(`${value}T00:00:00+09:00`)
        : new Date(value);
    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat("ja-JP", {
      timeZone: CONFIG.timezone,
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: options.weekday === false ? undefined : "short",
    }).format(date);
  }

  function formatDateTime(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat("ja-JP", {
      timeZone: CONFIG.timezone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }

  function formatYen(value) {
    if (value === null || value === undefined || value === "") return "—";
    return `${new Intl.NumberFormat("ja-JP").format(Number(value))}円`;
  }

  const LABELS = Object.freeze({
    mealPeriod: {
      lunch: "昼食",
      dinner: "夕食",
    },
    orderStatus: {
      draft: "下書き",
      confirmed: "受付済み",
      preparing: "調理中",
      out_for_delivery: "配達中",
      delivered: "配達完了",
      cancelled: "キャンセル",
      absent: "ご不在",
      pending: "確認待ち",
    },
    requestStatus: {
      pending: "確認待ち",
      approved: "承認済み",
      rejected: "対応不可",
      applied: "反映済み",
      cancelled: "取消済み",
    },
    requestType: {
      pause: "配食を休止したい",
      add: "配食を追加したい",
      resume: "配食を再開したい",
      schedule_change: "曜日・時間帯を変更したい",
      meal_plan_change: "お弁当の種類を変更したい",
      delivery_method_change: "受け渡し方法を変更したい",
      address_change: "お届け先を変更したい",
      cancel_contract: "定期利用を終了したい",
    },
    deliveryMethod: {
      hand_to_recipient: "ご本人へ手渡し",
      hand_to_family: "ご家族へ手渡し",
      recipient_handover: "ご本人へ手渡し",
      family_handover: "ご家族へ手渡し",
      handover: "手渡し",
      designated_place: "指定場所へお届け",
      leave_at_door: "玄関前へお届け",
      front_door: "玄関前へお届け",
      reception: "受付へお渡し",
      pickup: "事業所で受け取り",
    },
    texture: {
      regular: "普通食",
      soft: "やわらか食",
      minced: "きざみ食",
      puree: "ペースト食",
    },
    allergen: {
      egg: "卵",
      milk: "乳",
      wheat: "小麦",
      buckwheat: "そば",
      peanut: "落花生",
      shrimp: "えび",
      crab: "かに",
      walnut: "くるみ",
      soy: "大豆",
    },
    weekday: ["日", "月", "火", "水", "木", "金", "土"],
  });

  function label(group, value) {
    return LABELS[group]?.[value] || value || "—";
  }

  function todayJst() {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: CONFIG.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }

  function addDays(dateText, days) {
    const date = new Date(`${dateText}T12:00:00+09:00`);
    date.setUTCDate(date.getUTCDate() + days);
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: CONFIG.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }

  function showMessage(element, message, type = "info") {
    if (!element) return;
    element.textContent = message;
    element.className = `message message--${type}`;
    element.hidden = false;
    element.setAttribute("role", type === "error" ? "alert" : "status");
  }

  function hideMessage(element) {
    if (!element) return;
    element.hidden = true;
    element.textContent = "";
  }

  window.DPRO = Object.freeze({
    CONFIG,
    ApiError,
    LABELS,
    api,
    getToken,
    setToken,
    clearToken,
    idempotencyKey,
    formatDate,
    formatDateTime,
    formatYen,
    label,
    todayJst,
    addDays,
    showMessage,
    hideMessage,
  });

  function loadMemberLinkModule() {
    const path = window.location.pathname;
    if (!/(?:^|\/)member\.html$/.test(path)) return;
    if (document.querySelector("script[data-haishoku-member-link]")) return;

    const script = document.createElement("script");
    script.src = "member-link.js?v=HAISHOKU-12";
    script.dataset.haishokuMemberLink = "true";
    script.async = false;
    document.head.append(script);
  }

  loadMemberLinkModule();
})();
