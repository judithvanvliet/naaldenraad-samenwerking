// Foto's verkleinen in de browser vóór het uploaden. Door opnieuw te tekenen op een canvas verdwijnen ook
// alle metadata (EXIF, GPS-locatie, toesteltype). De bucket weigert zelf alles behalve WebP/JPEG tot 1 MB.

const MAX_BREEDTE = 1600;
const MAX_HOOGTE = 1600;
const MAX_BYTES = 1024 * 1024;

export type Verkleind = { blob: Blob; extensie: "webp" | "jpg" };

export class FotoFout extends Error {}

function naarBlob(canvas: HTMLCanvasElement, type: string, kwaliteit: number): Promise<Blob | null> {
  return new Promise((ok) => canvas.toBlob(ok, type, kwaliteit));
}

export async function verkleinFoto(bestand: File): Promise<Verkleind> {
  if (!bestand.type.startsWith("image/")) throw new FotoFout("Kies een foto (JPG, PNG of WebP).");
  let beeld: ImageBitmap;
  try {
    beeld = await createImageBitmap(bestand, { imageOrientation: "from-image" });
  } catch {
    throw new FotoFout("Deze foto kan de browser niet openen. Kies een JPG of PNG (iPhone: stel de camera in op 'Meest compatibel').");
  }
  const schaal = Math.min(1, MAX_BREEDTE / beeld.width, MAX_HOOGTE / beeld.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(beeld.width * schaal));
  canvas.height = Math.max(1, Math.round(beeld.height * schaal));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new FotoFout("Het verkleinen van de foto lukte niet.");
  ctx.drawImage(beeld, 0, 0, canvas.width, canvas.height);
  beeld.close();

  for (const kwaliteit of [0.8, 0.7, 0.6, 0.5]) {
    const webp = await naarBlob(canvas, "image/webp", kwaliteit);
    // Oudere Safari maakt geen WebP en geeft dan PNG terug: val terug op JPEG.
    if (webp && webp.type === "image/webp") {
      if (webp.size <= MAX_BYTES) return { blob: webp, extensie: "webp" };
      continue;
    }
    const jpg = await naarBlob(canvas, "image/jpeg", kwaliteit + 0.05);
    if (jpg && jpg.size <= MAX_BYTES) return { blob: jpg, extensie: "jpg" };
  }
  throw new FotoFout("De foto blijft te groot. Kies een kleinere foto.");
}
