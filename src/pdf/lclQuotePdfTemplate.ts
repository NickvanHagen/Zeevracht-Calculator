import quoteGlobe from '../assets/quote-globe.webp?inline';
import quoteShip from '../assets/quote-ship.webp?inline';
import type { LclSailing } from '../types/lclSailing';
import type { ShipmentDirection, ShipmentMode } from '../types/shipment';

export type LclQuotePdfLanguage = 'nl' | 'en';

export type LclQuotePdfDetails = {
  customerDescription?: string;
  contact?: string;
  address?: string;
  postalCity?: string;
  country?: string;
  customerName: string;
  tffReference: string;
  customerReference: string;
  incoterms: string;
  loadingAddress: string;
  loadingPlace: string;
  unloadingAddress: string;
  unloadingPlace: string;
  route: string;
  validity: string;
  note: string;
};

export type LclQuotePdfPalletLine = {
  quantity: string;
  type: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  weightPerItemKg: string;
};

export type QuotePdfShipmentLine = {
  dimensions: string;
  quantity: string;
  type: string;
  weightPerItem: string;
};

export type LclQuotePdfTemplateData = {
  services?: Partial<Record<'freight'|'localOrigin'|'localDestination'|'thc'|'customs'|'road'|'dg', boolean>>;
  saleLines?: {description:string;quantity:string;unitPrice:string;total:string}[];
  employee?: string;
  transitTime?: string;
  details: LclQuotePdfDetails;
  direction: ShipmentDirection;
  language: LclQuotePdfLanguage;
  loadMeters: string;
  logoDataUrl?: string;
  mode?: ShipmentMode;
  palletLines: LclQuotePdfPalletLine[];
  quoteDate?: string;
  quoteNumber?: string;
  salesPrice: string;
  shipmentLines?: QuotePdfShipmentLine[];
  sailings?: LclSailing[];
};

const typeLabels: Record<LclQuotePdfLanguage, Record<string, string>> = {
  en: {
    blokpallet: 'Block pallet',
    custom: 'Custom',
    europallet: 'Euro pallet',
  },
  nl: {
    blokpallet: 'Blokpallet',
    custom: 'Afwijkend',
    europallet: 'Europallet',
  },
};

function normalizeDisplayText(value: string) {
  return value
    .replaceAll('\u00e2\u20ac\u2122', '’')
    .replaceAll('\u00e2\u201a\u00ac', '€')
    .replaceAll('\u00c3\u2014', '×')
    .replaceAll('\u00e2\u0153\u201c', '✓');
}

