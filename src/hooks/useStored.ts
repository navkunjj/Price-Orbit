import { useState } from "react";
export function useStored<T>(key: string, initial: T) {
  const [value, set] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem("cp:" + key) ?? "null") ?? initial;
    } catch {
      return initial;
    }
  });
  return [
    value,
    (next: T) => {
      set(next);
      try {
        localStorage.setItem("cp:" + key, JSON.stringify(next));
      } catch {
        window.alert(
          "Storage unavailable. Changes will only last until reload.",
        );
      }
    },
  ] as const;
}
