import { createClient } from "@supabase/supabase-js";
import { Upload } from "tus-js-client";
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

/* The media bucket accepts files up to this size. */
export const maxUpload = 500 * 1024 * 1024;
const mb = (n: number) => `${Math.round(n / 1024 / 1024)} MB`;

/* Uploads a file to the public media bucket and returns its address.
   Files over 6 MB (most videos) go up in resumable 6 MB pieces, so a dropped
   connection picks up where it stopped, and progress can be shown. */
export async function upload(original: File, onProgress?: (share: number) => void) {
  const file = await shrink(original);
  if (file.size > maxUpload)
    throw new Error(`${file.name} is ${mb(file.size)}. Files can be up to ${mb(maxUpload)}; export a smaller version and try again.`);
  const name = file.name
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID().slice(0, 8)}-${name || "file"}`;
  if (file.size <= 6 * 1024 * 1024) {
    const { error } = await db.storage
      .from("media")
      .upload(path, file, { cacheControl: "31536000", contentType: file.type });
    if (error) throw error;
    onProgress?.(1);
  } else {
    const { data } = await db.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("Your sign-in expired. Sign in again and retry the upload.");
    await new Promise<void>((resolve, reject) => {
      const job = new Upload(file, {
        endpoint: `${backend.url}/storage/v1/upload/resumable`,
        retryDelays: [0, 3000, 5000, 10000, 20000],
        headers: { authorization: `Bearer ${token}`, "x-upsert": "false" },
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        chunkSize: 6 * 1024 * 1024,
        metadata: {
          bucketName: "media",
          objectName: path,
          contentType: file.type,
          cacheControl: "31536000",
        },
        onProgress: (sent, total) => onProgress?.(total ? sent / total : 0),
        onError: (error) => {
          const text = String((error as { originalResponse?: { getBody(): string } }).originalResponse?.getBody?.() || error.message);
          reject(
            new Error(
              /maximum allowed size|exceeded/i.test(text)
                ? `${file.name} is larger than the storage limit allows. In Supabase, raise Storage → Settings → Upload file size limit to at least ${mb(file.size)}.`
                : text,
            ),
          );
        },
        onSuccess: () => resolve(),
      });
      job.findPreviousUploads().then((previous) => {
        if (previous.length) job.resumeFromPreviousUpload(previous[0]);
        job.start();
      });
    });
  }
  return db.storage.from("media").getPublicUrl(path).data.publicUrl;
}
