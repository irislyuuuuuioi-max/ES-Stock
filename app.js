const state = {
  inventory: [],
  sales: [],
  plan: [],
  stores: [],
  rules: {
    planDays: 30,
    targetDays: 90,
    stockoutDays: 15,
    normalDays: 60,
    highDays: 90,
    p2Days: 120,
    p1Days: 180,
    p0Factor: 2,
    p1Factor: 1.5,
    p2Factor: 1.2,
    p0Days: 60,
    p1DaysTarget: 30,
    p2DaysTarget: 30,
    mainStoreCount: 12,
    maxMainStoresPerSku: 3,
    skuHardCapMultiplier: 1.05,
    historyMatchWeight: 2,
    contributionWeight: 0.2,
    pressureWeight: 4,
    inTransitProtection: "是",
    inTransitTargetDays: 60,
    eolValue: "EOL"
  }
};

const ruleMeta = [
  ["planDays", "计划天数"],
  ["targetDays", "积压目标天数"],
  ["stockoutDays", "断货风险上限"],
  ["normalDays", "正常上限"],
  ["highDays", "库存偏高上限"],
  ["p2Days", "P2轻度积压上限"],
  ["p1Days", "P1中度积压上限"],
  ["p0Factor", "P0调整系数"],
  ["p1Factor", "P1调整系数"],
  ["p2Factor", "P2调整系数"],
  ["p0Days", "P0目标周期"],
  ["p1DaysTarget", "P1目标周期"],
  ["p2DaysTarget", "P2目标周期"],
  ["mainStoreCount", "主力店铺数量"],
  ["maxMainStoresPerSku", "每SKU主责店铺数"],
  ["skuHardCapMultiplier", "SKU硬上限倍数"],
  ["historyMatchWeight", "历史SKU匹配权重"],
  ["contributionWeight", "销量贡献权重"],
  ["pressureWeight", "承接压力权重"],
  ["inTransitProtection", "在途保护启用"],
  ["inTransitTargetDays", "在途保护目标天数"],
  ["eolValue", "EOL状态值"]
];

const sampleInventory = `SKU,商品名,仓库,当前库存,可售库存,在途数量,成本,当前售价,产品状态,备注
SFS1008-BK,黑色瀑布面盆龙头,WH-A,220,180,20,18,39,正常,
SFS1008-BK,黑色瀑布面盆龙头,WH-B,190,187,10,18,39,正常,
SFS1060-BK10,三功能花洒套装,WH-A,260,240,45,28,69,正常,
SFS1065-NK12,拉丝厨房龙头,WH-A,145,145,0,22,59,EOL,
M6603GNI-B10BL,浴室圆镜,WH-A,291,291,0,14,49,正常,
SFS1186-NK,恒温淋浴套装,WH-B,160,160,20,35,89,正常,
SFS1039-GD12,金色淋浴龙头,WH-A,60,60,200,30,79,正常,
SFS1102-NK,拉丝集成套装,WH-B,85,85,0,24,59,正常`;

const sampleSales = `日期,平台,店铺,SKU,发货仓库,销量,销售额,备注
2026-05-01,Wayfair,WF-ALL-TIANJIAN-ES\\GJ\\CR,SFS1008-BK,WH-A,28,1092,
2026-05-01,Homedepot,HD-D26-SUNSHINE-GJ,SFS1008-BK,WH-A,20,780,
2026-05-01,Lowe's,LS-3P-OSMAN-ES,SFS1008-BK,WH-B,8,312,
2026-05-02,Wayfair,WF-ALL-TIANJIAN-ES\\GJ\\CR,SFS1060-BK10,WH-A,22,1518,
2026-05-02,Homedepot,HD-D26-OSMAN-ES,SFS1060-BK10,WH-A,16,1104,
2026-05-02,Lowe's,LS-3P-Radiant-GJ,SFS1060-BK10,WH-A,6,414,
2026-05-03,Homedepot,HD-D26-MICRO-YW,SFS1065-NK12,WH-A,23,1357,
2026-05-03,Lowe's,LS-3P-OSMAN-ES,SFS1065-NK12,WH-A,10,590,
2026-05-04,Wayfair,WF-ALL-TIANJIAN-ES\\GJ\\CR,SFS1186-NK,WH-B,13,1157,
2026-05-04,Homedepot,HD-D26-SUNSHINE-GJ,SFS1186-NK,WH-B,5,445,
2026-05-05,Amazon,AMZ-ALL-ZS-ES,SFS1039-GD12,WH-A,15,1185,
2026-05-05,Lowe's,LS-3P-OSMAN-ES,SFS1102-NK,WH-B,3,177`;

