"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const A = window.DPRO_ADMIN;
  const $ = (selector) => document.querySelector(selector);
  const create = (tag, className = "", text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

  const elements = {
    message: $("#page-message"),
    loginPanel: $("#login-panel"),
    loginForm: $("#admin-login-form"),
    facilityCode: $("#facility-code"),
    managementCode: $("#management-code"),
    loginButton: $("#login-button"),
    clearCodeButton: $("#clear-code-button"),
    ownerApp: $("#owner-app"),
    logoutButton: $("#logout-button"),
    serviceDate: $("#service-date"),
    reloadButton: $("#reload-button"),
    ordersList: $("#orders-list"),
    requestList: $("#change-request-list"),
    ordersCaption: $("#orders-caption"),
    statOrders: $("#stat-orders"),
    statLunch: $("#stat-lunch"),
    statDinner: $("#stat-dinner"),
    statRequests: $("#stat-requests"),
    version: $("#version"),
  };

  const state = { token: A.getToken(), loading: false };

  function appendMeta(list, term, description) {
    list.append(
      create("dt", "", term),
      create("dd", "", description || "—")
    );
  }

  function setAuthenticated(authenticated) {
    elements.loginPanel.hidden = authenticated;
    elements.ownerApp.hidden = !authenticated;
    elements.logoutButton.hidden = !authenticated;
  }

  function statusClass(status) {
    return `status status--${String(status || "").replaceAll("_", "-")}`;
  }

  function handleError(error) {
    if ([401, 403].includes(error.status)) {
      A.clearToken();
      state.token = "";
      setAuthenticated(false);
    }
    A.showMessage(elements.message, error.message, "error");
  }

  function cautionText(item) {
    return [
      item.dietaryAlert ? `食事注意：${item.dietaryAlert}` : null,
      item.textureCode
        ? `食形態：${A.label("texture", item.textureCode)}`
        : null,
      item.allergenCodes?.length
        ? `アレルゲン：${item.allergenCodes
            .map((code) => A.label("allergen", code))
            .join("・")}`
        : null,
    ]
      .filter(Boolean)
      .join(" / ");
  }

  function orderCard(order) {
    const article = create("article", "card");
    const top = create("div", "card-top");
    const title = create("div");
    title.append(
      create(
        "p",
        "eyebrow",
        `${A.label("mealPeriod", order.mealPeriod)}・${order.orderNo}`
      ),
      create("h3", "", `${order.recipientName}（${order.recipientNo}）`)
    );
    top.append(
      title,
      create(
        "span",
        statusClass(order.status),
        A.label("orderStatus", order.status)
      )
    );

    const details = create("dl", "meta-list");
    appendMeta(details, "お弁当", order.mealPlanName);
    appendMeta(details, "数量", `${order.quantity}食`);
    appendMeta(
      details,
      "受け渡し",
      A.label("deliveryMethod", order.deliveryMethod)
    );
    appendMeta(
      details,
      "受付経路",
      order.orderSource === "phone"
        ? "電話"
        : order.orderSource === "admin"
          ? "店頭・管理"
          : order.orderSource
    );
    appendMeta(details, "利用者電話", order.recipientPhone);
    article.append(top, details);

    const caution = cautionText(order);
    if (caution) {
      const box = create("div", "alert-box");
      box.append(create("strong", "", "食事上の注意"), create("p", "", caution));
      article.append(box);
    }
    if (order.deliveryNotes) {
      article.append(create("p", "field-hint", `配達注意：${order.deliveryNotes}`));
    }
    if (order.customerNote) {
      article.append(create("p", "field-hint", `利用者・家族の希望：${order.customerNote}`));
    }
    if (order.internalNote) {
      article.append(create("p", "field-hint", `職員用内部メモ：${order.internalNote}`));
    }

    if (!["cancelled", "void", "delivered"].includes(order.status)) {
      const actions = create("div", "action-row");
      const cancelButton = create(
        "button",
        "button button--danger button--small",
        "注文をキャンセル"
      );
      cancelButton.type = "button";
      cancelButton.addEventListener("click", () =>
        cancelOrder(order, cancelButton)
      );
      actions.append(cancelButton);
      article.append(actions);
    }
    return article;
  }

  function requestCard(request) {
    const article = create("article", "card");
    const top = create("div", "card-top");
    const title = create("div");
    title.append(
      create("p", "eyebrow", request.requestNo),
      create("h3", "", `${request.recipientName}（${request.recipientNo}）`)
    );
    top.append(
      title,
      create(
        "span",
        statusClass(request.status),
        A.label("requestStatus", request.status)
      )
    );

    const details = create("dl", "meta-list");
    appendMeta(details, "依頼内容", A.label("requestType", request.requestType));
    appendMeta(
      details,
      "対象",
      [
        request.targetDate ? A.formatDate(request.targetDate) : null,
        request.mealPeriod
          ? A.label("mealPeriod", request.mealPeriod)
          : null,
      ]
        .filter(Boolean)
        .join("・") || "定期利用全体"
    );
    appendMeta(details, "受付日時", A.formatDateTime(request.createdAt));
    appendMeta(details, "電話番号", request.recipientPhone);
    article.append(top, details);

    if (request.requestPayload?.note) {
      article.append(create("p", "", `ご希望：${request.requestPayload.note}`));
    }
    const caution = cautionText(request);
    if (caution || request.deliveryNotes) {
      const box = create("div", "alert-box");
      box.append(
        create("strong", "", "確認事項"),
        create(
          "p",
          "",
          [
            caution || null,
            request.deliveryNotes ? `配達注意：${request.deliveryNotes}` : null,
          ]
            .filter(Boolean)
            .join(" / ")
        )
      );
      article.append(box);
    }

    const actions = create("div", "action-row");
    if (request.requestType === "add") {
      const link = create(
        "a",
        "button button--small",
        "注文登録へ進む"
      );
      const query = new URLSearchParams({
        recipientId: request.recipientId,
        changeRequestId: request.id,
        targetDate: request.targetDate || "",
        mealPeriod: request.mealPeriod || "",
      });
      link.href = `reception.html?${query.toString()}`;
      actions.append(link);
    } else {
      const approveButton = create(
        "button",
        "button button--small",
        "対応済みにする"
      );
      approveButton.type = "button";
      approveButton.addEventListener("click", () =>
        decideRequest(request, "approved", approveButton)
      );
      actions.append(approveButton);
    }

    const rejectButton = create(
      "button",
      "button button--danger button--small",
      "対応不可"
    );
    rejectButton.type = "button";
    rejectButton.addEventListener("click", () =>
      decideRequest(request, "rejected", rejectButton)
    );
    actions.append(rejectButton);
    article.append(actions);
    return article;
  }

  function renderDashboard(data) {
    const summary = data.summary || {};
    elements.statOrders.textContent = summary.orderCount ?? 0;
    elements.statLunch.textContent = summary.lunchCount ?? 0;
    elements.statDinner.textContent = summary.dinnerCount ?? 0;
    elements.statRequests.textContent =
      summary.pendingChangeRequestCount ?? 0;
    elements.ordersCaption.textContent = A.formatDate(data.serviceDate);

    elements.ordersList.replaceChildren();
    if (!data.orders?.length) {
      elements.ordersList.append(create("p", "empty", "この日の注文はありません。"));
    } else {
      data.orders.forEach((order) =>
        elements.ordersList.append(orderCard(order))
      );
    }

    elements.requestList.replaceChildren();
    if (!data.pendingChangeRequests?.length) {
      elements.requestList.append(
        create("p", "empty", "未処理の変更依頼はありません。")
      );
    } else {
      data.pendingChangeRequests.forEach((request) =>
        elements.requestList.append(requestCard(request))
      );
    }
  }

  async function loadDashboard() {
    if (state.loading) return;
    state.loading = true;
    elements.reloadButton.disabled = true;
    elements.ordersList.replaceChildren(
      create("p", "loading", "注文を読み込んでいます。")
    );
    try {
      const data = await A.api("/v1/admin/dashboard", {
        token: state.token,
        query: { serviceDate: elements.serviceDate.value },
      });
      renderDashboard(data);
      A.hideMessage(elements.message);
    } catch (error) {
      handleError(error);
      elements.ordersList.replaceChildren(
        create("p", "empty", "注文を読み込めませんでした。")
      );
    } finally {
      state.loading = false;
      elements.reloadButton.disabled = false;
    }
  }

  async function cancelOrder(order, button) {
    const reason = window.prompt(
      "キャンセル理由を入力してください。",
      "管理画面からキャンセル"
    );
    if (reason === null) return;
    button.disabled = true;
    try {
      await A.api(`/v1/admin/orders/${order.id}`, {
        method: "PATCH",
        token: state.token,
        idempotencyKey: A.idempotencyKey("cancel-order"),
        body: {
          status: "cancelled",
          expectedVersion: order.version,
          cancellationReason: reason.trim() || "管理画面からキャンセル",
        },
      });
      A.showMessage(elements.message, "注文をキャンセルしました。", "success");
      await loadDashboard();
    } catch (error) {
      handleError(error);
    } finally {
      button.disabled = false;
    }
  }

  async function decideRequest(request, decision, button) {
    let decisionNote;
    if (decision === "rejected") {
      decisionNote = window.prompt("対応できない理由を入力してください。", "");
      if (decisionNote === null) return;
      decisionNote = decisionNote.trim();
      if (!decisionNote) {
        A.showMessage(
          elements.message,
          "対応不可の理由を入力してください。",
          "warning"
        );
        return;
      }
    } else {
      decisionNote = window.prompt(
        "利用者・家族へ伝える回答を入力してください。",
        "事業所で内容を確認し、対応しました。"
      );
      if (decisionNote === null) return;
      decisionNote =
        decisionNote.trim() || "事業所で内容を確認し、対応しました。";
    }

    button.disabled = true;
    try {
      await A.api(`/v1/admin/change-requests/${request.id}`, {
        method: "PATCH",
        token: state.token,
        idempotencyKey: A.idempotencyKey("request-decision"),
        body: { decision, decisionNote },
      });
      A.showMessage(
        elements.message,
        decision === "approved"
          ? "変更依頼を対応済みにしました。"
          : "対応不可として回答しました。",
        "success"
      );
      await loadDashboard();
    } catch (error) {
      handleError(error);
    } finally {
      button.disabled = false;
    }
  }

  async function login() {
    elements.loginButton.disabled = true;
    elements.loginButton.textContent = "確認しています…";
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
      await loadDashboard();
      A.showMessage(elements.message, "管理者認証が完了しました。", "success");
    } catch (error) {
      handleError(error);
      elements.managementCode.focus();
    } finally {
      elements.loginButton.disabled = false;
      elements.loginButton.textContent = "管理画面を開く";
    }
  }

  async function logout() {
    const token = state.token;
    A.clearToken();
    state.token = "";
    setAuthenticated(false);
    A.hideMessage(elements.message);
    if (token) {
      A.api("/v1/auth/logout", { method: "POST", token }).catch(() => {});
    }
    elements.managementCode.focus();
  }

  elements.loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (elements.loginForm.reportValidity()) login();
  });
  elements.clearCodeButton.addEventListener("click", () => {
    elements.managementCode.value = "";
    elements.managementCode.focus();
  });
  elements.reloadButton.addEventListener("click", loadDashboard);
  elements.serviceDate.addEventListener("change", loadDashboard);
  elements.logoutButton.addEventListener("click", logout);

  async function boot() {
    elements.version.textContent = A.CONFIG.version;
    elements.facilityCode.value = A.CONFIG.facilityCode;
    elements.serviceDate.value = A.todayJst();
    elements.serviceDate.min = A.todayJst();
    if (state.token) {
      setAuthenticated(true);
      await loadDashboard();
    } else {
      setAuthenticated(false);
      elements.managementCode.focus();
    }
  }

  boot();
});
