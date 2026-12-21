import { openApiDocumentBasePath } from "#src/shared/http/openapi/openapi-routes";

export const swaggerInitializerScript = `window.onload = function () {
  window.ui = SwaggerUIBundle({
    url: "${openApiDocumentBasePath}",
    dom_id: "#swagger-ui",
    deepLinking: true,
    validatorUrl: null,
    queryConfigEnabled: false,
    presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
    plugins: [SwaggerUIBundle.plugins.DownloadUrl],
    layout: "StandaloneLayout",
  });
};
`;
