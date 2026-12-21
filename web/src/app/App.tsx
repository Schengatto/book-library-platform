import type { RouteObject } from "react-router";
import { Layout } from "#src/components/Layout";
import { AccountPage } from "#src/features/account/AccountPage";
import { AuthScene } from "#src/features/auth/AuthScene";
import { ForgotPasswordPage } from "#src/features/auth/ForgotPasswordPage";
import { LoginPage } from "#src/features/auth/LoginPage";
import { ResetPasswordPage } from "#src/features/auth/ResetPasswordPage";
import { SignUpPage } from "#src/features/auth/SignUpPage";
import { BookPage } from "#src/features/catalogue/BookPage";
import { CataloguePage } from "#src/features/catalogue/CataloguePage";
import { DeskPage } from "#src/features/desk/DeskPage";
import { HistoryPage } from "#src/features/history/HistoryPage";
import { ImportRunPage } from "#src/features/imports/ImportRunPage";
import { ImportsPage } from "#src/features/imports/ImportsPage";
import { MyLoansPage } from "#src/features/loans/MyLoansPage";
import { ManageReferencesPage } from "#src/features/manage/ManageReferencesPage";
import { ReferenceFormPage } from "#src/features/manage/ReferenceFormPage";
import { WalletPage } from "#src/features/wallet/WalletPage";
import { NotFoundPage } from "./NotFoundPage";
import { RequireRole } from "./RequireRole";

export const appRoutes: RouteObject[] = [
  {
    element: <AuthScene />,
    children: [
      { path: "login", element: <LoginPage /> },
      { path: "signup", element: <SignUpPage /> },
      { path: "forgot-password", element: <ForgotPasswordPage /> },
      { path: "reset-password", element: <ResetPasswordPage /> },
    ],
  },
  {
    element: <Layout />,
    children: [
      {
        element: <RequireRole roles={["MEMBER", "LIBRARIAN"]} />,
        children: [
          { index: true, element: <CataloguePage /> },
          { path: "references/:id", element: <BookPage /> },
        ],
      },
      {
        element: <RequireRole roles={["MEMBER"]} />,
        children: [
          { path: "account", element: <AccountPage /> },
          { path: "me/loans", element: <MyLoansPage /> },
          { path: "wallet", element: <WalletPage /> },
        ],
      },
      {
        element: <RequireRole roles={["LIBRARIAN"]} />,
        children: [
          { path: "desk", element: <DeskPage /> },
          { path: "history", element: <HistoryPage /> },
          { path: "imports", element: <ImportsPage /> },
          { path: "imports/:runId", element: <ImportRunPage /> },
          { path: "manage/references", element: <ManageReferencesPage /> },
          { path: "manage/references/new", element: <ReferenceFormPage /> },
          { path: "manage/references/:id/edit", element: <ReferenceFormPage /> },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];
