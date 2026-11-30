import { useCallback, useMemo } from "react";
import type { VaultInfo, VaultNoteSummary } from "@roadtoc1/shared";
import { useQuery } from "./api.ts";

/** Ruta de la app para ver una nota del vault. */
export const vaultHref = (path: string) => `/notes/vault?path=${encodeURIComponent(path)}`;

/** Info del vault y un resolutor de `[[enlaces]]` por nombre de fichero, título o alias (como Obsidian). */
export function useVault() {
  const q = useQuery<VaultInfo>("/vault");
  const index = useMemo(() => {
    const m = new Map<string, VaultNoteSummary>();
    for (const n of q.data?.notes ?? []) {
      const file = n.path.replace(/\.md$/i, "");
      for (const k of [file, file.split("/").pop()!, n.title, ...n.aliases]) {
        const key = k.toLowerCase();
        if (!m.has(key)) m.set(key, n);
      }
    }
    return m;
  }, [q.data]);
  const resolve = useCallback(
    (target: string) => {
      const n = index.get(target.replace(/\.md$/i, "").toLowerCase());
      return n ? vaultHref(n.path) : null;
    },
    [index],
  );
  return { info: q.data, error: q.error, reload: q.reload, resolve };
}