const titles = {
  dashboard: ["总览", "导入库存和销量后，系统会按 SKU 总库存可售天数判断积压，并按店铺配额分配清货目标。"],
  import: ["数据导入", "上传或粘贴 CSV 数据，系统会自动识别中文表头。"],
  rules: ["规则设置", "这里控制积压判断、在途保护、主力店铺数量和强均衡分配。"],
  plan: ["清货计划", "按 SKU 输出清货目标和 1-3 个主责店铺，不再给所有店铺分散目标。"],
  stores: ["店铺承接", "检查每个主力店铺是否接近目标承接 SKU 数。"]
};

function normalizeKey(key) {
  return String(key || "").trim().replace(/\s+/g, "");
}

function toNumber(value) {
  const n = Number(String(value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '"' && quoted && next === '"') {
      cell += '"';
      i++;
    } else if (ch === '"') {
      quoted = !quoted;
    } else if (ch === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((ch === "\n" || ch === "\r") && !quoted) {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell);
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  if (!rows.length) return [];
  const headers = rows[0].map(normalizeKey);
  return rows.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = (r[i] ?? "").trim(); });
    return obj;
  });
}

function field(row, names) {
  for (const name of names) {
    const key = normalizeKey(name);
    if (Object.prototype.hasOwnProperty.call(row, key)) return row[key];
  }
  return "";
}

function readInventory() {
  return parseCsv(document.querySelector("#inventoryText").value).map((r) => ({
    sku: field(r, ["SKU", "sku"]),
    name: field(r, ["商品名", "品名", "产品名称"]),
    warehouse: field(r, ["仓库", "发货仓库"]),
    stock: toNumber(field(r, ["当前库存", "库存"])),
    available: toNumber(field(r, ["可售库存", "可售"])),
    inTransit: toNumber(field(r, ["在途数量", "在途"])),
    cost: toNumber(field(r, ["成本"])),
    price: toNumber(field(r, ["当前售价", "售价"])),
    status: field(r, ["产品状态", "状态"]) || "正常",
    remark: field(r, ["备注"])
  })).filter((r) => r.sku);
}

function readSales() {
  return parseCsv(document.querySelector("#salesText").value).map((r) => ({
    date: field(r, ["日期"]),
    platform: field(r, ["平台"]),
    store: field(r, ["店铺", "店铺名"]),
    sku: field(r, ["SKU", "sku"]),
    warehouse: field(r, ["发货仓库", "仓库"]),
    qty: toNumber(field(r, ["销量", "销售数量"])),
    amount: toNumber(field(r, ["销售额", "金额"])),
    remark: field(r, ["备注"])
  })).filter((r) => r.sku && r.store);
}

function classify(days, totalStock, totalSales) {
  if (totalStock <= 0) return ["无库存", "无库存"];
  if (totalSales <= 0) return ["积压", "P0 无销量积压"];
  if (days < state.rules.stockoutDays) return ["断货风险", "断货风险"];
  if (days <= state.rules.normalDays) return ["正常", "正常"];
  if (days <= state.rules.highDays) return ["库存偏高", "库存偏高"];
  if (days <= state.rules.p2Days) return ["积压", "P2 轻度积压"];
  if (days <= state.rules.p1Days) return ["积压", "P1 中度积压"];
  return ["积压", "P0 严重积压"];
}

function gradeFactor(grade) {
  if (grade.startsWith("P0")) return state.rules.p0Factor;
  if (grade.startsWith("P1")) return state.rules.p1Factor;
  if (grade.startsWith("P2")) return state.rules.p2Factor;
  return 1;
}

function gradePeriod(grade) {
  if (grade.startsWith("P0")) return state.rules.p0Days;
  if (grade.startsWith("P1")) return state.rules.p1DaysTarget;
  if (grade.startsWith("P2")) return state.rules.p2DaysTarget;
  return state.rules.planDays;
}

function gradeRank(grade) {
  if (grade.includes("无销量")) return 4;
  if (grade.startsWith("P0")) return 3;
  if (grade.startsWith("P1")) return 2;
  if (grade.startsWith("P2")) return 1;
  return 0;
}

