"use strict";

(() => {
  const PACKAGE_URL = "CONTENT_PACKAGE.json";
  const NEVER_ROUTES = /(?:system-check|demo_prepare|diagnostic|raw)/i;
  const PROTECTED = new Set(["member.html","reception.html","owner-ipad.html","staff.html","owner.html"]);

  function roleFor(category) {
    const id = category.id || "";
    if (id === "GC-02") return "ご本人・ご家族";
    if (id === "GC-03") return "受付";
    if (id === "GC-04") return "厨房";
    if (id === "GC-05") return "配達";
    if (id === "GC-06" || id === "GC-07") return "事業所管理";
    if (id === "GC-08") return "全役割";
    return "共通";
  }

  function safeLink(pkg, route) {
    if (!route || NEVER_ROUTES.test(route)) return null;
    // LINE連携は発行操作を含むため、Guide Centerから直接プレビューを自動起動しない。
    if (route === "line-link.html") return null;
    const root = new URL(pkg.system.pagesRoot);
    const url = new URL(route, root);
    if (url.origin !== root.origin) return null;
    if (PROTECTED.has(route)) {
      url.searchParams.set("demo","1");
      url.searchParams.set("preview","1");
    }
    return url.href;
  }

  function render(pkg) {
    const mount = document.querySelector("#guide-categories");
    mount.replaceChildren();
    for (const category of pkg.guideCenter?.categories || []) {
      const card = document.createElement("article");
      card.className = "guide-card";
      card.dataset.canonicalId = category.id;

      const head = document.createElement("div");
      head.className = "guide-card-head";
      const titleBox = document.createElement("div");
      const id = document.createElement("div");
      id.className = "guide-id";
      id.textContent = category.id;
      const title = document.createElement("h3");
      title.textContent = category.title;
      titleBox.append(id,title);
      const role = document.createElement("span");
      role.className = "guide-role";
      role.textContent = roleFor(category);
      head.append(titleBox,role);

      const list = document.createElement("ul");
      list.className = "guide-articles";
      for (const article of category.articles || []) {
        const li = document.createElement("li");
        li.textContent = article;
        list.append(li);
      }
      card.append(head,list);

      if ((category.routes || []).length) {
        const routes = document.createElement("div");
        routes.className = "guide-routes";
        for (const route of category.routes) {
          const href = safeLink(pkg, route);
          if (href) {
            const a = document.createElement("a");
            a.href = href;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            a.textContent = `${route} を閲覧`;
            routes.append(a);
          } else {
            const note = document.createElement("span");
            note.className = "guide-route-note";
            note.textContent = route === "line-link.html"
              ? "LINE連携：管理者の実操作画面のため自動起動しません"
              : `${route}：安全上リンク対象外`;
            routes.append(note);
          }
        }
        card.append(routes);
      }
      mount.append(card);
    }
  }

  async function boot() {
    const mount = document.querySelector("#guide-categories");
    try {
      const r = await fetch(PACKAGE_URL,{cache:"no-store"});
      if (!r.ok) throw new Error("CONTENT_PACKAGE.json を読み込めません。");
      const pkg = await r.json();
      if (!Array.isArray(pkg.guideCenter?.categories) || pkg.guideCenter.categories.length !== 8) {
        throw new Error("Guide Center定義が8カテゴリではありません。");
      }
      render(pkg);
    } catch (error) {
      mount.innerHTML = "";
      const p = document.createElement("p");
      p.className = "guide-error";
      p.textContent = error.message;
      mount.append(p);
    }
  }

  document.addEventListener("DOMContentLoaded", boot, {once:true});
})();
