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


export async function generateLclQuotePdf({logoUrl,...quote}: Input) {
  const nl = quote.language === 'nl';
  const popup = window.open('', '_blank');
  if (!popup) { window.alert(nl ? 'Sta pop-ups toe om de offerte te openen.' : 'Allow pop-ups to open the quotation.'); return; }
  popup.document.body.textContent = nl ? 'Offerte wordt opgesteld…' : 'Preparing quotation…';
  let data: LclQuotePdfTemplateData;
  try {
    data = {...quote, details:{...quote.details,note:''}, loadMeters:'',
      shipmentLines:quote.shipmentLines?.map(line=>({...line,dimensions:''})),
      logoDataUrl:await assetUrlToDataUrl(logoUrl)};
  } catch {
    popup.document.body.textContent = nl ? 'Het TFF-logo kon niet worden geladen. Probeer opnieuw.' : 'Unable to load the TFF logo. Please try again.';
    return;
  }
  // A direct PDF response preserves Content-Disposition in the browser's PDF viewer.
  const form = popup.document.createElement('form');
  form.method = 'POST';
  form.action = new URL('/api/generate-lcl-quote-pdf', window.location.origin).href;
  const payload = popup.document.createElement('input');
  payload.type = 'hidden';
  payload.name = 'quote';
  payload.value = JSON.stringify(data);
  form.append(payload);
  popup.document.body.append(form);

  // The opener keeps the print fallback available across the popup's navigation.
  const checkPreview = window.setInterval(async () => {
    if (popup.closed) { window.clearInterval(checkPreview); return; }
    try {
      if (popup.location.href === 'about:blank' || popup.document.readyState !== 'complete') return;
      window.clearInterval(checkPreview);
      if (popup.document.contentType === 'application/pdf') return;
      popup.document.open();
      popup.document.write(renderLclQuoteHtml(data));
      popup.document.close();
      await Promise.all(Array.from(popup.document.images, image => image.decode().catch(() => undefined)));
      popup.focus();
      popup.print();
    } catch {
      // Some browsers isolate their native PDF viewer from the opener.
      window.clearInterval(checkPreview);
    }
  }, 500);
  form.submit();
}
