import { notFound } from "next/navigation";

/** Component galleries for developers. They must not be reachable on a deployed site. */
export default function DevLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV !== "development") notFound();
  return children;
}
