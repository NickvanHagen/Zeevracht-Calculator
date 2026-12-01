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
  const validity = formatDate(d.validity, data.language);
  const terms = [
    imp && t("Het tarief is gebaseerd op de huidige USD-wisselkoers. Bij facturering geldt de daadwerkelijke wisselkoers van het schip.", "The rate is based on the current USD exchange rate. The actual exchange rate applicable to the vessel will be used for invoicing."),
    mode === "lcl" && t("Het tarief is gebaseerd op stapelbare goederen.", "The rate is based on stackable cargo."),
    !services.dg && t("Het tarief geldt uitsluitend voor niet-gevaarlijke goederen (non-DG).", "The rate applies exclusively to non-dangerous goods (non-DG)."),
    imp && services.customs && t("Douane-inklaring met één HS-code is inbegrepen. Elke aanvullende HS-code kost € 13,50.", "Import customs clearance includes one HS code. Each additional HS code is charged at €13.50."),
    imp && t("Invoerrechten, btw en de voorschotprovisie van 3% (minimaal € 25,00) zijn uitgesloten.", "Import duties, VAT and the disbursement fee of 3% (minimum €25.00) are excluded."),
    imp && mode === "lcl" && t("De goederen worden geleverd op europallets. Bij aflevering zonder palletomruil brengen wij € 27,50 per pallet en eenmalig € 3,50 administratiekosten in rekening.", "Goods are delivered on Euro pallets. If the pallets are not exchanged on delivery, we charge €27.50 per pallet plus a one-off administration fee of €3.50."),
    mode === "fcl" && (imp ? t("Twee uur vrije lostijd is inbegrepen. Daarna geldt een wachttarief van € 85,00 per uur.", "Two hours of unloading time are included. Additional waiting time is charged at €85.00 per hour.") : t("Twee uur vrije laadtijd is inbegrepen. Daarna geldt een wachttarief van € 85,00 per uur.", "Two hours of loading time are included. Additional waiting time is charged at €85.00 per hour.")),
    mode === "fcl" && (imp ? t("Het tarief is gebaseerd op het lossen van de container op een chassis. Plaatsing op de grond is op aanvraag mogelijk tegen een meerprijs. Het losadres moet te allen tijde goed bereikbaar zijn voor een vrachtauto.", "The rate assumes that the container is unloaded on its chassis. Ground placement may be arranged at an additional charge. The delivery site must be readily accessible by truck at all times.") : t("Het tarief is gebaseerd op het laden van de container op een chassis. Plaatsing op de grond is op aanvraag mogelijk tegen een meerprijs. Het laadadres moet te allen tijde goed bereikbaar zijn voor een vrachtauto.", "The rate assumes that the container is loaded on its chassis. Ground placement may be arranged at an additional charge. The loading site must be readily accessible by truck at all times.")),
    t("Eventuele kosten voor onder meer douane-inspectie, gasmeting, weging, ontgassing, opslag, demurrage en detentie zijn uitgesloten.", "Any costs for customs inspection, gas testing, weighing, degassing, storage, demurrage and detention, among others, are excluded."),
    t("Transportverzekering is uitgesloten. Heeft uw zending een relatief hoge waarde en beschikt u niet over een doorlopende transportverzekering? Dan adviseren wij u een transportverzekering af te sluiten.", "Cargo insurance is excluded. If your shipment is of relatively high value and you do not have an open cargo insurance policy, we recommend arranging cargo insurance."),
    t("Dit aanbod is onder voorbehoud van beschikbaarheid van het aangeboden tarief, de ruimte en het benodigde materieel.", "This offer is subject to availability of the quoted rate, space and the required equipment.") + (validity ? " " + t("Geldig tot en met ", "Valid up to and including ") + validity + "." : "")
  ].filter((term) => typeof term === "string");
  const fenex = t("Team Freight Forwarding B.V. verricht haar werkzaamheden uitsluitend in de hoedanigheid van expediteur. Op al haar activiteiten en diensten zijn de meest recente FENEX-voorwaarden van toepassing. Deze voorwaarden worden op verzoek kosteloos toegezonden en zijn tevens raadpleegbaar via de website van FENEX.", "Team Freight Forwarding B.V. acts exclusively as a freight forwarder. The latest FENEX conditions apply to all its activities and services. A copy is available free of charge on request. The conditions can also be consulted on the FENEX website.");
  const employeeName = (data.employee ?? "").split(" · ")[0].trim();
  const left = [d.customerName, d.contact, d.address, d.postalCity, d.country].map(e).filter(Boolean).join("<br>");
  const foot = (lines) => JSON.stringify(lines.join("|")).replaceAll("|", "\\A ");
  const continuation = JSON.stringify([title, clean(data.quoteNumber)].filter(Boolean).join("  ·  ")).replaceAll("<", "\\3c ");
  const footStyle = "vertical-align:top;padding-top:3mm;border-top:.25mm solid #3978a0;font:8pt/1.45 Arial;color:#294359;white-space:pre-line;width:33%;";
  return '<!doctype html><html lang="' + data.language + '"><meta charset="utf-8"><title>' + title + "</title><style>@page{size:A4;margin:13mm 16mm 31mm;@bottom-left{" + footStyle + "content:" + foot(["Team Freight Forwarding B.V.", "Marconiweg 14", "8501 XM Joure", t("Nederland", "Netherlands")]) + "}@bottom-center{" + footStyle + "text-align:left;content:" + foot(["+31 (0)513 745 220", "Ocean@tfflogistics.com", "www.tfflogistics.com"]) + "}@bottom-right{" + footStyle + "text-align:right;content:" + foot([t("KvK", "CoC") + ": 69825033", t("BTW", "VAT") + ": NL858027550B01", "IBAN: NL68 RABO 0162 6354 88", "BIC: RABONL2U"]) + ' "\\A ' + t("Pagina", "Page") + ' " counter(page) " ' + t("van", "of") + ` " counter(pages)}}
@page {margin-top:20mm;@top-left{content:${continuation};font:9pt Arial;color:#194e72;vertical-align:middle}}
@page:first {margin-top:13mm;@top-left{content:none}}
.terms-and-closing,.signature{break-inside:avoid}
p{orphans:3;widows:3}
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
.fenex{margin-top:2mm;break-inside:avoid}
.closing{margin-top:4mm}
header strong{display:block;margin-bottom:1mm}
</style><header><div>` + logo + "</div><aside><strong>Team Freight Forwarding B.V.</strong>" + meta + "</aside></header><h1>" + title + '</h1><div class="pair">' + section(t("Klant", "Customer"), left) + section(t("Referenties", "References"), refs) + "</div>" + (e(d.customerDescription) ? section(t("Omschrijving", "Description"), '<p class="description">' + e(d.customerDescription) + "</p>") : "") + section(t("Transport", "Transport details"), route) + section(t("Zending", "Shipment"), cargo) + section(t("Aangeboden tarief", "Freight offer"), (items.length ? "<p>" + t("Inbegrepen", "Included") + ": " + items.join(" · ") + "</p>" : "") + table([t("Omschrijving", "Description"), t("Aantal", "Quantity"), t("Eenheidsprijs", "Unit price"), t("Totaal", "Total")], (data.saleLines ?? []).map((l) => [l.description, l.quantity, l.unitPrice, l.total])) + '<div class="total"><div>' + t("Transporttarief", "Transport rate") + "</div><strong>" + e(data.salesPrice) + "</strong></div>") + '<div class="terms-and-closing">' + section(t("Voorwaarden", "Terms and conditions"), "<ul>" + terms.map((v) => "<li>" + e(v) + "</li>").join("") + '</ul><p class="fenex"><em>' + e(fenex) + "</em></p>") + '<div class="signature"><p class="closing">' + t("Wij vertrouwen erop u hiermee een passend voorstel te hebben gedaan en vernemen graag of wij dit transport voor u mogen verzorgen.", "We trust this quotation meets your requirements and look forward to the opportunity to handle your shipment.") + "</p>" + (employeeName && !employeeName.includes("@") ? "<p>" + e(employeeName) + "</p>" : "") + "</div></div></html>";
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