function buildStoreTiers(sales, clearanceSkuSet) {
  const totals = new Map();
  for (const s of sales) {
    if (!clearanceSkuSet.has(s.sku)) continue;
    totals.set(s.store, (totals.get(s.store) || 0) + s.qty);
  }
  const stores = [...totals.entries()]
    .map(([store, salesQty]) => ({ store, salesQty }))
    .sort((a, b) => b.salesQty - a.salesQty);
  const total = stores.reduce((sum, s) => sum + s.salesQty, 0);
  stores.forEach((s, index) => {
    s.contribution = total ? s.salesQty / total : 0;
    s.rank = index + 1;
    s.tier = index < state.rules.mainStoreCount ? "主力店铺" : "辅助店铺";
    s.assignedSku = 0;
    s.assignedQty = 0;
    s.targetSku = 0;
    s.hardCap = 0;
    s.targetQty = 0;
  });
  const mainStores = stores.filter((s) => s.tier === "主力店铺");
  return { stores, mainStores };
}

function computePlan() {
  state.inventory = readInventory();
  state.sales = readSales();

  const invBySku = new Map();
  for (const row of state.inventory) {
    if (!invBySku.has(row.sku)) {
      invBySku.set(row.sku, { sku: row.sku, name: row.name, available: 0, stock: 0, inTransit: 0, value: 0, statuses: new Set() });
    }
    const item = invBySku.get(row.sku);
    item.name ||= row.name;
    item.available += row.available;
    item.stock += row.stock;
    item.inTransit += row.inTransit;
    item.value += row.available * row.cost;
    item.statuses.add((row.status || "正常").trim());
  }

  const salesBySku = new Map();
  const salesBySkuStore = new Map();
  for (const row of state.sales) {
    salesBySku.set(row.sku, (salesBySku.get(row.sku) || 0) + row.qty);
    const key = `${row.sku}|||${row.store}`;
    salesBySkuStore.set(key, (salesBySkuStore.get(key) || 0) + row.qty);
  }

  const preliminary = [...invBySku.values()].map((item) => {
    const skuSales = salesBySku.get(item.sku) || 0;
    const daily = skuSales / 30;
    const stockDays = daily > 0 ? item.available / daily : (item.available > 0 ? 9999 : 0);
    const [type, grade] = classify(stockDays, item.available, skuSales);
    const status = item.statuses.has(state.rules.eolValue) ? state.rules.eolValue : "正常";
    const combined = item.available + item.inTransit;
    const combinedDays = daily > 0 ? combined / daily : (combined > 0 ? 9999 : 0);
    const excess = Math.max(0, item.available - daily * state.rules.targetDays);
    const abilityTarget = daily * gradePeriod(grade) * gradeFactor(grade);
    let originalPlan = 0;
    if (grade === "P0 无销量积压") originalPlan = Math.min(item.available, 3);
    else if (grade.startsWith("P")) originalPlan = Math.min(item.available, excess, abilityTarget);
    let finalPlan = Math.ceil(originalPlan);
    let protection = "不需清货";
    if (finalPlan > 0) {
      protection = "可清货";
      if (state.rules.inTransitProtection === "是" && status !== state.rules.eolValue) {
        if (combinedDays < state.rules.stockoutDays) {
          finalPlan = 0;
          protection = "含在途仍断货风险";
        } else if (combinedDays <= state.rules.inTransitTargetDays) {
          finalPlan = Math.max(0, Math.ceil(Math.min(finalPlan, combined - daily * state.rules.inTransitTargetDays)));
          protection = finalPlan > 0 ? "在途偏少，谨慎推广" : "在途偏少，取消清货";
        }
      } else if (status === state.rules.eolValue) {
        protection = "EOL不保护";
      }
    }
    return {
      ...item,
      skuSales,
      daily,
      stockDays,
      type,
      grade,
      status,
      combined,
      combinedDays,
      excess,
      abilityTarget,
      planQty: finalPlan,
      protection
    };
  }).sort((a, b) => gradeRank(b.grade) - gradeRank(a.grade) || b.stockDays - a.stockDays);

  const clearanceItems = preliminary.filter((p) => p.planQty > 0 && p.grade.startsWith("P"));
  const { stores, mainStores } = buildStoreTiers(state.sales, new Set(clearanceItems.map((p) => p.sku)));
  const mainCount = Math.max(1, mainStores.length);
  const targetSku = Math.ceil(clearanceItems.length / mainCount);
  const totalPlanQty = clearanceItems.reduce((sum, p) => sum + p.planQty, 0);
  const targetQty = Math.ceil(totalPlanQty / mainCount);
  for (const store of mainStores) {
    store.targetSku = targetSku;
    store.hardCap = Math.max(1, Math.ceil(targetSku * state.rules.skuHardCapMultiplier));
    store.targetQty = targetQty;
  }

  const storeMap = new Map(stores.map((s) => [s.store, s]));
  const plan = preliminary.map((sku) => {
    if (sku.planQty <= 0 || !sku.grade.startsWith("P") || !mainStores.length) {
      return { ...sku, owners: [], ownerTargets: [], targetSum: 0 };
    }
    const ownerCount = Math.min(state.rules.maxMainStoresPerSku, mainStores.length);
    const owners = [];
    for (let i = 0; i < ownerCount; i++) {
      const selected = pickOwner(sku, owners, mainStores, salesBySkuStore);
      if (selected) {
        owners.push(selected.store);
        selected.assignedSku += 1;
      }
    }
    const ownerTargets = distributeTargets(sku, owners, salesBySkuStore, storeMap);
    ownerTargets.forEach((qty, idx) => {
      const store = storeMap.get(owners[idx]);
      if (store) store.assignedQty += qty;
    });
    return { ...sku, owners, ownerTargets, targetSum: ownerTargets.reduce((a, b) => a + b, 0) };
  });

  for (const store of stores) {
    store.completion = store.targetSku ? store.assignedSku / store.targetSku : 0;
    store.qtyCompletion = store.targetQty ? store.assignedQty / store.targetQty : 0;
    store.status = store.tier !== "主力店铺" ? "辅助池" : (store.assignedSku >= store.hardCap ? "达到硬上限" : "未达硬上限");
  }

  state.plan = plan;
  state.stores = stores;
  renderAll();
}

