/**
 * Utility functions for handling image uploads and compression.
 */

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (e) => reject(e);
    reader.readAsDataURL(file);
  });
}

/**
 * Compresses an image to max 1280px dimension and JPEG quality 0.82
 * to ensure fast uploads, snappy sync, and compact storage.
 */
export async function compressImage(file: File, maxDim = 1280, quality = 0.82): Promise<string> {
  // If not an image or SVG/GIF, return as data URL directly
  if (!file.type.startsWith("image/") || file.type.includes("svg") || file.type.includes("gif")) {
    return readFileAsDataUrl(file);
  }

  const dataUrl = await readFileAsDataUrl(file);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let width = img.width;
      let height = img.height;

      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      const compressed = canvas.toDataURL("image/jpeg", quality);
      resolve(compressed);
    };
    img.onerror = () => {
      resolve(dataUrl);
    };
    img.src = dataUrl;
  });
}

export async function processImageFiles(files: FileList | File[]): Promise<string[]> {
  const result: string[] = [];
  const fileArray = Array.from(files);
  for (const file of fileArray) {
    if (file.type.startsWith("image/")) {
      try {
        const compressed = await compressImage(file);
        result.push(compressed);
      } catch (err) {
        console.error("Error processing image file:", err);
      }
    }
  }
  return result;
}
