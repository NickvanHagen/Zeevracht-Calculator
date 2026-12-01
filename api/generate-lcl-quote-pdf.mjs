import { existsSync } from "node:fs";
const typeLabels = {
  en: {
    blokpallet: "Block pallet",
    custom: "Custom",
    europallet: "Euro pallet"
  },
  nl: {
    blokpallet: "Blokpallet",
    custom: "Afwijkend",
    europallet: "Europallet"
  }
};
const exportTerms = [
  "Alleen van toepassing op niet-gevaarlijke goederen (general cargo / NON-DG), tenzij anders vermeld.",
  "Exclusief eventuele douane-inspectiekosten (FYCO), indien van toepassing.",
  "Exclusief opslagkosten en transportverzekering, tenzij anders vermeld.",
  "Lokale kosten, inklaring, invoerrechten, belastingen en overige heffingen op bestemming zijn voor rekening van de ontvanger, tenzij anders vermeld.",
  "Onder voorbehoud van wijzigingen in vaarschema’s, roll-overs, congestie en vertragingen buiten onze invloedssfeer.",
  "Op al onze werkzaamheden zijn de Nederlandse expeditievoorwaarden (FENEX) van toepassing."
];
const importTerms = [
  "Alleen van toepassing op niet-gevaarlijke goederen (general cargo / NON-DG), tenzij anders vermeld.",
  "Inklaring inclusief 1 HS-code; iedere extra HS-code wordt belast tegen €13,50 per code.",
  "Exclusief invoerrechten, BTW en voorschotprovisie van 3% (minimum €25,-), tenzij anders vermeld.",
  "Exclusief eventuele ontgassings- en douane-inspectiekosten (FYCO), indien van toepassing.",
  "Exclusief opslagkosten en transportverzekering, tenzij anders vermeld.",
  "Exclusief demurrage- en detentiekosten, indien van toepassing.",
  "Onder voorbehoud van wijzigingen in vaarschema’s, roll-overs, congestie en vertragingen buiten onze invloedssfeer.",
  "Twee uur laden en lossen inbegrepen; daarna €85,- per extra uur."
];
const exportTermsEn = [
  "Only applicable to non-dangerous goods (general cargo / NON-DG), unless stated otherwise.",
  "Excluding any customs inspection costs (FYCO), if applicable.",
  "Excluding storage costs and transport insurance, unless stated otherwise.",
  "Local charges, import customs clearance, import duties, taxes and other charges at destination are for the account of the consignee, unless stated otherwise.",
  "Subject to changes in sailing schedules, roll-overs, congestion and delays beyond our control.",
  "All our activities are subject to the Dutch Forwarding Conditions (FENEX)."
];
const importTermsEn = [
  "Only applicable to non-dangerous goods (general cargo / NON-DG), unless stated otherwise.",
  "Import customs clearance includes 1 HS code; each additional HS code will be charged at €13.50 per code.",
  "Excluding import duties, VAT and disbursement fee of 3% (minimum €25), unless stated otherwise.",
  "Excluding any degassing and customs inspection costs (FYCO), if applicable.",
  "Excluding storage costs and transport insurance, unless stated otherwise.",
  "Excluding demurrage and detention costs, if applicable.",
  "Subject to changes in sailing schedules, roll-overs, congestion and delays beyond our control.",
  "Two hours loading and unloading included; thereafter €85 per additional hour."
];
const fclTerms = [
  "Alleen van toepassing op niet-gevaarlijke goederen (general cargo / NON-DG), tenzij anders vermeld.",
  "Onder voorbehoud van beschikbaarheid, terminalrestricties, congestie en wachttijden buiten onze invloedssfeer.",
  "Exclusief eventuele douane-inspectiekosten, opslagkosten, demurrage, detention en transportverzekering, tenzij anders vermeld.",
  "Tol, congestie, Portbase en gekozen toeslagen zijn gebaseerd op de ingevoerde route- en terminalgegevens.",
  "Op al onze werkzaamheden zijn de Nederlandse expeditievoorwaarden (FENEX) van toepassing."
];
const fclTermsEn = [
  "Only applicable to non-dangerous goods (general cargo / NON-DG), unless stated otherwise.",
  "Subject to equipment availability, terminal restrictions, congestion and waiting times beyond our control.",
  "Excluding customs inspection costs, storage, demurrage, detention and transport insurance, unless stated otherwise.",
  "Toll, congestion, Portbase and selected surcharges are based on the entered route and terminal details.",
  "All our activities are subject to the Dutch Forwarding Conditions (FENEX)."
];
function normalizeDisplayText(value) {
  return value.replaceAll("â€™", "’").replaceAll("â‚¬", "€").replaceAll("Ã—", "×").replaceAll("âœ“", "✓");
}
function escapeHtml(value) {
  return normalizeDisplayText(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}
function formatDate(value, language) {
  if (!value) {
    return "";
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }
  return new Intl.DateTimeFormat(language === "en" ? "en-GB" : "nl-NL", {
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(/* @__PURE__ */ new Date(`${value}T00:00:00`));
}
function getTerms(direction, language, mode) {
  if (mode === "fcl") {
    return language === "en" ? fclTermsEn : fclTerms;
  }
  if (language === "en") {
    return direction === "import" ? importTermsEn : exportTermsEn;
  }
  return direction === "import" ? importTerms : exportTerms;
}
function renderLclQuoteHtml(data) {
  const nl = data.language === "nl";
  const t = (dutch, english) => nl ? dutch : english;
  const loc = t("nl-NL", "en-GB");
  const mode = data.mode ?? "lcl";
  const imp = data.direction === "import";
  const d = data.details;
  const services = data.services ?? {};
  const clean = (v) => typeof v === "string" && !/^(?:-|undefined|null)$/i.test(v.trim()) ? v.trim() : "";
  const e = (v) => escapeHtml(clean(v));
  const num = (v, digits = 2) => v.toLocaleString(loc, { maximumFractionDigits: digits });
  const section = (title2, body) => body ? "<section><h2>" + title2 + "</h2>" + body + "</section>" : "";
  const rows = (items2) => items2.filter(([, v]) => clean(v)).map(([k, v]) => '<div class="row"><b>' + k + "</b><span>" + e(v) + "</span></div>").join("");
  const table = (heads, lines) => lines.length ? "<table><thead><tr>" + heads.map((h) => "<th>" + h + "</th>").join("") + "</tr></thead><tbody>" + lines.map((line) => "<tr>" + line.map((cell) => "<td>" + e(cell) + "</td>").join("") + "</tr>").join("") + "</tbody></table>" : "";
  const title = t("Zeevrachtofferte", "Ocean freight quotation") + " – " + mode.toUpperCase() + " " + (imp ? "Import" : "Export");
  const logo = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data.logoDataUrl ?? "") ? '<img alt="TFF" src="' + data.logoDataUrl + '">' : "";
  const meta = rows([[t("Offertenummer", "Quotation no."), data.quoteNumber], [t("Offertedatum", "Issue date"), formatDate(data.quoteDate ?? (/* @__PURE__ */ new Date()).toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" }), data.language)], [t("Geldig t/m", "Valid until"), formatDate(d.validity, data.language)]]);
  const refs = rows([["TFF " + t("referentie", "reference"), d.tffReference], [t("Klantreferentie", "Customer reference"), d.customerReference], ["Incoterm", d.incoterms]]);
  const route = rows([[t("Afhaaladres", "Pickup address"), d.loadingAddress], [t("Laadhaven", "Port of loading") + " (POL)", d.loadingPlace], [t("Loshaven", "Port of discharge") + " (POD)", d.unloadingPlace], [t("Afleveradres", "Delivery address"), d.unloadingAddress], [t("Transittijd", "Transit time"), data.transitTime], ["Routing", d.route]]);
  let cargo = "";
  if (mode === "fcl") {
    const lines = (data.shipmentLines ?? []).filter((l) => clean(l.type)).map((l) => [l.quantity, l.type.toUpperCase(), l.weightPerItem === "Onder 18 ton" ? t("Onder 18 ton", "Under 18 tonnes") : l.weightPerItem === "18 ton of meer" ? t("18 ton of meer", "18 tonnes or more") : l.weightPerItem]);
    cargo = table([t("Aantal", "Quantity"), t("Containertype", "Container type"), t("Brutogewicht / categorie", "Gross weight / category")], lines);
  } else {
    let count = 0, weight = 0, volume = 0, allWeights = true, allVolumes = true;
    const lines = data.palletLines.filter((l) => Number(l.quantity) > 0).map((l) => {
      const q = Number(l.quantity), dims = [l.lengthCm, l.widthCm, l.heightCm].map(Number);
      const w = q * Number(l.weightPerItemKg), v = q * dims.reduce((a, b) => a * b, 1) / 1e6;
      count += q;
      weight += w;
      volume += v;
      allWeights &&= w > 0;
      allVolumes &&= v > 0;
      return [num(q), typeLabels[data.language][l.type] ?? l.type, dims.every((n) => n > 0) ? dims.map((n) => num(n)).join(" × ") : "", w > 0 ? num(w) : "", v > 0 ? num(v, 3) : ""];
    });
    cargo = table([t("Colli", "Packages"), t("Verpakking", "Packaging"), t("Afmetingen", "Dimensions") + " (cm)", t("Bruto", "Gross") + " (kg)", "CBM"], lines);
    if (count) cargo += '<p class="totals">' + [num(count) + " " + t("colli", "packages"), allWeights ? num(weight) + " kg" : "", allVolumes ? num(volume, 3) + " CBM" : ""].filter(Boolean).join(" · ") + "</p>";
  }
  if (mode === "fcl" && services.dg === false) cargo += "<p>General Cargo / NON-DG</p>";
  if (services.dg) cargo += "<p>" + t("Gevaarlijke goederen", "Dangerous goods") + "</p>";
  const items = [services.freight && t("Zeevracht", "Ocean freight"), services.localOrigin && t("Lokale kosten laadhaven", "Origin charges"), services.localDestination && t("Lokale kosten loshaven", "Destination charges"), services.thc && "Terminal handling (THC)", services.customs && (imp ? t("Inklaring", "Import customs clearance") : t("Uitklaring", "Export customs clearance")), services.road && (imp ? t("Natransport", "On-carriage") : t("Voortransport", "Pre-carriage"))].filter(Boolean);
  const terms = getTerms(data.direction, data.language, mode).filter((_, i) => !(i === 0 && services.dg) && !(mode === "lcl" && imp && (i === 1 && !services.customs || i === 7 && !services.road)));
  const left = [d.customerName, d.contact, d.address, d.postalCity, d.country].map(e).filter(Boolean).join("<br>");
  const foot = (lines) => JSON.stringify(lines.join("|")).replaceAll("|", "\\A ");
  const footStyle = "vertical-align:top;padding-top:3mm;border-top:.25mm solid #3978a0;font:8pt/1.45 Arial;color:#294359;white-space:pre-line;width:33%;";
  return '<!doctype html><html lang="' + data.language + '"><meta charset="utf-8"><title>' + title + "</title><style>@page{size:A4;margin:13mm 16mm 31mm;@bottom-left{" + footStyle + "content:" + foot(["Team Freight Forwarding B.V.", "Marconiweg 14", "8501 XM Joure", t("Nederland", "Netherlands")]) + "}@bottom-center{" + footStyle + "text-align:left;content:" + foot(["+31 (0)513 745 220", "ocean@tfflogistics.com", "www.tfflogistics.com"]) + "}@bottom-right{" + footStyle + "text-align:right;content:" + foot([t("KvK", "CoC") + ": 69825033", t("BTW", "VAT") + ": NL858027550B01", "IBAN: NL68 RABO 0162 6354 88", "BIC: RABONL2U"]) + ' "\\A ' + t("Pagina", "Page") + ' " counter(page) " ' + t("van", "of") + ` " counter(pages)}}
*{box-sizing:border-box}
body{margin:0;color:#192f45;font:10pt/1.4 Arial,sans-serif;overflow-wrap:anywhere;-webkit-print-color-adjust:exact;print-color-adjust:exact}
header,.pair,.total{display:flex;justify-content:space-between;gap:8mm}
header{align-items:flex-start;border-bottom:1pt solid #4d86ad;padding-bottom:4mm}
header img{width:39mm;height:auto;max-height:23mm;object-fit:contain;object-position:left top}
header aside{text-align:right;font-size:9pt}
header .row{justify-content:flex-end}
h1{font-size:21pt;color:#123650;margin:6mm 0 4mm}
h2{font-size:11pt;color:#194e72;margin:4mm 0 1.5mm;break-after:avoid}
.pair>section{width:50%}
.pair h2{margin-top:0}
.row{display:flex;gap:5mm;padding:.6mm 0}
.row b{font-weight:normal;color:#4e6171;min-width:32mm}
.row span{white-space:pre-line}
p{margin:1mm 0}
.description{white-space:pre-line}
table{width:100%;border-collapse:collapse;table-layout:auto;font-size:9pt}
thead{display:table-header-group}
th{text-align:left;color:#446173;background:#f0f5f8}
td,th{border-bottom:.5pt solid #d6e1e8;padding:1.6mm}
tr,.total,li{break-inside:avoid}
.totals{text-align:right;font-weight:bold}
.total{align-items:center;margin:2mm 0;padding:3mm;background:#eaf3f9;break-inside:avoid}
.total strong{font-size:14pt}
ul{margin:1mm 0;padding-left:4mm}
li{margin-bottom:.8mm}
.closing{margin-top:4mm}
header strong{display:block;margin-bottom:1mm}
</style><header><div>` + logo + "</div><aside><strong>Team Freight Forwarding B.V.</strong>" + meta + "</aside></header><h1>" + title + '</h1><div class="pair">' + section(t("Klant", "Customer"), left) + section(t("Referenties", "References"), refs) + "</div>" + (e(d.customerDescription) ? section(t("Omschrijving", "Description"), '<p class="description">' + e(d.customerDescription) + "</p>") : "") + section(t("Transport", "Transport details"), route) + section(t("Zending", "Shipment"), cargo) + section(t("Aangeboden tarief", "Freight offer"), (items.length ? "<p>" + t("Inbegrepen", "Included") + ": " + items.join(" · ") + "</p>" : "") + table([t("Omschrijving", "Description"), t("Aantal", "Quantity"), t("Eenheidsprijs", "Unit price"), t("Totaal", "Total")], (data.saleLines ?? []).map((l) => [l.description, l.quantity, l.unitPrice, l.total])) + '<div class="total"><div>' + t("Totaal aangeboden tarief", "Total quoted rate") + "<br><small>" + t("Voor de volledige zending", "For the entire shipment") + "</small></div><strong>" + e(data.salesPrice) + "</strong></div>") + section(t("Voorwaarden", "Terms and conditions"), "<ul>" + terms.map((v) => "<li>" + e(v) + "</li>").join("") + "</ul>") + '<p class="closing">' + t("Wij vertrouwen erop u hiermee een passend voorstel te hebben gedaan en vernemen graag of wij dit transport voor u mogen verzorgen.", "We trust this quotation meets your requirements and look forward to the opportunity to handle your shipment.") + "</p>" + (e(data.employee) ? "<p>" + e(data.employee) + "</p>" : "") + "</html>";
}
const config = {
  maxDuration: 30
};
function sendJson(res, statusCode, body) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}
async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") {
    return req.body;
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const rawBody = Buffer.concat(chunks).toString("utf8");
  if (!rawBody) {
    return void 0;
  }
  return JSON.parse(rawBody);
}
function isString(value) {
  return typeof value === "string";
}
function isPalletLine(value) {
  if (!value || typeof value !== "object") {
    return false;
  }
  const line = value;
  return isString(line.quantity) && isString(line.type) && isString(line.lengthCm) && isString(line.widthCm) && isString(line.heightCm) && isString(line.weightPerItemKg);
}
function isShipmentLine(value) {
  if (!value || typeof value !== "object") {
    return false;
  }
  const line = value;
  return isString(line.dimensions) && isString(line.quantity) && isString(line.type) && isString(line.weightPerItem);
}
function isValidPayload(value) {
  if (!value || typeof value !== "object") {
    return false;
  }
  const payload = value;
  const details = payload.details;
  return (payload.direction === "import" || payload.direction === "export") && (payload.language === "nl" || payload.language === "en") && (!payload.mode || payload.mode === "lcl" || payload.mode === "fcl") && isString(payload.loadMeters) && isString(payload.salesPrice) && Array.isArray(payload.palletLines) && payload.palletLines.every(isPalletLine) && (!payload.shipmentLines || Array.isArray(payload.shipmentLines) && payload.shipmentLines.every(isShipmentLine)) && Boolean(details) && isString(details?.customerName) && isString(details?.tffReference) && isString(details?.customerReference) && isString(details?.incoterms) && isString(details?.loadingAddress) && isString(details?.loadingPlace) && isString(details?.unloadingAddress) && isString(details?.unloadingPlace) && isString(details?.route) && isString(details?.validity) && isString(details?.note) && (!payload.logoDataUrl || isString(payload.logoDataUrl)) && (!payload.bannerDataUrl || isString(payload.bannerDataUrl)) && (!payload.quoteNumber || isString(payload.quoteNumber));
}
async function getExecutablePath() {
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    return process.env.PUPPETEER_EXECUTABLE_PATH;
  }
  const localExecutable = getLocalChromeExecutable();
  if (localExecutable) {
    return localExecutable;
  }
  return (await import("@sparticuz/chromium")).default.executablePath();
}
function getLocalChromeExecutable() {
  const candidates = process.platform === "win32" ? [
    `${process.env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env["PROGRAMFILES(X86)"]}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env.PROGRAMFILES}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${process.env["PROGRAMFILES(X86)"]}\\Microsoft\\Edge\\Application\\msedge.exe`
  ] : process.platform === "darwin" ? [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
  ] : ["/usr/bin/google-chrome", "/usr/bin/chromium-browser", "/usr/bin/chromium"];
  return candidates.find((candidate) => Boolean(candidate) && existsSync(candidate));
}
async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  let browser;
  try {
    const body = await readJsonBody(req);
    if (!isValidPayload(body)) {
      sendJson(res, 400, { error: "Invalid LCL quote PDF payload" });
      return;
    }
    const html = renderLclQuoteHtml(body);
    const [{ default: automation }, { default: chromium }] = await Promise.all([import("puppeteer-core"), import("@sparticuz/chromium")]);
    browser = await automation.launch({
      args: chromium.args,
      defaultViewport: {
        deviceScaleFactor: 1,
        height: 1123,
        width: 794
      },
      executablePath: await getExecutablePath(),
      headless: true
    });
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setContent(html, { waitUntil: "load" });
    await page.emulateMediaType("print");
    const pdf = await page.pdf({
      format: "A4",
      preferCSSPageSize: true,
      printBackground: true
    });
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'inline; filename="' + (body.mode ?? "lcl") + "-" + (body.language === "en" ? "quotation" : "offerte") + '.pdf"');
    res.setHeader("Cache-Control", "no-store");
    res.end(Buffer.from(pdf));
  } catch (error) {
    console.error("LCL quote PDF generation failed", error);
    sendJson(res, 500, { error: "PDF generation failed" });
  } finally {
    await browser?.close();
  }
}
export {
  config,
  handler as default
};
