const SIDE = 96;

/**
 * A small copy of a profile picture to send to a simple room. Pictures travel inside the room's own
 * messages there: an address would show the room where the picture is kept, and make the others'
 * computers visit it.
 */
export async function smallAvatar(avatar: string | null): Promise<string | null> {
  if (!avatar) return null;
  let bitmap: ImageBitmap | null = null;
  try {
    const res = await fetch(avatar);
    if (!res.ok) return null;
    const blob = await res.blob();
    bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIDE;
    const scale = SIDE / Math.min(bitmap.width, bitmap.height);
    const w = bitmap.width * scale;
    const h = bitmap.height * scale;
    canvas.getContext("2d")?.drawImage(bitmap, (SIDE - w) / 2, (SIDE - h) / 2, w, h);
    const url = canvas.toDataURL("image/webp", 0.8);
    return url.startsWith("data:image/") ? url : null;
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}
