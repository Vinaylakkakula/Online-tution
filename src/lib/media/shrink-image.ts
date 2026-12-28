/** Longest side, in pixels. Pages of handwriting need more detail than website pictures. */
export const WEBSITE_IMAGE_SIDE = 1920;
export const DOCUMENT_IMAGE_SIDE = 2400;

/**
 * Makes a photo smaller in the browser before it is uploaded, as WebP. This also drops hidden
 * photo data such as the GPS position. The original comes back unchanged when it is an animation
 * or another type, when it cannot be read, or when the new copy would not be smaller.
 */
export async function shrinkImage(file: File, maxSide: number): Promise<File> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    // Already the right format and size (it may also be an animated WebP): do not compress twice.
    if (file.type === "image/webp" && scale === 1) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const encode = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.82));
    let blob = await encode("image/webp");
    // Browsers that cannot write WebP answer with PNG. A photo is then better as JPEG.
    if (blob?.type !== "image/webp") blob = file.type === "image/jpeg" ? await encode("image/jpeg") : null;
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, "") || "image";
    return new File([blob], `${name}.${blob.type === "image/webp" ? "webp" : "jpg"}`, { type: blob.type });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}
