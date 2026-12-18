import { Route, Routes } from "react-router";
import { CataloguePage } from "#src/features/catalogue/CataloguePage";
import { Layout } from "#src/components/Layout";

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<CataloguePage />} />
      </Route>
    </Routes>
  );
}
