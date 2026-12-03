import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import Fut7DialogBase, { DialogHelpToggle } from "../Fut7DialogBase";

it("compartilha estado, mantém um único painel e reinicia ao fechar ou trocar contexto", () => {
  const help = { title: "Formas de pagamento", content: <p>Explicação única</p> };
  const props = {
    open: true,
    title: "Pagamento",
    help,
    helpKey: "grupo-a:payment",
    onClose: jest.fn(),
  };
  const view = render(
    <Fut7DialogBase {...props}>
      <DialogHelpToggle>Qual a diferença?</DialogHelpToggle>
    </Fut7DialogBase>
  );
  const top = screen.getByRole("button", { name: "Ajuda: Formas de pagamento" });
  const lower = screen.getByRole("button", { name: "Qual a diferença?" });
  expect(top).toHaveAttribute("aria-expanded", "false");
  expect(top).toHaveAttribute("aria-controls", lower.getAttribute("aria-controls"));
  fireEvent.click(lower);
  expect(top).toHaveAttribute("aria-expanded", "true");
  expect(screen.getAllByText("Explicação única")).toHaveLength(1);
  expect(screen.getByRole("heading", { name: "Formas de pagamento" })).toHaveFocus();
  fireEvent.click(top);
  expect(lower).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(top);
  view.rerender(<Fut7DialogBase {...props} helpKey="grupo-b:payment" />);
  expect(screen.getByRole("button", { name: "Ajuda: Formas de pagamento" })).toHaveAttribute(
    "aria-expanded",
    "false"
  );
  fireEvent.click(screen.getByRole("button", { name: "Ajuda: Formas de pagamento" }));
  view.rerender(<Fut7DialogBase {...props} open={false} />);
  view.rerender(<Fut7DialogBase {...props} />);
  expect(screen.getByRole("button", { name: "Ajuda: Formas de pagamento" })).toHaveAttribute(
    "aria-expanded",
    "false"
  );
  fireEvent.keyDown(document, { key: "Escape" });
  expect(props.onClose).toHaveBeenCalledTimes(1);
});

describe("Fut7DialogBase", () => {
  it.each([false, true])(
    "aguarda o controle de origem reativar sem roubar foco de outra escolha (%s)",
    async (moveFocus) => {
      function Harness() {
        const [open, setOpen] = useState(false);
        const [loading, setLoading] = useState(false);
        return (
          <>
            <button disabled={loading} onClick={() => setOpen(true)}>
              Origem
            </button>
            <button onClick={() => setLoading(false)}>Concluir consulta</button>
            <button>Outro destino</button>
            <Fut7DialogBase
              open={open}
              title="Pagamento"
              onClose={() => {
                setLoading(true);
                setOpen(false);
              }}
            />
          </>
        );
      }
      render(<Harness />);
      const opener = screen.getByRole("button", { name: "Origem" });
      opener.focus();
      fireEvent.click(opener);
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Fechar modal" })).toHaveFocus()
      );
      fireEvent.keyDown(document, { key: "Escape" });
      expect(opener).toBeDisabled();
      const other = screen.getByRole("button", { name: "Outro destino" });
      if (moveFocus) other.focus();
      fireEvent.click(screen.getByRole("button", { name: "Concluir consulta" }));
      await waitFor(() => expect(opener).not.toBeDisabled());
      await waitFor(() => expect(moveFocus ? other : opener).toHaveFocus());
    }
  );

  it("mantém título, fechamento e ações fora da região rolável", () => {
    const onClose = jest.fn();
    render(
      <Fut7DialogBase
        open
        title="Confirmação"
        onClose={onClose}
        footer={<button type="button">Confirmar</button>}
      >
        <p>Conteúdo longo</p>
      </Fut7DialogBase>
    );

    const dialog = screen.getByRole("dialog", { name: "Confirmação" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveClass("max-h-[calc(100dvh-1rem)]");
    expect(
      within(dialog).getByRole("heading", { name: "Confirmação" }).closest("header")
    ).toBeTruthy();
    expect(
      within(dialog).getByRole("button", { name: "Confirmar" }).closest("footer")
    ).toBeTruthy();
    expect(within(dialog).getByText("Conteúdo longo").parentElement).toHaveClass("overflow-y-auto");
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["desmontado", true],
    ["fechado por open=false", false],
  ])("devolve o foco ao botão de origem quando é %s", async (_label, unmountOnClose) => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Abrir diálogo
          </button>
          {(open || !unmountOnClose) && (
            <Fut7DialogBase open={open} title="Diálogo" onClose={() => setOpen(false)} />
          )}
        </>
      );
    }

    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Abrir diálogo" });
    opener.focus();
    fireEvent.click(opener);
    await waitFor(() => expect(screen.getByRole("button", { name: "Fechar modal" })).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Fechar modal" }));
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
