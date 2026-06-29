const STORAGE_KEY = "sideIncomeTracker.entries.v1";
const REMINDER_DISMISSED_KEY = "sideIncomeTracker.invoiceReminderDismissed.v1";
const REMINDER_NOTIFIED_KEY = "sideIncomeTracker.invoiceReminderNotified.v1";
const FIREBASE_SDK_VERSION = "10.12.5";

const firebaseConfig = window.INCOME_CHECK_FIREBASE_CONFIG || {};
const syncState = {
  auth: null,
  db: null,
  user: null,
  unsubscribe: null,
  firestore: null,
  authTools: null,
  applyingRemote: false,
  remoteReady: false,
};
let syncTimer = null;

const defaultRequirements = [
  { text: "条件を確認した", done: false },
  { text: "証跡を保存した", done: false },
  { text: "提出物・成果条件を満たした", done: false },
];

const pointTaskTemplate = [
  { text: "案件ページの条件・注意事項を確認した", done: false },
  { text: "ポイント付与条件と対象外条件をメモした", done: false },
  { text: "申し込み前の画面をスクショ保存した", done: false },
  { text: "指定リンク・指定ブラウザから申し込んだ", done: false },
  { text: "会員登録・本人確認・初回ログインを完了した", done: false },
  { text: "必要な購入・利用・入金・取引条件を完了した", done: false },
  { text: "完了メール・受付番号・注文番号を保存した", done: false },
  { text: "判定中または反映予定日を確認した", done: false },
  { text: "維持期間・解約不可期間をカレンダーに控えた", done: false },
  { text: "ポイント付与を確認した", done: false },
];

const sampleEntries = [
  {
    id: newId(),
    type: "cash",
    client: "サンプル株式会社",
    title: "記事作成 1本",
    requestedDate: todayOffset(-9),
    dueDate: todayOffset(2),
    status: "done",
    priority: "high",
    amount: 18000,
    points: 0,
    withholdingEnabled: true,
    withholdingAmount: 1837,
    feeAmount: 0,
    actualIncome: 16163,
    completedDate: todayOffset(-1),
    expectedPayDate: todayOffset(20),
    invoiceIssued: false,
    paymentChecked: false,
    caseUrl: "https://example.com/project",
    evidenceUrl: "",
    contact: "sample@example.com",
    requirements: [
      { text: "構成案の確認", done: true },
      { text: "納品ファイル提出", done: true },
      { text: "請求書発行", done: false },
    ],
    memo: "月末締め。請求書を忘れずに発行する。",
    createdAt: new Date().toISOString(),
  },
  {
    id: newId(),
    type: "points",
    client: "ポイントサイトA",
    title: "口座開設キャンペーン",
    requestedDate: todayOffset(-16),
    dueDate: todayOffset(14),
    status: "working",
    priority: "high",
    amount: 0,
    points: 12000,
    withholdingEnabled: false,
    withholdingAmount: 0,
    feeAmount: 0,
    actualIncome: 0,
    completedDate: "",
    expectedPayDate: todayOffset(45),
    invoiceIssued: false,
    paymentChecked: false,
    caseUrl: "https://example.com/point-campaign",
    evidenceUrl: "",
    contact: "ポイントサイトA 問い合わせフォーム",
    requirements: [
      { text: "案件ページの条件・注意事項を確認した", done: true },
      { text: "申し込み前の画面をスクショ保存した", done: true },
      { text: "指定リンク・指定ブラウザから申し込んだ", done: true },
      { text: "本人確認・初回ログインを完了した", done: false },
      { text: "30日以内に解約しない", done: false },
      { text: "ポイント判定予定日を確認した", done: true },
      { text: "ポイント付与を確認した", done: false },
    ],
    memo: "判定中。条件達成日をメモしておく。",
    createdAt: new Date().toISOString(),
  },
];

let entries = loadEntries();
let currentRequirements = cloneRequirements(defaultRequirements);
let hideCompleted = false;

