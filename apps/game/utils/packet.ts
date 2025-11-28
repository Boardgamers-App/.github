export const NULL_BYTE = '\0';

export function splitPackets(buffer: string, chunk: string): { packets: string[], remaining: string } {
    buffer += chunk;
    const packets = buffer.split(NULL_BYTE);
    const remaining = packets.pop() || "";
    return { packets: packets.filter(p => p.length > 0), remaining };
}
