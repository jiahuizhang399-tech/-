const categories = ["交通费", "差旅费", "餐费", "物料费", "其他费用"];
const categoryRules = [
  { category: "交通费", type: "闪送费", words: ["闪送"] },
  { category: "交通费", type: "快递费", words: ["快递", "寄件", "快件", "寄递", "派件"] },
  { category: "交通费", type: "租车费", words: ["租车", "自驾租赁", "汽车租赁", "车辆租赁", "小微型客车租赁"] },
  { category: "交通费", type: "加油费", words: ["加油", "油费", "油站", "中石油", "中国石油", "中石化", "中国石化", "便利店"] },
  { category: "交通费", type: "高速费", words: ["高速", "通行费", "通行费用", "通行", "etc", "收费站", "收费所", "停车区", "服务区", "隧道", "公路联网收费", "联网收费", "清分结算"] },
  { category: "交通费", type: "停车费", words: ["停车"] },
  { category: "交通费", type: "打车费", words: ["滴滴", "出租", "网约车", "出行"] },
  { category: "交通费", type: "打车费", words: ["打车"] },
  { category: "交通费", type: "洗车费", words: ["洗车"] },
  { category: "差旅费", type: "住宿费", words: ["酒店", "宾馆", "民宿", "客栈", "住宿", "携程", "去哪儿", "飞猪", "旅店", "公寓"] },
  { category: "餐费", type: "餐费", words: ["餐", "饭", "咖啡", "美食", "luckin", "午餐", "晚饭", "午饭", "麦当劳"] },
  { category: "物料费", type: "物料采购", words: ["采购", "道具", "设备", "耗材"] },
];

let items = [];
const draftKey = "reimbursement-draft-v2";
const draftDbName = "reimbursement-draft-db-v2";
const draftStoreName = "drafts";
const invoiceFolderKey = "invoice-folder-handle";
const wechatLongOcrKey = "wechat-long-ocr-v2";
let dirty = false;
let restoringDraft = false;
let suppressBeforeUnload = false;
let draftDbPromise = null;
let manualSortActive = false;
let detailSearchKeyword = "";
let detailReviewFilter = "all";
let invoiceDateRepairRunning = false;
const invoiceReadCache = new WeakMap();
let refreshingWechatPreview = false;
let wechatLongOcrRunning = false;
const APP_VERSION = "local-v2-rapidocr-60";
let invoiceUploadRunning = false;
const legacyDraftKey = draftKey;
const batchDraftPrefix = "reimbursement-draft-v2:batch:";
const batchRegistryKey = "reimbursement-batch-registry-v1";
const originTabStorageKey = "reimbursement-origin-tab-v1";
let currentBatchId = "";
let currentBatchLabel = "";
let batchReady = true;
let batchLinkExplicit = false;
let originTabId = "";
let pendingBatchImport = null;
let batchVerifiedInfo = null;
let batchPreviewRun = 0;
const myTabId = (() => { try { let id = sessionStorage.getItem("reimbursement-tab-id"); if (!id) { id = crypto.randomUUID(); sessionStorage.setItem("reimbursement-tab-id", id); } return id; } catch { return "tab-" + Math.random().toString(36).slice(2); } })();
const tabChannel = (() => { try { return new BroadcastChannel("reimbursement-tabs-v1"); } catch { return null; } })();
if (tabChannel) tabChannel.onmessage = (event) => {
  const data = event.data || {};
  if (data.type === "focus-tab" && data.target === myTabId) {
    try { window.focus(); } catch {}
    document.body.classList.add("tab-focused-flash");
    setTimeout(() => document.body.classList.remove("tab-focused-flash"), 1200);
  }
};
document.body.dataset.appVersion = APP_VERSION;
const $ = (selector) => document.querySelector(selector);
const fileInput = $("#fileInput");
const dropZone = $("#dropZone");
const memoPasteBtn = $("#memoPasteBtn");
const memoImportDialog = $("#memoImportDialog");
const batchImportDialog = $("#batchImportDialog");
const memoTextInput = $("#memoTextInput");
const memoImportBtn = $("#memoImportBtn");
const memoCancelBtn = $("#memoCancelBtn");
const invoiceBatchInput = $("#invoiceBatchInput");
const invoiceDropZone = $("#invoiceDropZone");
const linkInvoiceFolderBtn = $("#linkInvoiceFolderBtn");
const wechatBillInput = $("#wechatBillInput");
const wechatBillDropZone = $("#wechatBillDropZone");
const wechatShotInput = $("#wechatShotInput");
const wechatShotDropZone = $("#wechatShotDropZone");
const statusBar = $("#statusBar");
const tableBody = $("#itemsTable tbody");
const detailSearchInput = $("#detailSearchInput");
const detailSearchBtn = $("#detailSearchBtn");
const imageViewer = $("#imageViewer");
const viewerImage = $("#viewerImage");
const viewerCaption = $("#viewerCaption");
const textViewer = $("#textViewer");
const rawText = $("#rawText");
const pdfViewer = $("#pdfViewer");
const pdfPages = $("#pdfPages");
const pdfViewerTitle = $("#pdfViewerTitle");
let pdfPreviewRun = 0;

injectDragSortStyles();

