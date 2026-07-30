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
    app: $("#line-link-app"),
    searchForm: $("#recipient-search-form"),
    searchInput: $("#recipient-search"),
    searchButton: $("#search-button"),
    results: $("#recipient-results"),
    invitePanel: $("#invite-panel"),
    selectedRecipient: $("#selected-recipient"),
    inviteForm: $("#invite-form"),
    linkRole: $("#link-role"),
    contactField: $("#contact-field"),
    contactId: $("#contact-id"),
    issueButton: $("#issue-button"),
    inviteResult: $("#invite-result"),
    inviteCode: $("#invite-code"),
    inviteExpiry: $("#invite-expiry"),
    inviteTarget: $("#invite-target"),
    copyCodeButton: $("#copy-code-button"),
    version: $("#version"),
  };

  const state = {
    token: A.getToken(),
    selectedRecipient: null,
    contacts: [],
    rawInviteCode: "",
  };

  function setAuthenticated(value) {
    elements.loginPanel.hidden = value;
    elements.app.hidden = !value;
    elements.logoutButton.hidden = !value;
  }

  function handleError(error) {
    if ([401, 403].includes(error.status)) {
      A.clearToken();
      state.token = "";
      setAuthenticated(false);
    }
    A.showMessage(elements.message, error.message, "error");
  }

  function empty(text) {
    return create("p", "empty", text);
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
      A.showMessage(elements.message, "管理者認証が完了しました。", "success");
      elements.searchInput.focus();
      if (new URLSearchParams(location.search).get("demo") === "1") {
        elements.searchInput.value = "山田 太郎";
        await searchRecipients();
      }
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
    state.selectedRecipient = null;
    state.contacts = [];
    state.rawInviteCode = "";
    elements.invitePanel.hidden = true;
    elements.inviteResult.hidden = true;
    setAuthenticated(false);
    A.hideMessage(elements.message);
    if (token) {
      A.api("/v1/auth/logout", { method: "POST", token }).catch(() => {});
    }
    elements.managementCode.focus();
  }

  function recipientButton(recipient) {
    const button = create("button", "recipient-result-button");
    button.type = "button";
    button.append(
      create("strong", "", `${recipient.fullName}（${recipient.recipientNo}）`),
      create(
        "span",
        "",
        [recipient.phone, recipient.addressLine1, recipient.addressLine2]
          .filter(Boolean)
          .join(" / ")
      )
    );
    button.addEventListener("click", () => selectRecipient(recipient));
    return button;
  }

  async function searchRecipients() {
    if (!elements.searchForm.reportValidity()) return;
    elements.searchButton.disabled = true;
    elements.searchButton.textContent = "検索しています…";
    elements.results.replaceChildren(empty("検索しています…"));
    elements.invitePanel.hidden = true;
    elements.inviteResult.hidden = true;
    state.rawInviteCode = "";
    try {
      const data = await A.api("/v1/admin/recipients/search", {
        token: state.token,
        query: { q: elements.searchInput.value.trim() },
      });
      elements.results.replaceChildren();
      const recipients = data.recipients || [];
      if (!recipients.length) {
        elements.results.append(empty("該当する利用者は見つかりませんでした。"));
        return;
      }
      recipients.forEach((recipient) =>
        elements.results.append(recipientButton(recipient))
      );
      if (recipients.length === 1) {
        await selectRecipient(recipients[0]);
      }
    } catch (error) {
      elements.results.replaceChildren(empty(error.message));
      handleError(error);
    } finally {
      elements.searchButton.disabled = false;
      elements.searchButton.textContent = "利用者を検索";
    }
  }

  async function selectRecipient(recipient) {
    state.selectedRecipient = recipient;
    elements.invitePanel.hidden = false;
    elements.inviteResult.hidden = true;
    state.rawInviteCode = "";
    elements.selectedRecipient.textContent =
      `${recipient.fullName}（${recipient.recipientNo}）`;
    elements.contactId.replaceChildren(
      new Option("読み込んでいます…", "")
    );
    try {
      const data = await A.api(`/v1/admin/recipients/${recipient.id}`, {
        token: state.token,
      });
      state.contacts = (data.contacts || []).filter(
        (contact) => contact.is_active !== false
      );
      renderContacts();
      elements.invitePanel.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    } catch (error) {
      handleError(error);
    }
  }

  function renderContacts() {
    elements.contactId.replaceChildren();
    if (!state.contacts.length) {
      elements.contactId.append(
        new Option("登録中のご家族・連絡先がありません", "")
      );
    } else {
      state.contacts.forEach((contact) => {
        const label = [
          contact.full_name,
          contact.relationship ? `（${contact.relationship}）` : "",
          contact.is_primary ? "・主連絡先" : "",
        ].join("");
        elements.contactId.append(new Option(label, contact.id));
      });
    }
    updateRoleFields();
  }

  function updateRoleFields() {
    const family = elements.linkRole.value === "family";
    elements.contactField.hidden = !family;
    elements.contactId.required = family;
    elements.issueButton.disabled = family && !state.contacts.length;
  }

  async function issueInvite() {
    if (!state.selectedRecipient || !elements.inviteForm.reportValidity()) {
      return;
    }
    const family = elements.linkRole.value === "family";
    elements.issueButton.disabled = true;
    elements.issueButton.textContent = "発行しています…";
    try {
      const data = await A.api("/v1/admin/line-links/invite", {
        method: "POST",
        token: state.token,
        body: {
          recipientId: state.selectedRecipient.id,
          linkRole: elements.linkRole.value,
          contactId: family ? elements.contactId.value : null,
        },
      });
      const invitation = data.invitation;
      state.rawInviteCode = invitation.inviteCode;
      elements.inviteCode.textContent =
        invitation.inviteCode.replace(/(\d{4})(\d{4})/, "$1 $2");
      elements.inviteExpiry.textContent =
        `有効期限：${A.formatDateTime(invitation.expiresAt)}まで`;
      elements.inviteTarget.textContent = invitation.contact
        ? `${invitation.recipient.fullName}さん／${invitation.contact.fullName}さん用`
        : `${invitation.recipient.fullName}さんご本人用`;
      elements.inviteResult.hidden = false;
      A.showMessage(
        elements.message,
        "8桁の連携コードを発行しました。LINE家族画面へ入力してください。",
        "success"
      );
      elements.inviteResult.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    } catch (error) {
      handleError(error);
    } finally {
      elements.issueButton.disabled = false;
      elements.issueButton.textContent = "8桁の連携コードを発行";
      updateRoleFields();
    }
  }

  async function copyCode() {
    if (!state.rawInviteCode) return;
    try {
      await navigator.clipboard.writeText(state.rawInviteCode);
      A.showMessage(elements.message, "連携コードをコピーしました。", "success");
    } catch {
      A.showMessage(
        elements.message,
        `連携コードは ${state.rawInviteCode} です。`,
        "info"
      );
    }
  }

  elements.loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (elements.loginForm.reportValidity()) login();
  });
  elements.clearCodeButton.addEventListener("click", () => {
    elements.managementCode.value = "";
    elements.managementCode.focus();
  });
  elements.logoutButton.addEventListener("click", logout);
  elements.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    searchRecipients();
  });
  elements.linkRole.addEventListener("change", updateRoleFields);
  elements.inviteForm.addEventListener("submit", (event) => {
    event.preventDefault();
    issueInvite();
  });
  elements.copyCodeButton.addEventListener("click", copyCode);

  async function boot() {
    elements.version.textContent = A.CONFIG.version;
    elements.facilityCode.value = A.CONFIG.facilityCode;
    if (new URLSearchParams(location.search).get("demo") === "1") {
      elements.managementCode.value = "1234";
    }
    if (state.token) {
      setAuthenticated(true);
      elements.searchInput.focus();
      if (new URLSearchParams(location.search).get("demo") === "1") {
        elements.searchInput.value = "山田 太郎";
        await searchRecipients();
      }
    } else {
      setAuthenticated(false);
      elements.managementCode.focus();
    }
  }

  boot();
});
