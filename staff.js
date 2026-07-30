"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const {
    CONFIG,
    api,
    getStaffToken,
    setStaffToken,
    clearStaffToken,
    getStaffProfile,
    setStaffProfile,
    idempotencyKey,
    formatDate,
    formatDateTime,
    label,
    todayJst,
    showMessage,
    hideMessage,
  } = window.DPRO_ADMIN;

  const elements = {
    message: document.querySelector("#page-message"),
    loginPanel: document.querySelector("#login-panel"),
    loginForm: document.querySelector("#staff-login-form"),
    staffCode: document.querySelector("#staff-code"),
    accessCode: document.querySelector("#access-code"),
    loginButton: document.querySelector("#login-button"),
    clearButton: document.querySelector("#clear-button"),
    logoutButton: document.querySelector("#logout-button"),
    staffApp: document.querySelector("#staff-app"),
    staffName: document.querySelector("#staff-name"),
    staffRole: document.querySelector("#staff-role"),
    serviceDate: document.querySelector("#service-date"),
    mealPeriod: document.querySelector("#meal-period"),
    reloadButton: document.querySelector("#reload-button"),
    runCaption: document.querySelector("#run-caption"),
    runList: document.querySelector("#run-list"),
    version: document.querySelector("#version"),
  };

  const state = {
    token: getStaffToken(),
    profile: getStaffProfile(),
    data: null,
  };
  const ALLOWED_ROLES = new Set(["admin", "manager", "delivery"]);

  const create = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function empty(text) {
    return create("p", "empty", text);
  }

  function appendMeta(list, term, description) {
    list.append(create("dt", "", term), create("dd", "", description || "—"));
  }

  function statusClass(status) {
    return `status status--${String(status || "").replaceAll("_", "-")}`;
  }

  function showApp() {
    elements.loginPanel.hidden = true;
    elements.staffApp.hidden = false;
    elements.logoutButton.hidden = false;
    elements.staffName.textContent = state.profile?.fullName || "スタッフ";
    elements.staffRole.textContent = `${label("role", state.profile?.role)}・${state.profile?.staffCode || "—"}`;
  }

  function showLogin() {
    elements.loginPanel.hidden = false;
    elements.staffApp.hidden = true;
    elements.logoutButton.hidden = true;
  }

  function invalidateSession(error) {
    if ([401, 403].includes(error?.status)) {
      clearStaffToken();
      state.token = "";
      state.profile = null;
      showLogin();
    }
  }

  function stopIsComplete(status) {
    return new Set([
      "handed_to_recipient",
      "handed_to_authorized_person",
      "designated_place",
      "not_home",
      "refused",
      "delivery_failed",
      "cancelled",
    ]).has(status);
  }

  function addressText(stop) {
    const recipient = stop.recipient || {};
    const snapshot = stop.delivery_address_snapshot || {};
    return [
      recipient.postal_code || snapshot.postal_code,
      recipient.address_line1 || snapshot.address_line1,
      recipient.address_line2 || snapshot.address_line2,
    ].filter(Boolean).join(" ") || "住所未登録";
  }

  function deliveryMethodText(stop) {
    const method = stop.delivery_method_snapshot || stop.recipient?.default_delivery_method;
    return label("deliveryMethod", method);
  }

  function stopCard(run, stop) {
    const article = create("article", "stop-card");
    if (stopIsComplete(stop.stop_status)) article.classList.add("is-complete");
    if (["not_home", "refused", "delivery_failed"].includes(stop.stop_status)) {
      article.classList.add("is-warning");
    }

    const top = create("div", "stop-card__top");
    const identity = create("div");
    identity.append(
      create("span", "stop-card__number", String(stop.stop_order || "—")),
      create("h3", "stop-card__name", stop.recipient?.full_name || "利用者名未設定"),
      create("p", "inline-note", stop.recipient?.recipient_no || "利用者番号未設定")
    );
    top.append(identity, create("span", statusClass(stop.stop_status), label("stopStatus", stop.stop_status)));
    article.append(top);

    const address = addressText(stop);
    const addressBox = create("p", "stop-address", address);
    article.append(addressBox);

    const meta = create("dl", "meta-list");
    appendMeta(meta, "予定時刻", stop.planned_arrival_at ? formatDateTime(stop.planned_arrival_at) : "—");
    appendMeta(meta, "電話番号", stop.recipient?.phone || "—");
    appendMeta(meta, "受け渡し", deliveryMethodText(stop));
    appendMeta(meta, "指定場所", stop.recipient?.designated_place || stop.delivery_address_snapshot?.designated_place || "—");
    article.append(meta);

    const alertParts = [];
    if (stop.recipient?.dietary_alert) alertParts.push(`食事注意：${stop.recipient.dietary_alert}`);
    if (stop.recipient?.delivery_notes) alertParts.push(`配達注意：${stop.recipient.delivery_notes}`);
    if (stop.internal_note) alertParts.push(`内部メモ：${stop.internal_note}`);
    if (alertParts.length) {
      article.append(create("div", "stop-alert", alertParts.join("／")));
    }

    if (stop.public_note) article.append(create("p", "inline-note", `公開メモ：${stop.public_note}`));

    const map = create("a", "button button--secondary button--small", "地図を開く");
    map.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
    map.target = "_blank";
    map.rel = "noopener noreferrer";

    const call = create("a", "button button--secondary button--small", "電話をかける");
    call.href = stop.recipient?.phone ? `tel:${String(stop.recipient.phone).replace(/[^0-9+]/g, "")}` : "#";
    if (!stop.recipient?.phone) {
      call.setAttribute("aria-disabled", "true");
      call.addEventListener("click", (event) => event.preventDefault());
    }

    const utilities = create("div", "run-card__actions");
    utilities.append(map, call);
    article.append(utilities);

    const noteField = create("div", "field stop-note");
    noteField.append(create("label", "", "連絡メモ"));
    const note = create("textarea");
    note.rows = 2;
    note.maxLength = 1000;
    note.placeholder = "不在状況、家族へ手渡した相手、異常などを入力";
    noteField.append(note);
    article.append(noteField);

    if (!stopIsComplete(stop.stop_status) && run.run_status === "out_for_delivery") {
      const actions = create("div", "stop-actions");
      const feedback = create("p", "stop-feedback inline-note", "");
      feedback.hidden = true;
      feedback.setAttribute("aria-live", "polite");
      [
        ["handed_to_recipient", "本人へ手渡し", "button"],
        ["handed_to_authorized_person", "家族・指定者へ", "button"],
        ["designated_place", "指定場所へ", "button"],
        ["not_home", "不在", "button button--secondary"],
        ["refused", "受取辞退", "button button--danger"],
        ["delivery_failed", "配達できず", "button button--danger"],
      ].forEach(([eventType, text, className]) => {
        const button = create("button", className, text);
        button.type = "button";
        button.addEventListener("click", () =>
          submitStopEvent(run, stop, eventType, note.value.trim(), button, actions, feedback)
        );
        actions.append(button);
      });
      article.append(actions, feedback);
    } else if (!stopIsComplete(stop.stop_status)) {
      article.append(create("p", "notice", "配達便を「配達中」にしてから配達結果を記録してください。"));
    }
    return article;
  }

  function nextRunStatus(run) {
    const transitions = {
      planned: ["loading", "積込開始"],
      loading: ["out_for_delivery", "配達を開始"],
      out_for_delivery: ["completed", "配達便を完了"],
    };
    return transitions[run.run_status] || null;
  }

  function runCard(run) {
    const article = create("article", "run-card");
    const header = create("div", "run-card__header");
    const heading = create("div");
    heading.append(
      create("p", "eyebrow", `${label("mealPeriod", run.meal_period)}・${run.route_code || "ルート未設定"}`),
      create("h3", "", run.run_name || run.run_no || "配達便"),
      create("p", "inline-note", `便番号：${run.run_no || "—"}`)
    );
    header.append(heading, create("span", statusClass(run.run_status), label("runStatus", run.run_status)));

    const body = create("div", "run-card__body");
    const meta = create("dl", "meta-list");
    appendMeta(meta, "予定時間", [run.planned_start_at ? formatDateTime(run.planned_start_at) : null, run.planned_end_at ? formatDateTime(run.planned_end_at) : null].filter(Boolean).join(" ～ ") || "—");
    appendMeta(meta, "訪問件数", `${(run.stops || []).length}件`);
    appendMeta(meta, "完了件数", `${(run.stops || []).filter((stop) => stopIsComplete(stop.stop_status)).length}件`);
    body.append(meta);

    const next = nextRunStatus(run);
    if (next) {
      const actions = create("div", "run-card__actions");
      const button = create("button", "button", next[1]);
      button.type = "button";
      button.addEventListener("click", () => updateRunStatus(run, next[0], button));
      actions.append(button);
      if (next[0] === "completed") {
        actions.append(create("p", "inline-note", "すべての配達先を記録した後に完了できます。"));
      }
      body.append(actions);
    }

    const stops = create("div", "stop-list");
    if (!run.stops?.length) {
      stops.append(empty("この便に配達先が登録されていません。"));
    } else {
      run.stops.forEach((stop) => stops.append(stopCard(run, stop)));
    }
    body.append(stops);
    article.append(header, body);
    return article;
  }

  function renderRuns(data) {
    elements.runCaption.textContent = formatDate(data.serviceDate);
    elements.runList.replaceChildren();
    if (!data.runs?.length) {
      elements.runList.append(empty("担当する配達便はありません。"));
      return;
    }
    data.runs.forEach((run) => elements.runList.append(runCard(run)));
  }

  async function loadToday() {
    if (!state.token) return;
    elements.reloadButton.disabled = true;
    elements.runList.replaceChildren(empty("担当便を読み込んでいます。"));
    try {
      const data = await api("/v1/staff/today", {
        token: state.token,
        query: {
          serviceDate: elements.serviceDate.value,
          mealPeriod: elements.mealPeriod.value,
        },
      });
      state.data = data;
      renderRuns(data);
      hideMessage(elements.message);
    } catch (error) {
      invalidateSession(error);
      showMessage(elements.message, error.message, "error");
      elements.runList.replaceChildren(empty("担当便を表示できませんでした。"));
    } finally {
      elements.reloadButton.disabled = false;
    }
  }

  async function updateRunStatus(run, status, button) {
    const original = button.textContent;
    button.disabled = true;
    button.textContent = "更新中…";
    try {
      await api(`/v1/staff/runs/${run.id}/status`, {
        method: "POST",
        token: state.token,
        idempotencyKey: idempotencyKey("run-status"),
        body: { status, expectedVersion: run.version },
      });
      await loadToday();
      showMessage(elements.message, `配達便を「${label("runStatus", status)}」へ更新しました。`, "success");
    } catch (error) {
      invalidateSession(error);
      showMessage(elements.message, error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = original;
    }
  }

  async function submitStopEvent(run, stop, eventType, note, button, actions, feedback) {
    if (["not_home", "refused", "delivery_failed"].includes(eventType) && !note) {
      showMessage(elements.message, "不在・受取辞退・配達できずの場合は、連絡メモを入力してください。", "warning");
      feedback.hidden = false;
      feedback.className = "message message--warning stop-feedback";
      feedback.textContent = "連絡メモを入力してから結果を送信してください。";
      return;
    }
    const original = button.textContent;
    const buttons = [...actions.querySelectorAll("button")];
    buttons.forEach((actionButton) => { actionButton.disabled = true; });
    button.textContent = "送信中…";
    feedback.hidden = false;
    feedback.className = "message message--info stop-feedback";
    feedback.textContent = `「${label("deliveryEvent", eventType)}」を送信しています。`;
    try {
      await api(`/v1/staff/stops/${stop.id}/events`, {
        method: "POST",
        token: state.token,
        idempotencyKey: idempotencyKey("delivery-event"),
        body: { eventType, note: note || null, occurredAt: new Date().toISOString() },
      });
      feedback.className = "message message--success stop-feedback";
      feedback.textContent = `「${label("deliveryEvent", eventType)}」を記録しました。`;
      await loadToday();
      showMessage(elements.message, `「${label("deliveryEvent", eventType)}」を記録しました。`, "success");
      elements.message.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (error) {
      invalidateSession(error);
      feedback.className = "message message--error stop-feedback";
      feedback.textContent = error.message;
      showMessage(elements.message, error.message, "error");
      feedback.scrollIntoView({ behavior: "smooth", block: "center" });
    } finally {
      buttons.forEach((actionButton) => { actionButton.disabled = false; });
      button.textContent = original;
    }
  }

  async function login() {
    if (!elements.loginForm.reportValidity()) return;
    elements.loginButton.disabled = true;
    elements.loginButton.textContent = "確認中…";
    try {
      const data = await api("/v1/auth/staff", {
        method: "POST",
        body: {
          facilityCode: CONFIG.facilityCode,
          staffCode: elements.staffCode.value.trim(),
          accessCode: elements.accessCode.value,
        },
      });
      if (!ALLOWED_ROLES.has(data.role)) {
        throw new Error("このスタッフ権限では配達スタッフ画面を利用できません。");
      }
      state.token = data.token;
      state.profile = {
        ...data.staff,
        role: data.role,
        facilityName: data.facility?.facilityName || "",
      };
      setStaffToken(data.token);
      setStaffProfile(state.profile);
      elements.accessCode.value = "";
      showApp();
      showMessage(elements.message, "スタッフ認証が完了しました。", "success");
      await loadToday();
    } catch (error) {
      showMessage(elements.message, error.message, "error");
      elements.accessCode.focus();
    } finally {
      elements.loginButton.disabled = false;
      elements.loginButton.textContent = "配達画面を開く";
    }
  }

  function bindEvents() {
    elements.loginForm.addEventListener("submit", (event) => {
      event.preventDefault();
      login();
    });
    elements.clearButton.addEventListener("click", () => {
      elements.staffCode.value = "";
      elements.accessCode.value = "";
      elements.staffCode.focus();
    });
    elements.reloadButton.addEventListener("click", loadToday);
    elements.serviceDate.addEventListener("change", loadToday);
    elements.mealPeriod.addEventListener("change", loadToday);
    elements.logoutButton.addEventListener("click", () => {
      const token = state.token;
      clearStaffToken();
      state.token = "";
      state.profile = null;
      state.data = null;
      showLogin();
      hideMessage(elements.message);
      if (token) api("/v1/auth/logout", { method: "POST", token }).catch(() => {});
      elements.staffCode.focus();
    });
  }

  async function boot() {
    elements.version.textContent = CONFIG.version;
    elements.serviceDate.value = todayJst();
    bindEvents();
    if (new URLSearchParams(location.search).get("demo") === "1") {
      elements.staffCode.value = "DEMO-DELIVERY-001";
      elements.accessCode.value = "1234";
    }
    if (state.token && state.profile && ALLOWED_ROLES.has(state.profile.role)) {
      showApp();
      await loadToday();
    } else if (state.token || state.profile) {
      clearStaffToken();
      state.token = "";
      state.profile = null;
    }
  }

  boot();
});
