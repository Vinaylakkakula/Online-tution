"use client";

import { createContext, useContext } from "react";

export type Brand = { name: string; logoUrl?: string; logoIsLight?: boolean };
const BrandContext = createContext<Brand>({ name: "Triples Academy" });

/** Website name and logo from Admin > Logo, colours & theme, for pages that run in the browser. */
export function BrandProvider({ value, children }: { value: Brand; children: React.ReactNode }) {
  return <BrandContext.Provider value={value}>{children}</BrandContext.Provider>;
}
export const useBrand = () => useContext(BrandContext);