function pickOwner(sku, currentOwners, mainStores, salesBySkuStore) {
  const available = mainStores.filter((s) => !currentOwners.includes(s.store));
  const underTarget = available.filter((s) => s.assignedSku < s.targetSku);
  const underCap = available.filter((s) => s.assignedSku < s.hardCap);
  const pool = underTarget.length ? underTarget : (underCap.length ? underCap : available);
  return pool.sort((a, b) => {
    const assignedDiff = a.assignedSku - b.assignedSku;
    if (assignedDiff !== 0) return assignedDiff;
    const aHist = salesBySkuStore.get(`${sku.sku}|||${a.store}`) || 0;
    const bHist = salesBySkuStore.get(`${sku.sku}|||${b.store}`) || 0;
    const aScore = (aHist > 0 ? state.rules.historyMatchWeight : 0) + a.contribution * state.rules.contributionWeight - a.completion * state.rules.pressureWeight;
    const bScore = (bHist > 0 ? state.rules.historyMatchWeight : 0) + b.contribution * state.rules.contributionWeight - b.completion * state.rules.pressureWeight;
    return bScore - aScore;
  })[0];
}

function distributeTargets(sku, owners, salesBySkuStore, storeMap) {
  if (!owners.length) return [];
  const period = gradePeriod(sku.grade);
  const factor = gradeFactor(sku.grade);
  const capacities = owners.map((store) => {
    const hist = salesBySkuStore.get(`${sku.sku}|||${store}`) || 0;
    if (sku.grade === "P0 无销量积压") return Math.min(3, sku.planQty);
    return hist > 0 ? Math.ceil(hist / 30 * period * factor) : Math.ceil(Math.max(1, sku.planQty * 0.08));
  });
  const weights = owners.map((store, i) => {
    const hist = salesBySkuStore.get(`${sku.sku}|||${store}`) || 0;
    return Math.max(1, hist || (storeMap.get(store)?.salesQty || 1) * 0.05, capacities[i]);
  });
  let remaining = sku.planQty;
  const result = owners.map(() => 0);
  const totalWeight = weights.reduce((a, b) => a + b, 0) || owners.length;
  for (let i = 0; i < owners.length; i++) {
    const raw = Math.round(sku.planQty * weights[i] / totalWeight);
    result[i] = Math.min(remaining, Math.max(0, Math.min(raw, capacities[i])));
    remaining -= result[i];
  }
  let guard = 0;
  while (remaining > 0 && guard < 100) {
    const idx = result.findIndex((qty, i) => qty < capacities[i]);
    if (idx < 0) break;
    result[idx] += 1;
    remaining -= 1;
    guard += 1;
  }
  if (remaining > 0) result[0] += remaining;
  return result;
}

