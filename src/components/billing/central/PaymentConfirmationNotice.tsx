"use client";
import { buildFut7ProOfficialWhatsAppUrl } from "@/config/fut7pro-contact";
import { Notice } from "./Common";
import s from "./central.module.css";

export const PAYMENT_CONFIRMATION_MESSAGE =
  "Seu pagamento foi localizado. Estamos confirmando a liberação da sua assinatura. Não é necessário pagar novamente.";

export default function PaymentConfirmationNotice() {
  return (
    <Notice>
      <p>{PAYMENT_CONFIRMATION_MESSAGE}</p>
      <p>
        Se a confirmação continuar pendente, solicite uma conferência ao suporte. Informe o grupo e
        a referência da cobrança em Pagamentos.
      </p>
      <a
        className={s.linkButton}
        href={buildFut7ProOfficialWhatsAppUrl(
          "Olá! Meu pagamento foi localizado, mas a confirmação da assinatura continua pendente. Preciso de uma conferência."
        )}
        target="_blank"
        rel="noopener noreferrer"
      >
        Solicitar conferência ao suporte
      </a>
    </Notice>
  );
}
