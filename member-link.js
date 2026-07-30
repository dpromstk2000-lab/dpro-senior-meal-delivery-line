"use strict";

(() => {
  const VERSION = "HAISHOKU-9-R6-FRONTEND-20260730";

  const DELIVERY_METHOD_LABELS = Object.freeze({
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
  });

  const ready = (callback) => {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", callback, { once: true });
    } else {
      callback();
    }
  };

  function installMemberMobileStyles() {
    if (document.querySelector("style[data-haishoku-member-r6]")) return;

    const style = document.createElement("style");
    style.dataset.haishokuMemberR6 = "true";
    style.textContent = `
      #member-app .meta-list dd {
        overflow-wrap: break-word;
        word-break: normal;
      }

      #member-app .meta-value--code {
        font-family:
          ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono",
          monospace;
        letter-spacing: 0.01em;
      }

      @media (max-width: 600px) {
        #request-list .meta-term--request-wide,
        #request-list .meta-value--request-wide {
          grid-column: 1 / -1;
        }

        #request-list .meta-term--request-wide {
          margin-top: 3px;
          margin-bottom: -5px;
        }

        #request-list .meta-value--request-wide {
          padding-left: 0;
          font-size: 1rem;
          line-height: 1.6;
          white-space: nowrap;
          overflow-wrap: normal;
          word-break: keep-all;
        }

        #member-app .card,
        #member-app .panel {
          padding: 16px;
        }

        #member-app .order-card__top {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          align-items: start;
          gap: 8px;
        }

        #member-app .order-card__date {
          font-size: 1.04rem;
          line-height: 1.55;
          overflow-wrap: normal;
          word-break: keep-all;
        }

        #member-app #request-list .order-card__top {
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          align-items: start;
          gap: 8px;
        }

        #member-app #request-list .order-card__top h3 {
          display: block;
          width: 100%;
          min-width: 0;
          margin: 0;
          font-size: 1.12rem;
          line-height: 1.45;
          overflow: visible;
          overflow-wrap: normal;
          word-break: keep-all;
        }

        #member-app #request-list .order-card__top .status {
          display: inline-flex;
          width: fit-content;
          max-width: 100%;
          justify-self: start;
          grid-column: 1;
          grid-row: auto;
        }

        #member-app .status {
          min-height: 28px;
          padding: 2px 9px;
          font-size: 0.84rem;
        }

        #member-app .meta-list {
          grid-template-columns: 6.4em minmax(0, 1fr);
          gap: 8px 10px;
          margin-top: 14px;
        }

        #member-app .meta-list dt {
          white-space: nowrap;
          font-size: 0.94rem;
          line-height: 1.55;
        }

        #member-app .meta-list dd {
          font-size: 1rem;
          line-height: 1.55;
        }

        #member-app .meta-term--block,
        #member-app .meta-value--block,
        #member-app .meta-term--wide,
        #member-app .meta-value--wide {
          grid-column: 1 / -1;
        }

        #member-app .meta-term--block,
        #member-app .meta-term--wide {
          margin-top: 3px;
        }

        #member-app .meta-term--wide {
          margin-bottom: -5px;
        }

        #member-app .meta-value--wide {
          padding-left: 0;
          white-space: nowrap;
          overflow-wrap: normal;
          word-break: keep-all;
          font-size: 1rem;
          line-height: 1.55;
        }

        #member-app .meta-value--block {
          margin-top: -5px;
          padding: 8px 10px;
          background: #f8fbf9;
          border: 1px solid #e1e9e4;
          border-radius: 9px;
          font-size: 0.88rem;
          line-height: 1.45;
          word-break: break-all;
        }
      }

      @media (max-width: 390px) {
        #member-app .meta-list {
          grid-template-columns: 5.8em minmax(0, 1fr);
          gap: 7px 8px;
        }

        #member-app .order-card__date {
          font-size: 1rem;
        }
      }
    `;
    document.head.append(style);
  }

  function shortJapaneseDate(text) {
    const normalized = String(text || "").trim();
    const matched = normalized.match(
      /^(\d{4})年(\d{1,2})月(\d{1,2})日\(([日月火水木金土])\)$/
    );
    if (!matched) return normalized;
    return `${matched[1]}/${matched[2]}/${matched[3]}（${matched[4]}）`;
  }

  function shortRequestTarget(text) {
    const normalized = String(text || "").trim();
    const matched = normalized.match(
      /^(\d{4})年(\d{1,2})月(\d{1,2})日\(([日月火水木金土])\)(?:・(.+))?$/
    );
    if (!matched) return normalized;
    const date = `${matched[1]}/${matched[2]}/${matched[3]}（${matched[4]}）`;
    return matched[5] ? `${date}・${matched[5]}` : date;
  }

  function normalizeMemberDisplay(memberApp) {
    if (!memberApp) return;

    memberApp.querySelectorAll(".meta-list").forEach((list) => {
      list.querySelectorAll("dt").forEach((term) => {
        const value = term.nextElementSibling;
        if (!(value instanceof HTMLElement) || value.tagName !== "DD") return;

        const label = term.textContent.trim();
        const rawValue = value.textContent.trim();

        if (label === "受け渡し") {
          const translated = DELIVERY_METHOD_LABELS[rawValue];
          if (translated) value.textContent = translated;
        }

        if (label === "開始日" || label === "終了日") {
          value.textContent = shortJapaneseDate(rawValue);
        }

        if (
          label === "受け渡し" ||
          label === "開始日" ||
          label === "終了日"
        ) {
          term.classList.add("meta-term--wide");
          value.classList.add("meta-value--wide");
        }

        if (label === "注文番号" || label === "依頼番号") {
          term.classList.add("meta-term--block");
          value.classList.add("meta-value--block", "meta-value--code");
        }

        if (list.closest("#request-list") && label === "対象") {
          value.textContent = shortRequestTarget(rawValue);
        }

        if (
          list.closest("#request-list") &&
          (label === "対象" || label === "送信日時")
        ) {
          term.classList.add("meta-term--request-wide");
          value.classList.add("meta-value--request-wide");
        }
      });
    });

    const version = document.querySelector("#version");
    if (version) version.textContent = VERSION;
  }

  ready(() => {
    const D = window.DPRO;
    if (!D || !D.CONFIG?.liffId || !window.liff) return;

    installMemberMobileStyles();

    const pageMessage = document.querySelector("#page-message");
    const loginPanel = document.querySelector("#login-panel");
    const memberApp = document.querySelector("#member-app");
    if (!pageMessage || !loginPanel || !memberApp) return;

    let normalizeQueued = false;
    const queueNormalize = () => {
      if (normalizeQueued) return;
      normalizeQueued = true;
      window.requestAnimationFrame(() => {
        normalizeQueued = false;
        normalizeMemberDisplay(memberApp);
      });
    };

    const displayObserver = new MutationObserver(queueNormalize);
    displayObserver.observe(memberApp, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    queueNormalize();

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

    const linkObserver = new MutationObserver(showLinkPanel);
    linkObserver.observe(pageMessage, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "class"],
    });

    showLinkPanel();
  });
})();
