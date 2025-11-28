import { prisma } from "@funkeys/database";
import argon2 from "argon2";
import { SessionManager } from "../session";
import type { NetworkClient } from "../session";

const NULL_BYTE = '\0';

export async function handleLogin(client: NetworkClient, packet: any) {
    const action = packet.msg?.body?.["@_action"];

    // 1. Version Check
    if (action === "verChk") {
        console.log("Processing Version Check");
        // Respond with success (r='0' usually means success/no error)
        // <msg t='sys'><body action='verChk' r='0'><ver v='153' /></body></msg>
        const response = `<msg t='sys'><body action='verChk' r='0'><ver v='153' /></body></msg>`;
        client.send(response + NULL_BYTE);
        return;
    }

    // 2. Login
    if (action === "login") {
        console.log("Processing Login");
        const username = packet.msg.body.login["@_user"];
        const password = packet.msg.body.login["@_pass"];

        if (!username || !password) {
            sendError(client, "Missing credentials");
            return;
        }

        const user = await prisma.user.findUnique({
            where: { username },
        });

        if (!user) {
            sendError(client, "User not found");
            return;
        }

        const validPassword = await argon2.verify(user.password_hash, password);
        if (!validPassword) {
            sendError(client, "Invalid password");
            return;
        }

        // Authenticate Session
        SessionManager.getInstance().registerUser(client.id, user.id);

        // Success Response (Simulated Standard Funkeys Login Response)
        // Usually sends user data, coins, etc.
        const response = `<msg t='sys'><body action='login' r='0'><user id='${user.id}' name='${user.username}' /></body></msg>`;
        client.send(response + NULL_BYTE);
        return;
    }
}

function sendError(client: NetworkClient, message: string) {
    const response = `<msg t='sys'><body action='error' r='1'>${message}</body></msg>`;
    client.send(response + NULL_BYTE);
}
