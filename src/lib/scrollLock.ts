let locks = 0;

/**
 * Trava a rolagem da página enquanto uma janela está aberta.
 * A trava fica no <html>: se ficasse no <body>, a barra do topo (sticky) se soltaria e a tela "pularia".
 * Devolve a função que libera; várias janelas abertas ao mesmo tempo não se atrapalham.
 */
export function lockScroll(): () => void {
  if (locks++ === 0) document.documentElement.style.overflowY = 'hidden';
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--locks === 0) document.documentElement.style.overflowY = '';
  };
}
