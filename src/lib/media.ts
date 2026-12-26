/** This is a private gift app, so media keeps its original quality; only very large files are limited. */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_MEDIA_CHARS = 36_000_000;
const KEEP_ORIGINAL_BYTES = 8 * 1024 * 1024;
const MAX_SIDE = 3000;

export async function fileToImage(file: File): Promise<string> {
  const bmp = await createImageBitmap(file); // throws for formats the browser cannot show
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size <= KEEP_ORIGINAL_BYTES && /^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
    bmp.close();
    return blobToDataUrl(file);
  }
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL('image/jpeg', 0.92);
}

export const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  // iOS asks before saving, and needs the file to still be there when the user agrees
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