const elements = {
  paidThisMonth: document.querySelector("#paidThisMonth"),
  unpaidTotal: document.querySelector("#unpaidTotal"),
  pendingPoints: document.querySelector("#pendingPoints"),
  needsAttention: document.querySelector("#needsAttention"),
  attentionList: document.querySelector("#attentionList"),
  invoiceReminder: document.querySelector("#invoiceReminder"),
  deadlineSummary: document.querySelector("#deadlineSummary"),
  deadlineAlerts: document.querySelector("#deadlineAlerts"),
  listView: document.querySelector("#listView"),
  formView: document.querySelector("#formView"),
  reportView: document.querySelector("#reportView"),
  tabs: document.querySelectorAll(".tab, [data-view]"),
  entryList: document.querySelector("#entryList"),
  searchInput: document.querySelector("#searchInput"),
  typeFilter: document.querySelector("#typeFilter"),
  statusFilter: document.querySelector("#statusFilter"),
  priorityFilter: document.querySelector("#priorityFilter"),
  sortSelect: document.querySelector("#sortSelect"),
  syncStatus: document.querySelector("#syncStatus"),
  signInGoogle: document.querySelector("#signInGoogle"),
  signOutGoogle: document.querySelector("#signOutGoogle"),
  syncLocalData: document.querySelector("#syncLocalData"),
  entryForm: document.querySelector("#entryForm"),
  entryId: document.querySelector("#entryId"),
  entryType: document.querySelector("#entryType"),
  client: document.querySelector("#client"),
  title: document.querySelector("#title"),
  requestedDate: document.querySelector("#requestedDate"),
  dueDate: document.querySelector("#dueDate"),
  priority: document.querySelector("#priority"),
  status: document.querySelector("#status"),
  amount: document.querySelector("#amount"),
  points: document.querySelector("#points"),
  withholdingEnabled: document.querySelector("#withholdingEnabled"),
  withholdingAmount: document.querySelector("#withholdingAmount"),
  feeAmount: document.querySelector("#feeAmount"),
  actualIncome: document.querySelector("#actualIncome"),
  netAmountPreview: document.querySelector("#netAmountPreview"),
  completedDate: document.querySelector("#completedDate"),
  expectedPayDate: document.querySelector("#expectedPayDate"),
  invoiceIssued: document.querySelector("#invoiceIssued"),
  paymentChecked: document.querySelector("#paymentChecked"),
  caseUrl: document.querySelector("#caseUrl"),
  evidenceUrl: document.querySelector("#evidenceUrl"),
  contact: document.querySelector("#contact"),
  requirementLegend: document.querySelector("#requirementLegend"),
  requirementHelp: document.querySelector("#requirementHelp"),
  applyPointTasks: document.querySelector("#applyPointTasks"),
  taskProgress: document.querySelector("#taskProgress"),
  requirementList: document.querySelector("#requirementList"),
  newRequirement: document.querySelector("#newRequirement"),
  addRequirement: document.querySelector("#addRequirement"),
  memo: document.querySelector("#memo"),
  resetForm: document.querySelector("#resetForm"),
  deleteEntry: document.querySelector("#deleteEntry"),
  formTitle: document.querySelector("#formTitle"),
  exportCsv: document.querySelector("#exportCsv"),
  importCsv: document.querySelector("#importCsv"),
  clearDone: document.querySelector("#clearDone"),
  reportMonth: document.querySelector("#reportMonth"),
  reportPaid: document.querySelector("#reportPaid"),
  reportUnpaid: document.querySelector("#reportUnpaid"),
  reportReceivedPoints: document.querySelector("#reportReceivedPoints"),
  reportPendingPoints: document.querySelector("#reportPendingPoints"),
  reportInvoiceMissing: document.querySelector("#reportInvoiceMissing"),
  reportAttention: document.querySelector("#reportAttention"),
  reportList: document.querySelector("#reportList"),
  emptyTemplate: document.querySelector("#emptyTemplate"),
};

function todayOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function newId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `entry-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function cloneRequirements(requirements) {
  return requirements.map((item) => ({ ...item }));
}

function requirementsMatchTemplate(requirements, template) {
  if (requirements.length !== template.length) return false;
  return requirements.every((item, index) => item.text === template[index].text && item.done === template[index].done);
}

function mergePointTasks() {
  const existingTexts = new Set(currentRequirements.map((item) => item.text));
  pointTaskTemplate.forEach((task) => {
    if (!existingTexts.has(task.text)) currentRequirements.push({ ...task });
  });
  renderRequirements();
}

function loadEntries() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return [];

  try {
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed.map(normalizeEntry) : [];
  } catch {
    return [];
  }
}

function normalizeEntry(entry) {
  return {
    priority: "medium",
    caseUrl: "",
    evidenceUrl: "",
    contact: "",
    withholdingEnabled: false,
    withholdingAmount: 0,
    feeAmount: 0,
    actualIncome: 0,
    requirements: [],
    memo: "",
    ...entry,
  };
}

function saveEntries() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  if (syncState.user && syncState.remoteReady && !syncState.applyingRemote) queueCloudSave();
}

function hasFirebaseConfig() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

function updateSyncUi(message) {
  if (!elements.syncStatus) return;
  elements.syncStatus.textContent = message;
  elements.signInGoogle.hidden = Boolean(syncState.user) || !hasFirebaseConfig();
  elements.signOutGoogle.hidden = !syncState.user;
  elements.syncLocalData.hidden = !syncState.user || !entries.length;
}

function cleanEntryForCloud(entry) {
  const normalized = normalizeEntry(entry);
  return {
    ...normalized,
    id: normalized.id,
    amount: Number(normalized.amount || 0),
    points: Number(normalized.points || 0),
    withholdingAmount: Number(normalized.withholdingAmount || 0),
    feeAmount: Number(normalized.feeAmount || 0),
    actualIncome: Number(normalized.actualIncome || 0),
    updatedAt: normalized.updatedAt || new Date().toISOString(),
  };
}

function queueCloudSave() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => syncAllEntriesToCloud(false), 600);
}

async function syncAllEntriesToCloud(showDoneAlert = true) {
  if (!syncState.user || !syncState.db || !syncState.firestore) return;
  const { doc, writeBatch } = syncState.firestore;

  try {
    updateSyncUi("同期中");
    const batch = writeBatch(syncState.db);
    entries.forEach((entry) => {
      const cleanEntry = cleanEntryForCloud(entry);
      batch.set(doc(syncState.db, "users", syncState.user.uid, "entries", cleanEntry.id), cleanEntry, { merge: true });
    });
    await batch.commit();
    updateSyncUi("同期済み");
    if (showDoneAlert) alert("この端末の記録をクラウドに同期しました。");
  } catch (error) {
    console.error(error);
    updateSyncUi("同期エラー");
    if (showDoneAlert) alert("同期できませんでした。Firebaseの設定とログイン状態を確認してください。");
  }
}

async function deleteEntryFromCloud(id) {
  if (!syncState.user || !syncState.db || !syncState.firestore || !id) return;
  const { deleteDoc, doc } = syncState.firestore;
  try {
    await deleteDoc(doc(syncState.db, "users", syncState.user.uid, "entries", id));
  } catch (error) {
    console.error(error);
    updateSyncUi("削除同期エラー");
  }
}

function subscribeCloudEntries() {
  if (!syncState.user || !syncState.db || !syncState.firestore) return;
  if (syncState.unsubscribe) syncState.unsubscribe();

  const { collection, onSnapshot, query } = syncState.firestore;
  updateSyncUi("同期中");
  syncState.unsubscribe = onSnapshot(
    query(collection(syncState.db, "users", syncState.user.uid, "entries")),
    (snapshot) => {
      syncState.remoteReady = true;
      const cloudEntries = snapshot.docs
        .map((docSnapshot) => normalizeEntry({ id: docSnapshot.id, ...docSnapshot.data() }))
        .sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""));

      if (cloudEntries.length) {
        syncState.applyingRemote = true;
        entries = cloudEntries;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
        syncState.applyingRemote = false;
        render();
      }

      updateSyncUi(cloudEntries.length ? "同期済み" : "クラウド空");
    },
    (error) => {
      console.error(error);
      updateSyncUi("同期エラー");
    },
  );
}

async function initFirebaseSync() {
  if (!hasFirebaseConfig()) {
    updateSyncUi("端末保存");
    return;
  }

  try {
    updateSyncUi("Firebase読込中");
    const [{ initializeApp }, authModule, firestoreModule] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-firestore.js`),
    ]);
    const app = initializeApp(firebaseConfig);
    syncState.auth = authModule.getAuth(app);
    syncState.db = firestoreModule.getFirestore(app);
    syncState.authTools = authModule;
    syncState.firestore = firestoreModule;

    authModule.setPersistence(syncState.auth, authModule.browserLocalPersistence).catch(() => {});
    authModule.onAuthStateChanged(syncState.auth, (user) => {
      syncState.user = user;
      syncState.remoteReady = false;
      if (!user) {
        if (syncState.unsubscribe) syncState.unsubscribe();
        syncState.unsubscribe = null;
        updateSyncUi("未ログイン");
        return;
      }
      updateSyncUi("同期準備中");
      subscribeCloudEntries();
    });
  } catch (error) {
    console.error(error);
    updateSyncUi("Firebase設定エラー");
  }
}

