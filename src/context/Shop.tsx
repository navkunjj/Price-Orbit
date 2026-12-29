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
type User = { username: string; name: string };
type State = {
  user: User | null;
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
    [alertsDelayed, delayAlerts] = useState(false),
    [error, warn] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [scope, changeScope] = useStored("historyScope", "");
  const [compared, compare] = useStored<number[]>(scope + "compared", []),
    [recent, view] = useStored<number[]>(scope + "recent", []),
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
  function applyUser(next: User | null) {
    const key = next ? "user:" + next.username + ":" : "";
    if (scope !== key) {
      changeScope(key);
      try {
        if (
          JSON.parse(localStorage.getItem("cp:historyScope") ?? "null") === key
        ) {
          location.reload();
          return false;
        }
      } catch {
        /* storage disabled */
      }
      compare([]);
      view([]);
    }
    setUser(next ?? null);
    return true;
  }
  const identity = {
    headers: { "X-PMG-User": user ? "user:" + user.username : "guest" },
  };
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
    if (!applyUser(data.user)) return;
    set(Array.from(new Map(data.items.map((p) => [p.id, p])).values()));
    enable(data.configuration);
    finish(true);
    delayAlerts(false);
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
        await api.put("/profile", next, identity);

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
    const changed = (e: StorageEvent) => {
      if (e.key === "cp:historyScope") location.reload();
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    let stopped = false,
      failures = 0,
      busy = false;
    async function refresh() {
      if (document.hidden || !navigator.onLine || busy) return;
      busy = true;
      const version = revision.current;
      try {
        await pending.current;
        if (stopped || version !== revision.current) return;
        const { data } = await api.get<
          Pick<State, "user" | "profile" | "notifications" | "items">
        >("/session", { params: { mode: "updates" } });
        if (stopped || version !== revision.current) return;
        if (!applyUser(data.user)) return;
        merge(data.items);
        update(data.profile ?? { saved: [], alerts: [] });
        notify(data.notifications);
        failures = 0;
        delayAlerts(false);
      } catch {
        if (!stopped && version === revision.current && ++failures >= 2)
          delayAlerts(true);
      } finally {
        busy = false;
      }
    }
    const timer = setInterval(refresh, 60000);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loaded]);
  async function dismiss() {
    try {
      await api.post(
        "/read",
        { ids: notifications.map((n) => n._id) },
        identity,
      );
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
    user,
    async account(
      action: "login" | "register" | "logout" | "name",
      body: Record<string, unknown>,
    ) {
      await pending.current;
      if (action === "name") {
        await api.patch("/account/name", body, identity);
        setUser((old) => old && { ...old, name: String(body.name).trim() });
        return;
      }
      await api.post("/account/" + action, body, identity);
      const next =
        action === "logout"
          ? ""
          : "user:" + String(body.username).trim().toLowerCase() + ":";
      changeScope(next);
      location.replace(action === "logout" ? "/login" : "/profile");
    },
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
    alertsDelayed,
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
