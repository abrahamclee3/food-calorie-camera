export type ImgMime = "image/jpeg" | "image/png" | "image/webp";
const SUPPORTED: ImgMime[] = ["image/jpeg", "image/png", "image/webp"];

function readDataUrl(file: File) {
  return new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(file); });
}
const strip = (d: string) => d.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");

export async function prepareImage(file: File): Promise<{ imageBase64: string; mimeType: ImgMime; previewUrl: string }> {
  const dataUrl = await readDataUrl(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; });
    const max = 1280;
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const ctx = c.getContext("2d"); if (!ctx || !w || !h) throw new Error("no canvas");
    ctx.drawImage(img, 0, 0, w, h);
    const out = c.toDataURL("image/jpeg", 0.8);
    if (!out.startsWith("data:image/jpeg")) throw new Error("encode failed");
    return { imageBase64: strip(out), mimeType: "image/jpeg", previewUrl: out };
  } catch {
    const t = file.type as ImgMime;
    if (!SUPPORTED.includes(t)) throw new Error("That image format is not supported. Try a JPEG, PNG, or WebP photo.");
    return { imageBase64: strip(dataUrl), mimeType: t, previewUrl: dataUrl };
  }
}