async function signInWithGoogle() {
  if (!hasFirebaseConfig() || !syncState.authTools || !syncState.auth) {
    alert("Firebaseの設定を入れるとGoogleログインが使えます。");
    return;
  }

  const provider = new syncState.authTools.GoogleAuthProvider();
  try {
    await syncState.authTools.signInWithPopup(syncState.auth, provider);
  } catch (error) {
    if (["auth/popup-blocked", "auth/operation-not-supported-in-this-environment"].includes(error.code)) {
      await syncState.authTools.signInWithRedirect(syncState.auth, provider);
      return;
    }
    console.error(error);
    alert("Googleログインができませんでした。FirebaseのAuthentication設定を確認してください。");
  }
}

async function signOutGoogle() {
  if (!syncState.authTools || !syncState.auth) return;
  await syncState.authTools.signOut(syncState.auth);
}

function yen(value) {
  return `${Number(value || 0).toLocaleString("ja-JP")}円`;
}

function points(value) {
  return `${Number(value || 0).toLocaleString("ja-JP")}pt`;
}

function statusLabel(status) {
  return {
    requested: "依頼中",
    working: "作業中",
    done: "完了",
    billed: "請求済み",
    paid: "入金・受取済み",
  }[status] || "未設定";
}

function typeLabel(type) {
  if (type === "points") return "ポイント";
  if (type === "other") return "その他";
  return "日本円";
}

function amountLabel(entry) {
  if (entry.type === "points") return points(entry.points);
  if (entry.type === "other") {
    if (Number(entry.amount || 0) > 0 || Number(entry.actualIncome || 0) > 0) return yen(incomeAmount(entry));
    if (Number(entry.points || 0) > 0) return points(entry.points);
    return "未設定";
  }
  return yen(incomeAmount(entry));
}

function netAmount(entry) {
  const gross = Number(entry.amount || 0);
  const withholding = entry.withholdingEnabled ? Number(entry.withholdingAmount || 0) : 0;
  const fee = Number(entry.feeAmount || 0);
  return Math.max(0, gross - withholding - fee);
}

function incomeAmount(entry) {
  const actual = Number(entry.actualIncome || 0);
  return actual > 0 ? actual : netAmount(entry);
}

function paymentBreakdown(entry) {
  const items = [`報酬 ${yen(entry.amount)}`];
  if (entry.withholdingEnabled && Number(entry.withholdingAmount || 0) > 0) items.push(`源泉 ${yen(entry.withholdingAmount)}`);
  if (Number(entry.feeAmount || 0) > 0) items.push(`手数料 ${yen(entry.feeAmount)}`);
  if (Number(entry.actualIncome || 0) > 0) items.push(`実収入 ${yen(entry.actualIncome)}`);
  if (entry.type !== "points" && (entry.withholdingEnabled || Number(entry.feeAmount || 0) > 0 || Number(entry.actualIncome || 0) > 0)) items.push(`入金 ${yen(incomeAmount(entry))}`);
  return items.join(" / ");
}

function priorityLabel(priority) {
  return {
    high: "優先度 高",
    medium: "優先度 中",
    low: "優先度 低",
  }[priority] || "優先度 中";
}

function priorityScore(priority) {
  return { high: 3, medium: 2, low: 1 }[priority] || 2;
}

function dateLabel(value) {
  if (!value) return "未設定";
  return new Intl.DateTimeFormat("ja-JP", { month: "numeric", day: "numeric" }).format(new Date(value));
}

function monthKey(dateString) {
  if (!dateString) return "";
  return dateString.slice(0, 7);
}

function currentMonthKey() {
  return new Date().toISOString().slice(0, 7);
}

function isMonthEndReminderWindow() {
  const today = new Date();
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  return today.getDate() >= lastDay - 2;
}

function invoiceReminderKey() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
}

function isSameMonth(dateString) {
  if (!dateString) return false;
  const date = new Date(dateString);
  const now = new Date();
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
}

function daysUntil(dateString) {
  if (!dateString) return 9999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const date = new Date(dateString);
  date.setHours(0, 0, 0, 0);
  return Math.round((date - today) / 86400000);
}

function alertLevel(days) {
  if (days < 0) return "";
  if (days === 0) return "今日";
  if (days <= 3) return "3日以内";
  return "";
}