invoiceBatchInput.multiple = true;
invoiceBatchInput.setAttribute("multiple", "");
invoiceBatchInput.accept = "application/pdf,.pdf,*/*";
fileInput.addEventListener("change", (event) => handleFiles(event.target.files));
fileInput.addEventListener("click", () => { fileInput.value = ""; });
if (memoPasteBtn) memoPasteBtn.addEventListener("click", (event) => { event.preventDefault(); event.stopPropagation(); openMemoImportDialog(); });
if (memoCancelBtn) memoCancelBtn.addEventListener("click", closeMemoImportDialog);
if (memoImportBtn) memoImportBtn.addEventListener("click", importMemoTextFromDialog);
if (memoImportDialog) memoImportDialog.addEventListener("click", (event) => { if (event.target === memoImportDialog) closeMemoImportDialog(); });
invoiceBatchInput.addEventListener("change", (event) => handleInvoiceFiles(event.target.files));
invoiceBatchInput.addEventListener("click", () => { invoiceBatchInput.value = ""; });
if (linkInvoiceFolderBtn) linkInvoiceFolderBtn.addEventListener("click", linkInvoiceFolder);
$("#repairInvoiceDatesBtn").addEventListener("click", repairInvoiceDates);
$("#detailReviewFilter").addEventListener("change", (event) => { syncTableControlsToItems(); detailReviewFilter = event.target.value; renderTable(); });
if (detailSearchBtn) detailSearchBtn.addEventListener("click", searchDetailRow);
if (detailSearchInput) detailSearchInput.addEventListener("input", filterDetailRows);
if (detailSearchInput) detailSearchInput.addEventListener("keydown", (event) => { if (event.key === "Enter") searchDetailRow(); });
if (wechatBillInput) {
  wechatBillInput.addEventListener("change", (event) => handleWechatBillFile(event.target.files?.[0]));
  wechatBillInput.addEventListener("click", () => { wechatBillInput.value = ""; });
}
if (wechatShotInput) {
  wechatShotInput.addEventListener("change", (event) => handleWechatBillScreenshots(event.target.files));
  wechatShotInput.addEventListener("click", () => { wechatShotInput.value = ""; });
}
for (const zone of [dropZone, invoiceDropZone, wechatBillDropZone, wechatShotDropZone].filter(Boolean)) {
  ["dragenter", "dragover"].forEach((eventName) => zone.addEventListener(eventName, (event) => { event.preventDefault(); zone.classList.add("dragover"); }));
  ["dragleave", "drop"].forEach((eventName) => zone.addEventListener(eventName, (event) => { event.preventDefault(); zone.classList.remove("dragover"); }));
}
dropZone.addEventListener("drop", (event) => handleFiles(event.dataTransfer.files));
invoiceDropZone.addEventListener("drop", (event) => handleInvoiceFiles(event.dataTransfer.files));
if (wechatBillDropZone) wechatBillDropZone.addEventListener("drop", (event) => handleWechatBillFile(event.dataTransfer.files?.[0]));
if (wechatShotDropZone) wechatShotDropZone.addEventListener("drop", (event) => handleWechatBillScreenshots(event.dataTransfer.files));
$("#projectInput").addEventListener("input", () => { renderAll(); markDirtyAndSave(); });
$("#personInput").addEventListener("input", () => { renderAll(); markDirtyAndSave(); });
$("#addItemBtn").addEventListener("click", addManualItem);
$("#saveDraftBtn").addEventListener("click", () => saveDraft(true));
$("#restoreDraftBtn").addEventListener("click", () => restoreDraft(true));
$("#clearDraftBtn").addEventListener("click", clearDraft);
$("#clearBtn").addEventListener("click", () => {
  if (!items.length) return setStatus("当前没有可清空的明细。");
  if (!confirm("确认清空所有待确认明细吗？此操作不可恢复。")) return;
  items.forEach(revokeInvoiceUrl);
  items = [];
  fileInput.value = "";
  invoiceBatchInput.value = "";
  dirty = false;
  removeDraftPayload();
  setStatus("已清空，等待上传截图。");
  renderAll();
});
if (batchImportDialog) batchImportDialog.addEventListener("click", (event) => { if (event.target === batchImportDialog) closeBatchImportDialog(); });
const batchJsonInputEl = $("#batchJsonInput");
const batchOriginalsInputEl = $("#batchOriginalsInput");
if (batchJsonInputEl) batchJsonInputEl.addEventListener("change", () => prepareBatchImportPreview());
if (batchOriginalsInputEl) batchOriginalsInputEl.addEventListener("change", () => prepareBatchImportPreview());
$("#batchImportBtn")?.addEventListener("click", openBatchImportDialog);
$("#genericDirectInput")?.addEventListener("change", (event) => { const files = Array.from(event.target.files || []); event.target.value = ""; if (files.length) runGenericDirectImport(files); });
$("#batchImportCancelBtn")?.addEventListener("click", closeBatchImportDialog);
$("#batchImportCommitBtn")?.addEventListener("click", commitBatchImport);
$("#batchSwitchSelect")?.addEventListener("change", (event) => switchBatch(event.target.value));
$("#copyBatchLinkBtn")?.addEventListener("click", copyBatchLink);
$("#newBatchBtn")?.addEventListener("click", createNewBatch);
$("#focusOriginBtn")?.addEventListener("click", () => { const origin = focusOriginalTab(); setStatus(origin ? "已请求聚焦原标签页；如原标签页已关闭，将停留在当前页。" : "已聚焦当前标签页（未记录到其他原标签页）。"); });
$("#batchMissingNewBtn")?.addEventListener("click", createNewBatch);
$("#batchMissingMainBtn")?.addEventListener("click", () => { location.href = buildBatchUrl("main"); });
$("#exportCsvBtn").addEventListener("click", exportCsv);
$("#exportXlsxBtn").addEventListener("click", exportXlsx);
$("#exportScreenshotsBtn").addEventListener("click", exportScreenshotsDoc);
$("#exportInvoicesBtn").addEventListener("click", exportInvoicesPdf);
$("#exportReportPreviewBtn").addEventListener("click", exportReportPreviewImage);
$("#viewerClose").addEventListener("click", closeImageViewer);
$("#textClose").addEventListener("click", closeTextViewer);
$("#pdfClose").addEventListener("click", closePdfViewer);
imageViewer.addEventListener("click", (event) => { if (event.target === imageViewer) closeImageViewer(); });
textViewer.addEventListener("click", (event) => { if (event.target === textViewer) closeTextViewer(); });
pdfViewer.addEventListener("click", (event) => { if (event.target === pdfViewer) closePdfViewer(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape") { closeImageViewer(); closeTextViewer(); closePdfViewer(); } });
window.addEventListener("beforeunload", (event) => { if (suppressBeforeUnload || !dirty || !hasDraftableData()) return; event.preventDefault(); event.returnValue = ""; });
initBatchStateAndRestore();
setTimeout(resumeWechatLongOcrIfNeeded, 600);

function injectDragSortStyles() {
  const style = document.createElement("style");
  style.textContent = `
    body.drag-sorting [data-drag-handle], body.drag-sorting [data-preview-drag] { cursor: grabbing !important; }
    tr.dragging { opacity: .45; }
    tr.drag-over { position: relative; background: #fff4c6 !important; box-shadow: inset 0 0 0 3px #e08d12, 0 0 0 2px rgba(224,141,18,.18); }
    tr.drag-over > td { background: #fff4c6 !important; }
    tr.drag-over::before { content: "放到这里"; position: absolute; left: 6px; top: -12px; z-index: 20; padding: 2px 8px; border-radius: 999px; background: #e08d12; color: #fff; font-size: 12px; line-height: 1.3; pointer-events: none; }
  `;
  document.head.appendChild(style);
}

async function handleFiles(fileList) {
  const files = Array.from(fileList || []).filter((file) => file.type.startsWith("image/") || /\.docx$/i.test(file.name));
  if (!files.length) return;
  const documentFiles = files.filter((file) => /\.docx$/i.test(file.name));
  const imageFiles = files.filter((file) => file.type.startsWith("image/"));
  let lastDocumentStatus = "";
  for (const file of documentFiles) {
    setStatus(`正在读取 Word 文档：${file.name}`);
    try {
      const text = await readDocxExpenseText(file);
      const result = importMemoExpenseText(text, `Word：${file.name}`);
      lastDocumentStatus = memoImportStatus(result, `Word ${file.name}`);
      setStatus(lastDocumentStatus);
    } catch (error) {
      console.error(error);
      lastDocumentStatus = `Word 文档读取失败：${file.name}。请确认文件为 .docx 格式。`;
      setStatus(lastDocumentStatus);
    }
  }
  for (let index = 0; index < imageFiles.length; index += 1) {
    const file = imageFiles[index];
    setStatus(`正在识别 ${index + 1}/${imageFiles.length}：${file.name}`);
    const imageUrl = await imageFileToDraftDataUrl(file);
    let screenshotPreviewUrl = imageUrl;
    let text = "";
    try {
      const images = await prepareImageForOcr(file);
      const recognized = await recognizePaymentImage(images, file.name);
      text = recognized.text;
      const parsedPreview = parsePaymentText(text, file.name);
      screenshotPreviewUrl = await imageFileToAmountPreviewDataUrl(file, selectBestAmountPreviewBox(recognized.amountPreviewCandidates, parsedPreview.amount, images.fullWidth, images.fullHeight), images.fullWidth, images.fullHeight) || imageUrl;
    } catch (error) {
      console.error(error);
      setStatus(`OCR 识别失败：${file.name}。已创建空白行，可手动填写。`);
    }
    const parsed = parsePaymentText(text, file.name);
    items.push({ id: crypto.randomUUID(), sortOrder: nextSortOrder(), fileName: file.name, imageUrl, screenshotPreviewUrl, rawText: `${text}\n__AMOUNT_EXPLAIN__ ${explainPaymentAmount(text)}`, screenshotAmount: parsed.amount, invoiceFile: null, invoiceFileName: "", invoiceFileUrl: "", invoiceLink: "", invoiceAmount: "", ...parsed });
    renderAll();
    persistDraftWithoutSync();
  }
  if (imageFiles.length) {
    const missing = items.filter((item) => !item.amount).length;
    setStatus(missing ? `已处理 ${imageFiles.length} 张截图，其中 ${missing} 条未识别到金额。` : `已处理 ${imageFiles.length} 张截图。`);
  } else if (lastDocumentStatus) {
    setStatus(lastDocumentStatus);
  }
}

function openMemoImportDialog() {
  if (!memoImportDialog) return;
  memoImportDialog.hidden = false;
  setTimeout(() => memoTextInput?.focus(), 0);
}

function closeMemoImportDialog() {
  if (memoImportDialog) memoImportDialog.hidden = true;
}

function importMemoTextFromDialog() {
  const text = memoTextInput?.value || "";
  if (!text.trim()) return setStatus("请先粘贴备忘录费用文字。");
  const result = importMemoExpenseText(text, "粘贴备忘录");
  if (result.count) {
    memoTextInput.value = "";
    closeMemoImportDialog();
  }
  setStatus(memoImportStatus(result, "备忘录"));
}

async function readDocxExpenseText(file) {
  if (!window.JSZip) throw new Error("Word 解析组件未加载");
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const names = Object.keys(zip.files).filter((name) => /^word\/(?:document|header\d+|footer\d+)\.xml$/i.test(name));
  if (!names.length) throw new Error("未找到 Word 正文");
  const sections = [];
  for (const name of names) {
    const xml = await zip.file(name).async("string");
    const documentXml = new DOMParser().parseFromString(xml, "application/xml");
    const paragraphs = [...documentXml.getElementsByTagNameNS("*", "p")].map((paragraph) =>
      [...paragraph.getElementsByTagNameNS("*", "t")].map((node) => node.textContent || "").join("").trim()
    ).filter(Boolean);
    sections.push(paragraphs.join("\n"));
  }
  return sections.filter(Boolean).join("\n");
}

function importMemoExpenseText(text, sourceLabel = "文字导入") {
  const parsed = parseMemoExpenseText(text);
  for (const entry of parsed.entries) {
    const cat = guessCategory(normalizeText(entry.description));
    items.push({
      id: crypto.randomUUID(),
      sortOrder: nextSortOrder(),
      fileName: "",
      imageUrl: "",
      screenshotPreviewUrl: "",
      rawText: `${sourceLabel}\n原始行：${entry.rawLine}`,
      date: entry.date,
      category: cat.category,
      type: cat.type,
      amount: entry.amount.toFixed(2),
      screenshotAmount: entry.amount.toFixed(2),
      description: entry.description,
      invoiceFile: null,
      invoiceFileName: "",
      invoiceFileUrl: "",
      invoiceLink: "",
      invoiceAmount: "",
      invoice: "待补",
      source: sourceLabel,
    });
  }
  if (parsed.entries.length) {
    sortWechatLongOcrRowsByDate();
    renderAll();
    persistDraftWithoutSync();
  }
  return { count: parsed.entries.length, skipped: parsed.skipped, total: parsed.total, declaredTotal: parsed.declaredTotal };
}

function parseMemoExpenseText(text) {
  const entries = [];
  let skipped = 0;
  let declaredTotal = 0;
  const lines = String(text || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (const line of lines) {
    if (/^(?:共计|合计|总计)\s*[:：]?/i.test(line)) {
      declaredTotal = memoLineAmount(line) || declaredTotal;
      continue;
    }
    const date = memoLineDate(line);
    const amount = memoLineAmount(line);
    if (!date || !amount) { skipped += 1; continue; }
    const description = memoLineDescription(line) || "备忘录费用";
    entries.push({ date, amount, description, rawLine: line });
  }
  return { entries, skipped, declaredTotal, total: entries.reduce((sum, entry) => sum + entry.amount, 0) };
}

function memoLineDate(line) {
  const text = String(line || "");
  const full = text.match(/(20\d{2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/);
  if (full) return normalizeDateParts(Number(full[1]), Number(full[2]), Number(full[3]));
  const iso = text.match(/(20\d{2})[./-](\d{1,2})[./-](\d{1,2})/);
  if (iso) return normalizeDateParts(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const short = text.match(/(\d{1,2})\s*月\s*(\d{1,2})(?:\s*[-至到~～]\s*\d{1,2})?\s*(?:日|号)?/);
  if (short) return normalizeDateParts(new Date().getFullYear(), Number(short[1]), Number(short[2]));
  const md = text.match(/(?:^|\s)(\d{1,2})[./-](\d{1,2})(?:\s|$)/);
  if (md) return normalizeDateParts(new Date().getFullYear(), Number(md[1]), Number(md[2]));
  return "";
}

function memoLineAmount(line) {
  const text = String(line || "").replace(/,/g, "");
  const total = text.match(/(?:共计|合计|总计)\s*[:：]?\s*(\d+(?:\.\d{1,2})?)\s*元?/i);
  if (total) return normalizeAmount(total[1]);
  const yuan = text.match(/(\d+(?:\.\d{1,2})?)\s*元/);
  if (yuan) return normalizeAmount(yuan[1]);
  const ending = text.match(/(\d+(?:\.\d{1,2})?)\s*$/);
  return ending ? normalizeAmount(ending[1]) : 0;
}

function memoLineDescription(line) {
  return cleanProductName(String(line || "")
    .replace(/^\s*20\d{2}[./-]\d{1,2}[./-]\d{1,2}\s*/, "")
    .replace(/^\s*(?:20\d{2}\s*年\s*)?\d{1,2}\s*月\s*\d{1,2}(?:\s*[-至到~～]\s*\d{1,2})?\s*(?:日|号)?\s*(?:两天|一天)?\s*/i, "")
    .replace(/^\s*\d{1,2}[./-]\d{1,2}\s*/, "")
    .replace(/\d+(?:\.\d+)?(?:\s*[+＋]\s*\d+(?:\.\d+)?)+/g, "")
    .replace(/(?:共计|合计|总计)\s*[:：]?\s*\d+(?:\.\d{1,2})?\s*元?/gi, "")
    .replace(/\d+(?:\.\d{1,2})?\s*元.*$/i, "")    .replace(/\s+\d+(?:\.\d{1,2})?\s*$/, "")
    .replace(/\s+/g, " "));
}

function memoImportStatus(result, label) {
  if (!result.count) return `${label}未识别到包含日期和金额的费用行。`;
  const actual = Number(result.total || 0);
  const declared = Number(result.declaredTotal || 0);
  const base = `已从${label}导入 ${result.count} 条，明细合计 ${actual.toFixed(2)} 元`;
  if (declared && Math.abs(actual - declared) >= .005) return `${base}；原文声明共计 ${declared.toFixed(2)} 元，相差 ${(actual - declared).toFixed(2)} 元，请检查。`;
  if (declared) return `${base}，与原文共计一致。`;
  return `${base}。`;
}

async function handleWechatBillFile(file) {
  if (!file) return;
  if (!window.XLSX) return setStatus("Excel 解析组件还没有加载完成，请稍后再导入微信账单。");
  if (!/\.xlsx$/i.test(file.name)) return setStatus("请导入微信或 iCost 导出的 .xlsx 账单文件。");
  setStatus(`正在导入账单：${file.name}`);
  try {
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false });
    const imported = importWechatBillRows(rows, file.name);
    sortWechatLongOcrRowsByDate();
    renderAll();
    persistDraftWithoutSync();
    const kindLabel = imported.kind === "icost" ? "iCost 账单" : "微信账单";
    setStatus(imported.skipped ? `已导入${kindLabel} ${imported.count} 条支出，跳过退款/收入/无效记录 ${imported.skipped} 条。请继续补完整付款截图。` : `已导入${kindLabel} ${imported.count} 条支出。请继续补完整付款截图。`);
  } catch (error) {
    console.error(error);
    setStatus("账单导入失败，请确认文件是微信导出的 .xlsx 账单，或 iCost 导出的账单。");
  } finally {
    if (wechatBillInput) wechatBillInput.value = "";
  }
}

async function handleWechatBillScreenshots(fileList) {
  const files = Array.from(fileList || []).filter((file) => file.type.startsWith("image/"));
  if (!files.length) return setStatus("请选择微信账单列表截图。");
  setStatus(`已接收到 ${files.length} 张微信账单截图，开始切分单行截图...`);
  let total = 0;
  let localOcrImported = 0;
  let matchedExcelScreenshots = 0;
  let browserOcrQueued = 0;
  for (let fileIndex = 0; fileIndex < files.length; fileIndex += 1) {
    const file = files[fileIndex];
    setStatus(`正在切分微信账单截图 ${fileIndex + 1}/${files.length}：${file.name}`);
    const useLocalOcr = await isWechatLongshotFile(file);
    const isLongWechatShot = useLocalOcr;
    const localParsed = useLocalOcr ? await tryLocalWechatLongshotOcr(file) : null;
    if (localParsed) {
      await importLocalWechatLongshotResult(localParsed, file.name);
      total += localParsed.rowCount || localParsed.items.length;
      localOcrImported += localParsed.items.length;
      renderAll();
      markDirtyAndSave();
      continue;
    }
    const rowImages = await splitWechatBillScreenshot(file);
    const longShotAmounts = isLongWechatShot ? await recognizeWechatLongScreenshotAmounts(file) : [];
    const excelMatches = isLongWechatShot ? matchWechatLongScreenshotWithExcel(longShotAmounts) : [];
    const longShotDetails = [];
    const longShotDates = [];
    const createdLongRows = [];
    for (let index = 0; index < rowImages.length; index += 1) {
      const imageUrl = rowImages[index];
      const presetAmount = longShotAmounts[index] || "";
      const excelMatch = excelMatches[index] || null;
      const presetDetail = longShotDetails[index] || {};
      const id = crypto.randomUUID();
      if (isLongWechatShot && !presetAmount) continue;
      if (isLongWechatShot && excelMatch?.id) {
        const matchedItem = items.find((item) => item.id === excelMatch.id);
        if (matchedItem) {
          matchedItem.fileName = `${file.name} #${index + 1}`;
          matchedItem.imageUrl = imageUrl;
          matchedItem.screenshotPreviewUrl = await wechatAmountPreviewDataUrl(imageUrl);
          matchedItem._wechatPreviewKey = wechatPreviewKey(matchedItem);
          matchedItem.rawText = `${matchedItem.rawText}\n微信长截图已匹配：${file.name} 第 ${index + 1} 条\n截图金额：${presetAmount}`;
          matchedExcelScreenshots += 1;
        }
        continue;
      }
      const presetDescription = excelMatch?.description || presetDetail.description || `微信账单截图第 ${index + 1} 条`;
      const presetDate = excelMatch?.date || longShotDates[index] || presetDetail.date || "";
      const cat = guessCategory(normalizeText(presetDescription));
      items.push({
        id,
        sortOrder: nextSortOrder(),
        fileName: `${file.name} #${index + 1}`,
        imageUrl,
        screenshotPreviewUrl: isLongWechatShot ? await wechatAmountPreviewDataUrl(imageUrl) : imageUrl,
        rawText: `微信账单列表截图导入：${file.name}\n第 ${index + 1} 条\n说明：${presetDescription}\n日期：${presetDate}\n金额：${presetAmount}${excelMatch ? "\n已按微信 Excel 明细自动匹配日期和说明。" : ""}`,
        date: presetDate,
        category: cat.category,
        type: cat.type,
        amount: presetAmount,
        screenshotAmount: presetAmount,
        description: presetDescription,
        invoiceFile: null,
        invoiceFileName: "",
        invoiceFileUrl: "",
        invoiceLink: "",
        invoiceAmount: "",
        invoice: "待补",
        source: "微信列表截图",
        _wechatPreviewKey: isLongWechatShot ? `wechat-amount-preview-v2:${String(imageUrl || "").length}` : "",
      });
      if (isLongWechatShot) createdLongRows.push({ id, imageUrl, index });
    }
    total += rowImages.length;
    renderAll();
    if (isLongWechatShot && !excelMatches.some(Boolean)) {
      const ids = createdLongRows.map((row) => row.id);
      if (ids.length && window.Tesseract) {
        browserOcrQueued += ids.length;
        startWechatLongOcrJob(file.name, ids);
        setTimeout(resumeWechatLongOcrIfNeeded, 200);
      } else {
        setStatus(`已从微信长截图切出 ${rowImages.length} 行并填入金额。当前浏览器 OCR 组件未加载完成，日期和说明可稍后刷新页面继续识别。`);
      }
    }
    else await recognizeWechatBillRowsSequentially(file.name, rowImages.length, false);
  }
  markDirtyAndSave();
  if (wechatShotInput) wechatShotInput.value = "";
  setStatus(localOcrImported ? `识别完成，请继续上传发票 PDF 或检查明细。已通过本地 RapidOCR 识别 ${localOcrImported}/${total} 条，包含日期、说明、金额和裁切截图。` : matchedExcelScreenshots ? `已从微信账单截图切出 ${total} 条单行截图，已按微信 Excel 自动匹配 ${matchedExcelScreenshots} 条截图，并使用 Excel 的准确日期和说明。` : browserOcrQueued ? `已从微信长截图切出 ${total} 条单行截图并填入金额，正在用浏览器 OCR 分段补识别 ${browserOcrQueued} 条日期和说明。` : `已从微信账单截图切出 ${total} 条单行截图，已先填入金额；未能启动日期和说明补识别，可刷新页面后重试。`);
}

async function tryLocalWechatLongshotOcr(file) {
  try {
    setStatus(`正在调用本地 RapidOCR 服务识别微信长截图：${file.name}`);
    const response = await fetch("http://127.0.0.1:8765/api/wechat-longshot", {
      method: "POST",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const result = await response.json();
    if (!result || !Array.isArray(result.items) || !result.items.length) return null;
    setStatus(`本地 RapidOCR 已识别 ${result.items.length}/${result.rowCount || result.items.length} 条微信账单。`);
    return result;
  } catch (error) {
    console.warn("本地 RapidOCR 服务不可用，回退浏览器识别。", error);
    setStatus("本地 RapidOCR 服务未启动，回退到浏览器 OCR 识别。会先填入金额，再分段补识别日期和说明。");
    return null;
  }
}

async function isWechatLongshotFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const width = image.naturalWidth || 1;
    const height = image.naturalHeight || 1;
    return height / width >= 4 || height >= 6000;
  } catch (error) {
    console.warn("无法判断微信截图尺寸，按普通截图处理。", error);
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function importLocalWechatLongshotResult(result, fileName) {
  await importLocalWechatLongshotResultInChunks(result, fileName);
}

async function importLocalWechatLongshotResultInChunks(result, fileName) {
  const entries = result.items || [];
  for (let start = 0; start < entries.length; start += 15) {
    setStatus(`正在写入本地 RapidOCR 识别结果 ${Math.min(start + 15, entries.length)}/${entries.length}：${fileName}`);
    for (const entry of entries.slice(start, start + 15)) {
      await addLocalWechatLongshotItem(entry, fileName);
    }
    renderAll();
    persistDraftWithoutSync();
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  setStatus(`识别完成，请继续上传发票 PDF 或检查明细。已通过本地 RapidOCR 从 ${fileName} 识别 ${entries.length} 条，包含日期、说明、金额和裁切截图。`);
}

async function addLocalWechatLongshotItem(entry, fileName) {
    const description = entry.description || `微信账单截图第 ${entry.index || items.length + 1} 条`;
    const cat = guessCategory(normalizeText(description));
    const imageUrl = entry.rowImage || "";
    items.push({
      id: crypto.randomUUID(),
      sortOrder: nextSortOrder(),
      fileName: `${fileName} #${entry.index || items.length + 1}`,
      imageUrl,
      screenshotPreviewUrl: await wechatAmountPreviewDataUrl(imageUrl),
      _wechatPreviewKey: `wechat-amount-preview-v2:${String(imageUrl || "").length}`,
      rawText: `本地 RapidOCR 识别：${fileName}\n第 ${entry.index || ""} 条\n${entry.rawText || ""}`,
      date: entry.date || "",
      category: cat.category,
      type: cat.type,
      amount: entry.amount || "",
      screenshotAmount: entry.amount || "",
      description,
      invoiceFile: null,
      invoiceFileName: "",
      invoiceFileUrl: "",
      invoiceLink: "",
      invoiceAmount: "",
      invoice: "待补",
      source: "微信长截图RapidOCR",
    });
}

function startWechatLongOcrJob(fileName, ids) {
  const chunks = [];
  const rowsPerChunk = 5;
  for (let index = 0; index < ids.length; index += rowsPerChunk) chunks.push(ids.slice(index, index + rowsPerChunk));
  let job = null;
  try { job = JSON.parse(localStorage.getItem(wechatLongOcrKey) || "null"); } catch { job = null; }
  if (job && Array.isArray(job.chunks) && Number(job.chunkIndex || 0) < job.chunks.length) {
    job.fileName = `${job.fileName || "微信长截图"}、${fileName}`;
    job.ids = [...(Array.isArray(job.ids) ? job.ids : []), ...ids];
    job.chunks = [...job.chunks, ...chunks];
  } else {
    job = { fileName, ids, chunks, chunkIndex: 0, startedAt: new Date().toISOString() };
  }
  localStorage.setItem(wechatLongOcrKey, JSON.stringify(job));
  setStatus(`已先填入金额，本次新增 ${ids.length} 行，将按每段 ${rowsPerChunk} 行继续识别说明和日期：${fileName}`);
}

function matchWechatLongScreenshotWithExcel(amounts) {
  const excelItems = items
    .filter((item) => item.source === "微信Excel" && item.amount)
    .map((item) => ({ id: item.id, amount: item.amount, date: item.date, description: item.description, used: false }));
  if (!excelItems.length) return [];
  const result = [];
  let cursor = 0;
  for (const amount of amounts) {
    if (!amount) { result.push(null); continue; }
    let matchIndex = -1;
    for (let i = cursor; i < excelItems.length; i += 1) {
      if (!excelItems[i].used && sameMoney(excelItems[i].amount, amount)) { matchIndex = i; break; }
    }
    if (matchIndex < 0) {
      for (let i = 0; i < excelItems.length; i += 1) {
        if (!excelItems[i].used && sameMoney(excelItems[i].amount, amount)) { matchIndex = i; break; }
      }
    }
    if (matchIndex >= 0) {
      excelItems[matchIndex].used = true;
      cursor = Math.max(cursor, matchIndex + 1);
      result.push({ id: excelItems[matchIndex].id, date: excelItems[matchIndex].date, description: excelItems[matchIndex].description });
    } else {
      result.push(null);
    }
  }
  return result;
}

function sameMoney(a, b) {
  const left = normalizeAmount(a);
  const right = normalizeAmount(b);
  return left && right && Math.abs(left - right) < 0.005;
}

async function resumeWechatLongOcrIfNeeded() {
  if (wechatLongOcrRunning) return;
  const raw = localStorage.getItem(wechatLongOcrKey);
  if (!raw) return;
  let job;
  try { job = JSON.parse(raw); } catch { localStorage.removeItem(wechatLongOcrKey); return; }
  const chunks = Array.isArray(job.chunks) ? job.chunks : [];
  const chunkIndex = Number(job.chunkIndex || 0);
  if (!chunks.length || chunkIndex >= chunks.length) { localStorage.removeItem(wechatLongOcrKey); return; }
  const slice = chunks[chunkIndex] || [];
  const rows = slice.map((id, offset) => {
    const item = items.find((entry) => entry.id === id);
    return item ? { id, imageUrl: item.imageUrl, index: chunkIndex * 5 + offset } : null;
  }).filter(Boolean);
  if (!rows.length) { localStorage.removeItem(wechatLongOcrKey); return; }
  wechatLongOcrRunning = true;
  try {
    setStatus(`正在识别微信长截图第 ${chunkIndex + 1}/${chunks.length} 段，本段 ${rows.length} 行：${job.fileName}`);
    const details = await recognizeWechatLongRowBatch(rows);
    if (!details.some((detail) => detail.description || detail.date) && Number(job.emptyRetry || 0) < 2) {
      job.emptyRetry = Number(job.emptyRetry || 0) + 1;
      localStorage.setItem(wechatLongOcrKey, JSON.stringify(job));
      setStatus(`微信长截图第 ${chunkIndex + 1}/${chunks.length} 段暂未识别到说明和日期，正在重试第 ${job.emptyRetry}/2 次。`);
      setTimeout(resumeWechatLongOcrIfNeeded, 2000);
      return;
    }
    for (const detail of details) applyWechatLongOcrDetail(detail);
    job.chunkIndex = chunkIndex + 1;
    job.emptyRetry = 0;
    localStorage.setItem(wechatLongOcrKey, JSON.stringify(job));
    renderAll();
    await persistDraftWithoutSync();
    if (job.chunkIndex >= chunks.length) {
      const finalStats = await finalizeWechatLongOcrJob(job);
      localStorage.removeItem(wechatLongOcrKey);
      setStatus(`微信长截图说明和日期识别完成：${job.fileName}，共 ${chunks.length} 段；已填说明 ${finalStats.descriptions} 条，日期 ${finalStats.dates} 条。`);
      return;
    }
    setStatus(`已完成第 ${job.chunkIndex}/${chunks.length} 段，正在继续下一段。`);
    setTimeout(resumeWechatLongOcrIfNeeded, 1500);
  } catch (error) {
    console.error(error);
    setStatus(`说明和日期识别中断：${String(error?.message || error)}。刷新页面后会从当前进度继续。`);
  } finally {
    wechatLongOcrRunning = false;
  }
}

async function finalizeWechatLongOcrJob(job) {
  const ids = Array.isArray(job.ids) ? job.ids : [];
  let pending = ids
    .map((id) => items.find((entry) => entry.id === id))
    .filter((item) => item && item.imageUrl && (!item.date || /^微信账单截图第/.test(item.description || "")));
  if (!pending.length) return { descriptions: 0, dates: 0 };
  await new Promise((resolve) => setTimeout(resolve, 1200));
  for (let start = 0; start < pending.length; start += 5) {
    const rows = pending.slice(start, start + 5).map((item) => ({ id: item.id, imageUrl: item.imageUrl }));
    setStatus(`正在最终补写微信长截图说明和日期 ${Math.min(start + rows.length, pending.length)}/${pending.length}：${job.fileName}`);
    const details = await recognizeWechatLongRowBatch(rows);
    for (const detail of details) applyWechatLongOcrDetail(detail);
    renderAll();
    await persistDraftWithoutSync();
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  pending = ids
    .map((id) => items.find((entry) => entry.id === id))
    .filter((item) => item && item.imageUrl && (!item.date || /^微信账单截图第/.test(item.description || "")));
  for (let index = 0; index < pending.length; index += 1) {
    const item = pending[index];
    setStatus(`正在逐行补写微信长截图说明和日期 ${index + 1}/${pending.length}：${job.fileName}`);
    applyWechatLongOcrDetail(await recognizeWechatLongSingleRow({ id: item.id, imageUrl: item.imageUrl }));
    renderAll();
    await persistDraftWithoutSync();
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  fillWechatLongPartialDates(ids);
  sortWechatLongOcrRowsByDate();
  renderAll();
  await persistDraftWithoutSync();
  const after = countWechatLongOcrFilled(ids);
  return after;
}

function sortWechatLongOcrRowsByDate() {
  manualSortActive = false;
  applySortOrder([...items].sort((a, b) => dateSortValue(a.date) - dateSortValue(b.date) || sortValue(a) - sortValue(b)));
}

function fillWechatLongPartialDates(ids) {
  const entries = (Array.isArray(ids) ? ids : [])
    .map((id) => items.find((entry) => entry.id === id))
    .filter(Boolean)
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  for (let index = 0; index < entries.length; index += 1) {
    const item = entries[index];
    if (item.date || !item._wechatPartialDay) continue;
    const near = findNearestWechatLongDate(entries, index);
    if (!near) continue;
    const month = Number(near.slice(5, 7));
    const day = Number(item._wechatPartialDay);
    const nearDay = Number(near.slice(8, 10));
    const isMonthOnlyOcr = /[\/／]?\s*月/.test(item._wechatPartialText || "");
    if (!isMonthOnlyOcr && Math.abs(day - nearDay) > 1) continue;
    const date = normalizeDateParts(Number(near.slice(0, 4)), month, day);
    if (date) item.date = normalizeWechatFutureDate(date);
  }
}

function findNearestWechatLongDate(entries, index) {
  for (let offset = 1; offset <= 3; offset += 1) {
    const before = entries[index - offset]?.date;
    if (before) return before;
    const after = entries[index + offset]?.date;
    if (after) return after;
  }
  return "";
}

function countWechatLongOcrFilled(ids) {
  const entries = (Array.isArray(ids) ? ids : [])
    .map((id) => items.find((entry) => entry.id === id))
    .filter(Boolean);
  return {
    descriptions: entries.filter((item) => item.description && !/^微信账单截图第/.test(item.description)).length,
    dates: entries.filter((item) => item.date).length,
  };
}

function applyWechatLongOcrDetail(detail) {
  const item = items.find((entry) => entry.id === detail.id);
  if (!item) return;
  const description = cleanProductName(detail.description || "");
  const isPlaceholder = !item.description || /^微信账单截图第/.test(item.description || "");
  if (description && isPlaceholder) {
    item.description = description;
    const cat = guessCategory(normalizeText(description));
    item.category = cat.category;
    item.type = cat.type;
  }
  if (detail.date && !item.date) item.date = detail.date;
  if (detail.partialDay && !item.date && shouldReplaceWechatPartialDay(item._wechatPartialDay, detail.partialDay, detail.partialText)) {
    item._wechatPartialDay = detail.partialDay;
    item._wechatPartialText = detail.partialText || "";
  }
  item.rawText = `${item.rawText}\n自动分段识别说明：${description || ""}\n自动分段识别日期：${detail.date || ""}`;
}

function shouldReplaceWechatPartialDay(currentDay, nextDay, nextText) {
  if (!currentDay) return true;
  if (currentDay === nextDay) return false;
  if (/[\/／]?\s*月/.test(nextText || "")) return true;
  return currentDay === "01" && nextDay !== "01";
}

async function recognizeWechatLongRowsInBatches(fileName, rows) {
  if (!window.Tesseract || !rows.length) return;
  const batchSize = 1;
  for (let start = 0; start < rows.length; start += batchSize) {
    const batch = rows.slice(start, start + batchSize);
    setStatus(`正在补识别微信长截图说明和日期 ${Math.min(start + batch.length, rows.length)}/${rows.length}：${fileName}`);
    const details = await recognizeWechatLongRowBatch(batch);
    for (const detail of details) {
      const item = items.find((entry) => entry.id === detail.id);
      if (!item) continue;
      applyWechatLongOcrDetail(detail);
    }
    renderAll();
    persistDraftWithoutSync();
    const restMs = (start + batch.length) % 10 === 0 ? 10000 : 2500;
    setStatus(`已补识别微信长截图说明和日期 ${Math.min(start + batch.length, rows.length)}/${rows.length}，${restMs >= 10000 ? "休息 10 秒后继续，防止浏览器卡死。" : "继续处理中。"}`);
    await new Promise((resolve) => setTimeout(resolve, restMs));
  }
  setStatus(`微信长截图说明和日期补识别完成：${fileName}，共 ${rows.length} 条。`);
}

async function recognizeWechatLongRowBatch(rows) {
  const output = [];
  for (const row of rows) {
    output.push(await recognizeWechatLongSingleRow(row));
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  return output;
}

async function recognizeWechatLongSingleRow(row) {
  try {
    const image = await loadImage(row.imageUrl);
    const sourceX = Math.round(image.naturalWidth * 0.145);
    const sourceY = Math.round(image.naturalHeight * 0.04);
    const sourceWidth = Math.round(image.naturalWidth * 0.58);
    const sourceHeight = Math.round(image.naturalHeight * 0.78);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, sourceWidth * 3);
    canvas.height = Math.max(1, sourceHeight * 3);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
    let result = await Tesseract.recognize(dataUrlToBlob(canvas.toDataURL("image/png")), "chi_sim+eng");
    let parsed = parseWechatLongSingleRowOcr(row.id, result);
    if (!parsed.description && !parsed.date) {
      await new Promise((resolve) => setTimeout(resolve, 120));
      result = await Tesseract.recognize(dataUrlToBlob(canvas.toDataURL("image/jpeg", 0.96)), "chi_sim+eng");
      parsed = parseWechatLongSingleRowOcr(row.id, result);
    }
    if (!parsed.date) {
      const dateDetail = await recognizeWechatLongRowDateDetail(image);
      parsed.date = dateDetail.date;
      parsed.partialDay = dateDetail.partialDay;
      parsed.partialText = dateDetail.partialText;
    }
    return parsed;
  } catch (error) {
    console.error(error);
    return { id: row.id, description: "", date: "" };
  }
}

async function recognizeWechatLongRowDate(image) {
  return (await recognizeWechatLongRowDateDetail(image)).date;
}

async function recognizeWechatLongRowDateDetail(image) {
  const crops = [
    { x: 0.10, y: 0.20, width: 0.58, height: 0.60, scale: 4 },
    { x: 0.13, y: 0.40, width: 0.42, height: 0.42, scale: 6 },
    { x: 0.05, y: 0.20, width: 0.65, height: 0.70, scale: 5 },
  ];
  let partialDay = "";
  let partialText = "";
  for (const crop of crops) {
    const sourceX = Math.round(image.naturalWidth * crop.x);
    const sourceY = Math.round(image.naturalHeight * crop.y);
    const sourceWidth = Math.round(image.naturalWidth * crop.width);
    const sourceHeight = Math.round(image.naturalHeight * crop.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, sourceWidth * crop.scale);
    canvas.height = Math.max(1, sourceHeight * crop.scale);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < imageData.data.length; index += 4) {
      const gray = imageData.data[index] * 0.299 + imageData.data[index + 1] * 0.587 + imageData.data[index + 2] * 0.114;
      const value = gray > 224 ? 255 : 0;
      imageData.data[index] = value;
      imageData.data[index + 1] = value;
      imageData.data[index + 2] = value;
    }
    ctx.putImageData(imageData, 0, 0);
    const result = await Tesseract.recognize(dataUrlToBlob(canvas.toDataURL("image/png")), "chi_sim+eng");
    const text = result.data?.text || "";
    const date = parseWechatRowDate(text);
    if (date) return { date: normalizeWechatFutureDate(date), partialDay };
    const nextPartialDay = parseWechatRowDay(text);
    if (nextPartialDay && shouldReplaceWechatPartialDay(partialDay, nextPartialDay, text)) {
      partialDay = nextPartialDay;
      partialText = text;
    }
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  return { date: "", partialDay, partialText };
}

function parseWechatLongSingleRowOcr(id, result) {
    const lines = (Array.isArray(result.data?.lines) && result.data.lines.length ? result.data.lines.map((line) => line.text) : String(result.data?.text || "").split(/\n+/))
      .map(cleanWechatOcrLine)
      .filter(Boolean);
    let date = "";
    let description = "";
    for (const text of lines) {
      date = date || normalizeWechatFutureDate(parseWechatRowDate(text));
      if (!description && /[\u4e00-\u9fa5a-zA-Z]{2,}/.test(text) && !/\d{1,2}\s*[月Hh日B8]\s*\d{1,2}|\d{1,2}[:：.]\d{1,2}/.test(text)) description = cleanProductName(text);
    }
    if (!description && lines.length) description = cleanProductName(lines[0]);
    return { id, description, date };
}

function cleanWechatOcrLine(value) {
  return String(value || "")
    .replace(/[|｜]/g, "")
    .replace(/[﹣－—–]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/付秋/g, "付款")
    .replace(/山姆会员商[语启]/g, "山姆会员商店")
    .replace(/团对/g, "团队")
    .replace(/^[，。,.\s…]+|[，。,.\s…]+$/g, "")
    .trim();
}

async function recognizeWechatLongScreenshotAmounts(file) {
  if (!window.Tesseract) return [];
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const bounds = detectWechatBillRowBounds(image);
    if (!bounds.length) return [];
    const rowHeight = 78;
    const sourceX = Math.round(image.naturalWidth * 0.70);
    const sourceWidth = Math.round(image.naturalWidth * 0.30);
    const canvas = document.createElement("canvas");
    canvas.width = 360;
    canvas.height = bounds.length * rowHeight;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    bounds.forEach((bound, index) => {
      const cropHeight = Math.round(bound.height * 0.62);
      ctx.drawImage(image, sourceX, bound.top, sourceWidth, cropHeight, 0, index * rowHeight + 8, canvas.width, rowHeight - 16);
    });
    const result = await Tesseract.recognize(dataUrlToBlob(canvas.toDataURL("image/jpeg", 0.95)), "eng", { tessedit_char_whitelist: "0123456789.,-+¥￥ \n" });
    const lines = String(result.data.text || "").split(/\n+/).map((line) => line.trim()).filter(Boolean);
    const amounts = [];
    for (const line of lines) {
      if (/\+/.test(line)) { amounts.push(""); continue; }
      amounts.push(parseWechatRowAmount(line));
    }
    while (amounts.length < bounds.length) amounts.push("");
    for (let index = 0; index < bounds.length; index += 1) {
      if (!amounts[index] || Number(amounts[index]) >= 10) continue;
      const candidates = await recognizeWechatLongRowAmountCandidates(image, bounds[index]);
      amounts[index] = chooseWechatAmountCandidate(amounts[index], candidates);
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return amounts.slice(0, bounds.length);
  } catch (error) {
    console.error(error);
    return [];
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function recognizeWechatLongRowAmountCandidates(image, bound) {
  const crops = [
    { x: 0.58, y: 0.00, width: 0.41, height: 0.80, scale: 3, threshold: 0 },
    { x: 0.62, y: 0.10, width: 0.37, height: 0.70, scale: 4, threshold: 0 },
    { detect: true, scale: 5, threshold: 220 },
  ];
  const candidates = [];
  const rowCanvas = document.createElement("canvas");
  rowCanvas.width = image.naturalWidth;
  rowCanvas.height = bound.height;
  const rowCtx = rowCanvas.getContext("2d", { willReadFrequently: true });
  rowCtx.fillStyle = "#ffffff";
  rowCtx.fillRect(0, 0, rowCanvas.width, rowCanvas.height);
  rowCtx.drawImage(image, 0, bound.top, image.naturalWidth, bound.height, 0, 0, rowCanvas.width, rowCanvas.height);
  for (const crop of crops) {
    let sourceX;
    let sourceY;
    let sourceWidth;
    let sourceHeight;
    if (crop.detect) {
      const detected = detectWechatAmountCrop({ naturalWidth: rowCanvas.width, naturalHeight: rowCanvas.height, _canvas: rowCanvas });
      sourceX = detected.x;
      sourceY = detected.y;
      sourceWidth = detected.width;
      sourceHeight = detected.height;
    } else {
      sourceX = rowCanvas.width * crop.x;
      sourceY = rowCanvas.height * crop.y;
      sourceWidth = rowCanvas.width * crop.width;
      sourceHeight = rowCanvas.height * crop.height;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sourceWidth * crop.scale));
    canvas.height = Math.max(1, Math.round(sourceHeight * crop.scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(rowCanvas, Math.round(sourceX), Math.round(sourceY), Math.round(sourceWidth), Math.round(sourceHeight), 0, 0, canvas.width, canvas.height);
    if (crop.threshold) thresholdCanvas(ctx, canvas.width, canvas.height, crop.threshold);
    const result = await Tesseract.recognize(dataUrlToBlob(canvas.toDataURL("image/png")), "eng", { tessedit_char_whitelist: "0123456789.,-+¥￥ " });
    const text = result.data?.text || "";
    const amount = parseWechatRowAmount(text);
    if (amount) candidates.push({ amount, text, crop });
  }
  return candidates;
}

function chooseWechatAmountCandidate(baseAmount, candidates) {
  const values = [baseAmount, ...(Array.isArray(candidates) ? candidates.map((entry) => entry.amount) : [])].filter(Boolean);
  if (!values.length) return "";
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || Number(b[0]) - Number(a[0]));
  if (baseAmount && Number(baseAmount) >= 10) return baseAmount;
  if (sorted[0][1] > 1 && (!baseAmount || Number(sorted[0][0]) >= Number(baseAmount) * 3)) return sorted[0][0];
  const numeric = values.map(Number).filter((value) => value > 0).sort((a, b) => b - a);
  if (numeric.length >= 2 && numeric[0] >= numeric[1] * 3 && String(numeric[0].toFixed(2)).endsWith(String(numeric[numeric.length - 1].toFixed(2)).slice(-4))) return numeric[0].toFixed(2);
  return baseAmount || numeric[0].toFixed(2);
}

async function recognizeWechatLongScreenshotDetails(file) {
  if (!window.Tesseract) return [];
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const bounds = detectWechatBillRowBounds(image);
    if (!bounds.length) return [];
    const rowHeight = 132;
    const sourceX = Math.round(image.naturalWidth * 0.145);
    const sourceWidth = Math.round(image.naturalWidth * 0.56);
    const canvas = document.createElement("canvas");
    canvas.width = 1120;
    canvas.height = bounds.length * rowHeight;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    bounds.forEach((bound, index) => {
      const top = Math.max(0, bound.top + Math.round(bound.height * 0.06));
      const cropHeight = Math.round(bound.height * 0.72);
      ctx.drawImage(image, sourceX, top, sourceWidth, cropHeight, 0, index * rowHeight + 10, canvas.width, rowHeight - 20);
    });
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const gray = pixels.data[i] * 0.299 + pixels.data[i + 1] * 0.587 + pixels.data[i + 2] * 0.114;
      const value = gray < 214 ? 0 : 255;
      pixels.data[i] = value;
      pixels.data[i + 1] = value;
      pixels.data[i + 2] = value;
    }
    ctx.putImageData(pixels, 0, 0);
    const result = await Tesseract.recognize(dataUrlToBlob(canvas.toDataURL("image/jpeg", 0.95)), "chi_sim+eng");
    const details = Array.from({ length: bounds.length }, () => ({ description: "", date: "" }));
    const lines = Array.isArray(result.data?.lines) && result.data.lines.length ? result.data.lines : [];
    if (lines.length) {
      for (const line of lines) {
        const text = String(line.text || "").trim();
        if (!text) continue;
        const y = Number(line.bbox?.y0 ?? line.bbox?.y ?? 0);
        const rowIndex = Math.max(0, Math.min(details.length - 1, Math.floor(y / rowHeight)));
        if (/\d{1,2}\s*月\s*\d{1,2}\s*日/.test(text) || /\d{1,2}[:：]\d{2}/.test(text)) {
          details[rowIndex].date = normalizeWechatFutureDate(parseWechatRowDate(text)) || details[rowIndex].date;
        } else if (/[\x00-\x7F\u4e00-\u9fa5]{2,}/.test(text) && !details[rowIndex].description) {
          details[rowIndex].description = cleanProductName(text);
        }
      }
    } else {
      const textLines = String(result.data?.text || "").split(/\n+/).map((line) => line.trim()).filter(Boolean);
      let rowIndex = 0;
      for (const text of textLines) {
        if (rowIndex >= details.length) break;
        if (/\d{1,2}\s*月\s*\d{1,2}\s*日|\d{1,2}[:：]\d{2}/.test(text)) {
          details[rowIndex].date = normalizeWechatFutureDate(parseWechatRowDate(text)) || details[rowIndex].date;
          rowIndex += 1;
        } else if (!details[rowIndex].description) {
          details[rowIndex].description = cleanProductName(text);
        }
      }
    }
    return details;
  } catch (error) {
    console.error(error);
    return [];
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function recognizeWechatLongScreenshotDates(file) {
  if (!window.Tesseract) return [];
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const bounds = detectWechatBillRowBounds(image);
    if (!bounds.length) return [];
    const rowHeight = 92;
    const sourceX = Math.round(image.naturalWidth * 0.12);
    const sourceWidth = Math.round(image.naturalWidth * 0.42);
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = bounds.length * rowHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    bounds.forEach((bound, index) => {
      const top = Math.max(0, bound.top + Math.round(bound.height * 0.40));
      const cropHeight = Math.round(bound.height * 0.34);
      ctx.drawImage(image, sourceX, top, sourceWidth, cropHeight, 0, index * rowHeight + 12, canvas.width, rowHeight - 24);
    });
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const gray = pixels.data[i] * 0.299 + pixels.data[i + 1] * 0.587 + pixels.data[i + 2] * 0.114;
      const value = gray < 226 ? 0 : 255;
      pixels.data[i] = value;
      pixels.data[i + 1] = value;
      pixels.data[i + 2] = value;
    }
    ctx.putImageData(pixels, 0, 0);
    const result = await Tesseract.recognize(dataUrlToBlob(canvas.toDataURL("image/png")), "chi_sim+eng", { tessedit_char_whitelist: "0123456789年月日:： " });
    const dates = Array.from({ length: bounds.length }, () => "");
    const lines = Array.isArray(result.data?.lines) && result.data.lines.length ? result.data.lines : [];
    if (lines.length) {
      for (const line of lines) {
        const text = String(line.text || "").trim();
        const date = normalizeWechatFutureDate(parseWechatRowDate(text));
        if (!date) continue;
        const y = Number(line.bbox?.y0 ?? line.bbox?.y ?? 0);
        const rowIndex = Math.max(0, Math.min(dates.length - 1, Math.floor(y / rowHeight)));
        dates[rowIndex] = date;
      }
    } else {
      String(result.data?.text || "").split(/\n+/).map((line) => line.trim()).filter(Boolean).forEach((line, index) => {
        if (index < dates.length) dates[index] = normalizeWechatFutureDate(parseWechatRowDate(line));
      });
    }
    return dates;
  } catch (error) {
    console.error(error);
    return [];
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function recognizeWechatBillRowsSequentially(fileName, expectedCount, fastMode = false) {
  const pending = items.filter((item) => item.source === "微信列表截图" && item.fileName.startsWith(`${fileName} #`) && /^微信账单截图第/.test(item.description));
  const workerState = { worker: null };
  for (let index = 0; index < pending.length; index += 1) {
    const entry = pending[index];
    setStatus(`正在 OCR 识别微信账单 ${index + 1}/${expectedCount}：${fileName}`);
    const parsed = fastMode ? await recognizeWechatBillRowAmountOnly(entry.imageUrl, index, fileName) : await recognizeWechatBillRow(entry.imageUrl, index, fileName, workerState);
    const itemIndex = items.findIndex((item) => item.id === entry.id);
    const item = items[itemIndex];
    if (!item || item.source !== "微信列表截图") continue;
    if (parsed.skip) {
      items.splice(itemIndex, 1);
    } else {
      const cat = guessCategory(normalizeText(parsed.description));
      item.rawText = parsed.rawText;
      item.date = parsed.date || item.date;
      item.category = cat.category;
      item.type = cat.type;
      item.amount = parsed.amount || item.amount;
      item.screenshotAmount = parsed.amount || item.screenshotAmount;
      item.description = parsed.description || item.description;
    }
    if (index % 2 === 0 || index === pending.length - 1) {
      markDirtyAndSave();
      renderAll();
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    if (workerState.worker && index > 0 && index % 20 === 0) {
      await workerState.worker.terminate();
      workerState.worker = null;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  if (workerState.worker) await workerState.worker.terminate();
}

async function recognizeWechatBillRowAmountOnly(imageUrl, index, fileName) {
  const fallback = {
    description: `微信账单截图第 ${index + 1} 条`,
    date: "",
    amount: "",
    skip: true,
    rawText: `微信账单长截图导入：${fileName}\n第 ${index + 1} 条。金额 OCR 未执行。`,
  };
  if (!window.Tesseract) return fallback;
  try {
    const image = await loadImage(imageUrl);
    const amountCrop = cropImageToScaledDataUrl(image, image.naturalWidth * .70, 0, image.naturalWidth * .30, image.naturalHeight * .62, 2.2);
    const result = await Tesseract.recognize(dataUrlToBlob(amountCrop), "eng", { tessedit_char_whitelist: "0123456789.,-+¥￥ " });
    const amountText = result.data.text || "";
    const amount = parseWechatRowAmount(amountText);
    return {
      description: fallback.description,
      date: "",
      amount,
      skip: shouldSkipWechatBillRow("", amountText, amount),
      rawText: `微信账单长截图导入：${fileName}\n第 ${index + 1} 条\n__ROW_AMOUNT__\n${amountText}`,
    };
  } catch (error) {
    console.error(error);
    return { ...fallback, rawText: `${fallback.rawText}\nOCR 失败：${String(error?.message || error)}` };
  }
}

async function splitWechatBillScreenshot(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const bounds = detectWechatBillRowBounds(image);
    if (bounds.length) return bounds.map((bound) => cropImageToDataUrl(image, 0, bound.top, image.naturalWidth, bound.height));
    const startY = Math.round(image.naturalHeight * 0.237);
    const rowHeight = Math.round(Math.min(image.naturalHeight * 0.084, image.naturalWidth * 0.18));
    const minBottomGap = Math.round(image.naturalHeight * 0.012);
    const maxRows = image.naturalHeight > image.naturalWidth * 4 ? 80 : 12;
    const rowImages = [];
    for (let top = startY, index = 0; top + rowHeight <= image.naturalHeight - minBottomGap && index < maxRows; top += rowHeight, index += 1) {
      rowImages.push(cropImageToDataUrl(image, 0, top, image.naturalWidth, rowHeight));
    }
    return rowImages;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function detectWechatBillRowBounds(image) {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, width, height).data;
  const x1 = Math.round(width * 0.72);
  const x2 = Math.round(width * 0.98);
  const minDarkPixels = Math.max(6, Math.round((x2 - x1) * 0.018));
  const darkRows = [];
  for (let y = Math.round(height * 0.04); y < Math.round(height * 0.985); y += 1) {
    let dark = 0;
    for (let x = x1; x < x2; x += 3) {
      const offset = (y * width + x) * 4;
      const r = data[offset];
      const g = data[offset + 1];
      const b = data[offset + 2];
      if (r < 150 && g < 150 && b < 150) dark += 1;
    }
    if (dark >= minDarkPixels) darkRows.push(y);
  }
  const clusters = [];
  for (const y of darkRows) {
    const last = clusters[clusters.length - 1];
    if (last && y - last.end <= 3) {
      last.end = y;
      last.count += 1;
    } else {
      clusters.push({ start: y, end: y, count: 1 });
    }
  }
  const amountCenters = clusters
    .filter((cluster) => cluster.count >= 5)
    .map((cluster) => Math.round((cluster.start + cluster.end) / 2));
  const minGap = Math.round(width * 0.085);
  const centers = [];
  for (const center of amountCenters) {
    if (!centers.length || center - centers[centers.length - 1] >= minGap) centers.push(center);
    else centers[centers.length - 1] = Math.round((centers[centers.length - 1] + center) / 2);
  }
  if (centers.length < 3) return [];
  const gaps = centers.slice(1).map((center, index) => center - centers[index]).filter((gap) => gap > minGap && gap < width * 0.35);
  const medianGap = gaps.length ? gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)] : Math.round(width * 0.19);
  const rowHeight = Math.round(Math.max(width * 0.15, Math.min(width * 0.24, medianGap * 1.05)));
  return centers.map((center) => {
    const top = Math.max(0, Math.round(center - rowHeight * 0.44));
    const bottom = Math.min(height, Math.round(top + rowHeight));
    return { top, height: bottom - top };
  }).filter((bound) => bound.height >= width * 0.12);
}

function cropImageToDataUrl(image, left, top, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, Math.round(left), Math.round(top), Math.round(width), Math.round(height), 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.9);
}

async function wechatAmountPreviewDataUrl(imageUrl) {
  if (!imageUrl) return "";
  try {
    const image = await loadImage(imageUrl);
    const source = detectWechatAmountCrop(image);
    const canvas = document.createElement("canvas");
    canvas.width = 360;
    canvas.height = 240;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(canvas.width / source.width, canvas.height / source.height);
    const drawWidth = Math.round(source.width * scale);
    const drawHeight = Math.round(source.height * scale);
    const left = Math.round((canvas.width - drawWidth) / 2);
    const top = Math.round((canvas.height - drawHeight) / 2);
    ctx.drawImage(image, source.x, source.y, source.width, source.height, left, top, drawWidth, drawHeight);
    return canvas.toDataURL("image/jpeg", 0.9);
  } catch (error) {
    console.warn("微信账单金额缩略图生成失败，使用原单行截图。", error);
    return imageUrl;
  }
}

function detectWechatAmountCrop(image) {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (image._canvas) ctx.drawImage(image._canvas, 0, 0);
  else ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const scanLeft = Math.round(canvas.width * .58);
  const scanRight = Math.round(canvas.width * .99);
  const scanTop = Math.round(canvas.height * .12);
  const scanBottom = Math.round(canvas.height * .88);
  let minX = scanRight;
  let maxX = scanLeft;
  let minY = scanBottom;
  let maxY = scanTop;
  for (let y = scanTop; y < scanBottom; y += 1) {
    for (let x = scanLeft; x < scanRight; x += 1) {
      const offset = (y * canvas.width + x) * 4;
      const r = data[offset];
      const g = data[offset + 1];
      const b = data[offset + 2];
      if (r < 120 && g < 120 && b < 120) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
  }
  if (maxX <= minX || maxY <= minY) {
    return { x: image.naturalWidth * .80, y: image.naturalHeight * .30, width: image.naturalWidth * .16, height: image.naturalHeight * .40 };
  }
  const padX = Math.round(image.naturalWidth * .018);
  const padY = Math.round(image.naturalHeight * .12);
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const width = Math.max(maxX - minX + padX * 2, image.naturalWidth * .09);
  const height = Math.max(maxY - minY + padY * 2, image.naturalHeight * .28);
  const x = Math.max(0, Math.min(image.naturalWidth - width, centerX - width / 2));
  const y = Math.max(0, Math.min(image.naturalHeight - height, centerY - height / 2));
  return { x, y, width, height };
}

async function refreshWechatLongshotPreviews() {
  if (refreshingWechatPreview) return;
  const targets = items.filter((item) => isWechatLongshotItem(item) && item.imageUrl && item._wechatPreviewKey !== wechatPreviewKey(item));
  if (!targets.length) return;
  refreshingWechatPreview = true;
  try {
    for (const item of targets) {
      item.screenshotPreviewUrl = await wechatAmountPreviewDataUrl(item.imageUrl);
      item._wechatPreviewKey = wechatPreviewKey(item);
    }
    renderAll();
    markDirtyAndSave();
  } finally {
    refreshingWechatPreview = false;
  }
}
function wechatPreviewKey(item) { return `wechat-amount-preview-v4:${String(item.imageUrl || "").length}`; }
function isWechatLongshotItem(item) { return !item?._manualScreenshotPreview && ((item?.source === "微信长截图RapidOCR" && /#\d+/.test(item.fileName || "")) || (item?.source === "微信列表截图" && /#\d+/.test(item.fileName || ""))); }

function cropImageToScaledDataUrl(image, left, top, width, height, scale = 2) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, Math.round(left), Math.round(top), Math.round(width), Math.round(height), 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.94);
}

async function recognizeWechatBillRow(imageUrl, index, fileName, workerState = null) {
  const fallback = {
    description: `微信账单截图第 ${index + 1} 条`,
    date: "",
    amount: "",
    rawText: `微信账单列表截图导入：${fileName}\n第 ${index + 1} 条。OCR 未执行。`,
  };
  if (!window.Tesseract) return fallback;
  try {
    const result = await recognizeWechatImageText(imageUrl, workerState);
    const text = result.data.text || "";
    const amountText = text;
    const dateText = text;
    const amount = parseWechatRowAmount(text);
    const date = normalizeWechatFutureDate(parseWechatRowDate(text));
    const description = parseWechatRowDescription(text) || fallback.description;
    const rawText = `微信账单列表截图导入：${fileName}\n第 ${index + 1} 条\n__ROW_TEXT__\n${text}\n__ROW_DATE__\n${dateText}\n__ROW_AMOUNT__\n${amountText}`;
    return { description, date, amount, skip: shouldSkipWechatBillRow(text, amountText, amount), rawText };
  } catch (error) {
    console.error(error);
    return { ...fallback, rawText: `${fallback.rawText}\nOCR 失败：${String(error?.message || error)}` };
  }
}

async function recognizeWechatImageText(imageUrl, workerState) {
  const blob = dataUrlToBlob(imageUrl);
  if (!Tesseract.createWorker || !workerState) return Tesseract.recognize(blob, "chi_sim+eng");
  if (!workerState.worker) workerState.worker = await Tesseract.createWorker("chi_sim+eng");
  return workerState.worker.recognize(blob);
}

async function recognizeWechatLongScreenshotDetailsChunked(file) {
  if (!window.Tesseract) return [];
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const bounds = detectWechatBillRowBounds(image);
    const details = Array.from({ length: bounds.length }, () => ({ description: "", date: "" }));
    for (let start = 0; start < bounds.length; start += 15) {
      const chunk = bounds.slice(start, start + 15);
      const rowHeight = 132;
      const canvas = document.createElement("canvas");
      canvas.width = 1120;
      canvas.height = chunk.length * rowHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const sourceX = Math.round(image.naturalWidth * 0.145);
      const sourceWidth = Math.round(image.naturalWidth * 0.56);
      chunk.forEach((bound, index) => {
        const top = Math.max(0, bound.top + Math.round(bound.height * 0.06));
        const cropHeight = Math.round(bound.height * 0.72);
        ctx.drawImage(image, sourceX, top, sourceWidth, cropHeight, 0, index * rowHeight + 10, canvas.width, rowHeight - 20);
      });
      thresholdCanvas(ctx, canvas.width, canvas.height, 214);
      const result = await Tesseract.recognize(dataUrlToBlob(canvas.toDataURL("image/png")), "chi_sim+eng");
      const lines = Array.isArray(result.data?.lines) && result.data.lines.length ? result.data.lines : [];
      for (const line of lines) {
        const text = String(line.text || "").trim();
        if (!text) continue;
        const rowIndex = Math.max(0, Math.min(details.length - 1, start + Math.floor(Number(line.bbox?.y0 ?? 0) / rowHeight)));
        if (/\d{1,2}\s*月\s*\d{1,2}\s*日/.test(text) || /\d{1,2}[:：]\d{2}/.test(text)) {
          details[rowIndex].date = normalizeWechatFutureDate(parseWechatRowDate(text)) || details[rowIndex].date;
        } else if (!details[rowIndex].description && /[\u4e00-\u9fa5a-zA-Z]{2,}/.test(text)) {
          details[rowIndex].description = cleanProductName(text);
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return details;
  } catch (error) {
    console.error(error);
    return [];
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function recognizeWechatLongScreenshotDatesChunked(file) {
  if (!window.Tesseract) return [];
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const bounds = detectWechatBillRowBounds(image);
    const dates = Array.from({ length: bounds.length }, () => "");
    for (let start = 0; start < bounds.length; start += 15) {
      const chunk = bounds.slice(start, start + 15);
      const rowHeight = 92;
      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = chunk.length * rowHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const sourceX = Math.round(image.naturalWidth * 0.145);
      const sourceWidth = Math.round(image.naturalWidth * 0.38);
      chunk.forEach((bound, index) => {
        const top = Math.max(0, bound.top + Math.round(bound.height * 0.40));
        const cropHeight = Math.round(bound.height * 0.34);
        ctx.drawImage(image, sourceX, top, sourceWidth, cropHeight, 0, index * rowHeight + 12, canvas.width, rowHeight - 24);
      });
      thresholdCanvas(ctx, canvas.width, canvas.height, 226);
      const result = await Tesseract.recognize(dataUrlToBlob(canvas.toDataURL("image/png")), "chi_sim+eng", { tessedit_char_whitelist: "0123456789年月日:： " });
      const lines = Array.isArray(result.data?.lines) && result.data.lines.length ? result.data.lines : [];
      for (const line of lines) {
        const date = normalizeWechatFutureDate(parseWechatRowDate(String(line.text || "")));
        if (!date) continue;
        const rowIndex = Math.max(0, Math.min(dates.length - 1, start + Math.floor(Number(line.bbox?.y0 ?? 0) / rowHeight)));
        dates[rowIndex] = date;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return dates;
  } catch (error) {
    console.error(error);
    return [];
  } finally {
    URL.revokeObjectURL(url);
  }
}

function thresholdCanvas(ctx, width, height, threshold) {
  const pixels = ctx.getImageData(0, 0, width, height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const gray = pixels.data[i] * 0.299 + pixels.data[i + 1] * 0.587 + pixels.data[i + 2] * 0.114;
    const value = gray < threshold ? 0 : 255;
    pixels.data[i] = value;
    pixels.data[i + 1] = value;
    pixels.data[i + 2] = value;
  }
  ctx.putImageData(pixels, 0, 0);
}

function dataUrlToBlob(dataUrl) {
  const [meta, data] = String(dataUrl).split(",");
  const mime = (meta.match(/data:(.*?);base64/) || [])[1] || "image/jpeg";
  const binary = atob(data || "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function parseWechatRowAmount(text) {
  const normalized = normalizeText(text).replace(/\s+/g, "").replace(/[—–−﹣－]/g, "-");
  const signed = normalized.match(/[¥￥+-]\d{1,5}(?:[.,]\d{1,2})?/) || normalized.match(/\d{1,5}[.,]\d{1,2}/);
  const amount = normalizeAmount((signed || [])[0]);
  if (!amount || amount > 20000) return "";
  return amount ? amount.toFixed(2) : "";
}

function shouldSkipWechatBillRow(text, amountText, amount) {
  const normalized = normalizeText(`${amountText}\n${text}`).replace(/\s+/g, "");
  if (/\+\s*(?:¥|￥)?\d/.test(normalized) || /(?:¥|￥)\+\d/.test(normalized)) return true;
  if (/收入|退款|已退|转入/.test(normalized)) return true;
  return !amount;
}

function parseWechatRowDate(text) {
  const normalized = normalizeText(text)
    .replace(/[il|]/g, "1")
    .replace(/[oO]/g, "0")
    .replace(/[Hh]/g, "月")
    .replace(/[B8}]/g, "日")
    .replace(/[.。]/g, ":")
    .replace(/\s+/g, " ");
  const currentYear = new Date().getFullYear();
  const match = normalized.match(/(\d{1,2})\s*月\D{0,4}(\d{1,2})\s*(?:[日月])?/) || normalized.match(/(?:^|\D)(\d{1,2})\s+[月\s]?\s*(\d{1,2})(?=\D|$)/);
  if (!match) return "";
  return normalizeDateParts(currentYear, Number(match[1]), Number(match[2]));
}

function parseWechatRowDay(text) {
  const normalized = normalizeText(text)
    .replace(/[il|]/g, "1")
    .replace(/[oO]/g, "0")
    .replace(/[Hh]/g, "月")
    .replace(/[B8}]/g, "日")
    .replace(/[.。]/g, ":")
    .replace(/\s+/g, " ");
  const match = normalized.match(/[\/／]?\s*月\D{0,4}(\d{1,2})\s*(?:[日月])?\s*\d{1,2}[:：]\d{1,2}/) || normalized.match(/(?:^|\D)(\d{1,2})\s*(?:日|月)\s*\d{1,2}[:：]\d{1,2}/);
  if (!match) return "";
  const day = Number(match[1]);
  return day >= 1 && day <= 31 ? String(day).padStart(2, "0") : "";
}

function normalizeWechatFutureDate(date) {
  if (!date) return "";
  const parsed = new Date(`${date}T00:00:00`);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (parsed.getFullYear() === today.getFullYear() && parsed > today) {
    const month = String(today.getMonth() + 1).padStart(2, "0");
    return `${parsed.getFullYear()}-${month}-${String(parsed.getDate()).padStart(2, "0")}`;
  }
  return date;
}

function parseWechatRowDescription(text) {
  const lines = String(text || "").split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const first = lines.find((line) => /[\u4e00-\u9fa5a-zA-Z]{2,}/.test(line) && !/\d+\s*月\s*\d+\s*日|^[-+]?\d/.test(line));
  return cleanProductName(first || "");
}

function importWechatBillRows(rows, sourceFileName) {
  const wechatHeaderIndex = findBillHeaderRow(rows, ["交易时间", "金额(元)"]);
  const icostHeaderIndex = findBillHeaderRow(rows, ["日期", "类型", "金额"]);
  if (wechatHeaderIndex >= 0) return importOfficialWechatBillRows(rows, sourceFileName, wechatHeaderIndex);
  if (icostHeaderIndex >= 0) return importIcostBillRows(rows, sourceFileName, icostHeaderIndex);
  throw new Error("未找到微信账单或 iCost 账单明细表头");
}

function findBillHeaderRow(rows, requiredNames) {
  return rows.findIndex((row) => requiredNames.every((name) => row.some((cell) => String(cell).trim() === name)));
}

function importOfficialWechatBillRows(rows, sourceFileName, headerIndex) {
  const headers = rows[headerIndex].map((cell) => String(cell).trim());
  const col = (name) => headers.indexOf(name);
  const importedItems = [];
  let skipped = 0;
  for (const row of rows.slice(headerIndex + 1)) {
    const get = (name) => String(row[col(name)] || "").trim();
    const direction = get("收/支");
    const status = get("当前状态");
    const type = get("交易类型");
    const amount = normalizeAmount(get("金额(元)"));
    if (!amount || direction !== "支出" || /退款|已全额退款|已退款/i.test(`${status} ${type}`)) { skipped += 1; continue; }
    const time = get("交易时间");
    const description = cleanWechatDescription(get("商品"), get("交易对方"));
    const cat = guessCategory(normalizeText(`${description} ${type}`));
    importedItems.push({
      id: crypto.randomUUID(),
      sortOrder: nextSortOrder() + importedItems.length,
      fileName: "",
      imageUrl: "",
      screenshotPreviewUrl: "",
      rawText: `微信账单导入：${sourceFileName}\n交易时间：${time}\n交易类型：${type}\n交易对方：${get("交易对方")}\n商品：${get("商品")}\n当前状态：${status}`,
      date: normalizeWechatDate(time),
      category: cat.category,
      type: cat.type,
      amount: amount.toFixed(2),
      screenshotAmount: amount.toFixed(2),
      description,
      invoiceFile: null,
      invoiceFileName: "",
      invoiceFileUrl: "",
      invoiceLink: "",
      invoiceAmount: "",
      invoice: "待补",
      source: "微信Excel",
    });
  }
  items.push(...importedItems);
  return { count: importedItems.length, skipped, kind: "wechat" };
}

function cleanWechatDescription(product, counterparty) {
  const primary = String(product || "").replace(/^转账$/, "").replace(/^收款方备注$/, "").trim();
  const fallback = String(counterparty || "").trim();
  return cleanProductName(primary) || cleanProductName(fallback) || primary || fallback || "微信账单支出";
}

function normalizeWechatDate(value) {
  const match = String(value || "").match(/(20\d{2})[-/](\d{1,2})[-/](\d{1,2})/);
  return match ? `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}` : "";
}

function importIcostBillRows(rows, sourceFileName, headerIndex) {
  const headers = rows[headerIndex].map((cell) => String(cell).trim());
  const col = (name) => headers.indexOf(name);
  const importedItems = [];
  let skipped = 0;
  for (const row of rows.slice(headerIndex + 1)) {
    const get = (name) => String(row[col(name)] || "").trim();
    const direction = get("类型");
    const amount = normalizeAmount(get("金额"));
    const refund = get("退款");
    if (!amount || direction !== "支出" || /退款|收入/i.test(`${direction} ${refund}`)) { skipped += 1; continue; }
    const time = get("日期");
    const remark = get("备注");
    const primaryCategory = get("一级分类");
    const book = get("账本");
    const location = get("位置");
    const description = cleanProductName(remark) || remark || cleanProductName(primaryCategory) || "iCost支出";
    const cat = guessCategory(normalizeText(description));
    importedItems.push({
      id: crypto.randomUUID(),
      sortOrder: nextSortOrder() + importedItems.length,
      fileName: "",
      imageUrl: "",
      screenshotPreviewUrl: "",
      rawText: `iCost账单导入：${sourceFileName}\n日期：${time}\n类型：${direction}\n金额：${get("金额")}\n一级分类：${primaryCategory}\n备注：${remark}\n账本：${book}\n位置：${location}`,
      date: normalizeWechatDate(time),
      category: cat.category,
      type: cat.type,
      amount: amount.toFixed(2),
      screenshotAmount: amount.toFixed(2),
      description,
      invoiceFile: null,
      invoiceFileName: "",
      invoiceFileUrl: "",
      invoiceLink: "",
      invoiceAmount: "",
      invoice: "待补",
      source: "iCostExcel",
    });
  }
  items.push(...importedItems);
  return { count: importedItems.length, skipped, kind: "icost" };
}

async function recognizePaymentImage(images, fileName) {
  const amountOptions = { tessedit_char_whitelist: "0123456789.,-+¥￥YyOo " };
  const dateOptions = { tessedit_char_whitelist: "0123456789年月日-/.:： 支付交易创建完成时间" };
  const [result, amountResult, middleResult, topAmountResult, mainAmountResult, lowerMainAmountResult, upperResult, dateResult] = await runLimited([
    () => Tesseract.recognize(images.full, "chi_sim+eng", { logger: (m) => { if (m.status === "recognizing text") setStatus(`正在识别 ${fileName}：${Math.round(m.progress * 100)}%`); } }),
    () => Tesseract.recognize(images.amountRegion, "eng", amountOptions),
    () => Tesseract.recognize(images.middleRegion, "eng", amountOptions),
    () => Tesseract.recognize(images.topAmountRegion, "eng", amountOptions),
    () => Tesseract.recognize(images.mainAmountRegion, "eng", amountOptions),
    () => Tesseract.recognize(images.lowerMainAmountRegion, "eng", amountOptions),
    () => Tesseract.recognize(images.upperRegion, "chi_sim+eng"),
    () => Tesseract.recognize(images.dateRegion, "chi_sim+eng", dateOptions),
  ], 3);
  const visualAmounts = [
    extractLargestVisualAmount(mainAmountResult.data),
    extractLargestVisualAmount(lowerMainAmountResult.data),
    extractLargestVisualAmount(topAmountResult.data),
    extractLargestVisualAmount(middleResult.data),
    extractLargestVisualAmount(amountResult.data),
    extractLargestVisualAmount(upperResult.data),
    extractLargestVisualAmount(result.data),
  ];
  const visualAmount = bestVisualAmount(visualAmounts);
  const amountPreviewCandidates = collectAmountPreviewCandidates([
    { data: mainAmountResult.data, offset: images.mainAmountRegionBox, priority: 7 },
    { data: lowerMainAmountResult.data, offset: images.lowerMainAmountRegionBox, priority: 6 },
    { data: topAmountResult.data, offset: images.topAmountRegionBox, priority: 5 },
    { data: middleResult.data, offset: images.middleRegionBox, priority: 4 },
    { data: amountResult.data, offset: images.amountRegionBox, priority: 3 },
    { data: upperResult.data, offset: images.upperRegionBox, priority: 2 },
    { data: result.data, offset: { x: 0, y: 0 }, priority: 1 },
  ]);
  const text = `${result.data.text || ""}\n__VISUAL_AMOUNT__ ${visualAmount}\n__DATE_REGION__\n${dateResult.data.text || ""}\n__MAIN_AMOUNT_REGION__\n${mainAmountResult.data.text || ""}\n__LOWER_MAIN_AMOUNT_REGION__\n${lowerMainAmountResult.data.text || ""}\n__AMOUNT_REGION__\n${amountResult.data.text || ""}\n__MIDDLE_AMOUNT_REGION__\n${middleResult.data.text || ""}\n__TOP_AMOUNT_REGION__\n${topAmountResult.data.text || ""}\n__UPPER_REGION__\n${upperResult.data.text || ""}`;
  const previewAmount = guessAnyPaymentAmount(text, fileName) || visualAmount;
  return { text, amountPreviewCandidates, amountPreviewBox: selectBestAmountPreviewBox(amountPreviewCandidates, previewAmount, images.fullWidth, images.fullHeight) };
}

async function runLimited(tasks, limit) {
  const results = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const index = next;
      next += 1;
      results[index] = await tasks[index]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

async function imageFileToDraftDataUrl(file) {
  const url = URL.createObjectURL(file);
  const image = await loadImage(url);
  URL.revokeObjectURL(url);
  const maxWidth = 900;
  const scale = Math.min(1, maxWidth / image.naturalWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.78);
}

async function imageFileToAmountPreviewDataUrl(file, box, ocrWidth, ocrHeight) {
  if (!box || !ocrWidth || !ocrHeight) return "";
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const scaleX = image.naturalWidth / ocrWidth;
    const scaleY = image.naturalHeight / ocrHeight;
    const amountBox = { x: box.x * scaleX, y: box.y * scaleY, width: Math.max(1, box.width * scaleX), height: Math.max(1, box.height * scaleY) };
    const aspect = box.preferredCrop ? 1.28 : 1.42;
    let cropWidth = Math.min(image.naturalWidth, Math.max(amountBox.width * (box.preferredCrop ? 1.15 : 4.8), image.naturalWidth * (box.preferredCrop ? .54 : .46)));
    let cropHeight = Math.min(image.naturalHeight, Math.max(amountBox.height * (box.preferredCrop ? 2.55 : 4), cropWidth / aspect));
    cropWidth = Math.min(cropWidth, cropHeight * aspect, image.naturalWidth);
    const centerX = amountBox.x + amountBox.width / 2;
    const centerY = amountBox.y + amountBox.height / 2;
    const left = clamp(centerX - cropWidth / 2, 0, image.naturalWidth - cropWidth);
    const top = clamp(centerY - cropHeight * (box.preferredCrop ? .46 : .52), 0, image.naturalHeight - cropHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(cropWidth);
    canvas.height = Math.round(cropHeight);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, left, top, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.84);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

async function handleInvoiceFiles(fileList) {
  if (invoiceUploadRunning) return;
  const files = Array.from(fileList || []).filter((file) => file.type === "application/pdf" || /\.pdf$/i.test(file.name));
  if (!files.length) return setStatus("请选择发票 PDF。手机如果不能多选，可以分次上传。");
  if (!batchReady || restoringDraft) return setStatus("请等当前批次加载完成再上传发票。");
  if (!window.pdfjsLib) return setStatus("PDF 解析组件还没有加载完成，请稍后再上传发票。");
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
  invoiceUploadRunning = invoiceBatchInput.disabled = true;
  const originalItems = items;
  const batchId = currentBatchId;
  const startedEmpty = items.length === 0;
  const sameBatch = () => batchReady && !restoringDraft && currentBatchId === batchId && items === originalItems;
  const parsed = [], failed = [], pending = [];
  const ocr = {};
  let matched = 0, reuploaded = 0, generated = 0, skipped = 0, duplicates = 0, missingAmount = 0, missingDate = 0, filledDate = 0;
  try {
    for (const [index, file] of files.entries()) {
      if (!sameBatch()) return setStatus("明细或批次已切换，本次发票未写入。请在目标批次重新上传。");
      setStatus(`正在识别发票 ${index + 1}/${files.length}：${file.name}`);
      try {
        parsed.push({ file, ...await readBatchInvoice(file, ocr) });
      } catch (error) {
        console.error(error);
        failed.push(file.name);
      }
    }
    if (!sameBatch()) return setStatus("明细或批次已切换，本次发票未写入。请在目标批次重新上传。");
    syncTableControlsToItems();
    const autoCreate = startedEmpty && items.length === 0;
    const originalRows = [...items];
    const seen = new Set();
    const fileKey = (file) => JSON.stringify([normalizedInvoiceName(file.name), file.size, file.lastModified]);
    for (const row of originalRows) for (const entry of invoiceEntries(row)) if (entry.file) seen.add(fileKey(entry.file));
    const create = (entry) => {
      addInvoiceDetail(entry);
      generated += 1;
      if (!entry.amount) missingAmount += 1;
      if (!entry.date) missingDate += 1;
    };
    for (const entry of parsed) {
      const key = fileKey(entry.file);
      if (seen.has(key)) { duplicates += 1; continue; }
      seen.add(key);
      const reuploadTarget = findInvoiceReuploadTarget(entry.file);
      if (reuploadTarget) {
        replaceInvoiceEntry(reuploadTarget, entry.file, entry.amount);
        if (applyInvoiceMetadata(reuploadTarget, entry, { category: false })) filledDate += 1;
        reuploaded += 1;
        continue;
      }
      if (autoCreate) { create(entry); continue; }
      const sameAmountRows = entry.amount ? originalRows.filter((row) => row.amount !== "" && sameAmount(row.amount, entry.amount)) : [];
      const target = sameAmountRows.length === 1 && !invoiceEntries(sameAmountRows[0]).length ? sameAmountRows[0] : null;
      if (target) {
        addInvoiceToItem(target, entry.file, entry.amount);
        if (applyInvoiceMetadata(target, entry)) filledDate += 1;
        matched += 1;
      } else {
        const reason = !entry.amount ? "未识别到发票金额" : sameAmountRows.length > 1 ? "有多条同金额明细，无法确定" : sameAmountRows.length ? "同金额明细已有发票" : "没有同金额明细";
        pending.push({ ...entry, reason });
      }
    }
    if (matched || reuploaded || generated) { renderAll(); markDirtyAndSave(); }
    if (pending.length) {
      setStatus(`发票识别完成：${pending.length} 份未匹配，请确认是否新增明细。`);
      const selected = await confirmNewInvoiceDetails(pending);
      if (!sameBatch()) return setStatus("明细或批次已切换，未生成新明细。请在目标批次重新上传。");
      selected.forEach(create);
      skipped = pending.length - selected.length;
      if (selected.length) { renderAll(); markDirtyAndSave(); }
    }
    const summary = [`自动匹配 ${matched} 份`, `补回 ${reuploaded} 份`, `新建 ${generated} 条`];
    if (missingAmount) summary.push(`${missingAmount} 条金额待填写`);
    if (missingDate) summary.push(`${missingDate} 条日期待核对`);
    if (filledDate) summary.push(`按开票日期补齐 ${filledDate} 条`);
    if (skipped) summary.push(`${skipped} 份未新增`);
    if (duplicates) summary.push(`跳过重复文件 ${duplicates} 份`);
    if (failed.length) summary.push(`${failed.length} 份 PDF 无法读取：${failed.slice(0, 3).join('、')}${failed.length > 3 ? ' 等' : ''}`);
    setStatus(`发票处理完成：${summary.join('；')}。`);
  } finally {
    invoiceBatchInput.value = "";
    invoiceUploadRunning = invoiceBatchInput.disabled = false;
    await disposeInvoiceOcr(ocr);
  }
}

function invoiceDateCandidates(text) {
  const normalized = String(text || "").normalize("NFKC").replace(/[‐‑‒–—−]/g, "-");
  const sep = "[ \\t\\r\\n]*";
  const digit = "[0-9OoIl丨]";
  const year = `2${sep}[0Oo]${sep}${digit}${sep}${digit}`;
  const part = `${digit}(?:${sep}${digit})?`;
  const labeled = new RegExp(`开${sep}票${sep}(?:日${sep}期|时${sep}间)${sep}[:：]?${sep}(?:${year}${sep}[年./-]${sep}${part}${sep}[月./-]${sep}${part}${sep}日?(?![0-9])|20[0-9]{6}(?![0-9]))`, "g");
  const dates = [...normalized.matchAll(labeled)].map(([value]) => {
    const date = value.replace(/^.*?(?:日\s*期|时\s*间)\s*[:：]?/s, "").replace(/\s/g, "").replace(/[Oo]/g, "0").replace(/[Il丨]/g, "1");
    const parts = date.match(/^(20\d\d)[年./-](\d{1,2})[月./-](\d{1,2})日?$/) || date.match(/^(20\d\d)(\d\d)(\d\d)$/);
    return parts ? normalizeDateParts(...parts.slice(1).map(Number)) : "";
  });
  return [...new Set(dates.filter(Boolean))];
}

function readBatchInvoice(file, ocr) {
  if (!invoiceReadCache.has(file)) {
    const pending = inspectInvoicePdf(file, ocr).catch((error) => { invoiceReadCache.delete(file); throw error; });
    invoiceReadCache.set(file, pending);
  }
  return invoiceReadCache.get(file);
}

async function inspectInvoicePdf(file, sharedOcr, dateOnly = false) {
  const ocr = sharedOcr || {};
  const task = window.pdfjsLib.getDocument({ data: await file.arrayBuffer() });
  try {
    const pdf = await task.promise;
    const pages = [];
    const dates = new Set();
    const firstPage = await pdf.getPage(1);
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = i === 1 ? firstPage : await pdf.getPage(i);
      const { items: tokens } = await page.getTextContent();
      const flow = tokens.map((token) => token.str || "").join(" ");
      const visualLines = invoiceVisualLines(tokens);
      pages.push({ flow, visualLines });
      for (const date of [...invoiceDateCandidates(flow), ...visualLines.flatMap(invoiceDateCandidates)]) dates.add(date);
    }
    const flowText = pages.map((page) => page.flow).join("\n");
    const visualText = pages.flatMap((page) => page.visualLines).join("\n");
    let amount = dateOnly ? 0 : findInvoiceTotalAmount(flowText) || findInvoiceTotalAmount(visualText);
    let ocrText = "";
    if ((!dates.size || (!dateOnly && !amount)) && window.Tesseract) {
      try {
        const fallback = await readInvoiceOcr(firstPage, ocr, !dates.size, !dateOnly && !amount);
        fallback.dates.forEach((date) => dates.add(date));
        amount ||= fallback.amount;
        ocrText = fallback.text;
      } catch (error) { console.warn("发票 OCR 回退未完成", error); }
    }
    const date = dates.size === 1 ? [...dates][0] : "";
    if (dateOnly) return { date };
    const compact = (flowText || ocrText).replace(/[\s\u3000]+/g, "");
    const product = compact.match(/[*＊]([^*＊\d]{1,24})[*＊]([\p{Script=Han}A-Za-z（）()·]{2,30})/u);
    const seller = compact.match(/销[售方]{1,2}(?:信息)?[:：]?名称[:：]?([^:：]{2,55}?)(?=统一社会信用代码|纳税人识别号)/)?.[1] || "";
    const description = product?.[2] || seller || file.name.replace(/\.pdf$/i, "");
    const category = invoiceCategory([product?.[1], product?.[2], seller, file.name], `${flowText}\n${ocrText}\n${visualText}`);
    return { amount: amount ? amount.toFixed(2) : "", date, description, category };
  } finally {
    await task.destroy();
    if (!sharedOcr) await disposeInvoiceOcr(ocr);
  }
}

function invoiceVisualLines(tokens) {
  const entries = tokens.filter((token) => token.str?.trim() && token.transform).sort((a, b) => b.transform[5] - a.transform[5]);
  const lines = [];
  for (const entry of entries) {
    const y = entry.transform[5], height = entry.height || 8;
    let line = lines[lines.length - 1];
    if (!line || Math.abs(line.y - y) > Math.min(6, Math.max(2.5, height * .42))) {
      line = { y, entries: [] };
      lines.push(line);
    }
    line.entries.push(entry);
  }
  return lines.map((line) => line.entries.sort((a, b) => a.transform[4] - b.transform[4]).map((entry) => entry.str).join(" "));
}

async function disposeInvoiceOcr(ocr) {
  if (ocr.worker) await ocr.worker.terminate().catch(console.warn);
}

async function readInvoiceOcr(page, ocr, needDate, needAmount) {
  const viewport = page.getViewport({ scale: 1 });
  const scaled = page.getViewport({ scale: Math.min(3.5, 2200 / viewport.width, 3000 / viewport.height) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(scaled.width);
  canvas.height = Math.ceil(scaled.height);
  await page.render({ canvasContext: canvas.getContext("2d"), viewport: scaled }).promise;
  const recognize = async (image) => {
    enhanceCanvas(image);
    const blob = await canvasToBlob(image, new Blob());
    if (!Tesseract.createWorker) return (await Tesseract.recognize(blob, "chi_sim+eng")).data.text || "";
    ocr.worker ||= await Tesseract.createWorker("chi_sim+eng");
    return (await ocr.worker.recognize(blob)).data.text || "";
  };
  let text = await recognize(needAmount ? canvas : cropCanvas(canvas, 0, 0, canvas.width, canvas.height * .48));
  let dates = needDate ? invoiceDateCandidates(text) : [];
  let amount = needAmount ? findInvoiceTotalAmount(text) : 0;
  if (needDate && !dates.length && !needAmount) {
    text = await recognize(canvas);
    dates = invoiceDateCandidates(text);
  }
  if (needAmount && !amount) {
    const regions = [[.67,.69,.20,.10], [.60,.68,.30,.12], [.35,.49,.61,.2], [.12,.28,.76,.42]];
    for (const [x, y, w, h] of regions) {
      amount = findInvoiceTotalAmount(await recognize(cropCanvas(canvas, canvas.width * x, canvas.height * y, canvas.width * w, canvas.height * h)));
      if (amount) break;
    }
  }
  return { dates, amount, text };
}

function applyInvoiceMetadata(item, entry, { category = true } = {}) {
  if (category && !item.expenseEdited && ["机票费", "闪送费", "快递费", "租车费"].includes(entry.category?.type)) {
    // Only fill an unclassified row; keep an established classification.
    if (item.category === "其他费用" && item.type === "其他费用") Object.assign(item, entry.category);
  }
  if (item.date || item.dateEdited || !entry.date || invoiceEntries(item).length !== 1) return false;
  item.date = entry.date;
  item.dateSource = "invoice";
  return true;
}

function setInvoiceDateRepairStatus(message) { $("#invoiceDateRepairStatus").textContent = message; }

async function repairInvoiceDates() {
  if (invoiceDateRepairRunning || invoiceUploadRunning || restoringDraft || !batchReady) return;
  if (!window.pdfjsLib) return setInvoiceDateRepairStatus("PDF 解析组件尚未加载，请刷新后重试。");
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
  const rows = items;
  const batchId = currentBatchId;
  const missing = rows.filter((row) => !row.date && !row.dateEdited && invoiceEntries(row).length);
  const ready = missing.filter((row) => invoiceEntries(row).length === 1 && invoiceEntries(row)[0].file);
  if (!ready.length) return setInvoiceDateRepairStatus(missing.length ? "没有可补日期的 PDF。请先重连发票文件夹或重传原 PDF；一行多票请手动核对日期。" : "没有需要从发票补日期的明细。已有日期和手动清空的日期不会改动。");
  const button = $("#repairInvoiceDatesBtn"), ocr = {}, found = [];
  invoiceDateRepairRunning = button.disabled = true;
  try {
    for (const [index, row] of ready.entries()) {
      if (items !== rows || currentBatchId !== batchId || restoringDraft) return;
      const file = invoiceEntries(row)[0]?.file;
      if (!file) continue;
      setInvoiceDateRepairStatus(`正在补开票日期 ${index + 1}/${ready.length}：${file.name}`);
      try {
        const result = await (invoiceReadCache.get(file) || inspectInvoicePdf(file, ocr, true));
        found.push({ row, file, date: result.date });
      } catch (error) { console.warn("发票日期读取失败", error); }
    }
    if (items !== rows || currentBatchId !== batchId || restoringDraft) return;
    let count = 0;
    for (const { row, file, date } of found) {
      if (invoiceEntries(row)[0]?.file === file && applyInvoiceMetadata(row, { date }, { category: false })) count += 1;
    }
    if (count) { renderAll(); markDirtyAndSave(); }
    setInvoiceDateRepairStatus(`已补齐 ${count} 条开票日期；${missing.length - count} 条仍待核对。已有日期未改动。`);
  } finally {
    invoiceDateRepairRunning = button.disabled = false;
    await disposeInvoiceOcr(ocr);
  }
}

function addInvoiceDetail(entry) {
  const item = { id: crypto.randomUUID(), sortOrder: nextSortOrder(), fileName: "", imageUrl: "", screenshotPreviewUrl: "",
    rawText: `由发票 PDF 生成：${entry.file.name}`, date: entry.date, ...entry.category, amount: entry.amount,
    screenshotAmount: "", description: entry.description, invoiceFiles: [], invoiceLink: "", invoice: "有票", source: "invoice-pdf" };
  if (entry.date) item.dateSource = "invoice";
  addInvoiceToItem(item, entry.file, entry.amount);
  items.push(item);
}

function confirmNewInvoiceDetails(entries) {
  const dialog = $("#invoiceConfirmDialog");
  const list = $("#invoiceConfirmList");
  const form = dialog.querySelector("form");
  const submit = $("#invoiceConfirmSubmit");
  $("#invoiceConfirmSummary").textContent = `${entries.length} 份发票未能自动匹配。勾选要新建明细的发票；不确定的可以先跳过。`;
  list.innerHTML = entries.map((entry, index) => `<label class="invoice-confirm-entry"><input type="checkbox" value="${index}"><span><strong>${escapeHtml(entry.file.name)}</strong><small>${escapeHtml(entry.reason)} · ${entry.amount ? `¥${escapeHtml(entry.amount)}` : '金额待填写'}${entry.date ? ` · 开票日期 ${escapeHtml(entry.date)}` : ''}</small></span></label>`).join("");
  const selection = () => Array.from(list.querySelectorAll("input:checked"), (input) => entries[Number(input.value)]);
  const refresh = () => { const count = selection().length; submit.disabled = !count; submit.textContent = count ? `新增 ${count} 条明细` : "新增所选明细"; };
  const selectAll = () => { list.querySelectorAll("input").forEach((input) => { input.checked = true; }); refresh(); };
  return new Promise((resolve) => {
    list.addEventListener("change", refresh);
    $("#invoiceSelectAll").addEventListener("click", selectAll);
    dialog.addEventListener("close", () => {
      const selected = dialog.returnValue === "create" ? selection() : [];
      list.removeEventListener("change", refresh);
      $("#invoiceSelectAll").removeEventListener("click", selectAll);
      form.reset();
      list.replaceChildren();
      resolve(selected);
    }, { once: true });
    dialog.returnValue = "skip";
    refresh();
    dialog.showModal();
  });
}

function addManualItem() {
  items.push({
    id: crypto.randomUUID(),
    sortOrder: nextSortOrder(),
    fileName: "手动新增",
    imageUrl: "",
    screenshotPreviewUrl: "",
    rawText: "手动新增明细，无 OCR 原文。",
    date: new Date().toISOString().slice(0, 10),
    category: "其他费用",
    type: "其他费用",
    amount: "",
    screenshotAmount: "",
    description: "",
    invoiceFileName: "",
    invoiceFile: null,
    invoiceFileUrl: "",
    invoiceLink: "",
    invoiceAmount: "",
    invoice: "待补",
  });
  setStatus("已新增一条手动明细，可直接填写。");
  markDirtyAndSave();
  renderAll();
}


function parsePaymentText(text, fileName) {
  const compact = normalizeText(`${text}\n${fileName}`);
  const description = guessProductName(getUsefulTextLines(text));
  const cat = guessCategory(`${compact} ${normalizeText(description)}`);
  return { date: guessDate(compact), category: cat.category, type: cat.type, amount: guessAnyPaymentAmount(text, fileName), description, invoice: "待补" };
}

function guessAnyPaymentAmount(text, fileName = "") {
  const payment = findPrimaryPaymentAmount(text);
  const refund = findRefundAmount(text);
  if (payment) return Math.max(0, payment - refund).toFixed(2);
  return guessAmount(normalizeText(`${text}\n${fileName}`)) || guessAmountFallback(text) || guessAmountFallback(fileName);
}

function explainPaymentAmount(text) {
  const payment = findPrimaryPaymentAmount(text);
  const refund = findRefundAmount(text);
  return payment ? `主金额 ${payment.toFixed(2)}${refund ? ` - 退款 ${refund.toFixed(2)}` : ""}` : "未提取到主金额";
}

function findPrimaryPaymentAmount(text) {
  const lines = String(text || "").split(/\n+/).map(normalizeText).filter(Boolean);
  const marked = findMarkedAmount(lines);
  if (marked) return marked;
  const visual = findVisualAmount(lines, text);
  if (visual) return visual;
  const candidates = [];
  lines.forEach((line, index) => {
    const matches = [...line.matchAll(/(?:^|[^\d])([-+一ー−﹣－—–]?\s*\d{1,6}\s*[.,]\s*\d{1,2})(?=\D|$)/g)];
    for (const match of matches) {
      const raw = normalizeText(match[1]).replace(/\s+/g, "").replace(/[一ー−﹣－—–]/g, "-");
      const amount = normalizeAmount(raw);
      if (!amount) continue;
      let score = 0;
      if (/^-/.test(raw)) score += 200;
      if (line.length <= 16) score += 80;
      if (index < 8) score += 60;
      if (/退款|已退款|退回/.test(line)) score -= 500;
      if (/支付时间|交易单号|商户单号|订单|条形码|二维码/.test(line)) score -= 200;
      if (/支付成功|交易成功|当前状态/.test(lines.slice(index, index + 5).join(" "))) score += 30;
      candidates.push({ amount, score, index });
    }
  });
  if (!candidates.length) return 0;
  candidates.sort((a, b) => b.score - a.score || a.index - b.index || b.amount - a.amount);
  return candidates[0].amount;
}

function findVisualAmount(lines, rawText = "") {
  for (const line of lines) {
    const match = line.match(/__visual_amount__\s*(\d{1,6}(?:[.,]\d{1,2})?)/);
    const amount = normalizeAmount(match && match[1]);
    if (!amount) continue;
    const context = normalizeText(rawText).slice(0, 600);
    const markedText = amountMarkedText(rawText);
    const markedAmounts = [...markedText.matchAll(/[-+¥￥]?\s*\d{1,6}(?:[.,]\d{1,2})?/g)].map((entry) => normalizeAmount(entry[0])).filter(Boolean);
    if (markedAmounts.some((entry) => Math.abs(entry - amount) < .01)) return amount;
    if ((/[-−﹣－—–]\s*[¥￥]?\s*\d/.test(context) || /支付成功|交易成功|当前状态|付款|支付/.test(context)) && !markedAmounts.length) return amount;
  }
  return 0;
}

function amountMarkedText(rawText) {
  return String(rawText || "")
    .split(/__main_amount_region__|__lower_main_amount_region__|__top_amount_region__|__middle_amount_region__|__amount_region__|__upper_region__/i)
    .slice(1)
    .join(" ");
}

function extractLargestVisualAmount(data) {
  const parts = [...(data?.lines || []), ...(data?.words || [])];
  const candidates = [];
  for (const part of parts) {
    const text = normalizeText(part.text || "")
      .replace(/(^|\s)([-+])\s+(\d)/g, "$1$2$3")
      .replace(/(\d)\s*([.,])\s*(\d{1,2})(?=\D|$)/g, "$1.$3");
    const match = text.match(/[-+]?\d{1,6}[.,]\d{1,2}/);
    const amount = normalizeAmount(match && match[0]);
    if (!amount) continue;
    const box = part.bbox || {};
    const width = Math.max(1, Number(box.x1 || 0) - Number(box.x0 || 0));
    const height = Math.max(1, Number(box.y1 || 0) - Number(box.y0 || 0));
    let score = width * height;
    if (/^[-+]/.test(match[0])) score *= 1.8;
    if (/退款|订单|单号|时间|日期/.test(text)) score *= 0.2;
    candidates.push({ amount, score });
  }
  if (!candidates.length) {
    const fallback = findBestDecimalAmount(data?.text || "", true);
    return fallback ? fallback.toFixed(2) : "";
  }
  candidates.sort((a, b) => b.score - a.score || b.amount - a.amount);
  return candidates[0].amount.toFixed(2);
}

function collectAmountPreviewCandidates(regions) {
  return regions.flatMap((region) => amountBoxCandidates(region.data, region.offset, region.priority));
}

function selectBestAmountPreviewBox(candidates, targetAmount, ocrWidth, ocrHeight) {
  candidates = [...(candidates || [])];
  const target = normalizeAmount(targetAmount);
  if (!target && ocrWidth && ocrHeight) return fallbackMainAmountBox(ocrWidth, ocrHeight);
  let hasTargetCandidate = false;
  if (target) candidates.forEach((candidate) => { if (Math.abs(candidate.amount - target) < .01) { candidate.score *= 8; hasTargetCandidate = true; } });
  candidates.sort((a, b) => b.score - a.score);
  if (target && !hasTargetCandidate && ocrWidth && ocrHeight) return fallbackMainAmountBox(ocrWidth, ocrHeight);
  return candidates[0] || null;
}

function fallbackMainAmountBox(ocrWidth, ocrHeight) {
  if (ocrWidth / Math.max(1, ocrHeight) >= 2.25) return { x: ocrWidth * .66, y: ocrHeight * .16, width: ocrWidth * .30, height: ocrHeight * .50, amount: 0, score: 0, preferredCrop: true };
  return { x: ocrWidth * .23, y: ocrHeight * .255, width: ocrWidth * .54, height: ocrHeight * .18, amount: 0, score: 0, preferredCrop: true };
}

function amountBoxCandidates(data, offset = { x: 0, y: 0 }, priority = 1) {
  const parts = [...(data?.words || []), ...(data?.lines || [])];
  const candidates = [];
  for (const part of parts) {
    const text = normalizeText(part.text || "").replace(/(^|\s)([-+])\s+(\d)/g, "$1$2$3").replace(/(\d)\s*([.,])\s*(\d{1,2})(?=\D|$)/g, "$1.$3");
    if (!/\d/.test(text) || /\d{1,2}\s*[:：]\s*\d{1,2}/.test(text) || /20\d{2}/.test(text) || /\d{8,}/.test(text)) continue;
    const match = text.match(/[-+¥￥]?\s*\d{1,6}(?:[.,]\d{1,2})?/);
    const amount = normalizeAmount(match && match[0]);
    if (!amount || amount < 1) continue;
    const box = part.bbox || {};
    const localX = Number(box.x0 || 0);
    const localY = Number(box.y0 || 0);
    const x = localX + Number(offset.x || 0);
    const y = localY + Number(offset.y || 0);
    const width = Math.max(1, Number(box.x1 || 0) - localX);
    const height = Math.max(1, Number(box.y1 || 0) - localY);
    let score = width * height * priority;
    if (/[.,]\d{1,2}/.test(match[0])) score *= 2;
    if (/[-+¥￥]/.test(match[0])) score *= 1.4;
    if (amount >= 10) score *= 1.2;
    if (/订单|单号|时间|日期|余额|积分|卡号/.test(text)) score *= .25;
    candidates.push({ x, y, width, height, amount, score });
  }
  return candidates;
}

function bestVisualAmount(values) {
  const amount = values.map(normalizeAmount).find((value) => value >= 2);
  return amount ? amount.toFixed(2) : "";
}

function findMarkedAmount(lines) {
  const markerIndexes = lines
    .map((line, index) => (/__main_amount_region__|__lower_main_amount_region__|__top_amount_region__|__middle_amount_region__|__amount_region__/.test(line) ? index : -1))
    .filter((index) => index >= 0);
  for (const markerIndex of markerIndexes) {
    const nearby = lines.slice(markerIndex + 1, markerIndex + 8).join(" ");
    const amount = findBestDecimalAmount(nearby, true);
    if (amount) return amount;
  }
  return 0;
}

function findBestDecimalAmount(text, preferSigned = false) {
  const normalized = normalizeText(text)
    .replace(/(^|\s)([-+])\s+(\d)/g, "$1$2$3")
    .replace(/(^|\s)([-+])\s*(\d{1,6})\s*([.,])\s*(\d{1,2})(?=\D|$)/g, "$1$2$3.$5")
    .replace(/(\d)\s*([.,])\s*(\d{1,2})(?=\D|$)/g, "$1.$3");
  const candidates = [];
  for (const match of normalized.matchAll(/(?:^|[^\d])([-+]?\d{1,6}[.,]\d{1,2})(?=\D|$)/g)) {
    const raw = match[1];
    const amount = normalizeAmount(raw);
    if (!amount || amount < 2) continue;
    let score = 0;
    if (/^[-+]/.test(raw)) score += preferSigned ? 100 : 30;
    if (amount >= 1 && amount < 10000) score += 20;
    candidates.push({ amount, score });
  }
  if (!candidates.length) return 0;
  candidates.sort((a, b) => b.score - a.score || b.amount - a.amount);
  return candidates[0].amount;
}

function findRefundAmount(text) {
  const normalized = normalizeText(text)
    .replace(/__amount_region__[\s\S]*?__middle_amount_region__/g, " ")
    .replace(/__middle_amount_region__[\s\S]*?__upper_region__/g, " ")
    .replace(/[>›》]/g, " ")
    .replace(/[¥￥y]\s*(?=\d)/g, "¥")
    .replace(/(\d)\s*([.,])\s*(\d{1,2})(?=\D|$)/g, "$1.$3");
  const refunds = [];
  const patterns = [
    /(?:已退款|退款|退回)[^\d¥]{0,40}¥?\s*(\d{1,6}(?:[.,]\d{1,2})?)/g,
    /¥\s*(\d{1,6}(?:[.,]\d{1,2})?)[^\n]{0,40}(?:已退款|退款|退回)/g,
    /(?:退款记录|当前状态)[^\n]{0,80}(?:已退款|退款|退回)[^\d¥]{0,40}¥?\s*(\d{1,6}(?:[.,]\d{1,2})?)/g,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(normalized))) {
      const amount = normalizeAmount(match[1]);
      if (amount) refunds.push(amount);
    }
  }
  if (!refunds.length) {
    for (const match of normalized.matchAll(/(?:退款记录|已退款|退款|退回)[\s\S]{0,120}/g)) {
      const amount = findBestDecimalAmount(match[0], false);
      if (amount) refunds.push(amount);
    }
  }
  return [...new Set(refunds.map((amount) => amount.toFixed(2)))].reduce((sum, amount) => sum + Number(amount), 0);
}

function guessAmount(text) {
  const normalized = text.replace(/(^|\s)([-+])\s+(\d)/g, "$1$2$3").replace(/(^|\s)([-+])\s*(\d{1,6})\s*([.,])\s*(\d{1,2})(?=\D|$)/g, "$1$2$3.$5").replace(/(\d)[oO](?=\d|\s|$)/g, "$10").replace(/(\d)\s*([.,])\s*(\d{1,2})(?=\D|$)/g, "$1.$3");
  const patterns = [/(?:支付|付款|实付|消费|支出|金额|合计|总额|账单)\s*[:：]?\s*(?:¥|￥)?\s*([-+]?\d{1,6}(?:,\d{3})*(?:[.,]\d{1,2})?)/gi, /(?:¥|￥)\s*([-+]?\d{1,6}(?:,\d{3})*(?:[.,]\d{1,2})?)/gi, /(?:^|[^\d])([-+]\d{1,6}[.,]\d{1,2})(?=\D|$)/g];
  const candidates = [];
  for (let priority = 0; priority < patterns.length; priority += 1) {
    let match;
    while ((match = patterns[priority].exec(normalized))) {
      const amount = normalizeAmount(match[1]);
      if (amount) candidates.push({ amount, priority });
    }
  }
  if (!candidates.length) return "";
  candidates.sort((a, b) => a.priority - b.priority || b.amount - a.amount);
  return candidates[0].amount.toFixed(2);
}

function guessAmountFallback(rawText) {
  const candidates = [];
  String(rawText || "").split(/\n+/).map(normalizeText).forEach((line, index) => {
    const normalized = line.replace(/(\d)\s*([.,])\s*(\d{1,2})(?=\D|$)/g, "$1.$3");
    for (const match of normalized.matchAll(/(?:^|[^\d])([¥￥]?\s*[-+]?\s*\d{1,6}(?:,\d{3})*(?:[.,]\d{1,2})?)(?=\D|$)/g)) {
      const raw = match[1].replace(/[¥￥\s]/g, "");
      const amount = normalizeAmount(raw);
      if (!amount) continue;
      let score = 0;
      if (/^[-+]/.test(raw)) score += 100;
      if (/[¥￥元圆块]|支付|付款|实付|消费|支出|金额|合计|总额|交易成功|支付成功/.test(normalized)) score += 70;
      if (normalized.length <= 18) score += 40;
      score -= index;
      candidates.push({ amount, score });
    }
  });
  if (!candidates.length) return "";
  candidates.sort((a, b) => b.score - a.score || b.amount - a.amount);
  return candidates[0].amount.toFixed(2);
}

function normalizeText(value) { return String(value || "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/[，。；：]/g, " ").replace(/[−﹣－—–]/g, "-").replace(/[一ー](?=\s*\d{1,6}[,.]\d{1,2})/g, "-").replace(/[￥]/g, "¥").replace(/[oO](?=\d|\s|$)/g, "0").replace(/\s+/g, " ").toLowerCase(); }
function normalizeAmount(value) { const amount = Number(String(value || "").replace(/,/g, "").replace(/^[-+]/, "").replace(/\s/g, "")); return Number.isFinite(amount) && amount > 0 && amount < 1000000 ? amount : 0; }
function guessDate(text) {
  const currentYear = new Date().getFullYear();
  const normalized = normalizeText(text)
    .replace(/([年月日])\s+/g, "$1")
    .replace(/\s+([年月日])/g, "$1")
    .replace(/(\d)\s+([-/.:：年月日])\s+(\d)/g, "$1$2$3")
    .replace(/(\d)\s+(\d)(?=\s*(?:年|月|日|[-/.]))/g, "$1$2");
  const candidates = [];
  const patterns = [
    /(20\d{2})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*(?:日)?(?:\s+\d{1,2}\s*[:：]\s*\d{1,2}(?:\s*[:：]\s*\d{1,2})?)?/g,
    /(?<!\d)(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*(?:日)?(?:\s+\d{1,2}\s*[:：]\s*\d{1,2}(?:\s*[:：]\s*\d{1,2})?)?/g,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(normalized))) {
      const hasYear = match.length > 3 && /^20\d{2}$/.test(match[1]);
      const year = hasYear ? Number(match[1]) : currentYear;
      const month = Number(hasYear ? match[2] : match[1]);
      const day = Number(hasYear ? match[3] : match[2]);
      const value = normalizePaymentDateParts(year, month, day, hasYear);
      if (!value) continue;
      const windowText = normalized.slice(Math.max(0, match.index - 48), match.index + match[0].length + 48);
      let score = 0;
      if (/支付时间|交易时间|付款时间|完成时间|创建时间|下单时间|消费时间/.test(windowText)) score += 160;
      if (isInsideMarkedSection(normalized, match.index, "__date_region__")) score += 140;
      if (hasYear) score += 30;
      if (/\d{1,2}\s*[:：]\s*\d{1,2}/.test(match[0])) score += 20;
      if (/发票|开票|账单周期|有效期|订单|单号|商户号|条形码|二维码/.test(windowText)) score -= 180;
      if (!hasYear && !/支付时间|交易时间|付款时间|完成时间|创建时间|下单时间|消费时间/.test(windowText) && !isInsideMarkedSection(normalized, match.index, "__date_region__")) score -= 80;
      candidates.push({ value, score, index: match.index });
    }
  }
  if (!candidates.length) return "";
  candidates.sort((a, b) => b.score - a.score || a.index - b.index);
  return candidates[0].value;
}

function isInsideMarkedSection(text, index, marker) {
  const start = text.lastIndexOf(marker, index);
  if (start < 0) return false;
  const next = text.slice(start + marker.length).search(/__\w+_region__/);
  return next < 0 || start + marker.length + next > index;
}

function normalizePaymentDateParts(year, month, day, hasYear) {
  let value = normalizeDateParts(year, month, day);
  if (!value) return "";
  const parsed = new Date(`${value}T00:00:00`);
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (!hasYear && parsed > tomorrow) value = normalizeDateParts(year - 1, month, day);
  return value;
}

function normalizeDateParts(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return "";
  if (year < 2020 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) return "";
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return "";
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
const airTicketLabel = /机票|航空客票|旅客运输电子客票|航空旅客运输|客票销售|航空运输(?:服务|代理)?|航班号|航程[:：]|air\s*ticket/i;
function guessCategory(text) {
  const compact = String(text || "").replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, "$1").toLowerCase();
  const delivery = categoryRules.slice(0, 3).find((rule) => rule.words.some((word) => compact.includes(word)));
  if (delivery) return { category: delivery.category, type: delivery.type };
  if (airTicketLabel.test(compact)) return { category: "差旅费", type: "机票费" };
  for (const rule of categoryRules.slice(3)) if (rule.words.some((word) => compact.includes(word))) return { category: rule.category, type: rule.type };
  return { category: "其他费用", type: "其他费用" };
}
function invoiceCategory(fields, body) {
  const compact = String(body || "").normalize("NFKC").replace(/\s/g, "");
  const service = guessCategory(fields.slice(0, 2).filter(Boolean).join(" "));
  if (["闪送费", "快递费", "租车费"].includes(service.type)) return service;
  if (airTicketLabel.test(compact) || (/航空公司|航空有限(?:责任)?公司|航空股份有限公司/.test(compact) && /航班|客票|行程单|民航发展基金|机场建设费|燃油附加费/.test(compact))) return { category: "差旅费", type: "机票费" };
  if (service.category !== "其他费用") return service;
  const logistics = compact.match(/闪送服务|快递服务|快件服务|寄递服务|寄件服务|租车服务|汽车租赁|车辆租赁/);
  return guessCategory(logistics?.[0] || fields.slice(2).filter(Boolean).join(" "));
}
function getUsefulTextLines(rawText) { return String(rawText || "").split(/\n+/).map((line) => line.trim().replace(/\s+/g, " ").replace(/([\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])/g, "$1")).filter(Boolean); }
function guessProductName(lines) {
  const stopWords = "商户全称|商户名称|收款机构|收单机构|清算机构|支付方式|交易单号|商户单号|订单号|当前状态|支付时间|退款记录|账单服务|商家小程序|发起群收款|在此商户的交易";
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    const inlineMatch = line.match(new RegExp(`(?:商品说明|商品名称|商品信息|商品|交易说明|订单标题|订单信息|付款给|收款方|店铺|商户)\\s*[:：]?\\s*(.+?)(?=\\s*(?:${stopWords}|$))`));
    const inlineProduct = cleanProductName(inlineMatch && inlineMatch[1]);
    if (inlineProduct) return inlineProduct;

    if (/^(商品说明|商品名称|商品信息|商品|交易说明|订单标题|订单信息|付款给|收款方|店铺|商户)$/.test(line) && lines[index + 1]) {
      const nextProduct = cleanProductName(lines[index + 1].replace(new RegExp(`\\s*(?:${stopWords}).*$`), ""));
      if (nextProduct) return nextProduct;
    }
  }
  return guessProductNameFallback(lines);
}
function guessProductNameFallback(lines) {
  const candidates = [];
  lines.forEach((line, index) => {
    const text = cleanProductName(line);
    if (!text) return;
    let score = 0;
    if (/美团|饿了么|餐饮|饭店|酒店|滴滴|高德|加油|高速|停车|咖啡|便利|超市|商店|收银|付款给|收款方/.test(text)) score += 80;
    if (/商品|服务|客运|餐饮|用车|加油|通行|停车|采购/.test(text)) score += 50;
    if (text.length >= 3 && text.length <= 24) score += 30;
    score -= index;
    candidates.push({ text, score });
  });
  if (!candidates.length) return "";
  candidates.sort((a, b) => b.score - a.score || a.text.length - b.text.length);
  return candidates[0].text;
}
function cleanProductName(value) {
  const text = String(value || "")
    .replace(/([\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])/g, "$1")
    .replace(/([a-zA-Z])\s+(?=[a-zA-Z])/g, "$1")
    .replace(/\b\d{8,}\b/g, "")
    .replace(/[-_ ]?(?:美团|支付宝|微信|花呗|app|App)[-_ ]?\d+.*/g, "")
    .replace(/付秋/g, "付款")
    .replace(/山姆会员商[语启]/g, "山姆会员商店")
    .replace(/团对/g, "团队")
    .replace(/^[：:>＞，。,.\s…]+|[：:>＞，。,.\s…]+$/g, "")
    .trim();
  if (!/[\u4e00-\u9fa5a-zA-Z]{2,}/.test(text)) return "";
  if (/img[_-]?v\d|[0-9a-f]{8}-[0-9a-f]{4}|截图|截屏|screenshot/i.test(text)) return "";
  if (/商户全称|收款机构|收单机构|支付方式|交易单号|商户单号|订单号|当前状态|支付时间|交易时间|付款时间|创建时间|完成时间|退款记录|支付成功|交易成功|待支付|已退款/.test(text)) return "";
  if (/^[-+]?\s*[¥￥]?\s*\d+(?:\.\d{1,2})?\s*(?:元)?$/.test(text)) return "";
  if (/^\d{1,2}[:：]\d{1,2}|20\d{2}[年/-]\d{1,2}/.test(text)) return "";
  return text.slice(0, 40);
}

async function prepareImageForOcr(file) { const bitmap = await createImageBitmap(file); const scale = Math.min(2.5, Math.max(1.4, 1800 / bitmap.width)); const canvas = createScaledCanvas(bitmap, scale); enhanceCanvas(canvas); const box = (x, y, width, height) => ({ x: canvas.width * x, y: canvas.height * y, width: canvas.width * width, height: canvas.height * height }); const mainAmountRegionBox = box(.22, .20, .56, .13); const lowerMainAmountRegionBox = box(.20, .23, .60, .14); const amountRegionBox = box(.10, .12, .80, .28); const topAmountRegionBox = box(.14, .18, .72, .22); const middleRegionBox = box(.12, .24, .76, .30); const upperRegionBox = box(.03, .03, .94, .52); const dateRegionBox = box(.04, .40, .92, .45); return { full: await canvasToBlob(canvas, file), fullWidth: canvas.width, fullHeight: canvas.height, mainAmountRegionBox, lowerMainAmountRegionBox, amountRegionBox, topAmountRegionBox, middleRegionBox, upperRegionBox, dateRegionBox, mainAmountRegion: await canvasToBlob(cropCanvas(canvas, mainAmountRegionBox.x, mainAmountRegionBox.y, mainAmountRegionBox.width, mainAmountRegionBox.height), file), lowerMainAmountRegion: await canvasToBlob(cropCanvas(canvas, lowerMainAmountRegionBox.x, lowerMainAmountRegionBox.y, lowerMainAmountRegionBox.width, lowerMainAmountRegionBox.height), file), amountRegion: await canvasToBlob(cropCanvas(canvas, amountRegionBox.x, amountRegionBox.y, amountRegionBox.width, amountRegionBox.height), file), topAmountRegion: await canvasToBlob(cropCanvas(canvas, topAmountRegionBox.x, topAmountRegionBox.y, topAmountRegionBox.width, topAmountRegionBox.height), file), middleRegion: await canvasToBlob(cropCanvas(canvas, middleRegionBox.x, middleRegionBox.y, middleRegionBox.width, middleRegionBox.height), file), upperRegion: await canvasToBlob(cropCanvas(canvas, upperRegionBox.x, upperRegionBox.y, upperRegionBox.width, upperRegionBox.height), file), dateRegion: await canvasToBlob(cropCanvas(canvas, dateRegionBox.x, dateRegionBox.y, dateRegionBox.width, dateRegionBox.height), file) }; }
function createScaledCanvas(bitmap, scale) { const canvas = document.createElement("canvas"); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale); canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height); return canvas; }
function cropCanvas(sourceCanvas, left, top, width, height) { const canvas = document.createElement("canvas"); canvas.width = Math.round(width); canvas.height = Math.round(height); canvas.getContext("2d").drawImage(sourceCanvas, Math.round(left), Math.round(top), Math.round(width), Math.round(height), 0, 0, canvas.width, canvas.height); return canvas; }
function enhanceCanvas(canvas) { const ctx = canvas.getContext("2d"); const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height); const data = imageData.data; for (let i = 0; i < data.length; i += 4) { const gray = data[i] * .299 + data[i + 1] * .587 + data[i + 2] * .114; const c = Math.max(0, Math.min(255, (gray - 128) * 1.55 + 128)); data[i] = c; data[i + 1] = c; data[i + 2] = c; } ctx.putImageData(imageData, 0, 0); }
function canvasToBlob(canvas, fallback) { return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob || fallback), "image/png")); }

function validInvoiceAmount(amount) { return amount > 0 && amount <= 100000; }
function findInvoiceTotalAmount(text) {
  const t = normalizeInvoiceAmountText(text);
  // Accept a numeric amount only immediately after an explicit total label.
  // Bare 合计、金额 and currency tokens can all refer to tax or net amounts.
  const amount = '[（(]?[）)]?\\s*[:：]?[ \\t]*[¥￥]?[ \\t]*(\\d{1,6}(?:\\.\\d{1,2})?)(?![\\d.,%％])';
  const pick = (pattern) => [...new Set([...t.matchAll(pattern)].map(m => normalizeAmount(m[1])).filter(validInvoiceAmount))];
  const lower = pick(new RegExp('(?:[（(]小写[）)]|合计小写|(?:^|\\s)小写)' + amount, 'g'));
  if (lower.length) return lower.length === 1 ? lower[0] : 0;
  const totals = pick(new RegExp('(?:价税合计|税价合计|消费合计|付款合计|发票金额)' + amount, 'g'));
  if (totals.length) return totals.length === 1 ? totals[0] : 0;
  // PDF text layers can separate both labels from the values. The formal
  // uppercase RMB total is independent evidence; never pick a nearby number.
  if (!/(?:价税合计|税价合计)/.test(t)) return 0;
  const spelled = [...t.matchAll(/([零〇壹贰叁肆伍陆柒捌玖拾佰仟万]+)[圆元](?:整|正|[零〇]?(?:[壹贰叁肆伍陆柒捌玖]角(?:[壹贰叁肆伍陆柒捌玖]分)?|[壹贰叁肆伍陆柒捌玖]分))/g)];
  const digits = '零壹贰叁肆伍陆柒捌玖';
  const values = [...new Set(spelled.map(([full, whole]) => {
    let group = 0, total = 0, digit = 0;
    for (const c of whole.replace(/〇/g, '零')) {
      if (digits.includes(c)) digit = digits.indexOf(c);
      else if (c === '万') { total += (group + digit) * 10000; group = digit = 0; }
      else { group += (digit || 1) * ({拾:10, 佰:100, 仟:1000}[c] || 0); digit = 0; }
    }
    const fraction = unit => { const m = full.match(new RegExp('([壹贰叁肆伍陆柒捌玖])' + unit)); return m ? digits.indexOf(m[1]) : 0; };
    return (Math.round((total + group + digit) * 100) + fraction('角') * 10 + fraction('分')) / 100;
  }).filter(validInvoiceAmount))];
  return values.length === 1 ? values[0] : 0;
}

function normalizeInvoiceAmountText(text) {
  return normalizeText(text)
    .replace(/([\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])/g, "$1")
    .replace(/(\d),(?=\d{3}(?:\D|$))/g, "$1")
    .replace(/([¥￥])\s+(?=\d)/g, "$1")
    .replace(/(\d)\s*([.,])\s*(?=\d)/g, "$1.")
    .replace(/价\s*税\s*合\s*计/g, "价税合计")
    .replace(/消\s*费\s*合\s*计/g, "消费合计")
    .replace(/付\s*款\s*合\s*计/g, "付款合计")
    .replace(/发\s*票\s*金\s*额/g, "发票金额")
    .replace(/小\s*写/g, "小写")
    .replace(/[（(]\s*小写\s*[）)]/g, "（小写）")
    .replace(/(\d)\s*([.,])\s*(\d{2})(?!\d)/g, "$1.$3");
}
function sameAmount(left, right) { return Math.abs(Number(left || 0) - Number(right || 0)) < .01; }
function invoiceEntries(item) { if (Array.isArray(item.invoiceFiles) && item.invoiceFiles.length) return item.invoiceFiles; return item.invoiceFileName ? [{ file: item.invoiceFile || null, name: item.invoiceFileName, url: item.invoiceFileUrl || "", amount: item.invoiceAmount || "" }] : []; }
function syncInvoiceLegacyFields(item) { const first = invoiceEntries(item)[0]; item.invoiceFile = first?.file || null; item.invoiceFileName = invoiceEntries(item).map((entry) => entry.name).filter(Boolean).join("、"); item.invoiceFileUrl = first?.url || ""; item.invoiceAmount = invoiceEntries(item).map((entry) => entry.amount).filter(Boolean).join("、"); }
function normalizedInvoiceName(name) { return String(name || "").trim().toLowerCase(); }
function findInvoiceReuploadTarget(file) { const fileName = normalizedInvoiceName(file?.name); if (!fileName) return null; return items.find((item) => invoiceEntries(item).some((entry) => normalizedInvoiceName(entry.name) === fileName && !entry.url && !entry.file)); }
function replaceInvoiceEntry(item, file, amount = "") { const fileName = normalizedInvoiceName(file?.name); const entries = invoiceEntries(item).filter((entry) => entry.url || entry.file || entry.name); let replaced = false; item.invoiceFiles = entries.map((entry) => { if (!replaced && normalizedInvoiceName(entry.name) === fileName && !entry.url && !entry.file) { replaced = true; return { file, name: file.name, url: URL.createObjectURL(file), amount: amount || entry.amount || "" }; } return entry; }); if (!replaced) item.invoiceFiles.push({ file, name: file.name, url: URL.createObjectURL(file), amount }); syncInvoiceLegacyFields(item); }
function addInvoiceToItem(item, file, amount = "") { const fileName = normalizedInvoiceName(file?.name); if (invoiceEntries(item).some((entry) => normalizedInvoiceName(entry.name) === fileName && !entry.url && !entry.file)) return replaceInvoiceEntry(item, file, amount); item.invoiceFiles = invoiceEntries(item).filter((entry) => entry.url || entry.file || entry.name); item.invoiceFiles.push({ file, name: file.name, url: URL.createObjectURL(file), amount }); syncInvoiceLegacyFields(item); }
function revokeInvoiceUrl(item) { for (const entry of invoiceEntries(item)) if (entry.url) URL.revokeObjectURL(entry.url); if (item.invoiceFileUrl && !invoiceEntries(item).some((entry) => entry.url === item.invoiceFileUrl)) URL.revokeObjectURL(item.invoiceFileUrl); }

function renderAll() { ensureSortOrder(); renderTable(); renderSummary(); renderReportPreview(); }
function markDirtyAndSave() { if (restoringDraft || !batchReady) return; dirty = true; batchVerifiedInfo = null; saveDraft(false); }
function hasDraftableData() { return items.length || $("#projectInput").value.trim() || $("#personInput").value.trim(); }
function draftPayload() { return { version: 2, savedAt: new Date().toISOString(), batchId: currentBatchId || "", batchLabel: currentBatchLabel || "", project: $("#projectInput").value, person: $("#personInput").value, manualSortActive, items: items.map(serializeItemForDraft) }; }
function serializeItemForDraft(item) { return { id: item.id, sortOrder: item.sortOrder || 0, fileName: item.fileName, imageUrl: isDataUrl(item.imageUrl) ? item.imageUrl : "", screenshotPreviewUrl: isDataUrl(item.screenshotPreviewUrl) ? item.screenshotPreviewUrl : "", rawText: item.rawText, date: item.date, dateSource: item.dateSource || "", dateEdited: !!item.dateEdited, expenseEdited: !!item.expenseEdited, category: item.category, type: item.type, amount: item.amount, screenshotAmount: item.screenshotAmount, description: item.description, invoiceFileName: item.invoiceFileName, invoiceFileNames: invoiceEntries(item).map((entry) => entry.name).filter(Boolean), invoiceAmount: item.invoiceAmount, invoiceAmounts: invoiceEntries(item).map((entry) => entry.amount).filter(Boolean), invoiceLink: item.invoiceLink, invoice: item.invoice, source: item.source || "", paidAmount: item.paidAmount || "", refundAmount: item.refundAmount || "" }; }
async function persistDraftWithoutSync() { if (restoringDraft || !batchReady) return; dirty = true; batchVerifiedInfo = null; try { if (!hasDraftableData()) await removeDraftPayload(); else await saveDraftPayload(draftPayload()); } catch (error) { console.error(error); } }
async function saveDraft(showStatus) { if (!batchReady) { if (showStatus) setStatus("当前批次未成功定位，不能写入草稿。"); return; } try { syncTableControlsToItems(); if (!hasDraftableData()) await removeDraftPayload(); else await saveDraftPayload(draftPayload()); if (showStatus) setStatus("已保存当前状态到本机浏览器 IndexedDB。刷新后会自动恢复。"); } catch (error) { console.error(error); if (showStatus) setStatus("保存失败：浏览器 IndexedDB 不可用或存储空间不足。可先导出文件备份。禁用无痕模式后通常可恢复。"); } }
async function restoreDraft(showStatus) { let draft = null; try { draft = await loadDraftPayload(); } catch (error) { console.error(error); if (showStatus) setStatus("草稿读取失败，可能浏览器禁用了本地数据库。"); renderAll(); return; } if (!draft) { if (showStatus) setStatus("没有可恢复的草稿。"); else if (batchLinkExplicit) return showBatchMissing("当前链接对应的批次尚未保存内容"); renderAll(); renderBatchToolbar(); return; } await applyDraftToPage(draft, showStatus, false); }
async function applyDraftToPage(draft, showStatus, fromDirectLink) { try { restoringDraft = true; items.forEach(revokeInvoiceUrl); $("#projectInput").value = draft.project || ""; $("#personInput").value = draft.person || ""; manualSortActive = !!draft.manualSortActive; currentBatchLabel = draft.batchLabel || currentBatchLabel || ""; items = (draft.items || []).map(restoreDraftItem); dirty = false; batchReady = true; renderAll(); if (showStatus) setStatus(`已恢复本机草稿${draft.savedAt ? `（保存于 ${formatDraftTime(draft.savedAt)}）` : ""}。PDF 原文件需重新上传后才能合并导出。`); else setStatus(batchLinkExplicit ? `已按批次定位并回读验证本机草稿${draft.savedAt ? `（保存于 ${formatDraftTime(draft.savedAt)}）` : ""}。PDF 原文件需重传或重连文件夹后才能预览。` : `已自动恢复上次草稿${draft.savedAt ? `（${formatDraftTime(draft.savedAt)}）` : ""}。PDF 原文件需重新上传后才能合并导出。`); const check = await verifySavedPayload(draft, currentBatchId); batchVerifiedInfo = check.ok ? check : null; if (fromDirectLink) renderBatchToolbar(check.ok ? "已按批次定位并回读验证" : "已加载但回读校验异常"); else renderBatchToolbar(); setTimeout(tryReconnectInvoiceFolderOnRestore, 300); } catch (error) { console.error(error); if (showStatus) setStatus("草稿恢复失败，可能已损坏。可清空草稿后重新上传。"); } finally { restoringDraft = false; } }
function restoreDraftItem(item) { const names = Array.isArray(item.invoiceFileNames) && item.invoiceFileNames.length ? item.invoiceFileNames : (item.invoiceFileName ? String(item.invoiceFileName).split("、") : []); const amounts = Array.isArray(item.invoiceAmounts) && item.invoiceAmounts.length ? item.invoiceAmounts : (item.invoiceAmount ? String(item.invoiceAmount).split("、") : []); return { id: item.id || crypto.randomUUID(), sortOrder: Number(item.sortOrder || 0), fileName: item.fileName || "已恢复截图", imageUrl: item.imageUrl || "", screenshotPreviewUrl: item.screenshotPreviewUrl || item.imageUrl || "", rawText: item.rawText || "由本机草稿恢复。", date: item.date || "", dateSource: item.dateSource || "", dateEdited: !!item.dateEdited, expenseEdited: !!item.expenseEdited, category: categories.includes(item.category) ? item.category : "其他费用", type: item.type || "其他费用", amount: item.amount || "", screenshotAmount: item.screenshotAmount || "", description: item.description || "", invoiceFile: null, invoiceFiles: names.map((name, index) => ({ file: null, name, url: "", amount: amounts[index] || "" })), invoiceFileName: names.join("、"), invoiceFileUrl: "", invoiceLink: item.invoiceLink || "", invoiceAmount: amounts.join("、"), invoice: item.invoice || "待补", source: item.source || "", paidAmount: item.paidAmount || "", refundAmount: item.refundAmount || "" }; }
function syncTableControlsToItems() { tableBody.querySelectorAll("[data-id][data-field]").forEach((control) => { const item = items.find((entry) => entry.id === control.dataset.id); if (item) item[control.dataset.field] = control.value; }); }
async function clearDraft() { if (!batchReady) return setStatus("当前批次未成功定位，不能操作草稿。"); const draft = await loadDraftPayload().catch(() => null); if (!draft) return setStatus("当前批次没有已保存的草稿。"); if (!confirm(currentBatchId ? "确认清空当前独立批次的草稿吗？主草稿和其他批次不受影响。" : "确认清空本机保存的主草稿吗？当前页面数据不会被删除。")) return; await removeDraftPayload(); dirty = false; batchVerifiedInfo = null; setStatus(currentBatchId ? "已清空当前独立批次的草稿。其他批次不受影响。" : "已清空本机主草稿。当前页面数据仍保留。"); renderBatchToolbar(); }
function openDraftDb() { if (!window.indexedDB) return Promise.reject(new Error("IndexedDB unavailable")); if (draftDbPromise) return draftDbPromise; draftDbPromise = new Promise((resolve, reject) => { const request = indexedDB.open(draftDbName, 1); request.onupgradeneeded = () => request.result.createObjectStore(draftStoreName); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error || new Error("IndexedDB open failed")); }); return draftDbPromise; }
async function draftStore(mode, action) { const db = await openDraftDb(); return new Promise((resolve, reject) => { const tx = db.transaction(draftStoreName, mode); const store = tx.objectStore(draftStoreName); const request = action(store); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error || new Error("IndexedDB request failed")); tx.onerror = () => reject(tx.error || new Error("IndexedDB transaction failed")); }); }
function activeDraftKey() { return currentBatchId ? batchDraftPrefix + currentBatchId : legacyDraftKey; }
async function putDraftToKey(key, payload) { await draftStore("readwrite", (store) => store.put(payload, key)); }
async function deleteDraftKey(key) { await draftStore("readwrite", (store) => store.delete(key)); try { localStorage.removeItem(key); } catch {} }
async function getDraftFromKey(key, allowLocalFallback) { let draft = null; try { draft = await draftStore("readonly", (store) => store.get(key)); } catch (error) { console.warn("IndexedDB 草稿读取失败。", error); } if (draft) return draft; if (!allowLocalFallback) return null; let raw = ""; try { raw = localStorage.getItem(key) || ""; } catch {} if (!raw) return null; draft = JSON.parse(raw); try { await putDraftToKey(key, draft); localStorage.removeItem(key); } catch (error) { console.warn("旧草稿迁移到 IndexedDB 失败。", error); } return draft; }
async function saveDraftPayload(payload) { const key = activeDraftKey(); if (currentBatchId) { payload.batchId = currentBatchId; payload.batchLabel = currentBatchLabel || ""; } await putDraftToKey(key, payload); if (!currentBatchId) { try { localStorage.removeItem(draftKey); } catch {} } else { registerBatchInRegistry(currentBatchId, payload); } }
async function loadDraftPayload() { const key = activeDraftKey(); let draft = null; try { draft = await getDraftFromKey(key, !currentBatchId); } catch (error) { console.warn("草稿读取失败。", error); } if (!draft) return null; if (currentBatchId && draft.batchId && draft.batchId !== currentBatchId) return null; return draft; }
async function removeDraftPayload() { const key = activeDraftKey(); try { await deleteDraftKey(key); } catch (error) { console.warn("IndexedDB 草稿删除失败。", error); } if (currentBatchId) { const list = loadBatchRegistry().filter((entry) => entry.id !== currentBatchId); saveBatchRegistry(list); } }
async function saveDraftMeta(key, value) { await draftStore("readwrite", (store) => store.put(value, key)); }
async function loadDraftMeta(key) { try { return await draftStore("readonly", (store) => store.get(key)); } catch { return null; } }
async function removeDraftMeta(key) { try { await draftStore("readwrite", (store) => store.delete(key)); } catch {} }
async function linkInvoiceFolder() { if (!window.showDirectoryPicker) return setStatus("当前浏览器不支持文件夹授权。请使用 Chrome/Edge，或继续手动上传发票 PDF。"); try { const handle = await showDirectoryPicker({ mode: "read" }); await saveDraftMeta(invoiceFolderKey, handle); setStatus("已授权发票文件夹，正在按草稿中的发票名称自动重连 PDF..."); const count = await reconnectInvoicesFromFolder(handle, true); setStatus(count ? `已从授权文件夹重连 ${count} 张发票 PDF，可直接预览和合并导出。` : "已授权文件夹，但未找到与草稿发票名称一致的 PDF。请确认文件名未改动。"); } catch (error) { if (error?.name === "AbortError") return; console.error(error); setStatus("发票文件夹授权失败，请重试或继续手动上传 PDF。"); } }
async function tryReconnectInvoiceFolderOnRestore() { const handle = await loadDraftMeta(invoiceFolderKey); if (!handle || !items.some((item) => invoiceEntries(item).some((entry) => entry.name && !entry.file && !entry.url))) return; const permission = await ensureDirectoryPermission(handle, false); if (permission !== "granted") return setStatus("已恢复草稿。若要自动找回发票 PDF，请点击“重连发票文件夹”并允许访问。"); const count = await reconnectInvoicesFromFolder(handle, false); if (count) setStatus(`已自动从授权文件夹重连 ${count} 张发票 PDF。PDF 可预览并可合并导出。`); }
async function ensureDirectoryPermission(handle, request) { if (!handle?.queryPermission) return "denied"; const opts = { mode: "read" }; let permission = await handle.queryPermission(opts); if (permission !== "granted" && request && handle.requestPermission) permission = await handle.requestPermission(opts); return permission; }
async function reconnectInvoicesFromFolder(handle, requestPermission) { const permission = await ensureDirectoryPermission(handle, requestPermission); if (permission !== "granted") return 0; const needed = collectMissingInvoiceNames(); if (!needed.size) return 0; const files = new Map(); await collectPdfFiles(handle, files, 0); let count = 0; for (const item of items) { const entries = invoiceEntries(item); let changed = false; item.invoiceFiles = entries.map((entry) => { if ((entry.file || entry.url) || !entry.name) return entry; const file = files.get(normalizedInvoiceName(entry.name)); if (!file) return entry; count += 1; changed = true; return { ...entry, file, name: file.name, url: URL.createObjectURL(file) }; }); if (changed) syncInvoiceLegacyFields(item); } if (count) { markDirtyAndSave(); renderAll(); } return count; }
function collectMissingInvoiceNames() { const names = new Set(); for (const item of items) for (const entry of invoiceEntries(item)) if (entry.name && !entry.file && !entry.url) names.add(normalizedInvoiceName(entry.name)); return names; }
async function collectPdfFiles(dirHandle, files, depth) { if (depth > 3 || !dirHandle?.values) return; for await (const handle of dirHandle.values()) { if (handle.kind === "file" && /\.pdf$/i.test(handle.name)) { files.set(normalizedInvoiceName(handle.name), await handle.getFile()); } else if (handle.kind === "directory") { await collectPdfFiles(handle, files, depth + 1); } } }
function isDataUrl(value) { return /^data:image\//.test(String(value || "")); }
function formatDraftTime(value) { const date = new Date(value); return Number.isFinite(date.getTime()) ? date.toLocaleString("zh-CN", { hour12: false }) : value; }
function newBatchId() { return "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function buildBatchUrl(batchId) { return `${location.origin}${location.pathname}?batch=${encodeURIComponent(batchId || "main")}`; }
function loadBatchRegistry() { try { const list = JSON.parse(localStorage.getItem(batchRegistryKey) || "[]"); return Array.isArray(list) ? list.filter((entry) => entry && typeof entry.id === "string") : []; } catch { return []; } }
function saveBatchRegistry(list) { try { localStorage.setItem(batchRegistryKey, JSON.stringify(list.slice(0, 40))); } catch {} }
function registerBatchInRegistry(id, payload) { const list = loadBatchRegistry().filter((entry) => entry.id !== id); const rows = payload.items || []; const total = rows.reduce((sum, item) => sum + Number(item.amount || 0), 0); list.unshift({ id, label: payload.batchLabel || currentBatchLabel || "独立批次", count: rows.length, total: Number(total.toFixed(2)), savedAt: payload.savedAt || new Date().toISOString(), updatedAt: Date.now() }); saveBatchRegistry(list); }
function draftDigest(payload) { return (payload.items || []).map((item) => [item.id || "", item.date || "", Number(item.amount || 0).toFixed(2), item.category || "", item.type || "", item.description || "", item.invoiceFileName || "", item.invoiceAmount || "", item.fileName || ""].join("\u0001")).sort(); }
async function verifySavedPayload(expected, batchId) { const key = batchId ? batchDraftPrefix + batchId : legacyDraftKey; let stored = null; try { stored = await draftStore("readonly", (store) => store.get(key)); } catch (error) { return { ok: false, reason: "IndexedDB 读取失败" }; } if (!stored) return { ok: false, reason: "未读到已保存记录" }; if ((stored.batchId || "") !== (batchId || "")) return { ok: false, reason: "批次标识不一致" }; const expectedDigest = draftDigest(expected); const storedDigest = draftDigest(stored); if (JSON.stringify(expectedDigest) !== JSON.stringify(storedDigest)) return { ok: false, reason: "明细/金额/发票映射不一致" }; const rows = stored.items || []; return { ok: true, batchId: batchId || "main", count: rows.length, total: rows.reduce((sum, item) => sum + Number(item.amount || 0), 0), savedAt: stored.savedAt || "" }; }
function updateBatchProof(check, label) { const el = $("#batchProof"); if (!el) return; if (!check || !check.ok) { el.innerHTML = `版本 ${escapeHtml(APP_VERSION)} · 草稿只保存在当前浏览器 IndexedDB（仅同一浏览器可打开）。点击“复制本批次直达链接”前会先回读验证。`; return; } el.innerHTML = `版本 ${escapeHtml(APP_VERSION)} · ${escapeHtml(label || "已回读验证")}：<strong>${check.count} 条 / 合计 ${Number(check.total).toFixed(2)} 元</strong>${check.savedAt ? ` / 保存于 ${escapeHtml(formatDraftTime(check.savedAt))}` : ""}。草稿只保存在当前浏览器 IndexedDB（仅同一浏览器可打开）；直达链接仅含匿名批次号，不含任何票据信息，换浏览器/设备无法打开。`; }
function renderBatchToolbar() { if (!$("#batchPanel")) return; const nameEl = $("#batchNameLabel"); if (nameEl) nameEl.textContent = batchReady ? (currentBatchId ? `${currentBatchLabel || "独立批次"}（批次号 ${currentBatchId}）` : "主草稿（旧版固定草稿）") : "未找到请求的批次"; const select = $("#batchSwitchSelect"); if (select) { const list = loadBatchRegistry(); const entries = [{ id: "main", label: "主草稿（兼容旧版）" }, ...list.filter((entry) => entry.id !== currentBatchId || true)]; if (currentBatchId && !entries.some((entry) => entry.id === currentBatchId)) entries.push({ id: currentBatchId, label: currentBatchLabel || "当前批次" }); select.innerHTML = entries.map((entry) => `<option value="${escapeHtml(entry.id)}">${escapeHtml(entry.label || "独立批次")}${entry.count !== undefined ? ` · ${entry.count}条` : ""}</option>`).join(""); select.value = currentBatchId || "main"; } const btn = $("#copyBatchLinkBtn"); if (btn) btn.disabled = !batchReady; updateBatchProof(batchVerifiedInfo, batchVerifiedInfo ? (batchLinkExplicit ? "已按批次定位并回读验证" : "已回读验证") : ""); document.body.dataset.batchState = batchReady ? "ready" : "missing"; document.body.dataset.batchId = currentBatchId || "main"; document.body.dataset.appVersion = APP_VERSION; }
function showBatchMissing(reason) { batchReady = false; items.forEach(revokeInvoiceUrl); items = []; $("#projectInput").value = ""; $("#personInput").value = ""; document.body.classList.add("batch-blocked"); document.body.dataset.batchState = "missing"; renderAll(); renderBatchToolbar(); const modal = $("#batchMissingDialog"); if (modal) { const requested = batchLinkExplicit ? (new URLSearchParams(location.search).get("batch") || "(空)") : "(无)"; const msg = $("#batchMissingMessage"); if (msg) msg.textContent = `未找到该批次草稿（${reason || "记录不存在"}）。请求批次：${requested}。草稿只保存在当前浏览器 IndexedDB；换浏览器、换设备、隐私模式、清理浏览器数据或更换浏览器资料后无法打开。为避免显示空页或误开其他批次，已停止加载。`; modal.hidden = false; document.body.dataset.batchMissing = "1"; } setStatus(`未找到请求的批次草稿：${reason || "记录不存在"}。未加载其他批次，避免误开或覆盖。`); }
async function initBatchStateAndRestore() {
  document.body.dataset.appVersion = APP_VERSION;
  const params = new URLSearchParams(location.search);
  const rawParam = params.get("batch");
  batchLinkExplicit = rawParam !== null;
  if (batchLinkExplicit) {
    const requested = String(rawParam || "").trim();
    if (!requested) return showBatchMissing("批次号为空");
    if (requested !== "main" && !/^[A-Za-z0-9_-]{6,64}$/.test(requested)) return showBatchMissing("批次号格式无效");
    currentBatchId = requested === "main" ? "" : requested;
    let draft = null;
    try { draft = await getDraftFromKey(activeDraftKey(), requested === "main"); } catch (error) { console.error(error); }
    if (!draft) return showBatchMissing(requested === "main" ? "当前浏览器没有主草稿记录" : "当前浏览器没有该批次记录");
    if (currentBatchId && draft.batchId && draft.batchId !== currentBatchId) return showBatchMissing("记录批次号与请求不一致");
    try { const rec = JSON.parse(localStorage.getItem(originTabStorageKey) || "null"); if (rec && rec.batch === requested && Date.now() - rec.ts < 10 * 60 * 1000 && rec.id) originTabId = rec.id; } catch {}
    await applyDraftToPage(draft, false, true);
    return;
  }
  let draft = null;
  try { draft = await getDraftFromKey(legacyDraftKey, true); } catch (error) { console.error(error); }
  if (draft) await applyDraftToPage(draft, false, false); else { renderAll(); renderBatchToolbar(); }
}
async function switchBatch(targetId) { try { if (batchReady) await saveDraft(false); } catch {} location.href = buildBatchUrl(targetId === "main" ? "main" : targetId); }
async function createNewBatch() { if (batchReady) { try { await saveDraft(false); } catch {} } const newId = newBatchId(); const now = new Date(); const label = `批次 ${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`; items.forEach(revokeInvoiceUrl); items = []; $("#projectInput").value = ""; $("#personInput").value = ""; manualSortActive = false; detailSearchKeyword = ""; detailReviewFilter = $("#detailReviewFilter").value = "all"; $("#invoiceDateRepairStatus").textContent = ""; if (detailSearchInput) detailSearchInput.value = ""; dirty = false; currentBatchId = newId; currentBatchLabel = label; batchReady = true; batchLinkExplicit = false; batchVerifiedInfo = null; document.body.classList.remove("batch-blocked"); const modal = $("#batchMissingDialog"); if (modal) modal.hidden = true; history.replaceState(null, "", buildBatchUrl(newId)); renderAll(); renderBatchToolbar(); setStatus("已新建独立批次（尚未写入主草稿或其他批次的所有内容）。添加第一条明细后会自动保存在这个新批次。"); }
async function copyBatchLink() { if (!batchReady) return setStatus("当前批次未成功定位，无法生成链接。"); syncTableControlsToItems(); if (!hasDraftableData()) return setStatus("当前批次没有明细，无法生成可定位的直达链接。请先添加或导入明细。"); const payload = draftPayload(); try { await saveDraftPayload(payload); } catch (error) { console.error(error); return setStatus("保存失败，无法生成直达链接：" + (error?.message || "IndexedDB 不可用")); } const check = await verifySavedPayload(payload, currentBatchId); if (!check.ok) return setStatus(`回读验证失败（${check.reason}），未生成直达链接。`); batchVerifiedInfo = check; const link = buildBatchUrl(currentBatchId || "main"); window.__reimbLastBatchLink = link; renderBatchToolbar(); const proof = $("#batchProof"); if (proof) { const line = document.createElement("div"); line.className = "batch-link-line"; line.innerHTML = `直达链接（仅同一浏览器有效）：<code id="batchLinkText">${escapeHtml(link)}</code>`; proof.appendChild(line); } try { await navigator.clipboard.writeText(link); setStatus(`已回读验证并复制本批次直达链接（仅同一浏览器可打开，链接内不含票据信息）：${link}`); } catch { setStatus(`已回读验证本批次（仅同一浏览器可打开）。请手动复制链接：${link}`); } }
function focusOriginalTab() { let requested = false; if (originTabId && originTabId !== myTabId && tabChannel) { try { tabChannel.postMessage({ type: "focus-tab", target: originTabId, from: myTabId }); requested = true; } catch {} } if (window.opener && !window.opener.closed) { try { window.opener.focus(); requested = true; } catch {} } if (!requested) { try { window.focus(); } catch {} } return requested; }

function openBatchImportDialog() { const dialog = $("#batchImportDialog"); if (!dialog) return; dialog.hidden = false; prepareBatchImportPreview(); }
function closeBatchImportDialog() { const dialog = $("#batchImportDialog"); if (dialog) dialog.hidden = true; }
function splitStructuredNames(value) { if (Array.isArray(value)) return value.map((v) => String(v || "").trim()).filter(Boolean); return String(value || "").split(/[、\n]/).map((v) => v.trim()).filter(Boolean); }
function normalizeStructuredDate(value) { const text = String(value ?? "").trim(); let match = text.match(/^(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/); if (!match) match = text.match(/^(20\d{2})(\d{2})(\d{2})$/); if (!match) return ""; return normalizeDateParts(Number(match[1]), Number(match[2]), Number(match[3])); }
function normalizeStructuredInvoices(row) {
  let list = [];
  if (Array.isArray(row.invoices)) list = row.invoices;
  else if (typeof row.invoices === "string") list = splitStructuredNames(row.invoices).map((name) => ({ file: name }));
  else if (row.invoices && typeof row.invoices === "object") list = [row.invoices];
  if (!list.length) {
    const names = splitStructuredNames(row.invoiceFileNames ?? row.invoiceFileName ?? "");
    const amounts = splitStructuredNames(row.invoiceAmounts ?? row.invoiceAmount ?? "");
    list = names.map((name, i) => ({ file: name, amount: amounts[i] || "" }));
  }
  return list.map((entry) => {
    if (typeof entry === "string") return { fileName: entry.trim(), amount: "" };
    const fileName = String(entry.file || entry.name || entry.filename || entry.invoiceFile || "").trim();
    const rawAmount = entry.amount ?? entry.invoiceAmount ?? "";
    const amount = rawAmount === "" || rawAmount === null || rawAmount === undefined ? "" : Number(rawAmount);
    return { fileName, amount: Number.isFinite(amount) ? amount.toFixed(2) : String(rawAmount || "") };
  }).filter((entry) => entry.fileName);
}
async function prepareBatchImportPreview() {
  const previewEl = $("#batchImportPreview"); const commitBtn = $("#batchImportCommitBtn"); if (!previewEl) return;
  const run = ++batchPreviewRun; pendingBatchImport = null; if (commitBtn) commitBtn.disabled = true;
  const jsonFile = batchJsonInputEl?.files?.[0]; const originalFiles = Array.from(batchOriginalsInputEl?.files || []);
  if (!jsonFile) { previewEl.innerHTML = "尚未选择结构化结果 JSON。"; return; }
  previewEl.textContent = "正在读取并校验结构化结果与原件映射…";
  const errors = []; const warnings = [];
  let data;
  try { data = JSON.parse(await jsonFile.text()); } catch (error) { previewEl.innerHTML = `<div class="batch-import-errors"><strong>JSON 解析失败：</strong>${escapeHtml(error?.message || "格式错误")}</div>`; return; }
  if (run !== batchPreviewRun) return;
  if (Array.isArray(data)) data = { items: data };
  if (!data || typeof data !== "object") { previewEl.innerHTML = `<div class="batch-import-errors"><strong>结构化结果格式不正确：</strong>需要 JSON 对象或数组。</div>`; return; }
  if (data.format && data.format !== "reimbursement-structured-v1") errors.push(`不支持的 format：${data.format}（应为 reimbursement-structured-v1）`);
  const rawRows = data.items || data.rows || data.details;
  if (!Array.isArray(rawRows) || !rawRows.length) { previewEl.innerHTML = `<div class="batch-import-errors"><strong>没有可导入的明细：</strong>JSON 中缺少非空 items 数组。</div>`; return; }
  const originals = new Map(); const originalLower = new Map(); const duplicateNames = new Set();
  for (const file of originalFiles) { if (originals.has(file.name)) duplicateNames.add(file.name); originals.set(file.name, file); originalLower.set(file.name.toLowerCase(), file); }
  if (duplicateNames.size) errors.push(`所选原件中存在重名文件：${[...duplicateNames].join("、")}。请只保留一份。`);
  const findOriginal = (name) => originals.get(name) || originalLower.get(String(name).toLowerCase()) || null;
  const isImageFile = (file) => /^image\//i.test(file.type) || /\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name || "");
  const isPdfFile = (file) => /\.pdf$/i.test(file.name || "") || file.type === "application/pdf";
  const referencedInvoices = new Map();
  const normalizedRows = [];
  let total = 0;
  rawRows.forEach((row, index) => {
    const n = index + 1; const rowLabel = `第 ${n} 行`;
    if (!row || typeof row !== "object") { errors.push(`${rowLabel} 不是对象`); return; }
    const date = normalizeStructuredDate(row.date);
    if (!date) errors.push(`${rowLabel} 日期无效：${row.date ?? "(空)"}（需要 YYYY-MM-DD）`);
    const hasPaid = row.paidAmount !== undefined && row.paidAmount !== null && row.paidAmount !== "";
    const hasRefund = row.refundAmount !== undefined && row.refundAmount !== null && row.refundAmount !== "";
    let paidAmount = ""; let refundAmount = ""; let net = null;
    if (hasPaid) {
      const paid = Number(String(row.paidAmount).replace(/,/g, "")); const refund = hasRefund ? Number(String(row.refundAmount).replace(/,/g, "")) : 0;
      if (!Number.isFinite(paid) || paid <= 0) errors.push(`${rowLabel} paidAmount 无效：${row.paidAmount}`);
      if (!Number.isFinite(refund) || refund < 0) errors.push(`${rowLabel} refundAmount 无效：${row.refundAmount}`);
      const computed = Math.round((Number(paid || 0) - Number(refund || 0)) * 100) / 100;
      const explicit = row.amount ?? row.netAmount ?? row.net;
      if (explicit !== undefined && explicit !== null && explicit !== "" && Math.abs(Number(explicit) - computed) > 0.005) errors.push(`${rowLabel} 净额不一致：amount=${explicit}，但 ${paid} - ${refund || 0} = ${computed.toFixed(2)}`);
      if (computed <= 0) errors.push(`${rowLabel} 主支付减退款后的净额必须大于 0（计算值 ${computed.toFixed(2)}）`);
      net = computed; paidAmount = Number(paid || 0).toFixed(2); refundAmount = Number(refund || 0).toFixed(2);
    } else {
      if (hasRefund && Number(row.refundAmount) > 0) errors.push(`${rowLabel} 有 refundAmount 但缺少 paidAmount，无法核对净额`);
      const explicit = row.amount ?? row.netAmount ?? row.net;
      net = Number(String(explicit ?? "").replace(/,/g, ""));
      if (!Number.isFinite(net) || net <= 0) errors.push(`${rowLabel} 金额无效：${explicit ?? "(空)"}`);
    }
    const amountNumber = Number(net);
    if (Number.isFinite(amountNumber)) total += amountNumber;
    let description = String(row.description ?? row.memo ?? "").trim() || "结构化导入明细";
    let category = categories.includes(row.category) ? row.category : guessCategory(normalizeText(description)).category;
    let type = String(row.type ?? "").trim();
    if (!type) { const guessed = guessCategory(normalizeText(description)); type = guessed.category === category && guessed.type ? guessed.type : category; }
    const screenshotName = String(row.screenshot ?? row.screenshotFile ?? row.screenshotFileName ?? row.image ?? "").trim().split(/[\\/]/).pop();
    let screenshotFile = null; if (screenshotName) { const found = findOriginal(screenshotName); if (!found) warnings.push(`${rowLabel} 缺少付款截图原件：${screenshotName}`); else if (!isImageFile(found)) warnings.push(`${rowLabel} 的 screenshot 映射不是图片：${found.name}`); else screenshotFile = found; }
    const invoiceItems = normalizeStructuredInvoices(row).map((inv) => {
      const found = findOriginal(inv.fileName);
      if (!found) warnings.push(`${rowLabel} 缺少发票原件：${inv.fileName}`);
      else if (!isPdfFile(found)) warnings.push(`${rowLabel} 的发票映射不是 PDF：${found.name}`);
      const file = found && isPdfFile(found) ? found : null;
      if (file) { const key = file.name.toLowerCase(); if (!referencedInvoices.has(key)) referencedInvoices.set(key, []); referencedInvoices.get(key).push(n); }
      if (inv.amount !== "" && (!Number.isFinite(Number(inv.amount)) || Number(inv.amount) < 0)) errors.push(`${rowLabel} 发票金额无效：${inv.amount}`);
      return { fileName: inv.fileName, amount: inv.amount === "" ? "" : Number(inv.amount).toFixed(2), file };
    });
    const invoiceNames = invoiceItems.map((entry) => entry.file ? entry.file.name : entry.fileName); const invoiceAmounts = invoiceItems.map((entry) => entry.amount).filter(Boolean);
    normalizedRows.push({ date, description, category, type, amount: Number.isFinite(amountNumber) ? amountNumber.toFixed(2) : "", paidAmount, refundAmount, screenshotName, screenshotFile, invoiceItems, invoiceNames, invoiceAmounts });
  });
  referencedInvoices.forEach((rows, name) => { if (rows.length > 1) warnings.push(`发票原件 ${name} 被多行引用（第 ${rows.join("、")} 行），请核对是否重复。`); });
  const referencedScreenshotNames = new Set(normalizedRows.map((r) => r.screenshotFile?.name).filter(Boolean)); const referencedInvoiceNames = new Set([...referencedInvoices.keys()]);
  const referencedOriginalNames = new Set([...referencedScreenshotNames, ...originalFiles.filter((f) => { const n = f.name.toLowerCase(); return referencedInvoiceNames.has(n); }).map((f) => f.name)]);
  const unreferencedCount = originalFiles.filter((f) => !referencedOriginalNames.has(f.name)).length;
  if (unreferencedCount) warnings.push(`有 ${unreferencedCount} 份所选原件未被 JSON 引用，将忽略。`);
  const screenshotRows = normalizedRows.filter((r) => r.screenshotName);
  const invoiceRefs = normalizedRows.reduce((sum, r) => sum + r.invoiceItems.length, 0);
  const matchedInvoiceRefs = normalizedRows.reduce((sum, r) => sum + r.invoiceItems.filter((inv) => inv.file).length, 0);
  const stats = { rowCount: normalizedRows.length, total, dateMin: normalizedRows.map((r) => r.date).filter(Boolean).sort()[0] || "", dateMax: normalizedRows.map((r) => r.date).filter(Boolean).sort().slice(-1)[0] || "", screenshotRows: screenshotRows.length, screenshotMatched: screenshotRows.filter((r) => r.screenshotFile).length, invoiceRefs, invoiceMatched: matchedInvoiceRefs };
  const meta = { batchLabel: String(data.batchLabel || data.name || "").trim().slice(0, 60), project: String(data.project || "").trim(), person: String(data.person || "").trim() };
  const prepared = { errors, warnings, rows: normalizedRows, meta, stats, originalsByName: originals };
  pendingBatchImport = prepared;
  const errorHtml = errors.length ? `<div class="batch-import-errors"><strong>校验未通过（${errors.length} 项）：</strong><ul>${errors.slice(0, 30).map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul>${errors.length > 30 ? `<div>…另有 ${errors.length - 30} 项</div>` : ""}</div>` : "";
  const warnHtml = warnings.length ? `<div class="batch-import-warnings"><strong>提示（${warnings.length} 项）：</strong><ul>${warnings.slice(0, 30).map((w) => `<li>${escapeHtml(w)}</li>`).join("")}</ul>${warnings.length > 30 ? `<div>…另有 ${warnings.length - 30} 项</div>` : ""}</div>` : "";
  const rowsHtml = normalizedRows.map((r, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(r.date)}</td><td>${escapeHtml(r.amount)}${Number(r.refundAmount || 0) > 0 ? `<br><small>主付 ${escapeHtml(r.paidAmount)} - 退 ${escapeHtml(r.refundAmount)}</small>` : ""}</td><td>${escapeHtml(r.category)}/${escapeHtml(r.type)}</td><td>${escapeHtml(r.description)}</td><td>${r.screenshotFile ? "✓ " + escapeHtml(r.screenshotFile.name) : (r.screenshotName ? "缺 " + escapeHtml(r.screenshotName) : "—")}</td><td>${r.invoiceItems.length ? r.invoiceItems.map((inv) => (inv.file ? "✓ " : "缺 ") + escapeHtml(inv.file ? inv.file.name : inv.fileName) + (inv.amount ? `（${escapeHtml(inv.amount)}）` : "")).join("<br>") : "—"}</td></tr>`).join("");
  previewEl.innerHTML = `<div class="batch-import-summary"><strong>${stats.rowCount} 条 / 合计 ${stats.total.toFixed(2)} 元</strong>${stats.dateMin ? ` · 日期 ${escapeHtml(stats.dateMin)} ~ ${escapeHtml(stats.dateMax)}` : ""} · 付款截图匹配 ${stats.screenshotMatched}/${stats.screenshotRows} · 发票原件匹配 ${stats.invoiceMatched}/${stats.invoiceRefs}。导入后将创建独立新批次，不覆盖主草稿或其他批次，也不会自动导出或提交审批。</div>${errorHtml}${warnHtml}<div class="batch-preview-table-wrap"><table class="batch-preview-table"><thead><tr><th>#</th><th>日期</th><th>金额(净额)</th><th>类别/类型</th><th>说明</th><th>付款截图</th><th>发票 PDF</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
  if (commitBtn) commitBtn.disabled = errors.length > 0 || !normalizedRows.length;
}
async function commitBatchImport() {
  const btn = $("#batchImportCommitBtn"); const prepared = pendingBatchImport;
  if (!prepared || prepared.errors.length) return setStatus("请先修正校验错误再导入。");
  if (btn) { btn.disabled = true; btn.textContent = "正在导入并回读验证…"; }
  try {
    const newId = newBatchId(); const newLabel = prepared.meta.batchLabel || `结构化批次 ${new Date().toLocaleString("zh-CN", { hour12: false })}`;
    const built = [];
    for (let i = 0; i < prepared.rows.length; i += 1) {
      const row = prepared.rows[i];
      setStatus(`正在准备结构化批次 ${i + 1}/${prepared.rows.length}：${row.description}`);
      let imageUrl = ""; if (row.screenshotFile) imageUrl = await imageFileToDraftDataUrl(row.screenshotFile);
      const entries = row.invoiceItems.map((inv) => inv.file ? { file: inv.file, name: inv.file.name, url: URL.createObjectURL(inv.file), amount: inv.amount || "" } : { file: null, name: inv.fileName, url: "", amount: inv.amount || "" });
      const rawParts = ["结构化批量导入（reimbursement-structured-v1）", `第 ${i + 1} 行`]; if (row.screenshotName) rawParts.push(`截图映射：${row.screenshotFile ? row.screenshotFile.name : "缺少 " + row.screenshotName}`); if (row.invoiceNames.length) rawParts.push(`发票映射：${row.invoiceNames.join("、")}`); if (Number(row.refundAmount || 0) > 0) rawParts.push(`净额口径：主支付 ${row.paidAmount} - 退款 ${row.refundAmount} = ${row.amount}`);
      built.push({ id: crypto.randomUUID(), sortOrder: i + 1, fileName: row.screenshotFile ? row.screenshotFile.name : (row.screenshotName || ""), imageUrl, screenshotPreviewUrl: imageUrl, rawText: rawParts.join("\n"), date: row.date, category: row.category, type: row.type, amount: row.amount, screenshotAmount: row.amount, description: row.description, invoiceFile: null, invoiceFiles: entries, invoiceFileName: row.invoiceNames.join("、"), invoiceFileUrl: entries.find((entry) => entry.url)?.url || "", invoiceLink: "", invoiceAmount: row.invoiceAmounts.join("、"), invoice: entries.length ? "有票" : "待补", source: "结构化批量导入", paidAmount: row.paidAmount, refundAmount: row.refundAmount });
    }
    const payload = { version: 2, savedAt: new Date().toISOString(), batchId: newId, batchLabel: newLabel, project: prepared.meta.project || "", person: prepared.meta.person || "", source: "结构化批量导入 v1", manualSortActive: false, items: built.map(serializeItemForDraft) };
    await putDraftToKey(batchDraftPrefix + newId, payload);
    const check = await verifySavedPayload(payload, newId);
    if (!check.ok) throw new Error("回读校验失败：" + check.reason);
    if (currentBatchId && currentBatchId !== newId) { try { if (hasDraftableData()) await saveDraftPayload(draftPayload()); } catch {} }
    items.forEach(revokeInvoiceUrl);
    currentBatchId = newId; currentBatchLabel = newLabel; batchReady = true; batchLinkExplicit = true; batchVerifiedInfo = check; manualSortActive = false; detailSearchKeyword = ""; detailReviewFilter = $("#detailReviewFilter").value = "all"; $("#invoiceDateRepairStatus").textContent = ""; if (detailSearchInput) detailSearchInput.value = "";
    items = built; $("#projectInput").value = payload.project; $("#personInput").value = payload.person; dirty = false;
    history.replaceState(null, "", buildBatchUrl(newId));
    document.body.classList.remove("batch-blocked"); const missingModal = $("#batchMissingDialog"); if (missingModal) missingModal.hidden = true;
    saveBatchRegistry([{ id: newId, label: newLabel, count: built.length, total: Number(check.total.toFixed(2)), savedAt: payload.savedAt, updatedAt: Date.now() }, ...loadBatchRegistry().filter((entry) => entry.id !== newId)]);
    renderAll(); renderBatchToolbar(); updateBatchProof(check, "结构化导入已回读验证");
    const focusedOrigin = focusOriginalTab();
    window.__reimbLastImport = { ok: true, batchId: newId, count: built.length, total: Number(check.total.toFixed(2)), verified: true, focusedOrigin, finishedAt: Date.now() };
    setStatus(`已导入 ${built.length} 条到独立新批次（已回读验证，合计 ${check.total.toFixed(2)} 元）。原主草稿未改动；当前仍为“待确认明细”，未导出任何文件，请核对修改后再由本人确认导出或提交。`);
    if (pendingBatchImport === prepared) pendingBatchImport = null;
    closeBatchImportDialog(); const previewEl = $("#batchImportPreview"); if (previewEl) previewEl.textContent = "尚未选择文件。"; if (batchJsonInputEl) batchJsonInputEl.value = ""; if (batchOriginalsInputEl) batchOriginalsInputEl.value = "";
  } catch (error) { console.error(error); window.__reimbLastImport = { ok: false, error: error?.message || String(error) }; setStatus("批量导入失败：" + (error?.message || "未知错误") + "。未改动主草稿或其他批次。"); }
  finally { if (btn) { btn.disabled = false; btn.textContent = "确认导入到新批次"; } }
}

async function runGenericDirectImport(fileList) {
  const files = Array.from(fileList || []);
  const images = files.filter((file) => file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name));
  const pdfs = files.filter((file) => file.type === "application/pdf" || /\.pdf$/i.test(file.name));
  if (!images.length && !pdfs.length) { window.__reimbLastGeneric = { ok: false, error: "no-files" }; return setStatus("本机直接识别失败：没有可用的截图或 PDF。请直接选择图片和电子发票，不需要安装本机程序。主草稿未改动。"); }
  if (pdfs.length && !window.pdfjsLib) { window.__reimbLastGeneric = { ok: false, error: "pdfjs-missing" }; return setStatus("本机直接识别失败：浏览器里的 PDF 组件还没加载好。请刷新本页后重试，不需要安装本机服务。主草稿未改动。"); }
  const startedAt = Date.now();
  try {
    await createNewBatch();
    const failures = [];
    for (let index = 0; index < images.length; index += 1) {
      const file = images[index];
      setStatus(`本机直接识别 ${index + 1}/${images.length}：${file.name}`);
      const imageUrl = await imageFileToDraftDataUrl(file);
      let screenshotPreviewUrl = imageUrl; let text = "";
      try {
        const prepared = await prepareImageForOcr(file);
        const recognized = await recognizePaymentImage(prepared, file.name);
        text = recognized.text;
        const parsedPreview = parsePaymentText(text, file.name);
        screenshotPreviewUrl = await imageFileToAmountPreviewDataUrl(file, selectBestAmountPreviewBox(recognized.amountPreviewCandidates, parsedPreview.amount, prepared.fullWidth, prepared.fullHeight), prepared.fullWidth, prepared.fullHeight) || imageUrl;
      } catch (error) { console.error(error); failures.push(`${file.name}：截图识别失败，已保留原件预览，可手动改金额`); }
      const parsed = parsePaymentText(text, file.name);
      items.push({ id: crypto.randomUUID(), sortOrder: nextSortOrder(), fileName: file.name, imageUrl, screenshotPreviewUrl, rawText: `${text}\n__AMOUNT_EXPLAIN__ ${explainPaymentAmount(text)}`, screenshotAmount: parsed.amount, invoiceFile: null, invoiceFileName: "", invoiceFileUrl: "", invoiceLink: "", invoiceAmount: "", ...parsed });
      renderAll();
    }
    let matched = 0, unmatched = 0;
    const invoiceOcr = {};
    if (pdfs.length) window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    for (let index = 0; index < pdfs.length; index += 1) {
      const file = pdfs[index];
      setStatus(`正在读取电子发票 ${index + 1}/${pdfs.length}：${file.name}`);
      try {
        const entry = { file, ...await readBatchInvoice(file, invoiceOcr) };
        const paymentRows = entry.amount ? items.filter((item) => item.imageUrl && sameAmount(item.amount, entry.amount)) : [];
        const target = paymentRows.length === 1 && !invoiceEntries(paymentRows[0]).length ? paymentRows[0] : null;
        if (target) {
          addInvoiceToItem(target, file, entry.amount);
          applyInvoiceMetadata(target, entry);
          matched += 1;
        } else {
          unmatched += 1;
          addInvoiceDetail(entry);
          failures.push(`${file.name}：未找到唯一可匹配的付款截图，已单独生成待核对明细`);
        }
      } catch (error) { console.error(error); unmatched += 1; failures.push(`${file.name}：电子发票读取失败`); }
    }
    await disposeInvoiceOcr(invoiceOcr);
    renderAll(); markDirtyAndSave();
    const shotOk = images.filter((file) => items.some((item) => item.fileName === file.name && item.imageUrl)).length;
    const pdfOk = pdfs.filter((file) => items.some((item) => invoiceEntries(item).some((entry) => entry.name === file.name && entry.url))).length;
    window.__reimbLastGeneric = { ok: shotOk === images.length && pdfOk === pdfs.length, startedAt, finishedAt: Date.now(), images: images.length, pdfs: pdfs.length, shotPreview: shotOk, pdfPreview: pdfOk, matched, unmatched, failures: failures.slice(0, 30), batchId: currentBatchId, count: items.length, total: Number(sumAmount(items).toFixed(2)) };
    const failText = failures.length ? ` 需要核对：${failures.slice(0, 6).join("；")}` : "";
    setStatus(`本机直接识别完成：截图 ${images.length} 张（可预览 ${shotOk}），发票 ${pdfs.length} 份（可预览 ${pdfOk}，挂到同金额 ${matched}，未匹配 ${unmatched}）。已写入独立批次，主草稿未改动。${failText}`);
  } catch (error) {
    console.error(error);
    window.__reimbLastGeneric = { ok: false, error: error?.message || String(error), startedAt, finishedAt: Date.now() };
    setStatus("本机直接识别失败：" + (error?.message || "未知错误") + "。不需要安装本机服务；请刷新页面后重选文件。主草稿未改动。");
  }
}

window.__reimbGetState = () => ({ appVersion: APP_VERSION, batchId: currentBatchId || "main", batchLabel: currentBatchLabel, batchReady, link: buildBatchUrl(currentBatchId || "main"), count: items.length, total: Number(sumAmount(items).toFixed(2)), verified: !!batchVerifiedInfo?.ok, items: items.map((item) => ({ id: item.id, date: item.date, amount: item.amount, description: item.description, fileName: item.fileName, invoiceNames: invoiceEntries(item).map((e) => e.name), invoiceUrls: invoiceEntries(item).map((e) => !!e.url), screenshot: !!item.imageUrl })) });
function renderTable() { refreshDetailReview(); tableBody.innerHTML = ""; if (!items.length) { tableBody.innerHTML = `<tr><td colspan="9" class="empty">还没有明细。上传付款截图或发票 PDF，即可生成待确认明细。</td></tr>`; return; } refreshWechatLongshotPreviews(); const ordered = filteredDetailItems(); if (!ordered.length) { tableBody.innerHTML = `<tr><td colspan="9" class="empty">当前筛选没有匹配明细。请调整筛选条件。</td></tr>`; return; } for (const item of ordered) { const row = document.createElement("tr"); row.dataset.rowId = item.id; const invoiceStatus = hasInvoice(item); row.innerHTML = `<td><input aria-label="费用日期" class="${item.date ? "" : "needs-check"}" type="date" value="${escapeHtml(item.date)}" data-id="${item.id}" data-field="date"${item.dateSource === "invoice" ? ' title="来自发票开票日期"' : ""}>${item.date ? "" : '<small class="date-review-note">日期待核对</small>'}</td><td>${categorySelect(item)}</td><td><input value="${escapeHtml(item.type)}" data-id="${item.id}" data-field="type"></td><td><input class="${item.amount ? "" : "needs-check"}" type="number" step="0.01" value="${escapeHtml(item.amount)}" placeholder="待填写" data-id="${item.id}" data-field="amount"></td><td><textarea data-id="${item.id}" data-field="description">${escapeHtml(item.description)}</textarea></td><td class="${invoiceStatus === "有票" ? "invoice-yes" : "invoice-no"}">${invoiceStatus}</td><td>${invoiceCell(item)}</td><td>${screenshotCell(item)}</td><td><div class="row-actions"><button class="delete" data-delete="${item.id}">删除本条</button><button class="drag-handle" type="button" data-drag-handle="${item.id}" aria-label="拖动调整顺序">拖动</button></div></td>`; tableBody.appendChild(row); } bindTableEvents(); }
function filterDetailRows() { syncTableControlsToItems(); detailSearchKeyword = normalizeText(detailSearchInput?.value || "").trim().toLowerCase(); renderTable(); if (detailSearchKeyword) setStatus(`已筛选出 ${filteredDetailItems().length} 条匹配明细。清空搜索框可恢复全部。`); }
function rowNeedsReview(item, mode = detailReviewFilter) {
  if (mode === "date") return !item.date;
  if (mode === "amount") return item.amount === "" || item.amount == null;
  if (mode === "invoice") return hasInvoice(item) !== "有票";
  return true;
}
function refreshDetailReview() {
  const notes = $("#detailReviewSummary");
  const counts = ["date", "amount", "invoice"].map((mode) => items.filter((item) => rowNeedsReview(item, mode)).length);
  const summary = [`共 ${items.length} 条`, `缺日期 ${counts[0]} 条`, `缺金额 ${counts[1]} 条`, `无发票 ${counts[2]} 条`].join(" · ");
  if (notes.textContent !== summary) notes.textContent = summary;
}
function filteredDetailItems() { return sortedItems().filter((entry) => rowNeedsReview(entry) && (!detailSearchKeyword || detailSearchText(entry, detailSearchKeyword).includes(detailSearchKeyword))); }
function searchDetailRow() { detailSearchKeyword = normalizeText(detailSearchInput?.value || "").trim().toLowerCase(); if (!detailSearchKeyword) { renderTable(); detailSearchInput?.focus(); return setStatus("请输入要搜索的明细文字、金额或日期。"); } syncTableControlsToItems(); renderTable(); const item = filteredDetailItems()[0]; if (!item) return setStatus(`没有找到包含“${detailSearchKeyword}”的明细。`); const row = tableBody.querySelector(`tr[data-row-id="${CSS.escape(item.id)}"]`); if (!row) return; tableBody.querySelectorAll("tr.search-hit").forEach((entry) => entry.classList.remove("search-hit")); row.classList.add("search-hit"); row.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => { const control = row.querySelector('[data-field="description"]') || row.querySelector("input,select,textarea"); if (control) { control.focus(); if (control.select) control.select(); } }, 350); setStatus(`已定位到匹配明细：${item.description || item.amount || item.date || item.fileName || detailSearchKeyword}`); }
function detailSearchText(item, keyword = "") { const visibleText = normalizeText([item.date, item.category, item.type, item.amount, item.description, item.fileName, item.invoiceFileName, item.invoiceAmount].join(" ")).toLowerCase(); const raw = normalizeText(item.rawText || "").toLowerCase(); return keyword.length >= 4 ? `${visibleText} ${raw}` : visibleText; }
function bindTableEvents() { tableBody.querySelectorAll("input,select,textarea").forEach((control) => { const handler = (event) => { updateItem(event.target.dataset.id, event.target.dataset.field, event.target.value); if (event.target.dataset.field === "amount") event.target.classList.toggle("needs-check", !event.target.value); }; control.addEventListener("input", handler); control.addEventListener("change", handler); }); tableBody.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", () => { const item = items.find((entry) => entry.id === button.dataset.delete); if (item) revokeInvoiceUrl(item); items = items.filter((entry) => entry.id !== button.dataset.delete); markDirtyAndSave(); renderAll(); })); tableBody.querySelectorAll("[data-preview]").forEach((button) => button.addEventListener("click", () => openImageViewer(button.dataset.preview))); tableBody.querySelectorAll("[data-remove-screenshot]").forEach((button) => button.addEventListener("click", () => removeScreenshot(button.dataset.removeScreenshot))); tableBody.querySelectorAll("[data-screenshot-add]").forEach((input) => input.addEventListener("change", (event) => addScreenshotToItem(input.dataset.screenshotAdd, event.target.files[0]))); tableBody.querySelectorAll("[data-invoice-preview]").forEach((button) => button.addEventListener("click", () => openInvoicePreview(button.dataset.invoicePreview, button.dataset.invoicePreviewIndex))); tableBody.querySelectorAll("[data-invoice-file]").forEach((input) => input.addEventListener("change", (event) => updateInvoiceFile(input.dataset.invoiceFile, event.target.files[0]))); tableBody.querySelectorAll("[data-remove-invoice]").forEach((button) => button.addEventListener("click", () => removeInvoiceFile(button.dataset.removeInvoice))); bindDragEvents(tableBody, "[data-drag-handle]", "data-drag-handle", "tr[data-row-id]"); }
function categorySelect(item) { return `<select data-id="${item.id}" data-field="category">${categories.map((c) => `<option ${item.category === c ? "selected" : ""}>${c}</option>`).join("")}</select>`; }
function screenshotCell(item) { return item.imageUrl ? `<div class="screenshot-cell"><button class="thumb-button" type="button" data-preview="${item.id}"><img class="thumb" src="${item.screenshotPreviewUrl || item.imageUrl}" alt="${escapeHtml(item.fileName)}"></button><button class="screenshot-remove" type="button" data-remove-screenshot="${item.id}" title="删除付款截图" aria-label="删除付款截图">×</button></div>` : `<label class="thumb-empty">${item.source === "微信Excel" ? "待补完整截图" : "点击上传"}<input type="file" accept="image/*" data-screenshot-add="${item.id}" hidden></label>`; }
function invoiceFileButtons(item, entries) { return `<div class="invoice-files">${entries.map((entry, index) => { const name = escapeHtml(entry.name || `发票${index + 1}`); return entry.url || entry.file ? `<button class="invoice-file" type="button" data-invoice-preview="${item.id}" data-invoice-preview-index="${index}" title="预览 ${name}"><span class="invoice-preview-label">预览</span><span class="invoice-preview-name">${name}</span></button>` : `<span class="invoice-file invoice-file-note" title="${name}">${name}</span>`; }).join("")}</div>`; }
function invoiceCell(item) { const entries = invoiceEntries(item); const hasUploaded = entries.some((entry) => entry.url); const restoredOnly = entries.length && !hasUploaded; const amounts = entries.map((entry) => entry.amount).filter(Boolean).join("、"); const files = invoiceFileButtons(item, entries); return `<div class="invoice-cell ${hasUploaded ? "has-invoice" : restoredOnly ? "invoice-needs-reupload" : "no-invoice"}">${hasUploaded ? `<label class="invoice-upload" title="继续上传第2张/更多发票">+<input type="file" accept="application/pdf,.pdf" data-invoice-file="${item.id}"></label><button class="invoice-remove" type="button" data-remove-invoice="${item.id}">删发票</button>${files}${amounts ? `<span class="invoice-amount">发票金额：${escapeHtml(amounts)}</span>` : ""}` : restoredOnly ? `<label class="invoice-upload">重传<input type="file" accept="application/pdf,.pdf" data-invoice-file="${item.id}"></label><button class="invoice-remove" type="button" data-remove-invoice="${item.id}">删记录</button>${files}<span class="invoice-amount">需重传 PDF 才能预览</span>` : `<label class="invoice-upload">PDF<input type="file" accept="application/pdf,.pdf" data-invoice-file="${item.id}"></label><span class="invoice-empty">未上传 PDF</span>`}</div>`; }
async function updateInvoiceFile(id, file) {
  if (!file) return;
  const item = items.find((entry) => entry.id === id);
  if (!item) return;
  const batchId = currentBatchId;
  const restoringAttachment = invoiceEntries(item).length > 0;
  let entry = {};
  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    try { entry = await readBatchInvoice(file); } catch (error) { console.warn("发票字段识别失败", error); }
  }
  if (batchId !== currentBatchId || !items.includes(item)) return;
  addInvoiceToItem(item, file, entry.amount || "");
  const filled = applyInvoiceMetadata(item, entry, { category: !restoringAttachment });
  renderAll();
  markDirtyAndSave();
  setStatus(`已附上 ${file.name}（共 ${invoiceEntries(item).length} 张）。${entry.amount ? `发票金额 ${entry.amount}。` : "发票金额待核对。"}${filled ? `已补开票日期 ${entry.date}。` : !item.date ? "明细日期待核对。" : ""}`);
}

async function openInvoicePreview(id, invoiceIndex = 0) {
  const item = items.find((entry) => entry.id === id);
  const entries = invoiceEntries(item || {});
  const invoice = entries[Math.max(0, Number(invoiceIndex || 0))] || entries.find((entry) => entry.url || entry.file);
  if (invoice && !invoice.url && !invoice.file) return setStatus("这张发票记录只有文件名，请重新上传该 PDF 后再预览。");
  if (!invoice) return setStatus(item?.invoiceFileName ? "草稿只保留了发票名称，请重新上传该 PDF 后再预览。" : "请先上传发票 PDF 后再预览。");
  if (!window.pdfjsLib) return setStatus("PDF 预览组件还没有加载完成，请稍后再试。");

  const run = ++pdfPreviewRun;
  pdfViewerTitle.textContent = invoice.name || "发票 PDF 预览";
  pdfPages.innerHTML = '<div class="pdf-loading">正在生成页面内预览...</div>';
  pdfViewer.classList.add("open");
  document.body.classList.add("viewer-open");

  try {
    const source = invoice.file ? await invoice.file.arrayBuffer() : await (await fetch(invoice.url)).arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: source }).promise;
    if (run !== pdfPreviewRun) return;
    pdfPages.innerHTML = "";
    const availableWidth = Math.max(280, Math.min(1200, pdfPages.clientWidth - 24));
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      if (run !== pdfPreviewRun) return;
      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(2, availableWidth / baseViewport.width);
      const outputScale = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
      const viewport = page.getViewport({ scale });
      const renderViewport = page.getViewport({ scale: scale * outputScale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(renderViewport.width);
      canvas.height = Math.ceil(renderViewport.height);
      canvas.style.width = `${Math.ceil(viewport.width)}px`;
      canvas.style.height = `${Math.ceil(viewport.height)}px`;
      canvas.setAttribute("aria-label", `发票 PDF 第 ${pageNumber} 页`);
      pdfPages.appendChild(canvas);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport: renderViewport }).promise;
    }
    setStatus("已在当前页面生成 PDF 预览，不会跳转到下载页。");
  } catch (error) {
    console.error(error);
    if (run === pdfPreviewRun) {
      pdfPages.innerHTML = '<div class="pdf-loading">预览失败，请关闭后重新上传该 PDF 再试。</div>';
      setStatus("PDF 预览失败，请重新上传该发票 PDF 后再试。");
    }
  }
}
function removeInvoiceFile(id) { const item = items.find((entry) => entry.id === id); if (!item) return; revokeInvoiceUrl(item); item.invoiceFile = null; item.invoiceFiles = []; item.invoiceFileName = ""; item.invoiceFileUrl = ""; item.invoiceAmount = ""; if (item.screenshotAmount) item.amount = item.screenshotAmount; markDirtyAndSave(); setStatus(item.screenshotAmount ? `已删除该行全部发票 PDF，金额已恢复为截图识别金额 ${item.screenshotAmount}。` : "已删除该行全部发票 PDF。"); renderAll(); }
function removeScreenshot(id) { const item = items.find((entry) => entry.id === id); if (!item?.imageUrl) return; item.imageUrl = ""; item.screenshotPreviewUrl = ""; item.fileName = ""; markDirtyAndSave(); setStatus("已删除该行付款截图，明细和发票信息仍保留。"); renderAll(); }

async function addScreenshotToItem(id, file) { if (!file) return; const item = items.find((entry) => entry.id === id); if (!item) return; item.imageUrl = await imageFileToDraftDataUrl(file); item.screenshotPreviewUrl = item.imageUrl; item.fileName = file.name; item.rawText = ""; item.source = item.source === "微信Excel" ? item.source : "付款截图"; item._manualScreenshotPreview = true; item._wechatPreviewKey = ""; try { const images = await prepareImageForOcr(file); const recognized = await recognizePaymentImage(images, file.name); item.rawText = recognized.text; const parsedPreview = parsePaymentText(recognized.text, file.name); item.screenshotAmount = parsedPreview.amount || item.screenshotAmount; if (!item.amount && parsedPreview.amount) item.amount = parsedPreview.amount; if (!item.date && parsedPreview.date) item.date = parsedPreview.date; if (!item.description && parsedPreview.description) item.description = parsedPreview.description; if ((!item.category || item.category === "其他费用") && parsedPreview.category) item.category = parsedPreview.category; if ((!item.type || item.type === "其他费用") && parsedPreview.type) item.type = parsedPreview.type; item.screenshotPreviewUrl = await imageFileToAmountPreviewDataUrl(file, selectBestAmountPreviewBox(recognized.amountPreviewCandidates, parsedPreview.amount, images.fullWidth, images.fullHeight), images.fullWidth, images.fullHeight) || item.imageUrl; } catch (error) { console.error(error); } markDirtyAndSave(); setStatus(`已上传截图：${file.name}。请确认金额和说明是否正确。`); renderAll(); }
function bindDragEvents(root, selector, idAttr, rowSelector) { let dragId = ""; let overId = ""; let dragCategory = ""; const rowId = (row) => row?.dataset?.rowId || row?.dataset?.previewRowId || ""; const clear = () => root.querySelectorAll(".drag-over,.dragging").forEach((row) => row.classList.remove("drag-over", "dragging")); root.querySelectorAll(selector).forEach((handle) => { handle.addEventListener("pointerdown", (event) => { dragId = handle.getAttribute(idAttr); overId = dragId; const row = handle.closest(rowSelector); dragCategory = row?.dataset?.previewCategory || ""; handle.setPointerCapture?.(event.pointerId); row?.classList.add("dragging"); document.body.classList.add("drag-sorting"); event.preventDefault(); }); handle.addEventListener("pointermove", (event) => { if (!dragId) return; const row = document.elementFromPoint(event.clientX, event.clientY)?.closest?.(rowSelector); const targetId = rowId(row); if (!row || !targetId || targetId === overId) return; if (dragCategory && row.dataset.previewCategory !== dragCategory) return; root.querySelectorAll(".drag-over").forEach((entry) => entry.classList.remove("drag-over")); overId = targetId; row.classList.add("drag-over"); }); handle.addEventListener("pointerup", (event) => { handle.releasePointerCapture?.(event.pointerId); if (dragId && overId && dragId !== overId) reorderItems(dragId, overId); dragId = ""; overId = ""; dragCategory = ""; document.body.classList.remove("drag-sorting"); clear(); }); handle.addEventListener("pointercancel", () => { dragId = ""; overId = ""; dragCategory = ""; document.body.classList.remove("drag-sorting"); clear(); }); }); }
function reorderItems(sourceId, targetId) { const ordered = sortedItems(); const from = ordered.findIndex((item) => item.id === sourceId); const to = ordered.findIndex((item) => item.id === targetId); if (from < 0 || to < 0 || from === to) return; const [moved] = ordered.splice(from, 1); ordered.splice(to, 0, moved); manualSortActive = true; applySortOrder(ordered); markDirtyAndSave(); setStatus("已调整明细顺序，待确认明细、报销单预览和导出会按当前顺序排列。"); renderAll(); }
function updateItem(id, field, value) { const item = items.find((entry) => entry.id === id); if (!item) return; if (field === "date" && item.date !== value) { item.dateEdited = true; item.dateSource = ""; } if ((field === "category" || field === "type") && item[field] !== value) item.expenseEdited = true; item[field] = value; markDirtyAndSave(); if (field === "date" || field === "category") renderAll(); else { renderSummary(); renderReportPreview(); refreshDetailReview(); } }
function getTotals() { return categories.map((category) => { const matched = items.filter((item) => item.category === category); return { category, amount: sumAmount(matched), count: matched.length }; }); }
function renderSummary() { const totals = getTotals(); $("#totalAmount").textContent = sumAmount(items).toFixed(2); $("#summaryCards").innerHTML = totals.map((item) => `<div class="summary-card"><span>${item.category}</span><small>${item.count} 条</small><strong>${item.amount.toFixed(2)}</strong></div>`).join(""); }
function renderReportPreview() { const preview = $("#reportPreview"); preview.innerHTML = `<div class="report-block"><h3>报销汇总</h3><table><tbody><tr><th>关联项目编号</th><td>${escapeHtml($("#projectInput").value)}</td><th>报销人</th><td>${escapeHtml($("#personInput").value)}</td></tr><tr><th>合计</th><td>${sumAmount(items).toFixed(2)}</td><th>明细条数</th><td>${items.length}</td></tr></tbody></table></div>` + categories.map(reportBlock).join(""); bindReportPreviewSortEvents(preview); }
function reportBlock(category) { const matched = previewOrderedItems().filter((item) => item.category === category); const rows = matched.map((item) => `<tr data-preview-row-id="${item.id}" data-preview-category="${escapeHtml(category)}"><td class="preview-sort-actions" style="width:52px;white-space:nowrap"><button type="button" data-preview-drag="${item.id}" aria-label="按住拖动调整顺序" style="width:44px;height:24px;padding:0;font-size:12px;cursor:grab">拖动</button></td><td style="width:96px">${escapeHtml(item.date)}</td><td style="width:92px">${escapeHtml(item.type)}</td><td style="width:76px">${Number(item.amount || 0).toFixed(2)}</td><td>${escapeHtml(item.description)}</td><td style="width:86px">${hasInvoice(item)}</td><td style="width:210px;max-width:210px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${previewInvoiceLinks(item)}</td></tr>`).join(""); return `<div class="report-block"><h3>${category}合计：${sumAmount(matched).toFixed(2)}</h3>${matched.length ? `<table style="table-layout:fixed;width:100%"><thead><tr><th class="preview-sort-actions" style="width:52px">顺序</th><th style="width:96px">时间</th><th style="width:92px">费用类型</th><th style="width:76px">金额</th><th>费用说明</th><th style="width:86px">是否有发票</th><th style="width:210px">发票</th></tr></thead><tbody>${rows}</tbody></table>` : `<div class="empty">暂无${category}明细</div>`}</div>`; }
function bindReportPreviewSortEvents(root) { bindDragEvents(root, "[data-preview-drag]", "data-preview-drag", "tr[data-preview-row-id]"); root.querySelectorAll("[data-preview-invoice]").forEach((button) => button.addEventListener("click", () => openInvoicePreview(button.dataset.previewInvoice, button.dataset.previewInvoiceIndex))); }
function previewInvoiceLinks(item) { const entries = invoiceEntries(item); if (!entries.length) return ""; return entries.map((entry, index) => { const name = escapeHtml(entry.name || `发票${index + 1}`); const amount = entry.amount ? ` 金额 ${escapeHtml(entry.amount)}` : ""; return entry.url || entry.file ? `<button type="button" data-preview-invoice="${item.id}" data-preview-invoice-index="${index}" style="border:0;background:transparent;color:#0f5b63;text-decoration:underline;cursor:pointer;padding:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom">${name}${amount}</button>` : `<span title="需重传 PDF 才能预览">${name}${amount}</span>`; }).join("、"); }
function sumAmount(list) { return list.reduce((sum, item) => sum + Number(item.amount || 0), 0); }
function invoiceSummary(item) { const names = invoiceEntries(item).map((entry) => entry.name).filter(Boolean).join("、"); const amounts = invoiceEntries(item).map((entry) => entry.amount).filter(Boolean).join("、"); return [names, amounts ? `金额 ${amounts}` : ""].filter(Boolean).join(" / "); }
function hasInvoice(item) { return invoiceEntries(item).length ? "有票" : "无票"; }
function sortedItems(list = items) { ensureSortOrder(); return [...list].sort((a, b) => manualSortActive ? sortValue(a) - sortValue(b) || dateSortValue(a.date) - dateSortValue(b.date) : dateSortValue(a.date) - dateSortValue(b.date) || sortValue(a) - sortValue(b)); }
function previewOrderedItems() { return sortedItems(); }
function reportOrderedItems() { return previewOrderedItems(); }
function ensureSortOrder() { if (!items.length) return; if (!manualSortActive) { applySortOrder([...items].sort((a, b) => dateSortValue(a.date) - dateSortValue(b.date) || sortValue(a) - sortValue(b))); return; } const missing = items.filter((item) => !Number(item.sortOrder)); if (!missing.length) return; const assigned = items.filter((item) => Number(item.sortOrder)).sort((a, b) => sortValue(a) - sortValue(b) || dateSortValue(a.date) - dateSortValue(b.date)); missing.forEach((item, index) => { item.sortOrder = assigned.length + index + 1; }); }
function applySortOrder(ordered) { ordered.forEach((item, index) => { item.sortOrder = index + 1; }); }
function sortValue(item) { return Number(item.sortOrder || 0) || Number.MAX_SAFE_INTEGER; }
function nextSortOrder() { return items.reduce((max, item) => Math.max(max, Number(item.sortOrder || 0)), 0) + 1; }
function dateSortValue(value) { const date = Date.parse(String(value || "").replace(/\//g, "-")); return Number.isFinite(date) ? date : Number.MAX_SAFE_INTEGER; }
function exportRows() { syncTableControlsToItems(); const project = $("#projectInput").value.trim(); const person = $("#personInput").value.trim(); return previewOrderedItems().map((item, index) => ({ 序号: index + 1, 关联项目编号: project, 报销人: person, 日期: item.date, 一级费用类别: item.category, 费用类型: item.type, 金额: Number(item.amount || 0), 费用说明: item.description, 是否有发票: hasInvoice(item), 发票PDF文件名: invoiceEntries(item).map((entry) => entry.name).filter(Boolean).join("、"), 发票识别金额: invoiceEntries(item).map((entry) => entry.amount).filter(Boolean).join("、"), 发票链接: item.invoiceLink || "", 付款截图文件名: item.fileName, 备注: item.source === "invoice-pdf" ? "由发票 PDF 生成" : "由付款截图识别整理" })); }
function exportCsv() { if (!validateExportMeta()) return; if (!items.length) return setStatus("没有可导出的明细。"); const rows = exportRows(); const headers = Object.keys(rows[0]); const csv = [headers.join(",")].concat(rows.map((row) => headers.map((key) => csvCell(row[key])).join(","))).join("\n"); downloadBlob(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }), `${exportBaseFileName("报销明细")}-报销明细.csv`); }
function exportXlsx() { if (!validateExportMeta()) return; if (!items.length) return setStatus("没有可导出的明细。"); prepareCurrentStateForExport(); const wb = XLSX.utils.book_new(); const rows = buildTemplateRows(); const ws = XLSX.utils.aoa_to_sheet(rows); ws["!merges"] = [{ s: { r: 1, c: 2 }, e: { r: 1, c: 3 } }]; ws["!cols"] = [{ wch: 9.16 }, { wch: 16.66 }, { wch: 11.83 }, { wch: 11 }, { wch: 88.83 }, { hidden: true }]; ws["!rows"] = Array.from({ length: rows.length }, (_, index) => ({ hpt: index === 0 ? 35.25 : 18 })); applyTemplateSheetStyle(ws); XLSX.utils.book_append_sheet(wb, ws, "Sheet1"); const fileName = `${exportBaseFileName("报销明细")}-报销明细.xlsx`; XLSX.writeFile(wb, fileName); markExportDone(fileName); }

function buildTemplateRows() {
  const rows = Array.from({ length: 10 }, () => Array(6).fill(null));
  rows[1][1] = "关联项目编号";
  rows[1][2] = $("#projectInput").value.trim();
  rows[2][1] = "费用类别";
  rows[2][2] = "金额";
  rows[2][3] = "发票金额";

  const config = [
    { category: "交通费", title: "交通费", totalRow: 3, note: "费用说明（需说明该笔费用如何产生，比如私车公用的起始地点和行驶里程、停车时间、高速费的起始地点等）" },
    { category: "差旅费", title: "差旅费", totalRow: 4, note: "费用说明（住宿费需说明几人几间房几晚等）" },
    { category: "餐费", title: "餐费", totalRow: 5, note: "费用说明（需说明几人用餐及用餐场景）" },
    { category: "物料费", title: "物料采购", totalRow: 6, note: "费用说明（需说明采购原因及用途）" },
    { category: "其他费用", title: "其他费用", totalRow: 7, note: "费用说明" },
  ];

  for (const block of config) {
    const matched = sortedItems(items.filter((item) => item.category === block.category));
    const blockAmount = sumAmount(matched);
    const blockInvoiceAmount = sumInvoiceAmount(matched);
    const titleRow = rows.length;
    const headerRow = titleRow + 1;
    const startRow = titleRow + 2;
    const detailRows = Math.max(1, matched.length);
    const sumRow = startRow + detailRows;
    while (rows.length <= sumRow) rows.push(Array(6).fill(null));
    rows[block.totalRow][1] = `${block.category}合计`;
    rows[block.totalRow][2] = formulaCell(`D${sumRow + 1}`, blockAmount);
    rows[block.totalRow][3] = formulaCell(`F${sumRow + 1}`, blockInvoiceAmount);
    rows[titleRow][1] = block.title;
    rows[headerRow][1] = "时间";
    rows[headerRow][2] = "费用类型";
    rows[headerRow][3] = "金额";
    rows[headerRow][4] = block.note;

    matched.forEach((item, index) => {
      const row = rows[startRow + index];
      row[1] = item.date;
      row[2] = item.type;
      row[3] = Number(item.amount || 0);
      row[4] = item.description;
      row[5] = invoiceEntries(item).reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
    });
    rows[sumRow][1] = "合计";
    rows[sumRow][3] = formulaCell(`SUM(D${startRow + 1}:D${sumRow})`, blockAmount);
    rows[sumRow][5] = formulaCell(`SUM(F${startRow + 1}:F${sumRow})`, blockInvoiceAmount);
    rows.push(Array(6).fill(null));
  }

  rows[8][1] = "合计";
  rows[8][2] = formulaCell("SUM(C4:C8)", sumAmount(items));
  rows[8][3] = formulaCell("SUM(D4:D8)", sumInvoiceAmount(items));
  return rows;
}

function formulaCell(formula, value) { return { f: formula, t: "n", v: Number(value || 0) }; }
function sumInvoiceAmount(list) { return list.reduce((sum, item) => sum + invoiceEntries(item).reduce((inner, entry) => inner + Number(entry.amount || 0), 0), 0); }
function prepareCurrentStateForExport() { syncTableControlsToItems(); renderSummary(); renderReportPreview(); }
function validateExportMeta() { const project = $("#projectInput").value.trim(); const person = $("#personInput").value.trim(); if (project && person) return true; setStatus(!project && !person ? "请先填写关联项目编号和报销人，再导出文件。" : !project ? "请先填写关联项目编号，再导出文件。" : "请先填写报销人，再导出文件。"); (!project ? $("#projectInput") : $("#personInput")).focus(); return false; }
function exportBaseFileName(fallback) { const project = $("#projectInput").value.trim(); const person = $("#personInput").value.trim(); return sanitizeFileName([project, person].filter(Boolean).join("-") || fallback); }
function sanitizeFileName(value) { return String(value || "").replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, "").slice(0, 80) || "自动整理报销表"; }

function applyTemplateSheetStyle(ws) {
  const range = XLSX.utils.decode_range(ws["!ref"]);
  for (let r = range.s.r; r <= range.e.r; r += 1) {
    for (let c = 0; c <= 4; c += 1) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (!ws[ref]) ws[ref] = { t: "z", v: null };
      ws[ref].s = {
        font: { name: "微软雅黑", sz: 10 },
        alignment: { vertical: "center", wrapText: c === 4 },
        border: { top: { style: "thin", color: { rgb: "D9D9D9" } }, bottom: { style: "thin", color: { rgb: "D9D9D9" } }, left: { style: "thin", color: { rgb: "D9D9D9" } }, right: { style: "thin", color: { rgb: "D9D9D9" } } },
      };
    }
  }
}

async function exportScreenshotsDoc() {
  if (!validateExportMeta()) return;
  prepareCurrentStateForExport();
  const ordered = previewOrderedItems();
  const rows = ordered.filter((item) => item.imageUrl);
  const missingScreenshots = ordered.length - rows.length;
  if (!rows.length) return setStatus("没有可导出的截图。");
  if (window.JSZip) return exportScreenshotsDocx(rows, missingScreenshots);
  const cards = await Promise.all(rows.map(async (item) => {
    const dataUrl = await imageUrlToFittedDataUrl(item.imageUrl);
    return `<td class="shot-cell"><div class="shot-frame"><img src="${dataUrl}"></div></td>`;
  }));
  const pages = [];
  for (let start = 0; start < cards.length; start += 16) {
    const pageCards = cards.slice(start, start + 16);
    while (pageCards.length < 16) pageCards.push(`<td class="shot-cell empty"></td>`);
    pages.push(`<div class="page"><table class="shot-table"><tr>${pageCards.slice(0, 8).join("")}</tr><tr>${pageCards.slice(8, 16).join("")}</tr></table></div>`);
  }
  const html = `<!doctype html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><meta name="ProgId" content="Word.Document"><meta name="Generator" content="Microsoft Word"><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><style>@page{size:841.9pt 595.3pt;margin:90pt 72pt 90pt 72pt}@page WordSection1{size:841.9pt 595.3pt;mso-page-orientation:landscape;margin:90pt 72pt 90pt 72pt}body{margin:0}div.WordSection1{page:WordSection1}.page{width:697.7pt;height:405.6pt;page-break-after:always;overflow:hidden}.shot-table{width:697.7pt;height:405.6pt;border-collapse:collapse;table-layout:fixed;mso-table-lspace:0pt;mso-table-rspace:0pt}.shot-cell{width:87.2pt;height:202.8pt;padding:0;border:0.75pt solid #d9d9d9;vertical-align:middle;text-align:center;overflow:hidden;page-break-inside:avoid}.shot-frame{width:100%;height:100%;overflow:hidden;text-align:center}.shot-frame img{display:block;width:100%;height:100%;border:0}.empty{border-color:#eeeeee}.page:last-child{page-break-after:auto}</style></head><body><div class="WordSection1">${pages.join("")}</div></body></html>`;
  const fileName = `${exportBaseFileName("报销")}-付款截图.doc`;
  downloadBlob(new Blob(["\ufeff" + html], { type: "application/msword;charset=utf-8" }), fileName);
  setStatus(missingScreenshots ? `已导出：${fileName}。另有 ${missingScreenshots} 条明细没有付款截图，未放入截图文件。` : `已导出：${fileName}。`);
}

async function exportScreenshotsDocx(rows, missingScreenshots = 0) {
  setStatus("正在生成付款截图 Word...");
  const zip = new JSZip();
  const images = await Promise.all(rows.map(async (item, index) => ({
    id: index + 1,
    ...(await imageUrlToOriginalImageData(item.imageUrl)),
  })));
  images.forEach((image) => zip.file(`word/media/image${image.id}.png`, image.data));
  zip.file("[Content_Types].xml", docxContentTypes(images.length));
  zip.folder("_rels").file(".rels", docxRootRels());
  zip.folder("word").file("document.xml", docxDocumentXml(images));
  zip.folder("word").folder("_rels").file("document.xml.rels", docxDocumentRels(images.length));
  const blob = await zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  const fileName = `${exportBaseFileName("报销")}-付款截图.docx`;
  downloadBlob(blob, fileName);
  setStatus(missingScreenshots ? `已导出：${fileName}。另有 ${missingScreenshots} 条明细没有付款截图，未放入截图文件。` : `已导出：${fileName}。请在浏览器下载记录或系统“下载”文件夹中查看；网页无法直接打开本地文件夹。`);
}

function docxDocumentXml(images) {
  const pages = [];
  for (let start = 0; start < images.length; start += 16) pages.push(docxTable(images.slice(start, start + 16), start + 16 < images.length));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${pages.join("")}<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1800" w:right="1440" w:bottom="1800" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
}

function docxTable(pageImages, addBreak) {
  const cells = Array.from({ length: 16 }, (_, index) => docxCell(pageImages[index]));
  return `<w:tbl><w:tblPr><w:tblW w:w="13954" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${docxBorder("top")}${docxBorder("left")}${docxBorder("bottom")}${docxBorder("right")}${docxBorder("insideH")}${docxBorder("insideV")}</w:tblBorders></w:tblPr><w:tblGrid>${Array.from({ length: 8 }, () => `<w:gridCol w:w="1744"/>`).join("")}</w:tblGrid><w:tr><w:trPr><w:trHeight w:val="4056" w:hRule="exact"/></w:trPr>${cells.slice(0, 8).join("")}</w:tr><w:tr><w:trPr><w:trHeight w:val="4056" w:hRule="exact"/></w:trPr>${cells.slice(8, 16).join("")}</w:tr></w:tbl>${addBreak ? `<w:p><w:r><w:br w:type="page"/></w:r></w:p>` : ""}`;
}

function docxCell(image) {
  const content = image ? docxImage(image) : "";
  return `<w:tc><w:tcPr><w:tcW w:w="1744" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r>${content}</w:r></w:p></w:tc>`;
}

function docxImage(image) {
  const width = 1107440;
  const height = Math.max(1, Math.round(width * image.height / image.width));
  return `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${width}" cy="${height}"/><wp:docPr id="${image.id}" name="付款截图${image.id}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${image.id}" name="image${image.id}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId${image.id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${width}" cy="${height}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
}

function docxBorder(name) { return `<w:${name} w:val="single" w:sz="6" w:color="D9D9D9"/>`; }
function docxContentTypes(count) { return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`; }
function docxRootRels() { return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`; }
function docxDocumentRels(count) { return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${Array.from({ length: count }, (_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${index + 1}.png"/>`).join("")}</Relationships>`; }
function dataUrlToUint8Array(dataUrl) { const base64 = dataUrl.split(",")[1] || ""; const binary = atob(base64); const bytes = new Uint8Array(binary.length); for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i); return bytes; }

async function exportInvoicesPdf() {
  if (!validateExportMeta()) return;
  prepareCurrentStateForExport();
  const ordered = previewOrderedItems();
  const invoiceItems = ordered.flatMap((item) => invoiceEntries(item).filter((entry) => entry.file || entry.url));
  const missingFiles = ordered.flatMap((item) => invoiceEntries(item).filter((entry) => !entry.file && !entry.url && entry.name));
  if (!invoiceItems.length) return setStatus("没有可导出的发票 PDF。请先上传发票 PDF 文件。");
  if (!window.PDFLib) return setStatus("PDF 合并组件还没加载完成，请稍后再试。");
  const merged = await PDFLib.PDFDocument.create();
  for (const invoice of invoiceItems) {
    const sourceBytes = invoice.file ? await invoice.file.arrayBuffer() : await (await fetch(invoice.url)).arrayBuffer();
    const source = await PDFLib.PDFDocument.load(sourceBytes);
    const pages = await merged.copyPages(source, source.getPageIndices());
    pages.forEach((page) => merged.addPage(page));
  }
  const bytes = await merged.save();
  const fileName = `${exportBaseFileName("报销")}-发票.pdf`;
  downloadBlob(new Blob([bytes], { type: "application/pdf" }), fileName);
  setStatus(missingFiles.length ? `已导出：${fileName}。另有 ${missingFiles.length} 条发票记录只有文件名，需重新上传 PDF 后才能合并。` : `已导出：${fileName}。`);
}

async function exportReportPreviewImage() {
  if (!validateExportMeta()) return;
  prepareCurrentStateForExport();
  if (!window.html2canvas) return setStatus("预览截图组件还没加载完成，请稍后再试。");
  const panel = $("#reportPreviewPanel");
  const preview = $("#reportPreview");
  if (!panel || !preview) return setStatus("没有找到报销单预览区域。");
  setStatus("正在生成报销单预览图...");
  const restore = prepareReportPreviewCapture(panel, preview);
  await nextFrame();
  try {
    const exportScale = getReportPreviewExportScale(panel);
    const canvas = await html2canvas(panel, {
      backgroundColor: "#fffdf8",
      scale: exportScale,
      useCORS: true,
      logging: false,
      width: panel.scrollWidth,
      height: panel.scrollHeight,
      windowWidth: Math.max(document.documentElement.clientWidth, panel.scrollWidth),
      windowHeight: Math.max(document.documentElement.clientHeight, panel.scrollHeight),
    });
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return setStatus("生成预览图失败，请重试。");
    const fileName = `${exportBaseFileName("报销")}-报销单预览.png`;
    downloadBlob(blob, fileName);
    markReportPreviewExportDone(fileName);
  } catch (error) {
    console.error(error);
    setStatus("生成预览图失败，请重试。");
  } finally {
    restore();
  }
}

function getReportPreviewExportScale(panel) {
  const width = Math.max(panel.scrollWidth, panel.getBoundingClientRect().width, 1);
  const height = Math.max(panel.scrollHeight, panel.getBoundingClientRect().height, 1);
  const targetWidth = 3600;
  const maxPixels = 24000000;
  const sharpScale = Math.max(3, targetWidth / width);
  const safeScale = Math.sqrt(maxPixels / (width * height));
  return Math.max(2, Math.min(4, sharpScale, safeScale));
}

function prepareReportPreviewCapture(panel, preview) {
  const previous = { panelStyle: panel.getAttribute("style"), previewStyle: preview.getAttribute("style"), sortStyles: [...panel.querySelectorAll(".preview-sort-actions")].map((node) => [node, node.getAttribute("style")]) };
  const captureWidth = Math.max(panel.scrollWidth, preview.scrollWidth + 30, 900);
  panel.style.width = `${captureWidth}px`;
  panel.style.maxWidth = "none";
  preview.style.overflow = "visible";
  preview.style.width = "100%";
  preview.style.maxWidth = "none";
  previous.sortStyles.forEach(([node]) => { node.style.display = "none"; });
  return () => {
    if (previous.panelStyle === null) panel.removeAttribute("style"); else panel.setAttribute("style", previous.panelStyle);
    if (previous.previewStyle === null) preview.removeAttribute("style"); else preview.setAttribute("style", previous.previewStyle);
    previous.sortStyles.forEach(([node, style]) => { if (style === null) node.removeAttribute("style"); else node.setAttribute("style", style); });
  };
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

async function imageUrlToDataUrl(url) {
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob); });
}

async function imageUrlToFittedDataUrl(url) {
  const image = await loadImage(url);
  const width = 640;
  const height = 930;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const drawWidth = Math.round(image.naturalWidth * scale);
  const drawHeight = Math.round(image.naturalHeight * scale);
  const left = Math.round((width - drawWidth) / 2);
  const top = Math.round((height - drawHeight) / 2);
  ctx.drawImage(image, left, top, drawWidth, drawHeight);
  return canvas.toDataURL("image/png");
}

async function imageUrlToOriginalImageData(url) {
  const image = await loadImage(url);
  return { data: dataUrlToUint8Array(await imageUrlToDataUrl(url)), width: image.naturalWidth || 1, height: image.naturalHeight || 1 };
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

function invoiceTotalByCategory(category) {
  return items.filter((item) => item.category === category && hasInvoice(item) === "是").reduce((sum, item) => sum + Number(item.invoiceAmount || item.amount || 0), 0);
}
function csvCell(value) { return `"${String(value ?? "").replace(/"/g, '""')}"`; }
function downloadBlob(blob, fileName) { const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = fileName; link.click(); URL.revokeObjectURL(url); dirty = false; saveDraft(false); markExportDone(fileName); }
function markExportDone(fileName) { setStatus(`已导出：${fileName}。请在浏览器下载记录或系统“下载”文件夹中查看；网页无法直接打开本地文件夹。`); }
function markReportPreviewExportDone(fileName) { setStatus(`已导出 PNG 图片：${fileName}。手机端请在浏览器下载记录或“文件”App 中打开，长按图片或点分享后选择“保存到相册”。`); }
function openImageViewer(id) { const item = items.find((entry) => entry.id === id); if (!item) return; viewerImage.src = item.imageUrl; viewerCaption.textContent = item.fileName; imageViewer.classList.add("open"); document.body.classList.add("viewer-open"); }
function closeImageViewer() { imageViewer.classList.remove("open"); viewerImage.removeAttribute("src"); document.body.classList.remove("viewer-open"); }
function openTextViewer(id) { const item = items.find((entry) => entry.id === id); if (!item) return; rawText.textContent = item.rawText || "无 OCR 原文"; textViewer.classList.add("open"); document.body.classList.add("viewer-open"); }
function closeTextViewer() { textViewer.classList.remove("open"); document.body.classList.remove("viewer-open"); }
function closePdfViewer() { pdfPreviewRun += 1; pdfViewer.classList.remove("open"); pdfPages.innerHTML = ""; document.body.classList.remove("viewer-open"); }
function escapeHtml(value) { return String(value ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function setStatus(message) { statusBar.textContent = message; }
renderAll();
