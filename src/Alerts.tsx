import { Bell, BellOff } from "lucide-react";
import { useState, useEffect } from "react";
import { api } from "./feed";
export function Alerts() {
  const [key, set] = useState(""),
    [active, on] = useState(false);
  useEffect(() => {
    if ("PushManager" in window && "serviceWorker" in navigator)
      void api("/push")
        .then(async (data) => {
          if (!data.key) return;
          const reg = await navigator.serviceWorker.ready;
          on(!!(await reg.pushManager.getSubscription()));
          set(data.key);
        })
        .catch(() => {});
  }, []);
  if (!key) return null;
  async function toggle() {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        }));
      await api("/push", { ...sub.toJSON(), remove: active });
      if (active) await sub.unsubscribe();
      on(!active);
    } catch {
      alert(
        "Could not change wicket alerts. Check notification permissions and sign in again.",
      );
    }
  }
  return (
    <button aria-label="Wicket alerts" aria-pressed={active} onClick={toggle}>
      {active ? <Bell /> : <BellOff />}
    </button>
  );
}
