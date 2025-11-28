import { prisma } from "@funkeys/database";
import { SessionManager } from "../session";
import type { NetworkClient } from "../session";

const NULL_BYTE = '\0';

// In-memory room state (RoomID -> Set of ClientIDs)
// In a scalable solution, this would be Redis.
const roomPlayers: Map<string, Set<string>> = new Map();

export async function handleWorld(client: NetworkClient, packet: any) {
    const action = packet.msg?.body?.["@_action"];
    const userId = SessionManager.getInstance().getUserId(client.id);

    if (!userId) {
        console.warn("Unauthenticated client tried to perform world action");
        return;
    }

    // 1. Join Room
    if (action === "join") {
        // <body action='join' r='0'><room id='funkeystown' /></body>
        // Depending on parser, might be body.room['@_id']
        const roomId = packet.msg.body.room?.["@_id"];
        if (!roomId) {
            console.log("Join room failed: No room ID found");
            return;
        }

        console.log(`User ${userId} joining room ${roomId}`);

        // Update DB
        await prisma.user.update({
            where: { id: userId },
            data: { roomId: roomId }
        });

        // Manage Room State
        // Remove from old rooms (inefficient, simplified for now)
        for (const [_, players] of roomPlayers) {
            if (players.has(client.id)) {
                players.delete(client.id);
                // Notify others of leave?
            }
        }

        if (!roomPlayers.has(roomId)) {
            roomPlayers.set(roomId, new Set());
        }
        roomPlayers.get(roomId)?.add(client.id);

        // Send Join Success
        // <msg t='sys'><body action='join' r='0'><room id='roomId' /></body></msg>
        // Real Funkeys sends existing players here too.
        client.send(`<msg t='sys'><body action='join' r='0'><room id='${roomId}' /></body></msg>` + NULL_BYTE);

        return;
    }

    // 2. Movement
    if (action === "move") {
        const x = parseInt(packet.msg.body["@_x"]);
        const y = parseInt(packet.msg.body["@_y"]);

        // Update DB (Debounce this in real prod)
        await prisma.user.update({
            where: { id: userId },
            data: { x, y }
        });

        // Broadcast to Room
        const user = await prisma.user.findUnique({ where: { id: userId } });
        const roomId = user?.roomId;

        if (roomId && roomPlayers.has(roomId)) {
            const players = roomPlayers.get(roomId);
            const movePacket = `<msg t='sys'><body action='move' i='${userId}' x='${x}' y='${y}' /></body></msg>` + NULL_BYTE;

            for (const otherClientId of players || []) {
                if (otherClientId !== client.id) {
                    const otherClient = SessionManager.getInstance().getClient(otherClientId);
                    otherClient?.send(movePacket);
                }
            }
        }
        return;
    }
}
