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
    receptionApp: $("#reception-app"),
    logoutButton: $("#logout-button"),
    handoffNote: $("#handoff-note"),
    searchForm: $("#search-form"),
    searchQuery: $("#search-query"),
    searchButton: $("#search-button"),
    recipientList: $("#recipient-list"),
    recipientDetail: $("#recipient-detail"),
    orderPanel: $("#order-panel"),
    orderForm: $("#order-form"),
    recipientId: $("#recipient-id"),
    selectedRecipientLabel: $("#selected-recipient-label"),
    serviceDate: $("#service-date"),
    mealPeriod: $("#meal-period"),
    mealPlan: $("#meal-plan"),
    quantity: $("#quantity"),
    orderSource: $("#order-source"),
    deliveryMethod: $("#delivery-method"),
    customerNote: $("#customer-note"),
    internalNote: $("#internal-note"),
    submitButton: $("#order-submit-button"),
    version: $("#version"),
  };

  const queryParams = new URLSearchParams(location.search);
  const handoff = {
    recipientId: queryParams.get("recipientId") || "",
    changeRequestId: queryParams.get("changeRequestId") || "",
    targetDate: queryParams.get("targetDate") || "",
    mealPeriod: queryParams.get("mealPeriod") || "",
  };

  const state = {
    token: A.getToken(),
    selectedRecipient: null,
    mealPlans: [],
  };

  function appendMeta(list, term, description) {
    list.append(
      create("dt", "", term),
      create("dd", "", description || "—")
    );
  }

  function setAuthenticated(authenticated) {
    elements.loginPanel.hidden = authenticated;
    elements.receptionApp.hidden = !authenticated;
    elements.logoutButton.hidden = !authenticated;
  }

  function handleError(error) {
    if ([401, 403].includes(error.status)) {
      A.clearToken();
      state.token = "";
      setAuthenticated(false);
    }
    A.showMessage(elements.message, error.message, "error");
  }

  function cautionText(recipient) {
    return [
      recipient.dietaryAlert ? `食事注意：${recipient.dietaryAlert}` : null,
      recipient.textureCode
        ? `食形態：${A.label("texture", recipient.textureCode)}`
        : null,
      recipient.allergenCodes?.length
        ? `アレルゲン：${recipient.allergenCodes
            .map((code) => A.label("allergen", code))
            .join("・")}`
        : null,
    ]
      .filter(Boolean)
      .join(" / ");
  }

  async function loadMealPlans() {
    const data = await A.api("/v1/public/meal-plans", {
      query: { facilityCode: A.CONFIG.facilityCode },
    });
    state.mealPlans = data.mealPlans || [];
    renderMealPlanOptions();
  }

  function renderMealPlanOptions() {
    const previous = elements.mealPlan.value;
    elements.mealPlan.replaceChildren(
      new Option("選択してください", "")
    );
    state.mealPlans
      .filter(
        (plan) =>
          !elements.mealPeriod.value ||
          !Array.isArray(plan.meal_periods) ||
          plan.meal_periods.includes(elements.mealPeriod.value)
      )
      .forEach((plan) => {
        elements.mealPlan.append(
          new Option(
            `${plan.plan_name}（${A.formatYen(plan.unit_price_yen)}）`,
            plan.id
          )
        );
      });
    if (
      Array.from(elements.mealPlan.options).some(
        (option) => option.value === previous
      )
    ) {
      elements.mealPlan.value = previous;
    }
  }

  function recipientCard(recipient) {
    const article = create("article", "card recipient-card");
    article.tabIndex = 0;
    article.setAttribute("role", "button");
    article.setAttribute("aria-label", `${recipient.fullName}を選択`);
    const details = create("dl", "meta-list");
    article.append(create("h3", "", recipient.fullName));
    appendMeta(details, "利用者番号", recipient.recipientNo);
    appendMeta(details, "電話番号", recipient.phone);
    appendMeta(
      details,
      "住所",
      [recipient.postalCode, recipient.addressLine1, recipient.addressLine2]
        .filter(Boolean)
        .join(" ")
    );
    article.append(details);
    const select = () => selectRecipient(recipient.id, article);
    article.addEventListener("click", select);
    article.addEventListener("keydown", (event) => {
      if (["Enter", " "].includes(event.key)) {
        event.preventDefault();
        select();
      }
    });
    return article;
  }

  function renderRecipientList(recipients) {
    elements.recipientList.replaceChildren();
    if (!recipients.length) {
      elements.recipientList.append(
        create("p", "empty", "一致する利用者は見つかりませんでした。")
      );
      return;
    }
    recipients.forEach((recipient) =>
      elements.recipientList.append(recipientCard(recipient))
    );
  }

  function renderRecipientDetail(data) {
    const recipient = data.recipient;
    elements.recipientDetail.replaceChildren();
    const details = create("dl", "meta-list");
    appendMeta(details, "氏名", recipient.fullName);
    appendMeta(details, "利用者番号", recipient.recipientNo);
    appendMeta(details, "電話番号", recipient.phone);
    appendMeta(
      details,
      "住所",
      [recipient.postalCode, recipient.addressLine1, recipient.addressLine2]
        .filter(Boolean)
        .join(" ")
    );
    appendMeta(
      details,
      "受け渡し",
      A.label("deliveryMethod", recipient.defaultDeliveryMethod)
    );
    if (recipient.designatedPlace) {
      appendMeta(details, "指定場所", recipient.designatedPlace);
    }
    elements.recipientDetail.append(details);

    const caution = cautionText(recipient);
    if (caution) {
      const box = create("div", "alert-box");
      box.append(create("strong", "", "食事上の注意"), create("p", "", caution));
      elements.recipientDetail.append(box);
    }
    if (recipient.deliveryNotes) {
      const box = create("div", "notice");
      box.textContent = `配達注意：${recipient.deliveryNotes}`;
      elements.recipientDetail.append(box);
    }

    if (data.contacts?.length) {
      const contacts = create("section", "section");
      contacts.append(create("h3", "", "連絡先"));
      data.contacts.forEach((contact) => {
        contacts.append(
          create(
            "p",
            "field-hint",
            `${contact.full_name}（${contact.relationship || "関係未設定"}） ${contact.phone || ""}`
          )
        );
      });
      elements.recipientDetail.append(contacts);
    }

    if (data.recentOrders?.length) {
      const recent = create("section", "section");
      recent.append(create("h3", "", "最近の注文"));
      data.recentOrders.slice(0, 5).forEach((order) => {
        recent.append(
          create(
            "p",
            "field-hint",
            `${A.formatDate(order.serviceDate)}・${A.label(
              "mealPeriod",
              order.mealPeriod
            )}・${order.mealPlanName || "お弁当"}・${A.label(
              "orderStatus",
              order.status
            )}`
          )
        );
      });
      elements.recipientDetail.append(recent);
    }
  }

  function prepareOrder(recipient) {
    elements.recipientId.value = recipient.id;
    elements.selectedRecipientLabel.textContent =
      `${recipient.fullName}（${recipient.recipientNo}）`;
    elements.deliveryMethod.value =
      recipient.defaultDeliveryMethod || "hand_to_recipient";
    elements.serviceDate.value = handoff.targetDate || elements.serviceDate.value;
    elements.mealPeriod.value = handoff.mealPeriod || elements.mealPeriod.value;
    renderMealPlanOptions();
    elements.orderPanel.hidden = false;
    elements.orderPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function selectRecipient(recipientId, cardNode = null) {
    try {
      const data = await A.api(`/v1/admin/recipients/${recipientId}`, {
        token: state.token,
      });
      state.selectedRecipient = data.recipient;
      document.querySelectorAll(".recipient-card").forEach((card) => {
        card.classList.toggle("is-selected", card === cardNode);
      });
      renderRecipientDetail(data);
      prepareOrder(data.recipient);
      A.hideMessage(elements.message);
    } catch (error) {
      handleError(error);
    }
  }

  async function searchRecipients(query) {
    elements.searchButton.disabled = true;
    elements.recipientList.replaceChildren(
      create("p", "loading", "検索しています。")
    );
    try {
      const data = await A.api("/v1/admin/recipients/search", {
        token: state.token,
        query: { q: query },
      });
      renderRecipientList(data.recipients || []);
      A.hideMessage(elements.message);
    } catch (error) {
      handleError(error);
      elements.recipientList.replaceChildren(
        create("p", "empty", "利用者を検索できませんでした。")
      );
    } finally {
      elements.searchButton.disabled = false;
    }
  }

  async function createOrder() {
    if (!elements.orderForm.reportValidity()) return;
    elements.submitButton.disabled = true;
    elements.submitButton.textContent = "登録しています…";
    try {
      const data = await A.api("/v1/admin/orders", {
        method: "POST",
        token: state.token,
        idempotencyKey: A.idempotencyKey("reception-order"),
        body: {
          recipientId: elements.recipientId.value,
          mealPlanId: elements.mealPlan.value,
          serviceDate: elements.serviceDate.value,
          mealPeriod: elements.mealPeriod.value,
          quantity: Number(elements.quantity.value),
          orderSource: elements.orderSource.value,
          deliveryMethod: elements.deliveryMethod.value,
          customerNote: elements.customerNote.value.trim() || null,
          internalNote: elements.internalNote.value.trim() || null,
        },
      });

      if (handoff.changeRequestId) {
        await A.api(`/v1/admin/change-requests/${handoff.changeRequestId}`, {
          method: "PATCH",
          token: state.token,
          idempotencyKey: A.idempotencyKey("approve-add-request"),
          body: {
            decision: "approved",
            decisionNote: "ご依頼内容に基づき、配食注文を登録しました。",
            orderId: data.order.id,
          },
        });
        A.showMessage(
          elements.message,
          "注文を登録し、変更依頼を承認しました。管理画面で未処理一覧から消えたことを確認してください。",
          "success"
        );
        elements.handoffNote.hidden = true;
      } else {
        A.showMessage(
          elements.message,
          data.idempotency?.replayed
            ? "同じ注文はすでに登録済みです。重複登録していません。"
            : `注文を登録しました。注文番号は${data.order.orderNo}です。`,
          "success"
        );
      }

      elements.customerNote.value = "";
      elements.internalNote.value = "";
      elements.quantity.value = "1";
      elements.message.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (error) {
      handleError(error);
    } finally {
      elements.submitButton.disabled = false;
      elements.submitButton.textContent = "注文を登録する";
    }
  }

  async function afterLogin() {
    await loadMealPlans();
    if (handoff.recipientId) {
      elements.handoffNote.hidden = false;
      elements.handoffNote.textContent =
        `変更依頼から注文受付へ移動しました。対象：${
          handoff.targetDate ? A.formatDate(handoff.targetDate) : "日付未指定"
        }・${
          handoff.mealPeriod
            ? A.label("mealPeriod", handoff.mealPeriod)
            : "時間帯未指定"
        }。利用者・日付・時間帯が一致する注文だけ承認できます。`;
      await selectRecipient(handoff.recipientId);
    } else {
      elements.searchQuery.focus();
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
      await afterLogin();
      A.showMessage(elements.message, "管理者認証が完了しました。", "success");
    } catch (error) {
      handleError(error);
      elements.managementCode.focus();
    } finally {
      elements.loginButton.disabled = false;
      elements.loginButton.textContent = "受付画面を開く";
    }
  }

  async function logout() {
    const token = state.token;
    A.clearToken();
    state.token = "";
    state.selectedRecipient = null;
    setAuthenticated(false);
    elements.orderPanel.hidden = true;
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
  elements.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (elements.searchForm.reportValidity()) {
      searchRecipients(elements.searchQuery.value.trim());
    }
  });
  elements.mealPeriod.addEventListener("change", renderMealPlanOptions);
  elements.orderForm.addEventListener("submit", (event) => {
    event.preventDefault();
    createOrder();
  });
  elements.orderForm.addEventListener("reset", () => {
    window.setTimeout(() => {
      elements.serviceDate.min = A.todayJst();
      elements.serviceDate.value = handoff.targetDate || A.todayJst();
      elements.mealPeriod.value = handoff.mealPeriod || "";
      elements.quantity.value = "1";
      elements.orderSource.value = "phone";
      if (state.selectedRecipient) {
        elements.deliveryMethod.value =
          state.selectedRecipient.defaultDeliveryMethod ||
          "hand_to_recipient";
      }
      renderMealPlanOptions();
    }, 0);
  });
  elements.logoutButton.addEventListener("click", logout);

  async function boot() {
    elements.version.textContent = A.CONFIG.version;
    elements.facilityCode.value = A.CONFIG.facilityCode;
    elements.serviceDate.min = A.todayJst();
    elements.serviceDate.value = handoff.targetDate || A.todayJst();
    elements.mealPeriod.value = handoff.mealPeriod || "";
    if (state.token) {
      setAuthenticated(true);
      try {
        await afterLogin();
      } catch (error) {
        handleError(error);
      }
    } else {
      setAuthenticated(false);
      elements.managementCode.focus();
    }
  }

  boot();
});
