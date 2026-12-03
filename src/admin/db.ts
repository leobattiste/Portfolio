import { createClient } from "@supabase/supabase-js";
import { backend } from "@/lib/site";

export const db = createClient(backend.url, backend.key);

export const problem = (error: unknown) =>
  error && typeof error === "object" && "message" in error
    ? String((error as { message: unknown }).message)
    : "Something went wrong. Try again.";

/* Large photos are scaled down and re-encoded before upload: 2400px on the long side is plenty. */
export async function shrink(file: File): Promise<File> {
  const max = 2400;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1_500_000) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((done) => canvas.toBlob(done, "image/webp", 0.86));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
  } catch {
    return file;
  }
}

/* Uploads a file to the public media bucket and returns its address. */
export async function upload(original: File) {
  const file = await shrink(original);
  const name = file.name
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID().slice(0, 8)}-${name || "file"}`;
  const { error } = await db.storage
    .from("media")
    .upload(path, file, { cacheControl: "31536000", contentType: file.type });
  if (error) throw error;
  return db.storage.from("media").getPublicUrl(path).data.publicUrl;
}
