import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { prisma } from "@funkeys/database";
import argon2 from "argon2";
import { Socket } from "net"; // Use Node.js net module for client test as Bun.connect API might vary or I used it wrong

const PORT = 9898;
const HOST = "localhost";
const NULL_BYTE = '\0';

// Setup Test User
const TEST_USER = "test_gameloop_user";
const TEST_PASS = "password123";

beforeAll(async () => {
    // Clean up if exists
    await prisma.user.deleteMany({ where: { username: TEST_USER } });

    // Create User
    const hash = await argon2.hash(TEST_PASS);
    await prisma.user.create({
        data: {
            username: TEST_USER,
            password_hash: hash
        }
    });
});

afterAll(async () => {
     await prisma.user.deleteMany({ where: { username: TEST_USER } });
});

describe("Game Server Loop", () => {
    it("should handle login and movement flow over TCP", (done) => {
        const socket = new Socket();

        socket.connect(PORT, HOST, () => {
            console.log("Connected to server");
             // 1. Version Check
            socket.write("<msg t='sys'><body action='verChk' r='0'><ver v='153' /></body></msg>" + NULL_BYTE);
        });

        let responseBuffer = "";

        socket.on('data', async (data) => {
            responseBuffer += data.toString();
            const packets = responseBuffer.split(NULL_BYTE);
            responseBuffer = packets.pop() || ""; // Keep incomplete

            for (const packet of packets) {
                if (!packet.trim()) continue;
                console.log("TEST RECEIVED:", packet);

                if (packet.includes("verChk")) {
                    expect(packet).toContain("r='0'");
                     // 2. Login
                    socket.write(`<msg t='sys'><body action='login' r='0'><login user='${TEST_USER}' pass='${TEST_PASS}' /></body></msg>` + NULL_BYTE);
                } else if (packet.includes("action='login'")) {
                     expect(packet).toContain(`name='${TEST_USER}'`);
                     // 3. Join Room
                     socket.write(`<msg t='sys'><body action='join' r='0'><room id='funkeystown' /></body></msg>` + NULL_BYTE);
                } else if (packet.includes("action='join'")) {
                    expect(packet).toContain("id='funkeystown'");

                    // Actually, let's just send the move. The server knows who we are by session.
                    // But wait, the server uses session to identify user for updates.

                    // 4. Move
                    socket.write(`<msg t='sys'><body action='move' x='100' y='200' /></body></msg>` + NULL_BYTE);

                    // Give it a moment to process DB update then verify and close
                    setTimeout(async () => {
                        const user = await prisma.user.findUnique({ where: { username: TEST_USER } });
                        expect(user?.x).toBe(100);
                        expect(user?.y).toBe(200);
                        expect(user?.roomId).toBe("funkeystown");
                        socket.end();
                        done();
                    }, 500);
                }
            }
        });

        socket.on('error', (err) => {
            done(err);
        });
    });
});
