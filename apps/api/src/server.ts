import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { PluggyClient } from "./pluggy/client.js";

const config = loadConfig();
const pluggy = new PluggyClient({
  clientId: config.pluggy.clientId,
  clientSecret: config.pluggy.clientSecret,
});
const app = buildApp(config, pluggy);

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}
