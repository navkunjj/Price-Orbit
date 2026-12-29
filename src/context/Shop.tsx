import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { api } from "@/services/catalog";
import { useStored } from "@/hooks/useStored";
import type { PriceAlert, Product } from "@/types";
type Prefs = { saved: number[]; alerts: PriceAlert[] };
type Notice = { _id: string; product: number; price: number; target: number };
type State = {
  items: Product[];
  configuration: string;
  profile: Prefs | null;
  notifications: Notice[];
};
function useShopState() {
  const [items, set] = useState<Product[]>([]),
    [failed, fail] = useState(false),
    [configuration, enable] = useState(""),
    [loaded, finish] = useState(false),
    [brands, brandList] = useState<string[]>([]),
    [notifications, notify] = useState<Notice[]>([]),
    [error, warn] = useState("");
  const [compared, compare] = useStored<number[]>("compared", []),
    [recent, view] = useStored<number[]>("recent", []),
    [dark, theme] = useStored("theme", false);
  const [quick, show] = useState<Product>(),
    [target, edit] = useState<Product>();
  const [profile, update] = useState<Prefs>({ saved: [], alerts: [] }),
    pending = useRef(Promise.resolve()),
    revision = useRef(0);
  function merge(rows: Product[]) {
    set((old) =>
      Array.from(new Map([...old, ...rows].map((p) => [p.id, p])).values()),
    );
  }
  const pinned = useRef<number[]>([]);
  pinned.current = [...compared, ...recent];
  async function sync(initial = false) {
    const version = revision.current;
    const ids = [
      ...pinned.current,
      Number(location.pathname.split("/").pop()) || 0,
    ]
      .filter((id) => id > 0)
      .join(",");
    const { data } = await api.get<State>("/session", { params: { ids } });
    if (version !== revision.current) return;
    set(Array.from(new Map(data.items.map((p) => [p.id, p])).values()));
    enable(data.configuration);
    finish(true);
    notify(data.notifications);
    if (data.profile) update(data.profile);
    else update({ saved: [], alerts: [] });
    if (initial) {
      const valid = new Set(data.items.map((p) => p.id));
      compare(compared.filter((id) => valid.has(id)));
      view(recent.filter((id) => valid.has(id)));
    }
    api
      .get<{ brands: string[] }>("/categories")
      .then((r) => brandList(r.data.brands))
      .catch(() => {});
  }
  function write(next: Prefs) {
    const version = ++revision.current;
    update(next);
    pending.current = pending.current.then(async () => {
      try {
        await api.put("/profile", next);

        if (version === revision.current) {
          warn("");
          await sync();
        }
      } catch {
        if (version === revision.current) {
          warn(
            "Sync failed. Check the connection and reload to verify your changes.",
          );
          await sync().catch(() => {});
        }
      }
    });
  }
  useEffect(() => {
    sync(true).catch(() => fail(true));
    const timer = setInterval(() => {
      if (!document.hidden)
        pending.current
          .then(() => sync())
          .catch(() => warn("Could not check price alerts."));
    }, 60000);
    return () => clearInterval(timer);
  }, []);
  async function dismiss() {
    try {
      await api.post("/read", { ids: notifications.map((n) => n._id) });
      notify([]);
    } catch {
      warn("Could not dismiss alerts.");
    }
  }
  const pick = (ids: number[]) =>
    ids.flatMap((id) => items.filter((p) => p.id === id));
  return {
    items,
    failed,
    pick,
    ...profile,
    save: (saved: number[]) => write({ ...profile, saved }),
    setAlerts: (alerts: PriceAlert[]) => write({ ...profile, alerts }),
    compared,
    compare,
    recent,
    view,
    dark,
    theme,
    quick,
    show,
    target,
    edit,
    notifications,
    dismiss,
    configuration,
    loaded,
    brands,
    sync,
    merge,
    error,
  };
}
const Context = createContext<ReturnType<typeof useShopState> | null>(null);
export const useShop = () => useContext(Context)!;
export function Shop({ children }: { children: ReactNode }) {
  const state = useShopState();
  return <Context.Provider value={state}>{children}</Context.Provider>;
}
