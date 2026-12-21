import type { RequestHandler } from "express";

export const apiDocsContentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
].join("; ");

export const setApiDocsContentSecurityPolicy: RequestHandler = (_request, response, next) => {
  response.setHeader("Content-Security-Policy", apiDocsContentSecurityPolicy);
  next();
};
