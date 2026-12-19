import type { RouteObject } from "react-router";
import { Layout } from "#src/components/Layout";
import { LoginPage } from "#src/features/auth/LoginPage";
import { BookPage } from "#src/features/catalogue/BookPage";
import { CataloguePage } from "#src/features/catalogue/CataloguePage";
import { ManageReferencesPage } from "#src/features/manage/ManageReferencesPage";
import { ReferenceFormPage } from "#src/features/manage/ReferenceFormPage";
import { NotFoundPage } from "./NotFoundPage";
import { RequireRole } from "./RequireRole";

export const appRoutes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: "login", element: <LoginPage /> },
      {
        element: <RequireRole roles={["MEMBER", "LIBRARIAN"]} />,
        children: [
          { index: true, element: <CataloguePage /> },
          { path: "references/:id", element: <BookPage /> },
        ],
      },
      {
        element: <RequireRole roles={["LIBRARIAN"]} />,
        children: [
          { path: "manage/references", element: <ManageReferencesPage /> },
          { path: "manage/references/new", element: <ReferenceFormPage /> },
          { path: "manage/references/:id/edit", element: <ReferenceFormPage /> },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];
