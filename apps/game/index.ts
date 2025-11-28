import { listen } from "bun";
import { XMLParser } from "fast-xml-parser";
import { splitPackets } from "./utils/packet";
import { z } from "zod";

const PORT = parseInt(process.env.PORT || "9898");
const NULL_BYTE = '\0';

// XML Parser Config
const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_"
});

// Zod Schema for basic packet validation
// Assuming a generic packet structure like <msg t='type'><body action='action'/></msg>
const PacketSchema = z.object({
    msg: z.object({
        "@_t": z.string().optional(),
        body: z.object({
            "@_action": z.string().optional()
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
            console.log("Client connected");
            socketBuffers.set(socket, "");
        },
        data(socket, data) {
            const raw = new TextDecoder().decode(data);
            let buffer = socketBuffers.get(socket) || "";

            const { packets, remaining } = splitPackets(buffer, raw);

            socketBuffers.set(socket, remaining);

            for (const packet of packets) {
                if (packet.trim().length > 0) {
                    handlePacket(socket, packet);
                }
            }
        },
        close(socket) {
            console.log("Client disconnected");
            socketBuffers.delete(socket);
        },
        error(socket, error) {
            console.error("Socket error:", error);
        },
    },
});

console.log(`Game Server listening on port ${server.port}`);

function handlePacket(socket: any, packetStr: string) {
    // Policy File Request
    if (packetStr.trim() === '<policy-file-request/>') {
        console.log("Policy file requested");
        const policy = `<cross-domain-policy><allow-access-from domain="*" to-ports="*" /></cross-domain-policy>`;
        socket.write(policy + NULL_BYTE);
        return;
    }

    try {
        console.log("Received XML:", packetStr);
        const xml = parser.parse(packetStr);

        // Zod Validation
        const result = PacketSchema.safeParse(xml);

        if (!result.success) {
            console.warn("Invalid packet structure:", result.error);
            // Optionally handle invalid packets (disconnect, error response)
            return;
        }

        const data = result.data;
        console.log("Parsed & Validated:", JSON.stringify(data, null, 2));

        // Example response logic based on validated data
        // if (data.msg["@_t"] === 'sys') ...

    } catch (e) {
        console.error("XML Parse Error:", e);
    }
}
