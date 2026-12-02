import { renderLclQuoteHtml, type LclQuotePdfTemplateData } from '../pdf/lclQuotePdfTemplate';
export type { LclQuotePdfDetails as LclQuoteDetails, LclQuotePdfLanguage as LclQuoteLanguage, LclQuotePdfPalletLine as LclQuotePalletLine } from '../pdf/lclQuotePdfTemplate';
type Input = Omit<LclQuotePdfTemplateData,'logoDataUrl'> & { logoUrl: string };
function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Asset kon niet worden geladen voor PDF-generatie.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

async function assetUrlToDataUrl(assetUrl?: string) {
  if (!assetUrl) {
    return undefined;
  }

  if (assetUrl.startsWith('data:')) {
    return assetUrl;
  }

  const response = await fetch(new URL(assetUrl, window.location.href));
  if (!response.ok) {
    throw new Error('PDF asset kon niet worden geladen.');
  }

  return blobToDataUrl(await response.blob());
}


async function preparePdf({logoUrl,...quote}: Input): Promise<LclQuotePdfTemplateData> {
  return {...quote, details:{...quote.details,note:''}, loadMeters:'',
    shipmentLines:quote.shipmentLines?.map(line=>({...line,dimensions:''})),
    logoDataUrl:await assetUrlToDataUrl(logoUrl)};
}

async function fetchPdf(data: LclQuotePdfTemplateData) {
  const response = await fetch('/api/generate-lcl-quote-pdf',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) throw new Error('PDF generation failed');
  return response.blob();
}

export async function downloadLclQuotePdf(quote: Input) {
  try {
    const blob = await fetchPdf(await preparePdf(quote));
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const number = quote.quoteNumber?.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
    link.download = (number || (quote.language === 'nl' ? 'Conceptofferte' : 'Draft-quotation')) + '.pdf';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch {
    window.alert('De PDF kon niet worden gedownload. Probeer het opnieuw.');
  }
}

export async function generateLclQuotePdf(quote: Input) {
  const nl = quote.language === 'nl';
  const popup = window.open('', '_blank');
  if (!popup) { window.alert(nl ? 'Sta pop-ups toe om de offerte te openen.' : 'Allow pop-ups to open the quotation.'); return; }
  popup.document.body.textContent = nl ? 'Offerte wordt opgesteld…' : 'Preparing quotation…';
  let data: LclQuotePdfTemplateData;
  try {
    data = await preparePdf(quote);
  } catch {
    popup.document.body.textContent = nl ? 'Het TFF-logo kon niet worden geladen. Probeer opnieuw.' : 'Unable to load the TFF logo. Please try again.';
    return;
  }
  try {
    popup.location.href=URL.createObjectURL(await fetchPdf(data));
  } catch {
    popup.document.open();
    popup.document.write(renderLclQuoteHtml(data));
    popup.document.close();
    await Promise.all(Array.from(popup.document.images, image=>image.decode().catch(()=>undefined)));
    popup.focus();
    popup.print();
  }
}
