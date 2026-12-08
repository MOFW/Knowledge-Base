export const mathModelMime = "application/vnd.hkb.math-model+json";
export const maxMathModelBytes = 16 * 1024;

const modelQuery = "inline=model";
const modelPath = /^\/api\/v1\/assets\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\?inline=model$/;
export const mathModelPath = (id: string) => `/api/v1/assets/${id}?${modelQuery}`;
export const isMathModelPath = (url: string) => modelPath.test(url);
