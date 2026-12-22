/**
 * SVG logo sanitising. Logos are small and simple, so instead of rewriting markup we
 * accept only SVGs with no active or external content and reject everything else.
 * This blocks script execution if the object URL is ever opened directly.
 */

const FORBIDDEN: { pattern: RegExp; reason: string }[] = [
  { pattern: /<!DOCTYPE|<!ENTITY/i, reason: 'DTDs and entities are not allowed' },
  { pattern: /<\s*script/i, reason: 'scripts are not allowed' },
  {
    pattern:
      /<\s*(foreignObject|iframe|embed|object|audio|video|canvas|html|body|meta|link|style)\b/i,
    reason: 'embedded documents and styles are not allowed',
  },
  { pattern: /\son[a-z]+\s*=/i, reason: 'event handlers are not allowed' },
  {
    pattern: /javascript:|vbscript:|data:(?!image\/(png|jpeg|webp|gif);base64,)/i,
    reason: 'script or data URLs are not allowed',
  },
  { pattern: /(?:xlink:)?href\s*=\s*["']\s*(?!#)/i, reason: 'external references are not allowed' },
  {
    pattern:
      /<\s*(animate|set|animateTransform|animateMotion)\b[^>]*\battributeName\s*=\s*["']?(href|xlink:href|on)/i,
    reason: 'animated links are not allowed',
  },
  { pattern: /url\(\s*["']?\s*(?!#)/i, reason: 'external url() references are not allowed' },
  { pattern: /<\?(?!xml\s)/i, reason: 'processing instructions are not allowed' },
];

export type SvgCheck = { ok: true } | { ok: false; reason: string };

export function checkSvg(markup: string): SvgCheck {
  const text = markup.trim();
  if (
    !/^(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(text) ||
    !/<\/svg>\s*$/i.test(text)
  ) {
    return { ok: false, reason: 'not an SVG document' };
  }
  for (const rule of FORBIDDEN) {
    if (rule.pattern.test(text)) return { ok: false, reason: rule.reason };
  }
  return { ok: true };
}
