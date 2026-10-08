import { createContext, useContext, type ReactNode } from 'react';

const MenuVisivel = createContext(false);

/** Telas usam para não somar a margem inferior do aparelho duas vezes (o menu já cuida dela). */
export const useMenuVisivel = () => useContext(MenuVisivel);

export function ProvedorMenu({ visivel, children }: { visivel: boolean; children: ReactNode }) {
  return <MenuVisivel.Provider value={visivel}>{children}</MenuVisivel.Provider>;
}