function renderRules() {
  document.querySelector("#ruleGrid").innerHTML = ruleMeta.map(([key, label]) => `
    <div class="rule">
      <label for="${key}">${label}</label>
      <input id="${key}" data-rule="${key}" value="${state.rules[key]}">
    </div>
  `).join("");
  document.querySelectorAll("[data-rule]").forEach((input) => {
    input.addEventListener("change", () => {
      const key = input.dataset.rule;
      state.rules[key] = Number.isFinite(Number(input.value)) && input.value.trim() !== "" ? Number(input.value) : input.value.trim();
      computePlan();
    });
  });
}

function renderAll() {
  renderMetrics();
  renderGradeBars();
  renderStorePressure();
  renderPriorityCards();
  renderPlanTable();
  renderStoreTable();
  renderGradeFilter();
}

function renderMetrics() {
  const clearance = state.plan.filter((p) => p.planQty > 0);
  const planQty = clearance.reduce((sum, p) => sum + p.planQty, 0);
  const stockValue = state.plan.reduce((sum, p) => sum + p.value, 0);
  const p0 = state.plan.filter((p) => p.grade.startsWith("P0")).length;
  const activeStores = state.stores.filter((s) => s.assignedSku > 0).length;
  const items = [
    ["SKU总数", state.plan.length],
    ["需清货SKU", clearance.length],
    ["计划清货量", Math.round(planQty)],
    ["P0 SKU", p0],
    ["承接店铺数", activeStores],
    ["库存金额", formatNumber(stockValue)]
  ];
  document.querySelector("#metrics").innerHTML = items.map(([label, value]) => `<div class="metric"><span>${label}</span><strong>${value}</strong></div>`).join("");
}

function renderGradeBars() {
  const counts = {};
  for (const p of state.plan) counts[p.grade] = (counts[p.grade] || 0) + 1;
  const max = Math.max(1, ...Object.values(counts));
  document.querySelector("#gradeBars").innerHTML = Object.entries(counts).map(([grade, count]) => `
    <div class="bar-row">
      <span>${grade}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${count / max * 100}%"></div></div>
      <strong>${count}</strong>
    </div>
  `).join("") || `<div class="empty">暂无数据</div>`;
}

function renderStorePressure() {
  const rows = state.stores.filter((s) => s.tier === "主力店铺").slice(0, 12);
  document.querySelector("#storePressure").innerHTML = rows.map((s) => {
    const pct = Math.min(100, Math.round((s.completion || 0) * 100));
    return `<div class="pressure-row">
      <span>${escapeHtml(s.store)}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
      <strong>${s.assignedSku}/${s.targetSku}</strong>
    </div>`;
  }).join("") || `<div class="empty">导入数据后显示</div>`;
}

function renderPriorityCards() {
  const rows = state.plan.filter((p) => p.planQty > 0).slice(0, 8);
  document.querySelector("#priorityCards").innerHTML = rows.map((p) => `
    <div class="card-row">
      <strong>${escapeHtml(p.sku)} · ${escapeHtml(p.name || "")}</strong>
      <span class="pill ${gradeClass(p.grade)}">${p.grade}</span>
      <span>${formatNumber(p.stockDays)} 天</span>
      <span>清 ${p.planQty}</span>
      <span>${p.owners.map(escapeHtml).join(" / ")}</span>
    </div>
  `).join("") || `<div class="empty">暂无清货 SKU</div>`;
}

function renderGradeFilter() {
  const select = document.querySelector("#gradeFilter");
  const current = select.value || "全部等级";
  const grades = ["全部等级", ...new Set(state.plan.map((p) => p.grade))];
  select.innerHTML = grades.map((g) => `<option ${g === current ? "selected" : ""}>${g}</option>`).join("");
}

