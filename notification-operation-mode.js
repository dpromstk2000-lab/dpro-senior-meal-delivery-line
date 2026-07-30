"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const notificationTitle = document.querySelector("#notification-title");
  if (!notificationTitle) return;

  const section = notificationTitle.closest("section");
  if (!section || section.querySelector("#operational-notification-mode")) {
    return;
  }

  const panel = document.createElement("div");
  panel.id = "operational-notification-mode";
  panel.className = "notice";
  panel.innerHTML = `
    <strong>実業務LINE通知モード</strong><br>
    Cloudflare Workerの
    <code>DEMO_REAL_LINE_NOTIFICATIONS=true</code>
    が設定されている場合、配達完了・ご不在・配達できず・変更依頼の回答を、
    最新の承認済みLINE連携先1件へ実送信します。
    通知には「DPRO DEMO・業務通知」と表示されます。
  `;

  const hint = section.querySelector(".field-hint");
  if (hint) {
    hint.insertAdjacentElement("afterend", panel);
  } else {
    notificationTitle.insertAdjacentElement("afterend", panel);
  }
});
