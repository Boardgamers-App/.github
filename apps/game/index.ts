import { listen } from "bun";
import { XMLParser } from "fast-xml-parser";
import { splitPackets, NULL_BYTE } from "./utils/packet";
import { z } from "zod";
import { SessionManager } from "./src/session";
import type { NetworkClient } from "./src/session";
import { handleLogin } from "./src/handlers/login";
import { handleWorld } from "./src/handlers/world";

const PORT = parseInt(process.env.PORT || "9898");

// XML Parser Config
const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_"
});

// Zod Schema for basic packet validation
const PacketSchema = z.object({
    msg: z.object({
        "@_t": z.string().optional(),
        body: z.object({
            "@_action": z.string().optional(),
            login: z.object({
                "@_user": z.string(),
                "@_pass": z.string()
            }).optional()
        }).passthrough().optional()
    }).passthrough()
});

// Buffer management per socket
const socketBuffers = new WeakMap<any, string>();

const server = listen({
    hostname: "0.0.0.0",
    port: PORT,
    socket: {
        open(socket) {
            console.log("TCP Client connected");
            socketBuffers.set(socket, "");

            const client: NetworkClient = {
                id: crypto.randomUUID(),
                send: (data) => socket.write(data),
                close: () => socket.end(),
                data: { rawSocket: socket, type: 'tcp' }
            };

             socketMap.set(socket, client);
             SessionManager.getInstance().addClient(client);
        },
        data(socket, data) {
            const raw = new TextDecoder().decode(data);
            let buffer = socketBuffers.get(socket) || "";

            const { packets, remaining } = splitPackets(buffer, raw);

            socketBuffers.set(socket, remaining);

            const client = socketMap.get(socket);
            if (!client) return;

            for (const packet of packets) {
                if (packet.trim().length > 0) {
                    processPacket(client, packet);
                }
            }
        },
        close(socket) {
            console.log("TCP Client disconnected");
            const client = socketMap.get(socket);
            if (client) {
                SessionManager.getInstance().removeClient(client.id);
                socketMap.delete(socket);
            }
            socketBuffers.delete(socket);
        },
        error(socket, error) {
            console.error("Socket error:", error);
        },
    },
    // WebSocket Support
    websocket: {
        open(ws) {
            console.log("WebSocket Client connected");
            const client: NetworkClient = {
                id: crypto.randomUUID(),
                send: (data) => ws.send(data),
                close: () => ws.close(),
                data: { type: 'ws' }
            };
            // @ts-ignore - Bun WS doesn't perfectly map to WeakMap key types sometimes, casting to any for storage
            socketMap.set(ws, client);
            SessionManager.getInstance().addClient(client);
        },
        message(ws, message) {
            const raw = typeof message === "string" ? message : new TextDecoder().decode(message);

            // WebSockets usually send complete frames, so strict packet splitting might not be needed
            // IF the client sends one command per frame.
            // However, for compatibility, we process it similarly.
            // Assuming Web Client sends plain XML strings.

            // @ts-ignore
            const client = socketMap.get(ws);
            if (!client) return;

            // Remove null byte if present (shim behavior)
            const cleanMessage = raw.replace(NULL_BYTE, "");
            processPacket(client, cleanMessage);
        },
        close(ws) {
            console.log("WebSocket Client disconnected");
            // @ts-ignore
            const client = socketMap.get(ws);
            if (client) {
                SessionManager.getInstance().removeClient(client.id);
                // @ts-ignore
                socketMap.delete(ws);
            }
        }
    },
    fetch(req, server) {
        if (server.upgrade(req)) {
            return;
        }
        return new Response("Upgrade failed", { status: 500 });
    }
});

const socketMap = new WeakMap<any, NetworkClient>();

console.log(`Game Server listening on port ${server.port}`);

async function processPacket(client: NetworkClient, packetStr: string) {
    // Policy File Request
    if (packetStr.trim() === '<policy-file-request/>') {
        console.log("Policy file requested");
        const policy = `<cross-domain-policy><allow-access-from domain="*" to-ports="*" /></cross-domain-policy>`;
        client.send(policy + NULL_BYTE);
        return;
    }

    try {
        console.log("Received XML:", packetStr);
        const xml = parser.parse(packetStr);

        // Zod Validation
        const result = PacketSchema.safeParse(xml);

        if (!result.success) {
            console.warn("Invalid packet structure:", result.error);
            return;
        }

        const data = result.data;
        const type = data.msg["@_t"];

        // Routing
        if (type === "sys") {
             // Dispatch based on action
             const action = data.msg.body?.["@_action"];
             if (action === "verChk" || action === "login") {
                 await handleLogin(client, data);
             } else if (action === "join" || action === "move") {
                 await handleWorld(client, data);
             } else {
                 console.log("Unhandled sys action:", action);
             }
        } else {
            console.log("Unhandled packet type:", type);
        }

    } catch (e) {
        console.error("XML Parse Error:", e);
    }
}