function renderPlanTable() {
  const grade = document.querySelector("#gradeFilter").value || "全部等级";
  const q = document.querySelector("#skuSearch").value.trim().toLowerCase();
  const rows = state.plan.filter((p) => {
    if (grade !== "全部等级" && p.grade !== grade) return false;
    const text = [p.sku, p.name, p.grade, ...p.owners].join(" ").toLowerCase();
    return !q || text.includes(q);
  });
  const body = rows.map((p) => `<tr>
    <td>${escapeHtml(p.sku)}</td>
    <td>${escapeHtml(p.name || "")}</td>
    <td class="num">${p.available}</td>
    <td class="num">${p.inTransit}</td>
    <td class="num">${formatNumber(p.stockDays)}</td>
    <td><span class="pill ${gradeClass(p.grade)}">${p.grade}</span></td>
    <td>${p.protection}</td>
    <td class="num">${p.planQty}</td>
    <td>${escapeHtml(p.owners[0] || "")}</td>
    <td class="num">${p.ownerTargets[0] || 0}</td>
    <td>${escapeHtml(p.owners[1] || "")}</td>
    <td class="num">${p.ownerTargets[1] || 0}</td>
    <td>${escapeHtml(p.owners[2] || "")}</td>
    <td class="num">${p.ownerTargets[2] || 0}</td>
  </tr>`).join("");
  document.querySelector("#planTable").innerHTML = `
    <thead><tr><th>SKU</th><th>商品名</th><th>可售库存</th><th>在途</th><th>可售天数</th><th>紧急等级</th><th>在途保护</th><th>计划销售量</th><th>主责店铺1</th><th>目标1</th><th>主责店铺2</th><th>目标2</th><th>主责店铺3</th><th>目标3</th></tr></thead>
    <tbody>${body || `<tr><td colspan="14" class="empty">暂无匹配数据</td></tr>`}</tbody>`;
}

function renderStoreTable() {
  const q = document.querySelector("#storeSearch").value.trim().toLowerCase();
  const rows = state.stores.filter((s) => !q || s.store.toLowerCase().includes(q));
  const body = rows.map((s) => `<tr>
    <td>${escapeHtml(s.store)}</td>
    <td>${s.tier}</td>
    <td class="num">${s.rank}</td>
    <td class="num">${formatPercent(s.contribution)}</td>
    <td class="num">${s.targetSku}</td>
    <td class="num">${s.hardCap}</td>
    <td class="num">${s.assignedSku}</td>
    <td class="num">${formatPercent(s.completion)}</td>
    <td>${s.status}</td>
    <td class="num">${s.assignedQty}</td>
    <td class="num">${s.targetQty}</td>
  </tr>`).join("");
  document.querySelector("#storeTable").innerHTML = `
    <thead><tr><th>店铺</th><th>层级</th><th>排名</th><th>贡献占比</th><th>目标承接SKU数</th><th>SKU硬上限</th><th>当前承接SKU数</th><th>承接完成率</th><th>状态</th><th>当前承接量</th><th>目标承接量</th></tr></thead>
    <tbody>${body || `<tr><td colspan="11" class="empty">暂无店铺数据</td></tr>`}</tbody>`;
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("zh-CN", { maximumFractionDigits: 1 });
}

function formatPercent(value) {
  return `${Math.round((value || 0) * 1000) / 10}%`;
}

function gradeClass(grade) {
  if (grade?.startsWith("P0")) return "p0";
  if (grade?.startsWith("P1")) return "p1";
  if (grade?.startsWith("P2")) return "p2";
  if (grade === "断货风险") return "risk";
  return "ok";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[ch]));
}

function bindEvents() {
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
      btn.classList.add("active");
      document.querySelector(`#${btn.dataset.view}`).classList.add("active");
      document.querySelector("#viewTitle").textContent = titles[btn.dataset.view][0];
      document.querySelector("#viewSubTitle").textContent = titles[btn.dataset.view][1];
    });
  });
  document.querySelector("#runBtn").addEventListener("click", computePlan);
  document.querySelector("#loadDemoBtn").addEventListener("click", () => {
    document.querySelector("#inventoryText").value = sampleInventory;
    document.querySelector("#salesText").value = sampleSales;
    computePlan();
  });
  bindFile("#inventoryFile", "#inventoryText");
  bindFile("#salesFile", "#salesText");
  document.querySelector("#gradeFilter").addEventListener("change", renderPlanTable);
  document.querySelector("#skuSearch").addEventListener("input", renderPlanTable);
  document.querySelector("#storeSearch").addEventListener("input", renderStoreTable);
}

function bindFile(inputSelector, textSelector) {
  document.querySelector(inputSelector).addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    document.querySelector(textSelector).value = await file.text();
    computePlan();
  });
}

renderRules();
bindEvents();
document.querySelector("#inventoryText").value = "";
document.querySelector("#salesText").value = "";
computePlan();
