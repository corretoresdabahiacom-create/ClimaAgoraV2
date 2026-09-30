import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

// Janela modal nativa (<dialog> aberta com showModal). O navegador cuida do
// que antes era feito à mão: prende o foco dentro da janela, deixa o resto
// da página inerte para teclado e leitor de tela e escurece o fundo
// (::backdrop). Esc e clique fora fecham quando `canClose` permite; ao
// fechar, o foco volta ao botão que abriu.
//
// Vai para o <body> por portal: assim não herda letra, cor ou caixa-alta
// do lugar onde foi chamada (ex.: o "i" dentro do título de um card) e
// uma janela aberta por cima de outra não fica aninhada no HTML.

interface Props {
  onClose: () => void;
  /** false enquanto algo está em andamento (Esc e clique fora não fecham). */
  canClose?: boolean;
  /** id do título visível da janela. */
  labelledBy: string;
  /** Classes da caixa visível (fundo, cantos, espaçamento, layout). */
  className?: string;
  /** Largura máxima, em CSS (padrão 28rem). */
  maxWidth?: string;
  /** No celular, abre presa à base da tela. */
  sheet?: boolean;
  /** Sem escurecer o fundo (usado nos "i" de ajuda dos cards). */
  clearBackdrop?: boolean;
  children: React.ReactNode;
}

export function Dialog({
  onClose,
  canClose = true,
  labelledBy,
  className = "",
  maxWidth,
  sheet = false,
  clearBackdrop = false,
  children,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const canCloseRef = useRef(canClose);
  canCloseRef.current = canClose;
  const pressedBackdrop = useRef(false);

  useLayoutEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    const opener = document.activeElement as HTMLElement | null;
    if (!dlg.open) dlg.showModal();
    return () => {
      if (dlg.open) dlg.close();
      if (opener && opener !== document.body && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  function tryClose() {
    if (canCloseRef.current) closeRef.current();
  }

  const classes = ["app-dialog", sheet && "is-sheet", clearBackdrop && "clear-backdrop"].filter(Boolean).join(" ");

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      className={classes}
      style={maxWidth ? ({ "--dialog-max": maxWidth } as React.CSSProperties) : undefined}
      onCancel={(e) => {
        // Esc: quem decide se fecha é o app (o React tira a janela da tela).
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        tryClose();
      }}
      onClose={(e) => {
        // Fechou por fora do app (ex.: o Chrome ignora o cancelamento do
        // Esc apertado várias vezes seguidas): sincroniza ou reabre.
        if (e.target !== e.currentTarget) return;
        const dlg = ref.current;
        if (!dlg || dlg.open) return;
        if (canCloseRef.current) closeRef.current();
        else dlg.showModal();
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget;
      }}
      // O portal tira a janela do lugar no HTML, mas o React ainda repassa
      // cliques e teclas para o componente que a abriu (ex.: um card que
      // abre/fecha ao clicar). Aqui eles param.
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        // Clique no fundo (fora da caixa). Exige que o toque também tenha
        // começado no fundo — arrastar a seleção de texto para fora não fecha.
        if (e.target !== e.currentTarget || !pressedBackdrop.current) return;
        pressedBackdrop.current = false;
        tryClose();
      }}
    >
      <div className={`dialog-panel ${className}`}>{children}</div>
    </dialog>,
    document.body,
  );
}
