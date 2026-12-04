"use client";

/**
 * Photos for archive items and journal days.
 *
 * Files live in the private "attachments" bucket under "<user id>/…";
 * storage policies let each user reach only their own folder.
 * Photos are shrunk in the browser before upload (max 1600 px, JPEG),
 * and shown through short-lived signed links.
 */
import { useEffect, useState } from "react";
import { createClient } from "./supabase/client";

const BUCKET = "attachments";
const MAX_SIDE = 1600;
const MAX_INPUT_BYTES = 25 * 1024 * 1024; // refuse huge files before even reading them
const LINK_SECONDS = 60 * 60;

let client: ReturnType<typeof createClient> | null = null;
const sb = () => (client ??= createClient());

// "image/*" lets iPhones convert HEIC photos to JPEG when picking them.
export const ACCEPTED_IMAGES = "image/*";

/** Shrink and re-encode a photo as JPEG. Also strips location data (EXIF). */
async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("This file isn't a supported image. Try a JPG, PNG or WebP photo.");
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process the photo.");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  if (!blob) throw new Error("Could not process the photo.");
  return blob;
}

/** Upload a photo for the signed-in user and return its storage path. */
export async function uploadImage(file: File): Promise<string> {
  if (file.size > MAX_INPUT_BYTES) throw new Error("That photo is too large (max 25 MB).");
  const { data } = await sb().auth.getUser();
  if (!data.user) throw new Error("Please sign in again.");
  const blob = await compress(file);
  const path = `${data.user.id}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb().storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error("Upload failed", { cause: error });
  return path;
}

export async function removeAttachment(path: string) {
  urlCache.delete(path);
  await sb().storage.from(BUCKET).remove([path]);
}

/** Delete every photo of the signed-in user (used when deleting all data or the account). */
export async function removeAllAttachments(userId: string) {
  for (;;) {
    const { data, error } = await sb().storage.from(BUCKET).list(userId, { limit: 100 });
    if (error) return { error };
    if (!data?.length) return { error: null };
    const { error: rmError } = await sb()
      .storage.from(BUCKET)
      .remove(data.map((f) => `${userId}/${f.name}`));
    if (rmError) return { error: rmError };
    urlCache.clear();
  }
}

// Signed links are cached so lists don't ask for a new link on every render.
const urlCache = new Map<string, { url: string; expires: number }>();

export async function signedUrl(path: string): Promise<string | null> {
  const hit = urlCache.get(path);
  if (hit && hit.expires > Date.now() + 60_000) return hit.url;
  const { data } = await sb().storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS);
  if (!data?.signedUrl) return null;
  urlCache.set(path, { url: data.signedUrl, expires: Date.now() + LINK_SECONDS * 1000 });
  return data.signedUrl;
}

/** Signed link for a stored photo (null while loading or when there is none). */
export function useImageUrl(path?: string | null) {
  const [state, setState] = useState<{ path: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    void signedUrl(path).then((url) => alive && setState({ path, url }));
    return () => {
      alive = false;
    };
  }, [path]);
  return path && state?.path === path ? state.url : null;
}
