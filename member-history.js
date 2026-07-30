"use strict";

(() => {
  const VERSION = "HAISHOKU-9-R6-FRONTEND-20260730";
  const FINAL_ORDER_STATUSES = new Set(["delivered", "absent", "cancelled"]);
  const MEMBER_ORDERS_PATH = "/v1/member/orders";

  function todayJst() {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }

  function isMemberPage() {
    return /(?:^|\/)member\.html$/.test(window.location.pathname);
  }

  function requestUrl(input) {
    if (typeof input === "string" || input instanceof URL) {
      return new URL(String(input), window.location.href);
    }
    if (input instanceof Request) {
      return new URL(input.url);
    }
    return null;
  }

  function isMemberOrdersRequest(url) {
    return (
      isMemberPage() &&
      url &&
      url.pathname.endsWith(MEMBER_ORDERS_PATH)
    );
  }

  function sortHistoryNewestFirst(orders) {
    const mealRank = { dinner: 2, lunch: 1 };
    return [...orders].sort((left, right) => {
      const dateCompare = String(right.serviceDate || "").localeCompare(
        String(left.serviceDate || "")
      );
      if (dateCompare !== 0) return dateCompare;
      return (mealRank[right.mealPeriod] || 0) - (mealRank[left.mealPeriod] || 0);
    });
  }

  function filterHistoryOrders(orders, today) {
    if (!Array.isArray(orders)) return [];
    return sortHistoryNewestFirst(
      orders.filter((order) => {
        const serviceDate = String(order?.serviceDate || "");
        return (
          FINAL_ORDER_STATUSES.has(String(order?.status || "")) &&
          serviceDate !== "" &&
          serviceDate <= today
        );
      })
    );
  }

  function cloneRequestWithUrl(input, url) {
    if (input instanceof Request) {
      return new Request(url.toString(), input);
    }
    return url.toString();
  }

  function responseWithFilteredOrders(response, data, today) {
    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.set("content-type", "application/json; charset=utf-8");

    const filtered = {
      ...data,
      orders: filterHistoryOrders(data.orders, today),
    };

    return new Response(JSON.stringify(filtered), {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  function installHistoryFetchGuard() {
    if (!isMemberPage()) return;
    if (window.fetch.__haishokuHistoryR3 === true) return;

    const nativeFetch = window.fetch.bind(window);

    const guardedFetch = async (input, init) => {
      const url = requestUrl(input);
      if (!isMemberOrdersRequest(url)) {
        return nativeFetch(input, init);
      }

      const today = todayJst();
      url.searchParams.set("to", today);

      const response = await nativeFetch(cloneRequestWithUrl(input, url), init);
      const data = await response.clone().json().catch(() => null);

      if (
        !response.ok ||
        !data ||
        data.ok !== true ||
        !Array.isArray(data.orders)
      ) {
        return response;
      }

      return responseWithFilteredOrders(response, data, today);
    };

    Object.defineProperty(guardedFetch, "__haishokuHistoryR3", {
      value: true,
      enumerable: false,
    });
    window.fetch = guardedFetch;
  }

  function updateHistoryGuidance() {
    const panel = document.querySelector("#panel-history");
    if (!panel) return;

    const eyebrow = panel.querySelector(".section-heading .eyebrow");
    if (eyebrow) eyebrow.textContent = "過去90日の配達結果";

    const historyList = document.querySelector("#history-list");
    if (!historyList) return;

    const normalizeEmptyMessage = () => {
      const empty = historyList.querySelector(".empty");
      if (
        empty &&
        (empty.textContent.includes("表示期間内") ||
          empty.textContent.includes("配達履歴はありません"))
      ) {
        empty.textContent =
          "過去90日間に、配達完了・ご不在・キャンセルの記録はありません。";
      }
    };

    const observer = new MutationObserver(normalizeEmptyMessage);
    observer.observe(historyList, { childList: true, subtree: true });
    normalizeEmptyMessage();
  }

  function updateVersion() {
    const version = document.querySelector("#version");
    if (version) version.textContent = VERSION;
  }

  installHistoryFetchGuard();

  document.addEventListener(
    "DOMContentLoaded",
    () => {
      updateHistoryGuidance();
      updateVersion();
    },
    { once: true }
  );
})();
