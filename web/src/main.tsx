import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { endSession } from "#src/api/auth";
import { appRoutes } from "#src/app/App";
import { createQueryClient } from "#src/app/query-client";
import "./index.css";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element not found");
}

const queryClient: QueryClient = createQueryClient({
  onUnauthenticated: () => {
    endSession(queryClient);
  },
});
const router = createBrowserRouter(appRoutes);

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
