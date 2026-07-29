"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const {
    CONFIG,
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
  } = window.DPRO;

  const elements = {
    message: document.querySelector("#page-message"),
    loginPanel: document.querySelector("#login-panel"),
    loginForm: document.querySelector("#demo-login-form"),
    loginButton: document.querySelector("#demo-login-button"),
    clearCodeButton: document.querySelector("#clear-code-button"),
    demoCode: document.querySelector("#demo-access-code"),
    lineLoginNote: document.querySelector("#line-login-note"),
    memberApp: document.querySelector("#member-app"),
    logoutButton: document.querySelector("#logout-button"),
    recipientName: document.querySelector("#recipient-name"),
    recipientNumber: document.querySelector("#recipient-number"),
    viewerRole: document.querySelector("#viewer-role"),
    upcomingList: document.querySelector("#upcoming-list"),
    scheduleList: document.querySelector("#schedule-list"),
    historyList: document.querySelector("#history-list"),
    requestList: document.querySelector("#request-list"),
    reloadHistoryButton: document.querySelector("#reload-history-button"),
    requestForm: document.querySelector("#change-request-form"),
    requestType: document.querySelector("#request-type"),
    targetDate: document.querySelector("#target-date"),
    targetDateRequired: document.querySelector("#target-date-required"),
    mealPeriod: document.querySelector("#meal-period"),
    mealPeriodRequired: document.querySelector("#meal-period-required"),
    requestNote: document.querySelector("#request-note"),
    requestSubmitButton: document.querySelector("#request-submit-button"),
    version: document.querySelector("#version"),
  };

  const state = {
    token: getToken(),
    home: null,
    historyLoaded: false,
    requestsLoaded: false,
    mealPlansLoaded: false,
    mealPlanById: new Map(),
  };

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

  function orderCard(order) {
    const article = create("article", "card order-card");
    const top = create("div", "order-card__top");
    top.append(
      create(
        "p",
        "order-card__date",
        `${formatDate(order.serviceDate)}・${label("mealPeriod", order.mealPeriod)}`
      ),
      create("span", statusClass(order.status), label("orderStatus", order.status))
    );
    const meta = create("dl", "meta-list");
    appendMeta(meta, "注文番号", order.orderNo);
    const mealPlanName = state.mealPlanById.get(order.mealPlanId);
    if (mealPlanName) {
      appendMeta(meta, "お弁当", mealPlanName);
    }
    appendMeta(meta, "数量", `${order.quantity}食`);
    if (order.unitPriceYen !== null && order.unitPriceYen !== undefined) {
      appendMeta(meta, "1食価格", formatYen(order.unitPriceYen));
    }
    if (order.deliveryMethod) {
      appendMeta(meta, "受け渡し", label("deliveryMethod", order.deliveryMethod));
    }
    article.append(top, meta);
    if (order.customerNote) {
      article.append(create("p", "field-hint", `ご希望：${order.customerNote}`));
    }
    return article;
  }

  function renderOrders(container, orders, message) {
    container.replaceChildren();
    if (!orders?.length) {
      container.append(empty(message));
      return;
    }
    orders.forEach((order) => container.append(orderCard(order)));
  }

  function renderSchedules(schedules) {
    elements.scheduleList.replaceChildren();
    if (!schedules?.length) {
      elements.scheduleList.append(empty("登録中の定期利用はありません。"));
      return;
    }
    schedules.forEach((schedule) => {
      const article = create("article", "card order-card");
      const top = create("div", "order-card__top");
      top.append(
        create(
          "p",
          "order-card__date",
          `${window.DPRO.LABELS.weekday[schedule.weekday]}曜日・` +
            label("mealPeriod", schedule.meal_period)
        ),
        create(
          "span",
          statusClass(schedule.status),
          schedule.status === "active"
            ? "利用中"
            : schedule.status === "paused"
              ? "休止中"
              : "確認待ち"
        )
      );
      const meta = create("dl", "meta-list");
      const mealPlanName = state.mealPlanById.get(schedule.meal_plan_id);
      if (mealPlanName) {
        appendMeta(meta, "お弁当", mealPlanName);
      }
      appendMeta(meta, "数量", `${schedule.quantity}食`);
      appendMeta(
        meta,
        "受け渡し",
        label("deliveryMethod", schedule.delivery_method)
      );
      appendMeta(meta, "開始日", formatDate(schedule.valid_from));
      if (schedule.valid_until) {
        appendMeta(meta, "終了日", formatDate(schedule.valid_until));
      }
      article.append(top, meta);
      elements.scheduleList.append(article);
    });
  }

  function renderHome(data) {
    state.home = data;
    const { member, upcomingOrders, regularSchedules } = data;
    elements.recipientName.textContent = member.recipient.fullName;
    elements.recipientNumber.textContent = member.recipient.recipientNo;
    elements.viewerRole.textContent =
      member.linkRole === "family" ? "ご家族" : "ご本人";
    renderOrders(
      elements.upcomingList,
      upcomingOrders,
      "今後14日間の配達予定はありません。"
    );
    renderSchedules(regularSchedules);
    elements.loginPanel.hidden = true;
    elements.memberApp.hidden = false;
    elements.logoutButton.hidden = false;
  }

  function renderRequests(requests) {
    elements.requestList.replaceChildren();
    if (!requests?.length) {
      elements.requestList.append(empty("送信済みの変更依頼はありません。"));
      return;
    }
    requests.forEach((request) => {
      const article = create("article", "card order-card");
      const top = create("div", "order-card__top");
      top.append(
        create("h3", "", label("requestType", request.requestType)),
        create(
          "span",
          statusClass(request.status),
          label("requestStatus", request.status)
        )
      );
      const meta = create("dl", "meta-list");
      appendMeta(meta, "依頼番号", request.requestNo);
      appendMeta(
        meta,
        "対象",
        [
          request.targetDate ? formatDate(request.targetDate) : null,
          request.mealPeriod ? label("mealPeriod", request.mealPeriod) : null,
        ]
          .filter(Boolean)
          .join("・") || "定期利用全体"
      );
      appendMeta(meta, "送信日時", formatDateTime(request.createdAt));
      article.append(top, meta);
      const note = request.requestPayload?.note;
      if (typeof note === "string" && note) {
        article.append(create("p", "", `依頼内容：${note}`));
      }
      elements.requestList.append(article);
    });
  }

  function validateSessionError(error) {
    if ([401, 403].includes(error.status)) {
      clearToken();
      state.token = "";
      elements.memberApp.hidden = true;
      elements.loginPanel.hidden = false;
      elements.logoutButton.hidden = true;
    }
  }

  async function loadMealPlans() {
    if (state.mealPlansLoaded) return;
    try {
      const data = await api("/v1/public/meal-plans", {
        query: { facilityCode: CONFIG.facilityCode },
      });
      state.mealPlanById = new Map(
        (data.mealPlans || []).map((plan) => [plan.id, plan.plan_name])
      );
    } catch {
      // 配達予定は食種名を取得できない場合も表示を継続する。
      state.mealPlanById = new Map();
    } finally {
      state.mealPlansLoaded = true;
    }
  }

  async function loadHome() {
    try {
      const [data] = await Promise.all([
        api("/v1/member/home", { token: state.token }),
        loadMealPlans(),
      ]);
      renderHome(data);
      hideMessage(elements.message);
    } catch (error) {
      validateSessionError(error);
      showMessage(elements.message, error.message, "error");
      throw error;
    }
  }

  async function loadHistory(force = false) {
    if (state.historyLoaded && !force) return;
    elements.historyList.replaceChildren(
      create("p", "loading", "配達履歴を読み込んでいます")
    );
    try {
      const today = todayJst();
      const data = await api("/v1/member/orders", {
        token: state.token,
        query: { from: addDays(today, -90), to: addDays(today, 30) },
      });
      renderOrders(
        elements.historyList,
        data.orders,
        "表示期間内の配達履歴はありません。"
      );
      state.historyLoaded = true;
    } catch (error) {
      validateSessionError(error);
      elements.historyList.replaceChildren(empty(error.message));
    }
  }

  async function loadRequests(force = false) {
    if (state.requestsLoaded && !force) return;
    elements.requestList.replaceChildren(
      create("p", "loading", "変更依頼を読み込んでいます")
    );
    try {
      const data = await api("/v1/member/change-requests", {
        token: state.token,
      });
      renderRequests(data.changeRequests);
      state.requestsLoaded = true;
    } catch (error) {
      validateSessionError(error);
      elements.requestList.replaceChildren(empty(error.message));
    }
  }

  async function demoLogin(code) {
    elements.loginButton.disabled = true;
    elements.loginButton.textContent = "確認しています…";
    try {
      const data = await api("/v1/auth/member", {
        method: "POST",
        body: {
          facilityCode: CONFIG.facilityCode,
          demo: true,
          demoAccessCode: code,
        },
      });
      state.token = data.token;
      setToken(data.token);
      elements.demoCode.value = "";
      await loadHome();
      showMessage(elements.message, "本人確認が完了しました。", "success");
    } catch (error) {
      showMessage(elements.message, error.message, "error");
      elements.demoCode.focus();
    } finally {
      elements.loginButton.disabled = false;
      elements.loginButton.textContent = "デモ画面を開く";
    }
  }

  async function lineLogin() {
    if (!CONFIG.liffId || !window.liff) return false;
    elements.loginButton.disabled = true;
    try {
      await window.liff.init({ liffId: CONFIG.liffId });
      if (!window.liff.isLoggedIn()) {
        window.liff.login({ redirectUri: window.location.href });
        return true;
      }
      const idToken = window.liff.getIDToken();
      if (!idToken) {
        throw new Error("LINEの本人確認情報を取得できませんでした。");
      }
      const data = await api("/v1/auth/member", {
        method: "POST",
        body: { facilityCode: CONFIG.facilityCode, idToken },
      });
      state.token = data.token;
      setToken(data.token);
      await loadHome();
      return true;
    } catch (error) {
      showMessage(
        elements.message,
        error.message ||
          "LINEで本人確認できませんでした。事業所へお問い合わせください。",
        "error"
      );
      return false;
    } finally {
      elements.loginButton.disabled = false;
    }
  }

  function updateRequestRequirements() {
    const type = elements.requestType.value;
    const targetRequired = [
      "pause",
      "add",
      "schedule_change",
      "meal_plan_change",
      "delivery_method_change",
      "address_change",
    ].includes(type);
    const periodRequired = [
      "add",
      "schedule_change",
      "meal_plan_change",
    ].includes(type);
    elements.targetDate.required = targetRequired;
    elements.targetDateRequired.hidden = !targetRequired;
    elements.mealPeriod.required = periodRequired;
    elements.mealPeriodRequired.hidden = !periodRequired;
  }

  async function submitChangeRequest() {
    updateRequestRequirements();
    if (!elements.requestForm.reportValidity()) return;
    const body = {
      requestType: elements.requestType.value,
      targetDate: elements.targetDate.value || null,
      mealPeriod: elements.mealPeriod.value || null,
      requestPayload: { note: elements.requestNote.value.trim() },
    };
    elements.requestSubmitButton.disabled = true;
    elements.requestSubmitButton.textContent = "送信しています…";
    try {
      const data = await api("/v1/member/change-requests", {
        method: "POST",
        token: state.token,
        idempotencyKey: idempotencyKey("member-change"),
        body,
      });
      const replayed = data.idempotency?.replayed === true;
      showMessage(
        elements.message,
        replayed
          ? "同じ依頼はすでに受付済みです。重複登録はしていません。"
          : `変更依頼を受付しました。依頼番号は${data.changeRequest.requestNo}です。`,
        "success"
      );
      elements.requestForm.reset();
      updateRequestRequirements();
      state.requestsLoaded = false;
      await loadRequests(true);
      elements.message.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (error) {
      validateSessionError(error);
      showMessage(elements.message, error.message, "error");
    } finally {
      elements.requestSubmitButton.disabled = false;
      elements.requestSubmitButton.textContent = "内容を確認して送信";
    }
  }

  function activateTab(tab, focus = false) {
    document.querySelectorAll('[role="tab"]').forEach((item) => {
      const selected = item === tab;
      item.setAttribute("aria-selected", String(selected));
      item.tabIndex = selected ? 0 : -1;
      const panel = document.querySelector(`#${item.dataset.panel}`);
      panel.hidden = !selected;
    });
    if (focus) tab.focus();
    if (tab.dataset.panel === "panel-history") loadHistory();
    if (tab.dataset.panel === "panel-requests") loadRequests();
  }

  function bindEvents() {
    elements.loginForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!elements.loginForm.reportValidity()) return;
      demoLogin(elements.demoCode.value);
    });
    elements.clearCodeButton.addEventListener("click", () => {
      elements.demoCode.value = "";
      elements.demoCode.focus();
    });
    elements.logoutButton.addEventListener("click", async () => {
      const token = state.token;
      clearToken();
      state.token = "";
      state.home = null;
      state.historyLoaded = false;
      state.requestsLoaded = false;
      elements.memberApp.hidden = true;
      elements.loginPanel.hidden = false;
      elements.logoutButton.hidden = true;
      hideMessage(elements.message);
      if (token) {
        api("/v1/auth/logout", { method: "POST", token }).catch(() => {});
      }
      elements.demoCode.focus();
    });
    elements.reloadHistoryButton.addEventListener("click", () => loadHistory(true));
    elements.requestType.addEventListener("change", updateRequestRequirements);
    elements.requestForm.addEventListener("reset", () => {
      window.setTimeout(updateRequestRequirements, 0);
    });
    elements.requestForm.addEventListener("submit", (event) => {
      event.preventDefault();
      submitChangeRequest();
    });

    const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => activateTab(tab));
      tab.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
          return;
        }
        event.preventDefault();
        let index = tabs.indexOf(tab);
        if (event.key === "ArrowRight") index = (index + 1) % tabs.length;
        if (event.key === "ArrowLeft") index = (index - 1 + tabs.length) % tabs.length;
        if (event.key === "Home") index = 0;
        if (event.key === "End") index = tabs.length - 1;
        activateTab(tabs[index], true);
      });
    });
  }

  async function boot() {
    elements.version.textContent = CONFIG.version;
    elements.targetDate.min = todayJst();
    updateRequestRequirements();
    bindEvents();

    if (new URLSearchParams(location.search).get("demo") === "1") {
      elements.demoCode.value = "1234";
    }

    if (state.token) {
      try {
        await loadHome();
        return;
      } catch {
        // loadHome has already cleared an invalid session and shown guidance.
      }
    }

    if (CONFIG.liffId) {
      elements.loginPanel.querySelector("h2").textContent = "LINEで本人確認";
      elements.loginForm.hidden = true;
      elements.lineLoginNote.textContent = "LINEの本人確認を行っています。";
      await lineLogin();
    }
  }

  boot();
});
