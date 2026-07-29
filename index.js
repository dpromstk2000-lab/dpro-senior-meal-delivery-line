"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const {
    CONFIG,
    api,
    formatDate,
    formatYen,
    label,
    todayJst,
    addDays,
    showMessage,
  } = window.DPRO;

  const elements = {
    message: document.querySelector("#page-message"),
    facilityInfo: document.querySelector("#facility-info"),
    deliveryNotice: document.querySelector("#delivery-notice"),
    environmentLabel: document.querySelector("#environment-label"),
    planList: document.querySelector("#plan-list"),
    menuList: document.querySelector("#menu-list"),
    menuRange: document.querySelector("#menu-range"),
    footerFacility: document.querySelector("#footer-facility"),
    version: document.querySelector("#version"),
  };

  const create = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function appendMeta(list, term, description) {
    list.append(create("dt", "", term), create("dd", "", description || "—"));
  }

  function renderFacility(data) {
    const { facility, settings, businessDays } = data;
    elements.facilityInfo.replaceChildren();
    appendMeta(elements.facilityInfo, "事業所名", facility.facilityName);
    appendMeta(elements.facilityInfo, "電話番号", facility.phone || "準備中");
    appendMeta(
      elements.facilityInfo,
      "所在地",
      [facility.postalCode, facility.address].filter(Boolean).join(" ") || "準備中"
    );
    if (settings) {
      appendMeta(
        elements.facilityInfo,
        "昼食のお届け目安",
        `${settings.lunchWindow.start.slice(0, 5)}〜${settings.lunchWindow.end.slice(0, 5)}`
      );
      appendMeta(
        elements.facilityInfo,
        "夕食のお届け目安",
        `${settings.dinnerWindow.start.slice(0, 5)}〜${settings.dinnerWindow.end.slice(0, 5)}`
      );
      elements.deliveryNotice.textContent =
        `変更の締切は原則、対象日の${settings.changeDeadlineDaysBefore}日前 ` +
        `${settings.changeDeadlineTime.slice(0, 5)}までです。確定は事業所からの回答をご確認ください。`;
      elements.deliveryNotice.hidden = false;
    }
    const serviceDays = (businessDays || [])
      .filter((day) => day.lunchEnabled || day.dinnerEnabled)
      .map((day) => window.DPRO.LABELS.weekday[day.weekday])
      .join("・");
    if (serviceDays) {
      appendMeta(elements.facilityInfo, "通常配達曜日", `${serviceDays}曜日`);
    }
    elements.environmentLabel.textContent =
      facility.environment === "demo" ? "デモ環境" : "本番環境";
    elements.footerFacility.textContent = facility.facilityName;
  }

  function renderPlans(data) {
    elements.planList.replaceChildren();
    if (!data.mealPlans?.length) {
      elements.planList.append(
        create("p", "empty", "現在、公開中のお弁当はありません。")
      );
      return;
    }
    data.mealPlans.forEach((plan) => {
      const article = create("article", "card");
      article.append(
        create("h3", "", plan.plan_name),
        create("p", "", plan.description || "毎日の食事にご利用いただけます。"),
        create("p", "price", formatYen(plan.unit_price_yen))
      );
      const meta = create("dl", "meta-list");
      appendMeta(
        meta,
        "提供",
        (plan.meal_periods || []).map((value) => label("mealPeriod", value)).join("・")
      );
      appendMeta(meta, "食形態", label("texture", plan.texture_code));
      if (plan.energy_kcal !== null) {
        appendMeta(meta, "エネルギー", `${plan.energy_kcal} kcal`);
      }
      if (plan.salt_g !== null) {
        appendMeta(meta, "食塩相当量", `${plan.salt_g} g`);
      }
      article.append(meta);
      if (plan.public_notes) {
        article.append(create("p", "field-hint", plan.public_notes));
      }
      elements.planList.append(article);
    });
  }

  function renderMenus(data) {
    elements.menuList.replaceChildren();
    elements.menuRange.textContent =
      `${formatDate(data.range.from, { weekday: false })}〜` +
      `${formatDate(data.range.to, { weekday: false })}`;
    if (!data.menus?.length) {
      elements.menuList.append(
        create("p", "empty", "この期間に公開中の献立はありません。")
      );
      return;
    }
    data.menus.forEach((menu) => {
      const article = create("article", "card menu-card");
      if (menu.imageUrl) {
        const image = create("img", "menu-card__image");
        image.src = menu.imageUrl;
        image.alt = `${menu.menu_name}の写真`;
        image.loading = "lazy";
        article.append(image);
      } else {
        article.append(create("div", "menu-card__placeholder", "お弁当"));
      }
      const content = create("div");
      const date = create(
        "p",
        "eyebrow",
        `${formatDate(menu.menu_date)}・${label("mealPeriod", menu.meal_period)}`
      );
      content.append(date, create("h3", "", menu.menu_name));
      if (menu.description) content.append(create("p", "", menu.description));
      const tags = create("div", "tag-row");
      if (menu.energy_kcal !== null) {
        tags.append(create("span", "tag", `${menu.energy_kcal} kcal`));
      }
      if (menu.salt_g !== null) {
        tags.append(create("span", "tag", `食塩 ${menu.salt_g} g`));
      }
      if (menu.allergen_codes?.length) {
        tags.append(
          create(
            "span",
            "tag",
            `アレルゲン表示 ${menu.allergen_codes
              .map((value) => label("allergen", value))
              .join("・")}`
          )
        );
      }
      content.append(tags);
      if (menu.public_notes) {
        content.append(create("p", "field-hint", menu.public_notes));
      }
      article.append(content);
      elements.menuList.append(article);
    });
  }

  async function boot() {
    elements.version.textContent = CONFIG.version;
    const range = { from: todayJst(), to: addDays(todayJst(), 14) };
    try {
      const [facility, plans, menus] = await Promise.all([
        api("/v1/public/facility", {
          query: { facilityCode: CONFIG.facilityCode },
        }),
        api("/v1/public/meal-plans", {
          query: { facilityCode: CONFIG.facilityCode },
        }),
        api("/v1/public/menus", {
          query: { facilityCode: CONFIG.facilityCode, ...range },
        }),
      ]);
      renderFacility(facility);
      renderPlans(plans);
      renderMenus(menus);
    } catch (error) {
      showMessage(
        elements.message,
        `${error.message} 解決しない場合は事業所へお電話ください。`,
        "error"
      );
      elements.planList.replaceChildren(
        create("p", "empty", "お弁当の情報を表示できませんでした。")
      );
      elements.menuList.replaceChildren(
        create("p", "empty", "献立を表示できませんでした。")
      );
    }
  }

  boot();
});
