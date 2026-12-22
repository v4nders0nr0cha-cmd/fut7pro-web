// Cada seção pode carregar sem bloquear a navegação ou desmontar o provedor da Central.
export default function SubscriptionLoading() {
  return (
    <p role="status" className="py-6 text-sm text-zinc-300">
      Carregando dados da assinatura…
    </p>
  );
}
