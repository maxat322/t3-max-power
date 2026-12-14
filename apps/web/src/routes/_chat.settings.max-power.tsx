import { createFileRoute } from "@tanstack/react-router";
import { MaxPowerSettingsPanel } from "../components/settings/MaxPowerSettingsPanel";

export const Route = createFileRoute("/_chat/settings/max-power")({
  component: MaxPowerSettingsPanel,
});
