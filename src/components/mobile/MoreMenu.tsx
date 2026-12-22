import { createContext, useContext, useState, type ReactNode } from 'react';

// Open state of the "More" drawer, shared by the bottom bar (opens it) and Navigation (renders it).
const Ctx = createContext<{ open: boolean; setOpen: (o: boolean) => void }>({ open: false, setOpen: () => {} });

export const MoreMenuProvider = ({ children }: { children: ReactNode }) => {
  const [open, setOpen] = useState(false);
  return <Ctx.Provider value={{ open, setOpen }}>{children}</Ctx.Provider>;
};

export const useMoreMenu = () => useContext(Ctx);
