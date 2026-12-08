export const svgMime = "image/svg+xml";
export const maxSvgBytes = 128 * 1024;

const svgQuery = "inline=svg";
const inlineSvgPattern = /^\/api\/v1\/assets\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\?inline=svg$/;

export const inlineSvgPath = (id: string) => `/api/v1/assets/${id}?${svgQuery}`;
export const isInlineSvgPath = (url: string) => inlineSvgPattern.test(url);
