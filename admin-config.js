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
    timezone: "Asia/Tokyo",
    requestTimeoutMs: 15000,
  });

  const PREVIEW_TOKEN_SUFFIX =
    new URLSearchParams(window.location.search).get("preview") === "1"
      ? `_${window.location.pathname.split("/").pop() || "admin"}`
      : "";
  const ADMIN_TOKEN_KEY =
    `dpro_haishoku_admin_token${PREVIEW_TOKEN_SUFFIX}`;
  const STAFF_TOKEN_KEY =
    `dpro_haishoku_staff_token${PREVIEW_TOKEN_SUFFIX}`;
  const STAFF_PROFILE_KEY =
    `dpro_haishoku_staff_profile${PREVIEW_TOKEN_SUFFIX}`;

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
        const baseMessage =
          data?.error?.message ||
          "通信に失敗しました。時間をおいて、もう一度お試しください。";
        const requestId =
          data?.requestId || response.headers.get("x-request-id") || "";
        throw new ApiError(
          requestId ? `${baseMessage}（requestId: ${requestId}）` : baseMessage,
          response.status,
          data?.error?.code || "HTTP_ERROR",
          requestId
        );
      }
      return data;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error?.name === "AbortError") {
        throw new ApiError(
          "通信がタイムアウトしました。通信環境を確認してください。",
          0,
          "TIMEOUT"
        );
      }
      throw new ApiError(
        "サービスへ接続できません。通信環境を確認してください。",
        0,
        "NETWORK_ERROR"
      );
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function getToken() {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) || "";
  }

  function setToken(token) {
    if (typeof token === "string" && token.length >= 20) {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    }
  }

  function clearToken() {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  }

  function getStaffToken() {
    return sessionStorage.getItem(STAFF_TOKEN_KEY) || "";
  }

  function setStaffToken(token) {
    if (typeof token === "string" && token.length >= 20) {
      sessionStorage.setItem(STAFF_TOKEN_KEY, token);
    }
  }

  function clearStaffToken() {
    sessionStorage.removeItem(STAFF_TOKEN_KEY);
    sessionStorage.removeItem(STAFF_PROFILE_KEY);
  }

  function getStaffProfile() {
    try {
      return JSON.parse(sessionStorage.getItem(STAFF_PROFILE_KEY) || "null");
    } catch {
      return null;
    }
  }

  function setStaffProfile(profile) {
    if (profile && typeof profile === "object") {
      sessionStorage.setItem(STAFF_PROFILE_KEY, JSON.stringify(profile));
    }
  }

  function idempotencyKey(scope = "request") {
    const random =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) =>
            value.toString(16).padStart(2, "0")
          ).join("");
    return `${scope}-${random}`;
  }

  function formatDate(value, options = {}) {
    if (!value) return "—";
    const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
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

  function todayJst() {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: CONFIG.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }

  const LABELS = Object.freeze({
    mealPeriod: { lunch: "昼食", dinner: "夕食" },
    orderStatus: {
      requested: "受付待ち",
      confirmed: "受付済み",
      preparing: "調理中",
      ready: "準備完了",
      out_for_delivery: "配達中",
      delivered: "配達完了",
      not_home: "ご不在",
      refused: "受取辞退",
      delivery_failed: "配達できず",
      cancelled: "キャンセル",
      void: "無効",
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
      hand_to_authorized_person: "ご家族・指定者へ手渡し",
      designated_place: "指定場所へお届け",
    },
    texture: {
      regular: "普通食",
      soft: "やわらか食",
      chopped: "きざみ食",
      pureed: "ペースト食",
      provider_defined: "事業所指定食",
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
    role: {
      admin: "管理者",
      manager: "管理者",
      reception: "受付",
      kitchen: "厨房",
      delivery: "配達",
    },
    runStatus: {
      planned: "予定",
      loading: "積込中",
      out_for_delivery: "配達中",
      completed: "完了",
      cancelled: "中止",
    },
    stopStatus: {
      planned: "未配達",
      loaded: "積込済み",
      out_for_delivery: "配達中",
      handed_to_recipient: "本人へ手渡し",
      handed_to_authorized_person: "家族・指定者へ手渡し",
      designated_place: "指定場所へ配達",
      not_home: "不在",
      refused: "受取辞退",
      delivery_failed: "配達できず",
      cancelled: "中止",
    },
    deliveryEvent: {
      loaded: "積込済み",
      out_for_delivery: "配達開始",
      handed_to_recipient: "本人へ手渡し",
      handed_to_authorized_person: "家族・指定者へ手渡し",
      designated_place: "指定場所へ配達",
      not_home: "不在",
      refused: "受取辞退",
      delivery_failed: "配達できず",
      incident: "事故・異常",
      cancelled: "中止",
    },
    batchLogType: {
      kitchen_complete: "調理完了",
      loading_complete: "積込完了",
      dispatch: "出発確認",
      temperature: "温度確認",
      return: "帰着確認",
    },
  });

  function label(group, value) {
    return LABELS[group]?.[value] || value || "—";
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

  window.DPRO_ADMIN = Object.freeze({
    CONFIG,
    ApiError,
    LABELS,
    api,
    getToken,
    setToken,
    clearToken,
    getStaffToken,
    setStaffToken,
    clearStaffToken,
    getStaffProfile,
    setStaffProfile,
    idempotencyKey,
    formatDate,
    formatDateTime,
    formatYen,
    todayJst,
    label,
    showMessage,
    hideMessage,
  });

  function addLineLinkNavigation() {
    const nav = document.querySelector(".header-nav");
    if (!nav || nav.querySelector('a[href^="line-link.html"]')) return;
    const link = document.createElement("a");
    link.href = "line-link.html?demo=1";
    link.textContent = "LINE連携";
    const logout = nav.querySelector("#logout-button");
    nav.insertBefore(link, logout || null);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", addLineLinkNavigation, {
      once: true,
    });
  } else {
    addLineLinkNavigation();
  }
})();
