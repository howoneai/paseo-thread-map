import type { PluginServerContext } from "@getpaseo/plugin/server";
import { directory } from "./shared/directory";
import { history } from "./shared/history";

export default function contribute(server: PluginServerContext) {
  server.handle(directory, async ({ agentId }, { paseo }) => {
    const turns = await history(paseo.agents.ref(agentId).timeline);
    return turns.map((t) => ({ ...t, files: Array.from(t.files.entries()) }));
  });
  return () => {};
}
