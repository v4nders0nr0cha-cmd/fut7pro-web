import { z } from "zod";

// Interrompe a validação antes de ler os itens de uma coleção acima do limite.
export function boundedArray<T extends z.ZodType>(item: T, maximum: number, message: string) {
  return z.preprocess(
    (value, context) => {
      if (Array.isArray(value) && value.length > maximum) {
        context.addIssue({
          code: "too_big",
          origin: "array",
          maximum,
          inclusive: true,
          message,
          continue: false,
        });
        return z.NEVER;
      }
      return value;
    },
    z.array(item).max(maximum, message)
  );
}
