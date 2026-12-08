import { getAssetStore } from "@/adapters/assets";
import { idSchema } from "@/domain/catalog";
import { Problem } from "@/domain/problem";
import { api, privateHeaders } from "@/lib/http";
import { isInlineSvgPath, svgMime } from "@/lib/inline-svg";
import { isMathModelPath, mathModelMime } from "@/lib/math-model-reference";
import { getAsset, imageMime } from "@/services/assets";

type Route = { params: Promise<{ id: string }> };

export const GET = api<Route>(async (request, { ownerId }, { params }) => {
  const id = idSchema.parse((await params).id);
  const url = new URL(request.url);
  const model = isMathModelPath(url.pathname + url.search);
  const asset = await getAsset(id, ownerId, model);
  if (!asset || (isInlineSvgPath(url.pathname + url.search) && asset.mimeType !== svgMime)) {
    throw new Problem(404, "NOT_FOUND", "找不到这份资源。");
  }
  const object = await getAssetStore().get(asset.storageKey);
  if (!object) throw new Problem(503, "ASSET_UNAVAILABLE", "暂时无法读取原图，请稍后重试。");
  const encodedName = encodeURIComponent(asset.originalFilename)
    .replace(/['()*]/g, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase());
  const disposition = url.searchParams.get("download") === "1" ? "attachment" : "inline";
  const mime = model ? mathModelMime : imageMime(asset.mimeType);
  const styleHash = mime === svgMime ? asset.extraJson.svgStyleHash : undefined;
  const stylePolicy = typeof styleHash === "string" && /^[A-Za-z0-9+/]{43}=$/.test(styleHash)
    ? `; style-src 'sha256-${styleHash}'` : "";
  return new Response(object.body, {
    headers: {
      ...privateHeaders,
      "Content-Type": mime === svgMime || model ? `${mime}; charset=utf-8` : mime,
      "Content-Length": String(object.size),
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodedName}`,
      "Content-Security-Policy": `default-src 'none'; sandbox${stylePolicy}`,
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
});
