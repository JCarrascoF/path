import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import pkg from "../../../package.json";
import { registerGroundTools } from "./tools-ground";
import { registerHazeTools } from "./tools-haze";
import { registerSummitTools } from "./tools-summit";

export function createPathMcpServer(): McpServer {
  const server = new McpServer({
    name: "path",
    version: pkg.version,
  });

  registerGroundTools(server);
  registerSummitTools(server);
  registerHazeTools(server);

  return server;
}
