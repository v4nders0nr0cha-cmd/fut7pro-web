import { act, renderHook, waitFor } from "@testing-library/react";
import { BillingApiError } from "@/lib/api/billing";
import useCentralResource from "../useCentralResource";

it("aguarda Retry-After para repetir a consulta do mesmo escopo", async () => {
  const clock = jest.spyOn(Date, "now").mockReturnValue(1_000);
  const load = jest
    .fn()
    .mockRejectedValueOnce(new BillingApiError("Limite excedido", 429, null, "10"))
    .mockResolvedValue("atualizado");

  try {
    const { result } = renderHook(() => useCentralResource("grupo:beneficios", load));
    await waitFor(() => expect(result.current.status).toBe(429));
    expect(result.current.error).toMatch(/Aguarde/);
    act(() => result.current.retry());
    expect(load).toHaveBeenCalledTimes(1);
    clock.mockReturnValue(11_000);
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.data).toBe("atualizado"));
    expect(load).toHaveBeenCalledTimes(2);
  } finally {
    clock.mockRestore();
  }
});

it("interpreta uma data HTTP no Retry-After", () => {
  const date = new Date(Date.now() + 60_000).toUTCString();
  expect(new BillingApiError("", 429, null, date).retryAt).toBe(Date.parse(date));
});
