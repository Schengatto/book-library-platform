import type { RequestHandler } from "express";

const swaggerUiPagePaths = new Set([
  "/",
  "/index.html",
  "/index.css",
  "/swagger-ui.css",
  "/swagger-ui-bundle.js",
  "/swagger-ui-standalone-preset.js",
  "/favicon-16x16.png",
  "/favicon-32x32.png",
]);

export const serveOnlySwaggerUiPageAssets: RequestHandler = (request, _response, next) => {
  if (!swaggerUiPagePaths.has(request.path)) {
    next("router");
    return;
  }
  next();
};
