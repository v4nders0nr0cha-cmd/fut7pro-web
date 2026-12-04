import { cache } from "react";
import { getApiBase } from "@/lib/get-api-base";

export const fetchPublicResource = cache(async (path: string): Promise<unknown | null> => {
  const response = await fetch(`${getApiBase()}/public/${path}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Não foi possível consultar o conteúdo público.");
  return response.json();
});