function escapeHtml(value: string) {
  return normalizeDisplayText(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatDate(value: string | undefined, language: LclQuotePdfLanguage) {
  if (!value) {
    return '';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'nl-NL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${value}T00:00:00`));
}

export function renderLclQuoteHtml(data: LclQuotePdfTemplateData) {
  const nl = data.language === 'nl';
  const t = (dutch:string, english:string) => nl ? dutch : english;
  const loc = t('nl-NL','en-GB');
  const mode = data.mode ?? 'lcl';
  const imp = data.direction === 'import';
  const d = data.details;
  const services = data.services ?? {};
  const clean = (v:unknown) => typeof v === 'string' && !/^(?:-|undefined|null)$/i.test(v.trim()) ? v.trim() : '';
  const e = (v:unknown) => escapeHtml(clean(v));
  const num = (v:number, digits=2) => v.toLocaleString(loc,{maximumFractionDigits:digits});
  const section = (title:string, body:string) => body ? '<section>'+(title ? '<h2>'+title+'</h2>' : '')+body+'</section>' : '';
  const rows = (items:Array<[string,unknown]>) => items.filter(([,v])=>clean(v)).map(([k,v])=>'<div class="row"><b>'+k+'</b><span>'+e(v)+'</span></div>').join('');
  const table = (heads:string[], lines:string[][]) => lines.length ? '<table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+lines.map(line=>'<tr>'+line.map(cell=>'<td>'+e(cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table>' : '';
  const sailings = mode === 'lcl' ? data.sailings ?? [] : [];
  const sailingDate = (value: string) => {
    const iso = /^(\d{4}-\d{2}-\d{2})(?: (\d{2}:\d{2}))?$/.exec(clean(value));
    if (!iso || !Number.isFinite(Date.parse(iso[1]))) return value;
    return new Intl.DateTimeFormat(loc, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(iso[1])) + (iso[2] ? ' ' + iso[2] : '');
  };
  const sailingColumns: { label: string; field: keyof LclSailing; date?: boolean }[] = [
    { label: t('Schip / reis', 'Vessel / voyage'), field: 'vesselVoyage' },
    { label: 'ETD', field: 'etd', date: true },
    { label: 'ETA', field: 'eta', date: true },
    { label: 'CFS cut-off', field: 'cargoCutoff', date: true },
    { label: t('Doc. cut-off', 'Docs cut-off'), field: 'documentCutoff', date: true },
    { label: t('Dagen', 'Days'), field: 'transitDays' },
    { label: 'Routing', field: 'routing' },
  ];
  const visibleSailingColumns = sailingColumns.filter(({ field }) => sailings.some(row => clean(row[field])));
  const sailingTable = visibleSailingColumns.length ? table(
    visibleSailingColumns.map(({ label }) => label),
    sailings.map(row => visibleSailingColumns.map(({ field, date }) => date ? sailingDate(row[field]) : row[field])),
  ) : '';
  const title = t('Zeevrachtofferte','Ocean freight quotation')+' – '+mode.toUpperCase()+' '+(imp?'Import':'Export');
  const origin = e(d.loadingPlace);
  const destination = e(d.unloadingPlace);
  const routeTitle = origin && destination ? origin+' <span class="route-arrow" aria-hidden="true"></span> '+destination : '';
  const customer = e(d.customerName);
  const banner = '<div class="route-banner"><div class="route-copy">'+
    (routeTitle ? '<p class="quote-type">'+title+'</p>' : '')+
    '<h1>'+(routeTitle || title)+'</h1>'+
    (customer ? '<p>'+t('Voor','For')+' '+customer+'</p>' : '')+
    '</div></div>';
  const logo = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data.logoDataUrl ?? '') ? '<img alt="TFF" src="'+data.logoDataUrl+'">' : '';
  const meta = rows([[t('Offertenummer','Quotation no.'),data.quoteNumber],[t('Offertedatum','Issue date'),formatDate(data.quoteDate ?? new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'}),data.language)],[t('Geldig t/m','Valid until'),formatDate(d.validity,data.language)]]);
  const refs = rows([[t('TFF-referentie','TFF reference'),d.tffReference],[t('Klantreferentie','Customer reference'),d.customerReference],['Incoterm',d.incoterms]]);
  const stops = rows([[t('Afhaaladres','Pickup address'),d.loadingAddress],[t('Laadhaven','Port of loading')+' (POL)',d.loadingPlace],[t('Loshaven','Port of discharge')+' (POD)',d.unloadingPlace],[t('Afleveradres','Delivery address'),d.unloadingAddress]]);
  const routeInfo = rows([[t('Transittijd','Transit time'),data.transitTime],['Routing',d.route]]);
  let cargo = '';
  if(mode==='fcl') {
    const goods = services.dg === undefined ? '' : services.dg
      ? t('Gevaarlijke goederen (DG)', 'Dangerous goods (DG)')
      : 'General Cargo / non-DG';
    const shipmentField = (label: string, value: string) => value
      ? '<div><dt>'+label+'</dt><dd>'+e(value)+'</dd></div>' : '';
    const containers = (data.shipmentLines ?? []).filter(line => clean(line.type));
    const groups = containers.map(line => {
      const type = clean(line.type).toUpperCase().replace(/^(\d+)FT$/, '$1 ft');
      const container = [clean(line.quantity), type].filter(Boolean).join(' × ');
      const weight = clean(line.weightPerItem);
      const weightLabel = /kg$/i.test(weight) ? t('Brutogewicht','Gross weight') : t('Gewichtsklasse','Weight class');
      const weightValue = weight === 'Onder 18 ton' ? t(weight,'Under 18 tonnes')
        : weight === '18 ton of meer' ? t(weight,'18 tonnes or more') : weight;
      return shipmentField('Container', container) + shipmentField(weightLabel, weightValue) +
        shipmentField(t('Goederentype','Cargo type'), goods);
    });
    if (!groups.length && goods) groups.push(shipmentField(t('Goederentype','Cargo type'), goods));
    cargo = groups.map(group => '<dl class="shipment-fields">'+group+'</dl>').join('');
  } else {
    let count=0, weight=0, volume=0, allWeights=true, allVolumes=true;
    const lines=data.palletLines.filter(l=>Number(l.quantity)>0).map(l=>{
      const q=Number(l.quantity), dims=[l.lengthCm,l.widthCm,l.heightCm].map(Number);
      const w=q*Number(l.weightPerItemKg), v=q*dims.reduce((a,b)=>a*b,1)/1e6;
      count+=q; weight+=w; volume+=v; allWeights &&= w>0; allVolumes &&= v>0;
      return [num(q),typeLabels[data.language][l.type] ?? l.type,dims.every(n=>n>0)?dims.map(n=>num(n)).join(' × '):'',w>0?num(w):'',v>0?num(v,3):''];
    });
    cargo=table([t('Colli','Packages'),t('Verpakking','Packaging'),t('Afmetingen','Dimensions')+' (cm)',t('Bruto','Gross')+' (kg)','CBM'],lines);
    if(count) cargo+='<p class="totals">'+[num(count)+' '+t('colli','packages'),allWeights?num(weight)+' kg':'',allVolumes?num(volume,3)+' CBM':''].filter(Boolean).join(' · ')+'</p>';
  }
  if(mode === 'lcl' && services.dg) cargo+='<p>'+t('Gevaarlijke goederen','Dangerous goods')+'</p>';
  const validity = formatDate(d.validity, data.language);
  const terms = [
    imp && t('Het tarief is gebaseerd op de huidige USD-wisselkoers. Bij facturering geldt de daadwerkelijke wisselkoers van het schip.', 'The rate is based on the current USD exchange rate. The actual exchange rate applicable to the vessel will be used for invoicing.'),
    mode === 'lcl' && t('Het tarief is gebaseerd op stapelbare goederen.', 'The rate is based on stackable cargo.'),
    !services.dg && t('Het tarief geldt uitsluitend voor niet-gevaarlijke goederen (non-DG).', 'The rate applies exclusively to non-dangerous goods (non-DG).'),
    imp && services.customs && t('Douane-inklaring met één HS-code is inbegrepen. Elke aanvullende HS-code kost € 13,50.', 'Import customs clearance includes one HS code. Each additional HS code is charged at €13.50.'),
    imp && t('Invoerrechten, btw en de voorschotprovisie van 3% (minimaal € 25,00) zijn uitgesloten.', 'Import duties, VAT and the disbursement fee of 3% (minimum €25.00) are excluded.'),
    imp && mode === 'lcl' && t('De goederen worden geleverd op europallets. Bij aflevering zonder palletomruil brengen wij € 27,50 per pallet en eenmalig € 3,50 administratiekosten in rekening.', 'Goods are delivered on Euro pallets. If the pallets are not exchanged on delivery, we charge €27.50 per pallet plus a one-off administration fee of €3.50.'),
    mode === 'fcl' && (imp
      ? t('Twee uur vrije lostijd is inbegrepen. Daarna geldt een wachttarief van € 85,00 per uur.', 'Two hours of unloading time are included. Additional waiting time is charged at €85.00 per hour.')
      : t('Twee uur vrije laadtijd is inbegrepen. Daarna geldt een wachttarief van € 85,00 per uur.', 'Two hours of loading time are included. Additional waiting time is charged at €85.00 per hour.')),
    mode === 'fcl' && (imp
      ? t('Het tarief is gebaseerd op het lossen van de container op een chassis. Plaatsing op de grond is op aanvraag mogelijk tegen een meerprijs. Het losadres moet te allen tijde goed bereikbaar zijn voor een vrachtauto.', 'The rate assumes that the container is unloaded on its chassis. Ground placement may be arranged at an additional charge. The delivery site must be readily accessible by truck at all times.')
      : t('Het tarief is gebaseerd op het laden van de container op een chassis. Plaatsing op de grond is op aanvraag mogelijk tegen een meerprijs. Het laadadres moet te allen tijde goed bereikbaar zijn voor een vrachtauto.', 'The rate assumes that the container is loaded on its chassis. Ground placement may be arranged at an additional charge. The loading site must be readily accessible by truck at all times.')),
    t('Eventuele kosten voor onder meer douane-inspectie, gasmeting, weging, ontgassing, opslag, demurrage en detentie zijn uitgesloten.', 'Any costs for customs inspection, gas testing, weighing, degassing, storage, demurrage and detention, among others, are excluded.'),
    t('Transportverzekering is uitgesloten. Heeft uw zending een relatief hoge waarde en beschikt u niet over een doorlopende transportverzekering? Dan adviseren wij u een transportverzekering af te sluiten.', 'Cargo insurance is excluded. If your shipment is of relatively high value and you do not have an open cargo insurance policy, we recommend arranging cargo insurance.'),
    t('Dit aanbod is onder voorbehoud van beschikbaarheid van het aangeboden tarief, de ruimte en het benodigde materieel.', 'This offer is subject to availability of the quoted rate, space and the required equipment.') +
      (validity ? ' ' + t('Geldig tot en met ', 'Valid up to and including ') + validity + '.' : ''),
  ].filter((term): term is string => typeof term === 'string');
  const fenex = t('Team Freight Forwarding B.V. verricht haar werkzaamheden uitsluitend in de hoedanigheid van expediteur. Op al haar activiteiten en diensten zijn de meest recente FENEX-voorwaarden van toepassing. Deze voorwaarden worden op verzoek kosteloos toegezonden en zijn tevens raadpleegbaar via de website van FENEX.', 'Team Freight Forwarding B.V. acts exclusively as a freight forwarder. The latest FENEX conditions apply to all its activities and services. A copy is available free of charge on request. The conditions can also be consulted on the FENEX website.');
  const customerDetails=[d.contact,d.address,d.postalCity,d.country].map(e).filter(Boolean).join('<br>');
  const foot=(lines:string[])=>JSON.stringify(lines.join('|')).replaceAll('|','\\A ');
  const continuation = JSON.stringify([title, clean(data.quoteNumber)].filter(Boolean).join('  ·  ')).replaceAll('<', '\\3c ');
  const companyFooter = foot(['Team Freight Forwarding B.V.','Marconiweg 14','8501 XM Joure',t('Nederland','Netherlands')]);
  const footStyle='vertical-align:top;padding-top:3mm;border-top:.25mm solid #3978a0;font:8pt/1.45 Arial;color:#294359;white-space:pre-line;width:33%;';
  return '<!doctype html><html lang="'+data.language+'"><meta charset="utf-8"><title>'+title+'</title><style>'+
  '@page{size:A4;margin:13mm 16mm 31mm;@bottom-left{'+footStyle+'content:'+companyFooter+'}@bottom-center{'+footStyle+'text-align:left;content:'+foot(['+31 (0)513 745 220','Ocean@tfflogistics.com','www.tfflogistics.com'])+'}@bottom-right{'+footStyle+'text-align:right;content:'+foot([t('KvK','CoC')+': 69825033',t('BTW','VAT')+': NL858027550B01','IBAN: NL68 RABO 0162 6354 88','BIC: RABONL2U'])+' "\\A '+t('Pagina','Page')+' " counter(page) " '+t('van','of')+' " counter(pages)}}'+
  `
@page {@top-left{content:${continuation};font:9pt Arial;color:#194e72;vertical-align:middle}}
@page:first {@top-left{content:none}}
.terms-page{break-before:page;padding-top:5mm;font-size:10.5pt;line-height:1.55}
.terms-page h2{font-size:19pt;margin:0 0 6mm;padding-bottom:3mm;border-bottom:.7pt solid #4d86ad}
p{orphans:3;widows:3}
/* Anchor the repeating artwork to the bottom of each printable area. */
.letterhead{position:fixed;bottom:0;left:0;right:0;height:32mm;pointer-events:none;z-index:-1;background:url("${quoteShip}") right bottom 1mm / 100% auto no-repeat;opacity:.72}
*{box-sizing:border-box}
body{margin:0;color:#192f45;font:10.5pt/1.45 Arial,sans-serif;overflow-wrap:anywhere;-webkit-print-color-adjust:exact;print-color-adjust:exact}
header,.pair,.total{display:flex;justify-content:space-between;gap:8mm}
header{align-items:flex-start;border-bottom:1pt solid #4d86ad;padding-bottom:4mm}
header img{width:39mm;height:auto;max-height:23mm;object-fit:contain;object-position:left top}
header aside{text-align:right;font-size:9pt}
header .row{justify-content:flex-end}
.route-banner{position:relative;isolation:isolate;background:#e6f3fa;padding:5mm 6mm;margin:3mm 0 7mm;break-inside:avoid}
.route-banner::after{content:"";position:absolute;inset:0 0 0 auto;width:37%;background:url("${quoteGlobe}") right 22% / 100% auto no-repeat;z-index:-1}
.route-copy{max-width:70%}
.route-arrow{display:inline-block;position:relative;width:.95em;height:.1em;background:currentColor;vertical-align:.28em;margin:0 .12em}
.route-arrow::after{content:"";position:absolute;right:0;top:50%;width:.36em;height:.36em;border-top:.1em solid;border-right:.1em solid;transform:translateY(-50%) rotate(45deg)}
.route-copy h1{font-size:23pt;line-height:1.13;color:#123650;margin:1.5mm 0}
.route-copy p{margin:0;color:#274d68}
.quote-type{font-weight:bold;font-size:10pt}
h2{font-size:11pt;color:#194e72;margin:6mm 0 2mm;break-after:avoid}
.pair{gap:0;align-items:stretch}
.pair>section{flex:1;min-width:0}
.pair>section+section{border-left:.5pt solid #d6e1e8;padding-left:6mm}
.pair>section:first-child:not(:only-child){padding-right:5mm}
.pair .row{display:grid;grid-template-columns: minmax(0, .95fr) minmax(0,1.15fr);gap:2mm;font-size:10pt;padding:1.6mm 0}
.pair .row b{min-width:0}
.stops .row{position:relative;padding-left:6mm}
.stops .row::before{content:"";position:absolute;left:1.6mm;top:3.9mm;height:100%;border-left:.65pt solid #9abfd5}
.stops .row:last-child::before{display:none}
.stops .row::after{content:"";position:absolute;left:.7mm;top:3.1mm;width:1.8mm;height:1.8mm;border: .8pt solid #1978ab;border-radius:50%;background:white}

.pair h2{margin-top:0}
.row{display:flex;gap:5mm;padding:1mm 0}
.row b{font-weight:normal;color:#4e6171;min-width:32mm}
.row span{white-space:pre-line}
p{margin:1mm 0}
.description{white-space:pre-line}
table{width:100%;border-collapse:collapse;table-layout:auto;font-size:9pt}
thead{display:table-header-group}
.sailing-options th,.sailing-options td{padding:1.35mm 1.65mm}
.sailing-options th{white-space:nowrap}
.sailing-options tbody tr:nth-child(even){background:#f5f9fc}
.sailing-note{color:#4e6171;font-size:9pt;margin-top:2mm}
th{text-align:left;color:#446173;background:#f0f5f8}
td,th{border-bottom:.5pt solid #d6e1e8;padding:1.6mm}
tr,.total,li{break-inside:avoid}
.totals{text-align:right;font-weight:bold}
.total{align-items:center;margin:3mm 0;padding:4mm;background:#eaf3f9;break-inside:avoid}
.shipment-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5mm;margin:0;padding:2mm 0 4mm;border-bottom:.8pt solid #bdd4e0;break-inside:avoid}
.shipment-fields dt{font-size:10pt;font-weight:bold;color:#496479}
.shipment-fields dd{margin:1mm 0 0;font-size:12pt}
.fcl-rate .total{margin-top:5mm;font-size:14pt;font-weight:bold;color:#123650}
.rate-summary{break-inside:avoid}
.terms-reference{font-size:9pt;color:#4e6171}
.total strong{font-size:14pt}
ul{margin:1mm 0;padding-left:4mm}
li{margin-bottom:3mm;padding-left:1mm}
li::marker{color:#3978a0}
.fenex{margin-top:14mm;padding-top:3mm;border-top:.5pt solid #d6e1e8;break-inside:avoid}
header strong{display:block;margin-bottom:1mm}
</style>`+
  '<div class="letterhead" aria-hidden="true"></div><header><div>'+logo+'</div><aside><strong>Team Freight Forwarding B.V.</strong>'+meta+'</aside></header>'+banner+'<div class="pair">'+section(t('Transporttraject','Transport route'),(stops ? '<div class="stops">'+stops+'</div>' : '')+routeInfo)+section(t('Referenties','References'),refs)+'</div>'+
  (e(d.customerDescription) ? section(t('Omschrijving','Description'),'<p class="description">'+e(d.customerDescription)+'</p>') : '')+
  section(t('Klantgegevens','Customer details'),customerDetails)+section(mode === 'fcl' ? t('Zendingsgegevens','Shipment details') : t('Zending','Shipment'),cargo)+
  (sailingTable ? '<div class="sailing-options">'+section(t('Mogelijke afvaarten','Available sailings'),sailingTable+
    '<p class="sailing-note">'+t('Geef bij boeking uw voorkeursafvaart door. Planning onder voorbehoud van beschikbaarheid en wijzigingen.', 'Please indicate your preferred sailing when booking. Schedules are subject to availability and change.')+'</p>')+'</div>' : '')+
  section(mode === 'fcl' ? '' : t('Aangeboden tarief','Freight offer'),table([t('Omschrijving','Description'),t('Aantal','Quantity'),t('Eenheidsprijs','Unit price'),t('Totaal','Total')],(data.saleLines ?? []).map(l=>[l.description,l.quantity,l.unitPrice,l.total]))+'<div class="rate-summary'+(mode === 'fcl' ? ' fcl-rate' : '')+'"><div class="total"><div>'+t('Transporttarief','Transport rate')+'</div><strong>'+e(data.salesPrice)+'</strong></div><p class="terms-reference">'+t('Zie de volgende pagina voor de voorwaarden.', 'Please see the next page for the terms and conditions.')+'</p></div>')+
  '<div class="terms-page">'+section(t('Voorwaarden','Terms and conditions'),'<ul>'+terms.map(v=>'<li>'+e(v)+'</li>').join('')+'</ul><p class="fenex"><em>'+e(fenex)+'</em></p>')+
  '</div></html>';
}
