// We can support both raw TCP sockets and WebSockets using a unified interface
export type NetworkClient = {
    id: string;
    send: (data: string) => void;
    close: () => void;
    data: any; // Store custom session data here
};

export class SessionManager {
    private static instance: SessionManager;
    private clients: Map<string, NetworkClient> = new Map();
    private users: Map<string, number> = new Map(); // ClientID -> UserID

    private constructor() {}

    public static getInstance(): SessionManager {
        if (!SessionManager.instance) {
            SessionManager.instance = new SessionManager();
        }
        return SessionManager.instance;
    }

    public addClient(client: NetworkClient) {
        this.clients.set(client.id, client);
        console.log(`Client added: ${client.id}`);
    }

    public removeClient(clientId: string) {
        this.clients.delete(clientId);
        this.users.delete(clientId);
        console.log(`Client removed: ${clientId}`);
    }

    public registerUser(clientId: string, userId: number) {
        if (this.clients.has(clientId)) {
            this.users.set(clientId, userId);
            console.log(`User ${userId} authenticated on client ${clientId}`);
        }
    }

    public getClient(clientId: string): NetworkClient | undefined {
        return this.clients.get(clientId);
    }

    public getUserId(clientId: string): number | undefined {
        return this.users.get(clientId);
    }
}
