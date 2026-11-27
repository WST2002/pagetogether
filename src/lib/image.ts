export function fitSize(width: number, height: number, maxSide = 1536): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const scale = maxSide / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// A photo with almost no marks at all (a blank page, a wall, a covered lens). The AI tends to invent a page for these,
// so they are stopped before any reading. Share of pixels clearly lighter or darker than the page colour; real
// notebook photos measured 27% or more, printed sample pages about 4%.
export function looksBlank(rgba: Uint8ClampedArray, limit = 0.003): boolean {
  const lum: number[] = [];
  for (let i = 0; i + 2 < rgba.length; i += 4) lum.push(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
  if (!lum.length) return true;
  const median = [...lum].sort((a, b) => a - b)[Math.floor(lum.length / 2)];
  const marks = lum.filter((value) => Math.abs(value - median) > 30).length;
  return marks / lum.length < limit;
}

// A PNG with a see-through background would turn black as a JPEG and hide dark ink: lay it on white paper first.
function drawOnWhite(context: OffscreenCanvasRenderingContext2D, bitmap: ImageBitmap, width: number, height: number): void {
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
}

export async function prepareImage(file: Blob): Promise<{ blob: Blob; base64: string; mimeType: "image/jpeg"; blank: boolean }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const size = fitSize(bitmap.width, bitmap.height);
  const canvas = new OffscreenCanvas(size.width, size.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare the photo: this browser cannot draw images. Try Chrome.");
  drawOnWhite(context, bitmap, size.width, size.height);
  const small = fitSize(bitmap.width, bitmap.height, 160);
  const probe = new OffscreenCanvas(small.width, small.height).getContext("2d");
  if (probe) drawOnWhite(probe, bitmap, small.width, small.height);
  const blank = probe ? looksBlank(probe.getImageData(0, 0, small.width, small.height).data) : false;
  bitmap.close();
  const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { blob, base64: btoa(binary), mimeType: "image/jpeg", blank };
}