function dueDateForReport(entry) {
  return entry.expectedPayDate || entry.completedDate || entry.dueDate || entry.requestedDate;
}

function getAttention(entry) {
  const messages = [];
  const dueDays = daysUntil(entry.dueDate);
  const payDays = daysUntil(entry.expectedPayDate);
  const requirementsDone = (entry.requirements || []).every((item) => item.done);

  if (!requirementsDone && entry.status !== "paid") messages.push(entry.type === "points" ? "タスク未完了" : "条件未完了");
  if (entry.status === "done" && entry.type === "cash" && !entry.invoiceIssued) messages.push("請求書未発行");
  if (entry.status !== "paid" && entry.status !== "billed" && dueDays >= 0 && dueDays <= 3) messages.push(dueDays === 0 ? "今日が期限" : "期限間近");
  if (!entry.paymentChecked && (entry.status === "billed" || entry.status === "done") && payDays <= 0) messages.push("入金確認");
  if (entry.type === "points" && !entry.paymentChecked && payDays <= 3) messages.push("ポイント確認");
  if (entry.priority === "high" && entry.status !== "paid") messages.push("優先度高");

  return messages;
}

function renderSummary() {
  const paidThisMonth = entries
    .filter((entry) => entry.paymentChecked && entry.type === "cash" && isSameMonth(entry.expectedPayDate || entry.completedDate))
    .reduce((sum, entry) => sum + incomeAmount(entry), 0);
  const unpaidTotal = entries
    .filter((entry) => entry.type === "cash" && !entry.paymentChecked)
    .reduce((sum, entry) => sum + incomeAmount(entry), 0);
  const pendingPoints = entries
    .filter((entry) => entry.type === "points" && !entry.paymentChecked)
    .reduce((sum, entry) => sum + Number(entry.points || 0), 0);
  const attentionEntries = entries
    .map((entry) => ({ entry, messages: getAttention(entry) }))
    .filter((item) => item.messages.length)
    .sort((a, b) => getAttentionScore(b.entry) - getAttentionScore(a.entry));

  elements.paidThisMonth.textContent = yen(paidThisMonth);
  elements.unpaidTotal.textContent = yen(unpaidTotal);
  elements.pendingPoints.textContent = points(pendingPoints);
  elements.needsAttention.textContent = `${attentionEntries.length}件`;

  elements.attentionList.innerHTML = "";
  const topItems = attentionEntries.slice(0, 4);
  if (!topItems.length) {
    const item = document.createElement("li");
    item.textContent = "今すぐ確認が必要なものはありません。";
    elements.attentionList.append(item);
    return;
  }

  topItems.forEach(({ entry, messages }) => {
    const item = document.createElement("li");
    item.textContent = `${entry.client}：${messages.join("・")}`;
    elements.attentionList.append(item);
  });
}

function renderInvoiceReminder() {
  const missingInvoices = entries.filter((entry) => entry.type === "cash" && entry.status === "done" && !entry.invoiceIssued);
  const dismissed = localStorage.getItem(REMINDER_DISMISSED_KEY) === invoiceReminderKey();
  const shouldShow = isMonthEndReminderWindow() && missingInvoices.length && !dismissed;

  elements.invoiceReminder.hidden = !shouldShow;
  if (!shouldShow) return;

  const total = missingInvoices.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  const canAskNotification = "Notification" in window && Notification.permission === "default";
  elements.invoiceReminder.innerHTML = `
    <div>
      <h2>月末の請求書リマインド</h2>
      <p>請求書未発行が ${missingInvoices.length}件、合計 ${yen(total)} あります。</p>
    </div>
    ${canAskNotification ? '<button id="enableInvoiceNotification" class="secondary" type="button">通知を許可</button>' : ""}
    <button id="dismissInvoiceReminder" class="secondary" type="button">今月は閉じる</button>
  `;
  sendInvoiceNotification(missingInvoices.length, total);
}

function sendInvoiceNotification(count, total) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  if (localStorage.getItem(REMINDER_NOTIFIED_KEY) === invoiceReminderKey()) return;
  new Notification("月末の請求書リマインド", {
    body: `請求書未発行が ${count}件、合計 ${yen(total)} あります。`,
  });
  localStorage.setItem(REMINDER_NOTIFIED_KEY, invoiceReminderKey());
}

function renderDeadlineAlerts() {
  const alerts = [];

  entries.forEach((entry) => {
    [
      { label: "期限", date: entry.dueDate },
      { label: entry.type === "points" ? "ポイント予定" : "入金予定", date: entry.expectedPayDate },
    ].forEach((item) => {
      const days = daysUntil(item.date);
      const level = alertLevel(days);
      if (!level || entry.paymentChecked) return;
      alerts.push({ entry, ...item, days, level });
    });
  });

  alerts.sort((a, b) => a.days - b.days || priorityScore(b.entry.priority) - priorityScore(a.entry.priority));
  elements.deadlineSummary.textContent = `${alerts.length}件`;
  elements.deadlineAlerts.innerHTML = "";

  if (!alerts.length) {
    const empty = document.createElement("p");
    empty.className = "muted-line";
    empty.textContent = "期限が近いものはありません。";
    elements.deadlineAlerts.append(empty);
    return;
  }

  alerts.slice(0, 6).forEach((alert) => {
    const item = document.createElement("button");
    item.className = `alert-item ${alert.days < 0 ? "is-danger" : alert.days === 0 ? "is-today" : ""}`;
    item.type = "button";
    item.dataset.edit = alert.entry.id;
    item.innerHTML = `
      <span>${escapeHtml(alert.level)}・${escapeHtml(alert.label)}</span>
      <strong>${escapeHtml(alert.entry.client)}</strong>
      <small>${escapeHtml(alert.entry.title)} / ${dateLabel(alert.date)}</small>
    `;
    elements.deadlineAlerts.append(item);
  });
}

