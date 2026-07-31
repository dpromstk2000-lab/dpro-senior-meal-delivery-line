"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const D = window.DPRO;
  const $ = (selector) => document.querySelector(selector);
  const create = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

  const e = {
    msg: $("#page-message"),
    login: $("#login-panel"),
    form: $("#demo-login-form"),
    code: $("#demo-access-code"),
    loginBtn: $("#demo-login-button"),
    clear: $("#clear-code-button"),
    app: $("#member-app"),
    logout: $("#logout-button"),
    name: $("#recipient-name"),
    no: $("#recipient-number"),
    role: $("#viewer-role"),
    up: $("#upcoming-list"),
    schedules: $("#schedule-list"),
    history: $("#history-list"),
    requests: $("#request-list"),
    reload: $("#reload-history-button"),
    reqForm: $("#change-request-form"),
    type: $("#request-type"),
    date: $("#target-date"),
    dateReq: $("#target-date-required"),
    period: $("#meal-period"),
    periodReq: $("#meal-period-required"),
    note: $("#request-note"),
    submit: $("#request-submit-button"),
    version: $("#version")
  };

  const state = {
    token: D.getMemberToken(),
    plans: new Map(),
    history: false,
    requests: false
  };

  const query = new URLSearchParams(location.search);
  const requestedView = query.get("view") || "upcoming";
  const viewPanels = {
    upcoming: "panel-upcoming",
    schedules: "panel-schedules",
    history: "panel-history",
    requests: "panel-requests"
  };

  const meta = (dl, key, value) => {
    dl.append(create("dt", "", key), create("dd", "", value || "—"));
  };

  function card(order) {
    const article = create("article", "card order-card");
    const top = create("div", "order-card__top");
    top.append(
      create(
        "p",
        "order-card__date",
        `${D.formatDate(order.serviceDate)}・${D.label("mealPeriod", order.mealPeriod)}`
      ),
      create(
        "span",
        `status status--${String(order.status).replaceAll("_", "-")}`,
        D.label("orderStatus", order.status)
      )
    );

    const dl = create("dl", "meta-list");
    meta(dl, "注文番号", order.orderNo);
    meta(dl, "お弁当", state.plans.get(order.mealPlanId) || "—");
    meta(dl, "数量", `${order.quantity}食`);
    if (order.unitPriceYen != null) meta(dl, "1食価格", D.formatYen(order.unitPriceYen));
    meta(dl, "受け渡し", D.label("deliveryMethod", order.deliveryMethod));

    article.append(top, dl);
    if (order.customerNote) {
      article.append(create("p", "field-hint", `ご希望：${order.customerNote}`));
    }
    return article;
  }

  function renderOrders(container, rows, emptyMessage) {
    container.replaceChildren();
    if (!rows?.length) {
      container.append(create("p", "empty", emptyMessage));
      return;
    }
    rows.forEach((row) => container.append(card(row)));
  }

  function renderSchedules(rows) {
    e.schedules.replaceChildren();
    if (!rows?.length) {
      e.schedules.append(create("p", "empty", "登録中の定期利用はありません。"));
      return;
    }

    rows.forEach((schedule) => {
      const article = create("article", "card");
      const dl = create("dl", "meta-list");
      article.append(
        create(
          "h3",
          "",
          `${D.LABELS.weekday[schedule.weekday]}曜日・${D.label("mealPeriod", schedule.meal_period)}`
        )
      );
      meta(dl, "お弁当", state.plans.get(schedule.meal_plan_id) || "—");
      meta(dl, "数量", `${schedule.quantity}食`);
      meta(dl, "受け渡し", D.label("deliveryMethod", schedule.delivery_method));
      meta(dl, "開始日", D.formatDate(schedule.valid_from));
      article.append(dl);
      e.schedules.append(article);
    });
  }

  function renderRequests(rows) {
    e.requests.replaceChildren();
    if (!rows?.length) {
      e.requests.append(create("p", "empty", "送信済みの変更依頼はありません。"));
      return;
    }

    rows.forEach((request) => {
      const article = create("article", "card");
      const top = create("div", "card-top");
      const dl = create("dl", "meta-list");
      top.append(
        create("h3", "", D.label("requestType", request.requestType)),
        create(
          "span",
          `status status--${request.status}`,
          D.label("requestStatus", request.status)
        )
      );
      meta(dl, "依頼番号", request.requestNo);
      meta(
        dl,
        "対象",
        [
          request.targetDate ? D.formatDate(request.targetDate) : null,
          request.mealPeriod ? D.label("mealPeriod", request.mealPeriod) : null
        ]
          .filter(Boolean)
          .join("・") || "定期利用全体"
      );
      meta(dl, "送信日時", D.formatDateTime(request.createdAt));
      article.append(top, dl);

      if (request.requestPayload?.note) {
        article.append(create("p", "", `依頼内容：${request.requestPayload.note}`));
      }
      if (request.status !== "pending" && request.decisionNote) {
        const answer = create(
          "div",
          request.status === "rejected"
            ? "message message--warning"
            : "message message--success"
        );
        answer.textContent = `事業所からの回答：${request.decisionNote}`;
        article.append(answer);
      }
      e.requests.append(article);
    });
  }

  async function loadPlans() {
    const data = await D.api("/v1/public/meal-plans", {
      query: { facilityCode: D.CONFIG.facilityCode }
    });
    state.plans = new Map(
      (data.mealPlans || []).map((plan) => [plan.id, plan.plan_name])
    );
  }

  async function loadHome() {
    await loadPlans().catch(() => {});
    const data = await D.api("/v1/member/home", { token: state.token });
    e.name.textContent = data.member.recipient.fullName;
    e.no.textContent = data.member.recipient.recipientNo;
    e.role.textContent = data.member.linkRole === "family" ? "ご家族" : "ご本人";
    renderOrders(e.up, data.upcomingOrders, "今後14日間の配達予定はありません。");
    renderSchedules(data.regularSchedules);
    e.login.hidden = true;
    e.app.hidden = false;
    e.logout.hidden = false;
    D.hideMessage(e.msg);
    activateRequestedView();
  }

  async function loadHistory(force = false) {
    if (state.history && !force) return;
    e.history.innerHTML = '<p class="loading">配達履歴を読み込んでいます</p>';
    try {
      const today = D.todayJst();
      const data = await D.api("/v1/member/orders", {
        token: state.token,
        query: {
          from: D.addDays(today, -90),
          to: D.addDays(today, 30)
        }
      });
      renderOrders(e.history, data.orders, "表示期間内の配達履歴はありません。");
      state.history = true;
    } catch (error) {
      e.history.textContent = error.message;
    }
  }

  async function loadRequests(force = false) {
    if (state.requests && !force) return;
    e.requests.innerHTML = '<p class="loading">変更依頼を読み込んでいます</p>';
    try {
      const data = await D.api("/v1/member/change-requests", {
        token: state.token
      });
      renderRequests(data.changeRequests);
      state.requests = true;
    } catch (error) {
      e.requests.textContent = error.message;
    }
  }

  function activateTab(tab, focus = false) {
    if (!tab) return;

    document.querySelectorAll('[role="tab"]').forEach((candidate) => {
      const selected = candidate === tab;
      candidate.setAttribute("aria-selected", String(selected));
      candidate.tabIndex = selected ? 0 : -1;

      const panel = document.querySelector(`#${candidate.dataset.panel}`);
      if (panel) panel.hidden = !selected;
    });

    if (tab.dataset.panel === "panel-history") loadHistory();
    if (tab.dataset.panel === "panel-requests") loadRequests();
    if (focus) tab.focus();
  }

  function activateRequestedView() {
    const panelId = viewPanels[requestedView] || viewPanels.upcoming;
    const tab = document.querySelector(
      `[role="tab"][data-panel="${panelId}"]`
    );
    activateTab(tab);
  }

  function requirements() {
    const type = e.type.value;
    const dateRequired = [
      "pause",
      "add",
      "schedule_change",
      "meal_plan_change",
      "delivery_method_change",
      "address_change"
    ].includes(type);
    const periodRequired = [
      "add",
      "schedule_change",
      "meal_plan_change"
    ].includes(type);

    e.date.required = dateRequired;
    e.dateReq.hidden = !dateRequired;
    e.period.required = periodRequired;
    e.periodReq.hidden = !periodRequired;
  }

  async function login(code) {
    e.loginBtn.disabled = true;
    try {
      const data = await D.api("/v1/auth/member", {
        method: "POST",
        body: {
          facilityCode: D.CONFIG.facilityCode,
          demo: true,
          demoAccessCode: code
        }
      });
      state.token = data.token;
      D.setMemberToken(data.token);
      e.code.value = "";
      await loadHome();
      D.showMessage(e.msg, "本人確認が完了しました。", "success");
    } catch (error) {
      D.showMessage(e.msg, error.message, "error");
    } finally {
      e.loginBtn.disabled = false;
    }
  }

  e.form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (e.form.reportValidity()) login(e.code.value);
  });

  function clearDemoCode() {
    e.code.value = "";
    e.code.defaultValue = "";
    e.code.removeAttribute("value");
    e.code.dispatchEvent(new Event("input", { bubbles: true }));
    e.code.dispatchEvent(new Event("change", { bubbles: true }));

    requestAnimationFrame(() => {
      e.code.value = "";
      e.code.focus();
    });
  }

  e.clear.addEventListener("click", clearDemoCode);

  e.logout.addEventListener("click", () => {
    const token = state.token;
    D.clearMemberToken();
    state.token = "";
    e.app.hidden = true;
    e.login.hidden = false;
    e.logout.hidden = true;
    D.hideMessage(e.msg);
    if (token) {
      D.api("/v1/auth/logout", { method: "POST", token }).catch(() => {});
    }
  });

  e.reload.addEventListener("click", () => loadHistory(true));
  e.type.addEventListener("change", requirements);
  e.reqForm.addEventListener("reset", () => setTimeout(requirements));

  e.reqForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    requirements();
    if (!e.reqForm.reportValidity()) return;

    e.submit.disabled = true;
    try {
      const data = await D.api("/v1/member/change-requests", {
        method: "POST",
        token: state.token,
        idempotencyKey: D.idempotencyKey("member-change"),
        body: {
          requestType: e.type.value,
          targetDate: e.date.value || null,
          mealPeriod: e.period.value || null,
          requestPayload: { note: e.note.value.trim() }
        }
      });
      D.showMessage(
        e.msg,
        data.idempotency?.replayed
          ? "同じ依頼はすでに受付済みです。"
          : `変更依頼を受付しました。依頼番号は${data.changeRequest.requestNo}です。`,
        "success"
      );
      e.reqForm.reset();
      state.requests = false;
      await loadRequests(true);
    } catch (error) {
      D.showMessage(e.msg, error.message, "error");
    } finally {
      e.submit.disabled = false;
    }
  });

  document.querySelectorAll('[role="tab"]').forEach((tab) => {
    tab.addEventListener("click", () => activateTab(tab, true));
  });

  async function boot() {
    e.version.textContent = D.CONFIG.version;
    e.date.min = D.todayJst();
    requirements();

    if (query.get("demo") === "1") e.code.value = "1234";

    if (state.token) {
      try {
        await loadHome();
        return;
      } catch {
        D.clearMemberToken();
        state.token = "";
      }
    }

    if (D.CONFIG.liffId && window.liff) {
      /* LIFFはID設定後に自動認証 */
    }
  }

  boot();
});
