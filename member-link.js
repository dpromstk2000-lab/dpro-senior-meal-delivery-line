"use strict";

(() => {
  const ready = (callback) => {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", callback, { once: true });
    } else {
      callback();
    }
  };

  ready(() => {
    const D = window.DPRO;
    if (!D || !D.CONFIG?.liffId || !window.liff) return;

    const pageMessage = document.querySelector("#page-message");
    const loginPanel = document.querySelector("#login-panel");
    const memberApp = document.querySelector("#member-app");
    if (!pageMessage || !loginPanel || !memberApp) return;

    const panel = document.createElement("section");
    panel.id = "line-link-panel";
    panel.className = "section panel";
    panel.hidden = true;
    panel.setAttribute("aria-labelledby", "line-link-title");
    panel.innerHTML = `
      <p class="eyebrow">初回LINE連携</p>
      <h2 id="line-link-title">事業所から受け取った連携コードを入力</h2>
      <p>
        ご利用者・ご家族の取り違えを防ぐため、事業所が発行した
        8桁のコードで一度だけ連携します。
      </p>
      <form id="line-link-form" novalidate>
        <div class="field">
          <label for="line-invite-code">
            連携コード<span class="required">必須</span>
          </label>
          <input
            id="line-invite-code"
            name="inviteCode"
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            pattern="[0-9]{8}"
            minlength="8"
            maxlength="8"
            placeholder="例：12345678"
            required
          >
          <p class="field-hint">
            コードの有効期限は発行から15分です。コードはこの端末へ保存しません。
          </p>
        </div>
        <div class="button-row">
          <button id="line-link-button" class="button" type="submit">
            LINEアカウントを連携
          </button>
          <button
            id="line-link-clear-button"
            class="button button--secondary"
            type="button"
          >
            入力を消す
          </button>
        </div>
      </form>
    `;
    loginPanel.insertAdjacentElement("afterend", panel);

    const form = panel.querySelector("#line-link-form");
    const codeInput = panel.querySelector("#line-invite-code");
    const submitButton = panel.querySelector("#line-link-button");
    const clearButton = panel.querySelector("#line-link-clear-button");

    const unapprovedMessage =
      "このLINEアカウントは事業所での連携承認が完了していません。";

    function showLinkPanel() {
      if (!pageMessage.textContent.includes(unapprovedMessage)) return;
      panel.hidden = false;
      loginPanel.hidden = true;
      memberApp.hidden = true;
      D.showMessage(
        pageMessage,
        "LINE本人確認は完了しています。事業所から受け取った8桁の連携コードを入力してください。",
        "info"
      );
      codeInput.focus();
    }

    async function submitLink() {
      const inviteCode = codeInput.value.replace(/\D/g, "");
      codeInput.value = inviteCode;
      if (!form.reportValidity()) return;

      submitButton.disabled = true;
      submitButton.textContent = "連携しています…";
      try {
        await window.liff.init({ liffId: D.CONFIG.liffId });
        if (!window.liff.isLoggedIn()) {
          window.liff.login({ redirectUri: window.location.href });
          return;
        }
        const idToken = window.liff.getIDToken();
        if (!idToken) {
          throw new Error(
            "LINEの本人確認情報を取得できませんでした。LINEから開き直してください。"
          );
        }

        const data = await D.api("/v1/auth/member/link", {
          method: "POST",
          body: {
            facilityCode: D.CONFIG.facilityCode,
            idToken,
            inviteCode,
          },
        });
        D.setToken(data.token);
        D.showMessage(
          pageMessage,
          "LINE連携が完了しました。ご利用者・ご家族ページを開きます。",
          "success"
        );
        panel.hidden = true;
        window.setTimeout(() => window.location.reload(), 500);
      } catch (error) {
        D.showMessage(
          pageMessage,
          error?.message ||
            "LINE連携に失敗しました。コードを確認して再度お試しください。",
          "error"
        );
        codeInput.focus();
        codeInput.select();
      } finally {
        submitButton.disabled = false;
        submitButton.textContent = "LINEアカウントを連携";
      }
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      submitLink();
    });
    codeInput.addEventListener("input", () => {
      codeInput.value = codeInput.value.replace(/\D/g, "").slice(0, 8);
    });
    clearButton.addEventListener("click", () => {
      codeInput.value = "";
      codeInput.focus();
    });

    const observer = new MutationObserver(showLinkPanel);
    observer.observe(pageMessage, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "class"],
    });
    showLinkPanel();
  });
})();