function renderReport() {
  const selectedMonth = elements.reportMonth.value || currentMonthKey();
  elements.reportMonth.value = selectedMonth;

  const monthly = entries.filter((entry) => monthKey(dueDateForReport(entry)) === selectedMonth);
  const paid = monthly
    .filter((entry) => entry.type === "cash" && entry.paymentChecked)
    .reduce((sum, entry) => sum + incomeAmount(entry), 0);
  const unpaid = monthly
    .filter((entry) => entry.type === "cash" && !entry.paymentChecked)
    .reduce((sum, entry) => sum + incomeAmount(entry), 0);
  const receivedPoints = monthly
    .filter((entry) => entry.type === "points" && entry.paymentChecked)
    .reduce((sum, entry) => sum + Number(entry.points || 0), 0);
  const pendingPoints = monthly
    .filter((entry) => entry.type === "points" && !entry.paymentChecked)
    .reduce((sum, entry) => sum + Number(entry.points || 0), 0);
  const invoiceMissing = monthly.filter((entry) => entry.type === "cash" && entry.status === "done" && !entry.invoiceIssued).length;
  const attention = monthly.filter((entry) => getAttention(entry).length).length;

  elements.reportPaid.textContent = yen(paid);
  elements.reportUnpaid.textContent = yen(unpaid);
  elements.reportReceivedPoints.textContent = points(receivedPoints);
  elements.reportPendingPoints.textContent = points(pendingPoints);
  elements.reportInvoiceMissing.textContent = `${invoiceMissing}件`;
  elements.reportAttention.textContent = `${attention}件`;

  elements.reportList.innerHTML = "";
  if (!monthly.length) {
    const empty = document.createElement("p");
    empty.className = "muted-line";
    empty.textContent = "この月の登録はありません。";
    elements.reportList.append(empty);
    return;
  }

  monthly
    .sort((a, b) => dueDateForReport(a).localeCompare(dueDateForReport(b)))
    .forEach((entry) => {
      const row = document.createElement("button");
      row.className = "report-row";
      row.type = "button";
      row.dataset.edit = entry.id;
      row.innerHTML = `
        <span>${escapeHtml(dateLabel(dueDateForReport(entry)))} / ${escapeHtml(typeLabel(entry.type))}</span>
        <strong>${escapeHtml(entry.client)}</strong>
        <small>${escapeHtml(entry.title)} / ${escapeHtml(amountLabel(entry))} / ${escapeHtml(statusLabel(entry.status))}</small>
      `;
      elements.reportList.append(row);
    });
}

function getAttentionScore(entry) {
  const messages = getAttention(entry);
  const due = daysUntil(entry.dueDate);
  const pay = daysUntil(entry.expectedPayDate);
  return messages.length * 100 + priorityScore(entry.priority) * 10 + Math.max(0, 20 - Math.min(due, pay));
}

function getFilteredEntries() {
  const search = elements.searchInput.value.trim().toLowerCase();
  const type = elements.typeFilter.value;
  const status = elements.statusFilter.value;
  const priority = elements.priorityFilter.value;

  const filtered = entries.filter((entry) => {
    const searchText = [entry.client, entry.title, entry.memo, entry.caseUrl, entry.evidenceUrl, entry.contact].join(" ").toLowerCase();
    if (search && !searchText.includes(search)) return false;
    if (type !== "all" && entry.type !== type) return false;
    if (status !== "all" && entry.status !== status) return false;
    if (priority !== "all" && entry.priority !== priority) return false;
    if (hideCompleted && entry.paymentChecked) return false;
    return true;
  });

  return filtered.sort((a, b) => {
    if (elements.sortSelect.value === "requestDesc") return (b.requestedDate || "").localeCompare(a.requestedDate || "");
    if (elements.sortSelect.value === "amountDesc") return Number(incomeAmount(b) || b.points || 0) - Number(incomeAmount(a) || a.points || 0);
    if (elements.sortSelect.value === "dueAsc") return daysUntil(a.dueDate) - daysUntil(b.dueDate);
    return getAttentionScore(b) - getAttentionScore(a);
  });
}

function renderList() {
  const filtered = getFilteredEntries();
  elements.entryList.innerHTML = "";

  if (!filtered.length) {
    elements.entryList.append(elements.emptyTemplate.content.cloneNode(true));
    return;
  }

  filtered.forEach((entry) => {
    const attention = getAttention(entry);
    const card = document.createElement("article");
    card.className = "entry-card";

    const main = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = entry.title;
    const client = document.createElement("p");
    client.textContent = entry.client;

    const meta = document.createElement("div");
    meta.className = "entry-meta";
    meta.innerHTML = `
      <span>${typeLabel(entry.type)}</span>
      <span>依頼 ${dateLabel(entry.requestedDate)}</span>
      <span>期限 ${dateLabel(entry.dueDate)}</span>
      <span>完了 ${dateLabel(entry.completedDate)}</span>
      <span>予定 ${dateLabel(entry.expectedPayDate)}</span>
      ${entry.type !== "points" ? `<span>${escapeHtml(paymentBreakdown(entry))}</span>` : ""}
    `;

    const badges = document.createElement("div");
    badges.className = "badges";
    badges.append(createBadge(statusLabel(entry.status)));
    badges.append(createBadge(priorityLabel(entry.priority)));
    if (entry.invoiceIssued) badges.append(createBadge("請求書発行済み"));
    if (entry.paymentChecked) badges.append(createBadge("確認済み"));
    attention.forEach((message) => {
      const badge = createBadge(message);
      badge.classList.add(message.includes("超過") || message.includes("未") ? "danger" : "warn");
      badges.append(badge);
    });

    const links = document.createElement("div");
    links.className = "link-row";
    if (entry.caseUrl) links.append(createExternalLink(entry.caseUrl, "案件URL"));
    if (entry.evidenceUrl) links.append(createExternalLink(entry.evidenceUrl, "証跡"));
    if (entry.contact) {
      const contact = document.createElement("span");
      contact.textContent = `問い合わせ：${entry.contact}`;
      links.append(contact);
    }

    main.append(title, client, meta, badges);
    if (links.childElementCount) main.append(links);

    const side = document.createElement("div");
    side.className = "amount-block";
    const amount = document.createElement("strong");
    amount.textContent = amountLabel(entry);
    const hint = document.createElement("span");
    hint.className = "hint";
    hint.textContent = `${(entry.requirements || []).filter((item) => item.done).length}/${(entry.requirements || []).length} ${entry.type === "points" ? "タスク" : "条件"}完了`;

    const actions = document.createElement("div");
    actions.className = "card-actions";
    actions.innerHTML = `
      <button class="icon-button" type="button" title="編集" aria-label="編集" data-edit="${entry.id}">✎</button>
      <button class="icon-button" type="button" title="入金・受取確認" aria-label="入金・受取確認" data-paid="${entry.id}">✓</button>
    `;
    side.append(amount, hint, actions);

    card.append(main, side);
    elements.entryList.append(card);
  });
}

