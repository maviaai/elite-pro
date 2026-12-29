import {
  useState,
  useCallback,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import {
  KEY,
  ThemeContext,
  applyTheme,
  readThemeChoice,
  type ThemeChoice,
} from "@/lib/theme";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getDeskProfile, saveTheme } from "@/lib/account";
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>("system");
  const [resolved, setResolved] = useState<"light" | "dark">("light");

  useEffect(() => {
    const initial = readThemeChoice();
    setChoiceState(initial);
    setResolved(applyTheme(initial));
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMedia = () => {
      const current = readThemeChoice();
      if (current === "system") setResolved(applyTheme("system"));
    };
    media.addEventListener("change", onMedia);
    return () => media.removeEventListener("change", onMedia);
  }, []);

  const apply = useCallback((next: ThemeChoice) => {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* storage can be blocked */
    }
    setChoiceState(next);
    setResolved(applyTheme(next));
  }, []);

  const { user } = useCurrentUserState();
  const revision = useRef(0);
  const id = user?.id;
  const [failed, warn] = useState(false);
  useEffect(() => {
    if (!id) return;
    let active = true;
    const n = ++revision.current;
    void getDeskProfile()
      .then(({ theme }) => {
        if (
          active &&
          revision.current === n &&
          (theme === "dark" || theme === "light" || theme === "system")
        )
          apply(theme);
      })
      .catch(() => warn(true));
    return () => {
      active = false;
    };
  }, [id, apply]);
  const writes = useRef(Promise.resolve());
  const setChoice = useCallback(
    (theme: ThemeChoice) => {
      revision.current++;
      apply(theme);
      if (id)
        writes.current = writes.current
          .then(async () => {
            await saveTheme({ data: { id, theme } });
            warn(false);
          })
          .catch(() => warn(true));
    },
    [id, apply],
  );
  return (
    <ThemeContext.Provider value={{ choice, resolved, setChoice }}>
      {failed && (
        <button
          className="fixed top-0 z-50 bg-bg p-3 text-sm"
          onClick={() => warn(false)}
        >
          Theme sync unavailable · Dismiss
        </button>
      )}
      {children}
    </ThemeContext.Provider>
  );
}
