"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const A = window.DPRO_ADMIN;
  const notificationTitle = document.querySelector("#notification-title");
  const messageElement = document.querySelector("#page-message");
  const recipientNo = document.querySelector("#recipient-no");
  const notificationPreview = document.querySelector("#notification-preview");

  if (
    !A ||
    !notificationTitle ||
    !messageElement ||
    !recipientNo ||
    !notificationPreview
  ) {
    return;
  }

  const section = notificationTitle.closest("section");
  const buttonRow = section?.querySelector(".button-row");
  if (!section || !buttonRow) return;

  const safetyNote = document.createElement("p");
  safetyNote.className = "field-hint";
  safetyNote.textContent =
    "実LINE接続テストは、管理者の確認後に承認済み連携先1件へテスト文面だけを送信します。配食データは変更しません。";

  const realTestButton = document.createElement("button");
  realTestButton.id = "real-line-test-button";
  realTestButton.className = "button";
  realTestButton.type = "button";
  realTestButton.textContent = "実LINE接続テストを1件送信";

  buttonRow.insertAdjacentElement("beforebegin", safetyNote);
  buttonRow.append(realTestButton);

  const statusMessage = (result) => {
    if (result.status === "misconfigured") {
      return "LINE_CHANNEL_ACCESS_TOKENが未設定、または正しくありません。";
    }
    if (result.status === "no_targets") {
      return "承認済みのLINE連携先がありません。";
    }
    if (result.status === "disabled") {
      return "LINE通知設定が無効です。";
    }
    if (result.status === "partial") {
      return "一部の送信だけ成功しました。";
    }
    if (result.status === "failed") {
      return "LINEへの送信に失敗しました。";
    }
    return `送信結果を確認してください（${result.status || "不明"}）。`;
  };

  realTestButton.addEventListener("click", async () => {
    const token = A.getToken();
    if (!token) {
      A.showMessage(
        messageElement,
        "先に管理者認証を行ってください。",
        "error"
      );
      return;
    }

    const targetRecipientNo = recipientNo.value.trim();
    if (!targetRecipientNo) {
      A.showMessage(
        messageElement,
        "利用者番号を入力してください。",
        "error"
      );
      recipientNo.focus();
      return;
    }

    const confirmed = window.confirm(
      `${targetRecipientNo}の承認済みLINE連携先1件へ、DEMO実通知テストを送信します。\n\n実際の配食データは変更しません。続けますか？`
    );
    if (!confirmed) return;

    realTestButton.disabled = true;
    realTestButton.textContent = "送信しています…";

    try {
      const data = await A.api("/v1/admin/notifications/test", {
        method: "POST",
        token,
        idempotencyKey: A.idempotencyKey("line-real-test"),
        body: {
          recipientNo: targetRecipientNo,
          notificationType: "test",
          message:
            "DPRO 高齢者配食サービスの実LINE通知接続テストです。実際の配食データは変更していません。",
          realSend: true,
          confirm: "SEND_DEMO_LINE_TEST",
        },
      });

      const result = data.notification || {};
      notificationPreview.textContent =
        `${result.message || "実LINE通知テストを実行しました。"}\n\n` +
        `結果：${result.status || "—"} / モード：${result.mode || "—"} / ` +
        `対象 ${result.targetCount ?? 0}件 / 実送信 ${result.sentCount ?? 0}件`;

      if (result.status === "sent" && result.sentCount === 1) {
        A.showMessage(
          messageElement,
          "実LINE通知を1件送信しました。スマートフォンのLINEで受信を確認してください。",
          "success"
        );
      } else {
        A.showMessage(
          messageElement,
          statusMessage(result),
          "error"
        );
      }
    } catch (error) {
      A.showMessage(
        messageElement,
        error.message || "実LINE通知テストに失敗しました。",
        "error"
      );
    } finally {
      realTestButton.disabled = false;
      realTestButton.textContent = "実LINE接続テストを1件送信";
    }
  });
});