function createBadge(text) {
  const badge = document.createElement("span");
  badge.className = "badge";
  badge.textContent = text;
  return badge;
}

function createExternalLink(url, label) {
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noreferrer";
  link.textContent = label;
  return link;
}

function renderRequirements() {
  elements.requirementList.innerHTML = "";
  const isPointTask = elements.entryType.value === "points";
  const doneCount = currentRequirements.filter((item) => item.done).length;
  const totalCount = currentRequirements.length;

  elements.requirementLegend.textContent = isPointTask ? "ポイントの必須作業タスク" : "必須作業タスク";
  elements.requirementHelp.textContent = isPointTask
    ? "条件確認、申し込み、証跡保存、維持期間、ポイント付与までをタスクとして確認します。"
    : "完了までに必要な作業をチェック形式で管理します。";
  elements.applyPointTasks.hidden = !isPointTask;
  elements.taskProgress.textContent = totalCount ? `${doneCount}/${totalCount} 完了` : "タスク未登録";

  currentRequirements.forEach((item, index) => {
    const row = document.createElement("label");
    row.className = "requirement-item";
    row.innerHTML = `
      <input type="checkbox" ${item.done ? "checked" : ""} data-requirement="${index}" />
      <span>${escapeHtml(item.text)}</span>
      <button class="icon-button" type="button" title="削除" aria-label="削除" data-remove-requirement="${index}">×</button>
    `;
    elements.requirementList.append(row);
  });
}

function switchView(view) {
  const isForm = view === "form";
  const isReport = view === "report";
  elements.listView.classList.toggle("is-visible", !isForm && !isReport);
  elements.formView.classList.toggle("is-visible", isForm);
  elements.reportView.classList.toggle("is-visible", isReport);
  document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("is-active", tab.dataset.view === view));
  if (isReport) renderReport();
}

function resetForm() {
  elements.entryForm.reset();
  elements.entryId.value = "";
  elements.formTitle.textContent = "収入予定を登録";
  elements.deleteEntry.hidden = true;
  elements.requestedDate.value = new Date().toISOString().slice(0, 10);
  elements.priority.value = "medium";
  updateNetAmountPreview();
  currentRequirements = elements.entryType.value === "points" ? cloneRequirements(pointTaskTemplate) : cloneRequirements(defaultRequirements);
  renderRequirements();
}

function fillForm(entry) {
  elements.entryId.value = entry.id;
  elements.entryType.value = entry.type;
  elements.client.value = entry.client;
  elements.title.value = entry.title;
  elements.requestedDate.value = entry.requestedDate;
  elements.dueDate.value = entry.dueDate;
  elements.priority.value = entry.priority || "medium";
  elements.status.value = entry.status;
  elements.amount.value = entry.amount || "";
  elements.points.value = entry.points || "";
  elements.withholdingEnabled.checked = Boolean(entry.withholdingEnabled);
  elements.withholdingAmount.value = entry.withholdingAmount || "";
  elements.feeAmount.value = entry.feeAmount || "";
  elements.actualIncome.value = entry.actualIncome || "";
  elements.completedDate.value = entry.completedDate;
  elements.expectedPayDate.value = entry.expectedPayDate;
  elements.invoiceIssued.checked = entry.invoiceIssued;
  elements.paymentChecked.checked = entry.paymentChecked;
  elements.caseUrl.value = entry.caseUrl || "";
  elements.evidenceUrl.value = entry.evidenceUrl || "";
  elements.contact.value = entry.contact || "";
  elements.memo.value = entry.memo || "";
  currentRequirements = cloneRequirements(entry.requirements?.length ? entry.requirements : defaultRequirements);
  elements.formTitle.textContent = "登録内容を編集";
  elements.deleteEntry.hidden = false;
  updateNetAmountPreview();
  renderRequirements();
  switchView("form");
}

