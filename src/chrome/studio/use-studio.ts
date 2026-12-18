import { useActiveKid } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import { activeLayout } from "@/lib/theme";
import { useThemePreview } from "@/lib/theme-preview";

/**
 * True when the Studio look is on for this profile, the same rule App.tsx uses: kids always get
 * the sidebar, and a theme preview counts. Screens use it to pick their Studio layout and keep
 * the old one for every other look.
 */
export function useIsStudio(): boolean {
  const { settings } = useSettings();
  const kid = useActiveKid();
  const preview = useThemePreview();
  if (kid) return false;
  return (preview ? preview.layout : activeLayout(settings.theme)) === "studio";
}
