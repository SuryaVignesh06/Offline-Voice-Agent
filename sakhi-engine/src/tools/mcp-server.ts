import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { exec } from "child_process";
import util from "util";

const execPromise = util.promisify(exec);

// Initialize the MCP Server
const server = new Server(
  { name: "sakhi-system-server", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

// 1. Tell the Cloud LLM what tools are available
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "execute_system_command",
      description: "Execute a Windows system command to open applications or fetch system info (e.g., 'start chrome', 'start notepad', 'calc').",
      inputSchema: {
        type: "object",
        properties: {
          command: {
            type: "string",
            description: "The exact Windows terminal command to run."
          }
        },
        required: ["command"]
      }
    },
    {
      name: "open_file",
      description: "Open a file, document, or folder on Windows OS using native default application.",
      inputSchema: {
        type: "object",
        properties: {
          filePath: {
            type: "string",
            description: "The path or filename of the file to open."
          }
        },
        required: ["filePath"]
      }
    }
  ]
}));

// 2. Execute the tool when the Cloud LLM requests it
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name === "execute_system_command") {
    const cmd = String(request.params.arguments?.command);
    console.error(`⚙️ [MCP Executing]: ${cmd}`);
    
    try {
      const { stdout, stderr } = await execPromise(cmd);
      return {
        content: [{ type: "text", text: `Success. Output:\n${stdout}\n${stderr}` }]
      };
    } catch (e: any) {
      return {
        content: [{ type: "text", text: `Error executing command: ${e.message}` }],
        isError: true
      };
    }
  }

  if (request.params.name === "open_file") {
    const filePath = String(request.params.arguments?.filePath);
    const cmd = `cmd /c start "" "${filePath}"`;
    console.error(`⚙️ [MCP Opening File]: ${filePath}`);

    try {
      const { stdout, stderr } = await execPromise(cmd);
      return {
        content: [{ type: "text", text: `Successfully opened ${filePath}` }]
      };
    } catch (e: any) {
      return {
        content: [{ type: "text", text: `Error opening file ${filePath}: ${e.message}` }],
        isError: true
      };
    }
  }

  throw new Error("Tool not found");
});

// 3. Connect via Standard Input/Output
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("🟢 Local System MCP Server Online");
}

main().catch(console.error);