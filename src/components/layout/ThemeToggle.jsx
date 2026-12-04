import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/theme";

const NEXT = { system: "light", light: "dark", dark: "system" };
const ICON = { system: Monitor, light: Sun, dark: Moon };
const LABEL = { system: "System appearance", light: "Light appearance", dark: "Dark appearance" };

export default function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const Icon = ICON[theme] || Monitor;

  return (
    <button
      type="button"
      onClick={() => setTheme(NEXT[theme] || "system")}
      aria-label={LABEL[theme] || LABEL.system}
      title={LABEL[theme] || LABEL.system}
      className="glass focus-ring flex h-10 w-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:text-ink"
    >
      <Icon className="h-4 w-4" strokeWidth={1.8} />
    </button>
  );
}