export const CANONICAL_SHARE_ORIGIN = "https://kairo-manager.vercel.app";

export function getCanonicalShareUrl(token: string): string {
  return `${CANONICAL_SHARE_ORIGIN}/share/${token}`;
}

export function generateRandomHexToken(byteLength = 16): string {
  if (typeof globalThis !== "undefined" && globalThis.crypto?.getRandomValues) {
    const bytes = new Uint8Array(byteLength);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return (
    Math.random().toString(16).slice(2).padEnd(16, "0") +
    Math.random().toString(16).slice(2).padEnd(16, "0")
  ).slice(0, byteLength * 2);
}
