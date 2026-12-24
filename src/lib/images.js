/** Browser-side image handling: drawing simulated photos and reading uploaded ones. */
import { renderInspection, toRGBA } from "@/sim/image";
import { inspectPhoto } from "@/sim/vision";

const cache = new Map();
const CACHE_SIZE = 40;

/** Data URL for an image record. Simulated images are stored as four numbers and redrawn here. */
export function imageUrl(image) {
  if (!image) return null;
  if (image.kind === "upload") return image.dataUrl;
  const key = `${image.seed}|${image.category}|${image.severity}`;
  if (!cache.has(key)) {
    const picture = renderInspection(image);
    const canvas = document.createElement("canvas");
    canvas.width = picture.width;
    canvas.height = picture.height;
    canvas.getContext("2d").putImageData(new ImageData(toRGBA(picture), picture.width, picture.height), 0, 0);
    if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value);
    cache.set(key, canvas.toDataURL("image/png"));
  }
  return cache.get(key);
}

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("This file could not be read as an image."));
    image.src = src;
  });

function draw(image, max) {
  const scale = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

/** Shrink an uploaded file so that it fits into browser storage. */
export async function readUpload(file) {
  const url = URL.createObjectURL(file);
  try {
    const { canvas } = draw(await loadImage(url), 1000);
    return { kind: "upload", name: file.name, dataUrl: canvas.toDataURL("image/jpeg", 0.85) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function analyzeUpload(image) {
  const { canvas, context } = draw(await loadImage(image.dataUrl), 560);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const gray = new Float32Array(canvas.width * canvas.height);
  for (let i = 0; i < gray.length; i += 1) gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  return inspectPhoto({ width: canvas.width, height: canvas.height, gray });
}
