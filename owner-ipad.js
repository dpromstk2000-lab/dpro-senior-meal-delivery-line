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
    mealCountCaption: document.querySelector("#meal-count-caption"),
    mealCountList: document.querySelector("#meal-count-list"),
    runList: document.querySelector("#run-list"),
    version: document.querySelector("#version"),
  };

  const state = {
    token: getStaffToken(),
    profile: getStaffProfile(),
    data: null,
  };
  const ALLOWED_ROLES = new Set(["admin", "manager", "kitchen"]);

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

  function renderMealCounts(data) {
    elements.mealCountCaption.textContent = formatDate(data.serviceDate);
    elements.mealCountList.replaceChildren();
    if (!data.mealCounts?.length) {
      elements.mealCountList.append(empty("表示条件に該当する食数はありません。"));
      return;
    }
    data.mealCounts.forEach((item) => {
      const card = create("article", "meal-count-card");
      card.append(
        create("span", "eyebrow", label("mealPeriod", item.mealPeriod)),
        create("h3", "", item.planName || "未設定"),
        create("strong", "", `${item.quantity}食`)
      );
      elements.mealCountList.append(card);
    });
  }

  function runStopSummary(run) {
    const stops = run.stops || [];
    const terminal = new Set([
      "handed_to_recipient",
      "handed_to_authorized_person",
      "designated_place",
      "not_home",
      "refused",
      "delivery_failed",
      "cancelled",
    ]);
    return {
      total: stops.length,
      completed: stops.filter((stop) => terminal.has(stop.stop_status)).length,
    };
  }

  function batchForm(run) {
    const form = create("form", "batch-form");
    form.dataset.runId = run.id;

    const typeField = create("div", "field");
    typeField.append(create("label", "", "記録種別"));
    const type = create("select");
    type.name = "logType";
    [
      ["kitchen_complete", "調理完了"],
      ["temperature", "温度確認"],
      ["loading_complete", "積込完了"],
      ["dispatch", "出発確認"],
      ["return", "帰着確認"],
    ].forEach(([value, text]) => {
      const option = create("option", "", text);
      option.value = value;
      type.append(option);
    });
    typeField.append(type);

    const countField = create("div", "field");
    countField.append(create("label", "", "食数"));
    const count = create("input");
    count.name = "mealCount";
    count.type = "number";
    count.inputMode = "numeric";
    count.min = "0";
    count.max = "100000";
    count.placeholder = "例：20";
    countField.append(count);

    const tempField = create("div", "field");
    tempField.append(create("label", "", "温度（℃）"));
    const temp = create("input");
    temp.name = "temperatureC";
    temp.type = "number";
    temp.inputMode = "decimal";
    temp.step = "0.1";
    temp.min = "-50";
    temp.max = "150";
    temp.placeholder = "例：65.0";
    tempField.append(temp);

    const resultField = create("div", "field");
    resultField.append(create("label", "", "確認結果"));
    const result = create("select");
    result.name = "result";
    [["ok", "問題なし"], ["warning", "要注意"], ["ng", "不適合"]].forEach(([value, text]) => {
      const option = create("option", "", text);
      option.value = value;
      result.append(option);
    });
    resultField.append(result);

    const noteField = create("div", "field field--wide");
    noteField.append(create("label", "", "記録メモ"));
    const note = create("input");
    note.name = "note";
    note.maxLength = 1000;
    note.placeholder = "必要な場合のみ入力";
    noteField.append(note);

    const submit = create("button", "button", "記録する");
    submit.type = "submit";
    form.append(typeField, countField, tempField, resultField, noteField, submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      submitBatchLog(run, form, submit);
    });
    return form;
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
    const summary = runStopSummary(run);
    const meta = create("dl", "meta-list");
    appendMeta(meta, "予定時間", [run.planned_start_at ? formatDateTime(run.planned_start_at) : null, run.planned_end_at ? formatDateTime(run.planned_end_at) : null].filter(Boolean).join(" ～ ") || "—");
    appendMeta(meta, "配達先", `${summary.total}件`);
    appendMeta(meta, "完了", `${summary.completed}件`);
    body.append(meta);

    const actions = create("div", "run-card__actions");
    if (run.run_status === "planned") {
      const button = create("button", "button", "積込開始にする");
      button.type = "button";
      button.addEventListener("click", () => updateRunStatus(run, "loading", button));
      actions.append(button);
    }
    if (actions.childElementCount) body.append(actions);
    body.append(batchForm(run));
    article.append(header, body);
    return article;
  }

  function renderRuns(data) {
    elements.runList.replaceChildren();
    if (!data.runs?.length) {
      elements.runList.append(empty("表示条件に該当する配達便はありません。"));
      return;
    }
    data.runs.forEach((run) => elements.runList.append(runCard(run)));
  }

  async function loadToday() {
    if (!state.token) return;
    elements.reloadButton.disabled = true;
    elements.mealCountList.replaceChildren(empty("食数を読み込んでいます。"));
    elements.runList.replaceChildren(empty("配達便を読み込んでいます。"));
    try {
      const data = await api("/v1/staff/today", {
        token: state.token,
        query: {
          serviceDate: elements.serviceDate.value,
          mealPeriod: elements.mealPeriod.value,
        },
      });
      state.data = data;
      renderMealCounts(data);
      renderRuns(data);
      hideMessage(elements.message);
    } catch (error) {
      invalidateSession(error);
      showMessage(elements.message, error.message, "error");
      elements.mealCountList.replaceChildren(empty("食数を表示できませんでした。"));
      elements.runList.replaceChildren(empty("配達便を表示できませんでした。"));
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
      showMessage(elements.message, `配達便を「${label("runStatus", status)}」へ更新しました。`, "success");
      await loadToday();
    } catch (error) {
      invalidateSession(error);
      showMessage(elements.message, error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = original;
    }
  }

  async function submitBatchLog(run, form, button) {
    const formData = new FormData(form);
    const body = {
      logType: formData.get("logType"),
      result: formData.get("result"),
      mealCount: formData.get("mealCount") === "" ? null : Number(formData.get("mealCount")),
      temperatureC: formData.get("temperatureC") === "" ? null : Number(formData.get("temperatureC")),
      note: String(formData.get("note") || "").trim() || null,
    };
    const original = button.textContent;
    button.disabled = true;
    button.textContent = "記録中…";
    try {
      await api(`/v1/staff/runs/${run.id}/batch-logs`, {
        method: "POST",
        token: state.token,
        idempotencyKey: idempotencyKey("batch-log"),
        body,
      });
      showMessage(elements.message, `${label("batchLogType", body.logType)}を記録しました。`, "success");
      form.reset();
      await loadToday();
    } catch (error) {
      invalidateSession(error);
      showMessage(elements.message, error.message, "error");
    } finally {
      button.disabled = false;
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
        throw new Error("このスタッフ権限では厨房・配達準備画面を利用できません。");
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
      elements.loginButton.textContent = "業務画面を開く";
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
      elements.staffCode.value = "DEMO-KITCHEN-001";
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
