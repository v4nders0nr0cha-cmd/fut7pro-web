import { getApiBase } from "../get-api-base";

describe("Origem do backend", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    delete process.env.BACKEND_URL;
    delete process.env.NEXT_PUBLIC_API_URL;
    delete process.env.API_URL;
  });

  afterEach(() => {
    process.env = env;
  });

  it("ignora o provedor antigo quando faltam as origens configuradas", () => {
    process.env.RAILWAY_BACKEND_URL = "https://legacy.example.org";
    expect(getApiBase()).toBe("https://api.fut7pro.com.br");
  });

  it("mantém o servidor local isolado e a ordem das origens", () => {
    process.env.BACKEND_URL = "http://127.0.0.1:4317/";
    process.env.NEXT_PUBLIC_API_URL = "http://127.0.0.1:3000";
    expect(getApiBase()).toBe("http://127.0.0.1:4317");
  });
});
