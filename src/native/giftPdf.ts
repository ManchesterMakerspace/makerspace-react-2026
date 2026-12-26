import { registerPlugin } from '@capacitor/core';

interface AndroidGiftPdf {
  save(options: { filename: string; base64: string }): Promise<void>;
}

let bridge: AndroidGiftPdf;

// Android WebView cannot download a blob: link. Pass only the bytes already
// fetched via the portal session, never a URL or credentials to fetch again.
export async function saveAndroidGiftPdf(filename: string, pdf: Blob) {
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(new Error('PDF read cancelled.'));
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.readAsDataURL(pdf);
  });
  bridge ||= registerPlugin<AndroidGiftPdf>('MakerspaceGiftPdf');
  await bridge.save({ filename, base64 });
}
