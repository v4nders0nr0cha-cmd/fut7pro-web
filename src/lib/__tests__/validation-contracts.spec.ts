import {
  ApiResponseSchema,
  CreateAdminSchema,
  CreateFinanceiroSchema,
  UpdateFinanceiroSchema,
  validateData,
  validateDataSafe,
} from "../validation";

const rachaId = "12345678-1234-1234-1234-123456789abc";
const entry = {
  rachaId,
  tipo: "receita",
  categoria: "mensalidade",
  descricao: "Teste",
  valor: 10,
  data: "2026-12-22T12:00:00Z",
};

describe("Contratos de validação da aplicação", () => {
  it("preserva identificadores legados e permissões tipadas", () => {
    const admin = { nome: "Teste", email: "user@example.org", rachaId, permissoes: ["read"] };
    expect(validateData(CreateAdminSchema, admin)).toEqual(admin);
    for (const change of [{ rachaId: "x" }, { email: "x" }, { permissoes: [1] }]) {
      expect(CreateAdminSchema.safeParse({ ...admin, ...change }).success).toBe(false);
    }
  });

  it("mantém valores positivos, estados permitidos e os dois formatos de erro", () => {
    expect(validateData(CreateFinanceiroSchema, entry)).toEqual(entry);
    expect(UpdateFinanceiroSchema.parse({ status: "pago" })).toEqual({ status: "pago" });
    expect(UpdateFinanceiroSchema.safeParse({ status: "outro" }).success).toBe(false);
    for (const valor of [0, -1, "10"]) {
      const invalid = { ...entry, valor };
      expect(() => validateData(CreateFinanceiroSchema, invalid)).toThrow(/Validação falhou/);
      expect(validateDataSafe(CreateFinanceiroSchema, invalid)).toEqual({
        success: false,
        errors: [expect.any(String)],
      });
    }
  });

  it("aceita detalhes heterogêneos da API e rejeita listas no lugar de objetos", () => {
    const schema = ApiResponseSchema(CreateFinanceiroSchema);
    const response = { success: true, data: entry, details: { count: 1, extra: [true] } };
    expect(schema.parse(response)).toEqual(response);
    expect(schema.safeParse({ ...response, details: [] }).success).toBe(false);
  });
});
