import { apiRequest } from "./http-client";

export async function deleteAccount(password: string): Promise<undefined> {
  await apiRequest<undefined>("/account", { method: "DELETE", body: JSON.stringify({ password }) });
}