function formToEntry() {
  const existing = entries.find((entry) => entry.id === elements.entryId.value);
  const paymentChecked = elements.paymentChecked.checked;
  return {
    id: elements.entryId.value || newId(),
    type: elements.entryType.value,
    client: elements.client.value.trim(),
    title: elements.title.value.trim(),
    requestedDate: elements.requestedDate.value,
    dueDate: elements.dueDate.value,
    priority: elements.priority.value,
    status: paymentChecked ? "paid" : elements.status.value,
    amount: Number(elements.amount.value || 0),
    points: Number(elements.points.value || 0),
    withholdingEnabled: elements.withholdingEnabled.checked,
    withholdingAmount: Number(elements.withholdingAmount.value || 0),
    feeAmount: Number(elements.feeAmount.value || 0),
    actualIncome: Number(elements.actualIncome.value || 0),
    completedDate: elements.completedDate.value,
    expectedPayDate: elements.expectedPayDate.value,
    invoiceIssued: elements.invoiceIssued.checked,
    paymentChecked,
    caseUrl: elements.caseUrl.value.trim(),
    evidenceUrl: elements.evidenceUrl.value.trim(),
    contact: elements.contact.value.trim(),
    requirements: currentRequirements,
    memo: elements.memo.value.trim(),
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function updateNetAmountPreview() {
  const previewEntry = {
    amount: Number(elements.amount.value || 0),
    withholdingEnabled: elements.withholdingEnabled.checked,
    withholdingAmount: Number(elements.withholdingAmount.value || 0),
    feeAmount: Number(elements.feeAmount.value || 0),
    actualIncome: Number(elements.actualIncome.value || 0),
  };
  elements.withholdingAmount.disabled = !elements.withholdingEnabled.checked;
  elements.netAmountPreview.textContent = yen(incomeAmount(previewEntry));
}

function upsertEntry(entry) {
  const index = entries.findIndex((item) => item.id === entry.id);
  if (index >= 0) {
    entries[index] = entry;
  } else {
    entries.unshift(entry);
  }
  saveEntries();
  render();
}

function deleteCurrentEntry() {
  const id = elements.entryId.value;
  if (!id) return;
  if (!confirm("この登録を削除しますか？")) return;
  entries = entries.filter((entry) => entry.id !== id);
  saveEntries();
  deleteEntryFromCloud(id);
  resetForm();
  switchView("list");
  render();
}

function exportCsv() {
  const headers = [
    "種別",
    "依頼元",
    "内容",
    "依頼日",
    "期限",
    "優先度",
    "状態",
    "金額",
    "源泉徴収",
    "源泉徴収額",
    "手数料",
    "実収入",
    "入金合計",
    "ポイント",
    "完了日",
    "入金受取予定日",
    "請求書発行",
    "入金受取確認",
    "案件URL",
    "証跡リンク",
    "問い合わせ先",
    "必須作業タスク",
    "メモ",
  ];
  const rows = entries.map((entry) => [
    typeLabel(entry.type),
    entry.client,
    entry.title,
    entry.requestedDate,
    entry.dueDate,
    priorityLabel(entry.priority),
    statusLabel(entry.status),
    entry.amount,
    entry.withholdingEnabled ? "あり" : "なし",
    entry.withholdingAmount,
    entry.feeAmount,
    entry.actualIncome,
    incomeAmount(entry),
    entry.points,
    entry.completedDate,
    entry.expectedPayDate,
    entry.invoiceIssued ? "済" : "未",
    entry.paymentChecked ? "済" : "未",
    entry.caseUrl,
    entry.evidenceUrl,
    entry.contact,
    (entry.requirements || []).map((item) => `${item.done ? "[済]" : "[未]"}${item.text}`).join(" / "),
    entry.memo,
  ]);
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `副業収入チェック_${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function csvCell(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function importCsv(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const lines = parseCsv(String(reader.result || ""));
    const headers = lines[0] || [];
    const imported = lines.slice(1).filter((row) => row.length >= 4).map((row) => {
      const read = (names, fallbackIndex = -1) => {
        const keys = Array.isArray(names) ? names : [names];
        const index = keys.map((name) => headers.indexOf(name)).find((item) => item >= 0);
        if (index >= 0) return row[index] || "";
        return fallbackIndex >= 0 ? row[fallbackIndex] || "" : "";
      };
      const statusLabels = {
        requested: "依頼中",
        working: "作業中",
        done: "完了",
        billed: "請求済み",
        paid: "入金・受取済み",
      };
      const hasPriorityColumn = headers.includes("優先度") || row[5]?.includes("優先度") || row[5] === "高" || row[5] === "中" || row[5] === "低";
      const offset = hasPriorityColumn ? 1 : 0;
      const priorityText = read("優先度", hasPriorityColumn ? 5 : -1);
      const requirementsColumn = read(["必須作業タスク", "必須条件"], hasPriorityColumn ? 16 : 12);
      const withholdingText = read("源泉徴収");

      return normalizeEntry({
        id: newId(),
        type: read("種別", 0).includes("ポイント") || read("種別", 0).includes("ポイ") ? "points" : read("種別", 0).includes("その他") ? "other" : "cash",
        client: read("依頼元", 1),
        title: read("内容", 2),
        requestedDate: read("依頼日", 3),
        dueDate: read("期限", 4),
        priority: priorityText.includes("高") ? "high" : priorityText.includes("低") ? "low" : "medium",
        status: Object.entries(statusLabels).find(([, label]) => label === read("状態", 5 + offset))?.[0] || "requested",
        amount: Number(read("金額", 6 + offset) || 0),
        withholdingEnabled: withholdingText === "あり",
        withholdingAmount: Number(read("源泉徴収額") || 0),
        feeAmount: Number(read("手数料") || 0),
        actualIncome: Number(read("実収入") || 0),
        points: Number(read("ポイント", 7 + offset) || 0),
        completedDate: read("完了日", 8 + offset),
        expectedPayDate: read("入金受取予定日", 9 + offset),
        invoiceIssued: read("請求書発行", 10 + offset) === "済",
        paymentChecked: read("入金受取確認", 11 + offset) === "済",
        caseUrl: read("案件URL", hasPriorityColumn ? 13 : -1),
        evidenceUrl: read("証跡リンク", hasPriorityColumn ? 14 : -1),
        contact: read("問い合わせ先", hasPriorityColumn ? 15 : -1),
        requirements: (requirementsColumn || "").split(" / ").filter(Boolean).map((text) => ({
          done: text.startsWith("[済]"),
          text: text.replace(/^\[(済|未)\]/, ""),
        })),
        memo: read("メモ", hasPriorityColumn ? 17 : 13),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    });

    entries = [...imported, ...entries];
    saveEntries();
    render();
  };
  reader.readAsText(file);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"' && quoted && next === '"') {
      cell += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function render() {
  renderSummary();
  renderInvoiceReminder();
  renderDeadlineAlerts();
  renderList();
  renderReport();
  renderRequirements();
}

elements.tabs.forEach((button) => {
  button.addEventListener("click", () => {
    const view = button.dataset.view;
    if (view) switchView(view);
  });
});

[elements.searchInput, elements.typeFilter, elements.statusFilter, elements.priorityFilter, elements.sortSelect].forEach((control) => {
  control.addEventListener("input", renderList);
});

elements.deadlineAlerts.addEventListener("click", (event) => {
  const editId = event.target.closest("[data-edit]")?.dataset.edit;
  if (editId) fillForm(entries.find((entry) => entry.id === editId));
});

elements.invoiceReminder.addEventListener("click", (event) => {
  if (event.target.closest("#enableInvoiceNotification") && "Notification" in window) {
    Notification.requestPermission().then(() => renderInvoiceReminder());
    return;
  }
  if (!event.target.closest("#dismissInvoiceReminder")) return;
  localStorage.setItem(REMINDER_DISMISSED_KEY, invoiceReminderKey());
  renderInvoiceReminder();
});

elements.reportMonth.addEventListener("input", renderReport);
elements.reportList.addEventListener("click", (event) => {
  const editId = event.target.closest("[data-edit]")?.dataset.edit;
  if (editId) fillForm(entries.find((entry) => entry.id === editId));
});

elements.entryList.addEventListener("click", (event) => {
  const editId = event.target.closest("[data-edit]")?.dataset.edit;
  const paidId = event.target.closest("[data-paid]")?.dataset.paid;
  const view = event.target.closest("[data-view]")?.dataset.view;

  if (view) switchView(view);
  if (editId) fillForm(entries.find((entry) => entry.id === editId));
  if (paidId) {
    const entry = entries.find((item) => item.id === paidId);
    if (!entry) return;
    entry.paymentChecked = true;
    entry.status = "paid";
    entry.expectedPayDate = entry.expectedPayDate || new Date().toISOString().slice(0, 10);
    entry.updatedAt = new Date().toISOString();
    saveEntries();
    render();
  }
});

elements.entryForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const entry = formToEntry();
  if (entry.type === "cash" && !entry.amount) {
    alert("金額を入力してください。ポイント案件の場合は種別を変更してください。");
    return;
  }
  if (entry.type === "points" && !entry.points) {
    alert("ポイント数を入力してください。日本円の案件の場合は種別を変更してください。");
    return;
  }
  upsertEntry(entry);
  resetForm();
  switchView("list");
});

elements.requirementList.addEventListener("change", (event) => {
  const index = event.target.dataset.requirement;
  if (index === undefined) return;
  currentRequirements[Number(index)].done = event.target.checked;
});

elements.requirementList.addEventListener("click", (event) => {
  const index = event.target.closest("[data-remove-requirement]")?.dataset.removeRequirement;
  if (index === undefined) return;
  currentRequirements.splice(Number(index), 1);
  renderRequirements();
});

elements.addRequirement.addEventListener("click", () => {
  const text = elements.newRequirement.value.trim();
  if (!text) return;
  currentRequirements.push({ text, done: false });
  elements.newRequirement.value = "";
  renderRequirements();
});

elements.applyPointTasks.addEventListener("click", mergePointTasks);
elements.resetForm.addEventListener("click", resetForm);
elements.deleteEntry.addEventListener("click", deleteCurrentEntry);
elements.exportCsv.addEventListener("click", exportCsv);
elements.importCsv.addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (file) importCsv(file);
  event.target.value = "";
});
elements.signInGoogle.addEventListener("click", signInWithGoogle);
elements.signOutGoogle.addEventListener("click", signOutGoogle);
elements.syncLocalData.addEventListener("click", () => syncAllEntriesToCloud(true));
elements.clearDone.addEventListener("click", () => {
  hideCompleted = !hideCompleted;
  elements.clearDone.textContent = hideCompleted ? "完了済みも表示" : "完了済みを非表示";
  renderList();
});

[elements.amount, elements.withholdingEnabled, elements.withholdingAmount, elements.feeAmount, elements.actualIncome].forEach((control) => {
  control.addEventListener("input", updateNetAmountPreview);
  control.addEventListener("change", updateNetAmountPreview);
});

elements.entryType.addEventListener("change", () => {
  if (elements.entryType.value === "points") {
    if (requirementsMatchTemplate(currentRequirements, defaultRequirements) || !currentRequirements.length) {
      currentRequirements = cloneRequirements(pointTaskTemplate);
    }
    if (!elements.points.value) elements.points.focus();
  }
  if (elements.entryType.value === "cash" && requirementsMatchTemplate(currentRequirements, pointTaskTemplate)) {
    currentRequirements = cloneRequirements(defaultRequirements);
  }
  if (elements.entryType.value === "cash" && !elements.amount.value) elements.amount.focus();
  if (elements.entryType.value === "other" && requirementsMatchTemplate(currentRequirements, pointTaskTemplate)) {
    currentRequirements = cloneRequirements(defaultRequirements);
  }
  renderRequirements();
});

async function requestPersistentStorage() {
  if (!navigator.storage?.persist) return;
  try {
    await navigator.storage.persist();
  } catch {
    // Storage persistence is best-effort and unsupported in some browsers.
  }
}

function registerOfflineApp() {
  if (!("serviceWorker" in navigator)) return;
  if (!["https:", "http:"].includes(window.location.protocol)) return;
  navigator.serviceWorker.register("./service-worker.js").catch(() => {});
}

resetForm();
render();
requestPersistentStorage();
registerOfflineApp();
initFirebaseSync();
