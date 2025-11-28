import { describe, it, expect } from "bun:test";
import { splitPackets } from "../utils/packet";

describe("TCP Packet Splitter", () => {
    it("should handle a single complete packet", () => {
        const { packets, remaining } = splitPackets("", "<msg>test</msg>\0");
        expect(packets).toHaveLength(1);
        expect(packets[0]).toBe("<msg>test</msg>");
        expect(remaining).toBe("");
    });

    it("should handle multiple complete packets in one chunk", () => {
        const { packets, remaining } = splitPackets("", "<p1/>\0<p2/>\0");
        expect(packets).toHaveLength(2);
        expect(packets[0]).toBe("<p1/>");
        expect(packets[1]).toBe("<p2/>");
        expect(remaining).toBe("");
    });

    it("should handle fragmented packets across chunks", () => {
        // First chunk: incomplete packet
        let result = splitPackets("", "<incomplete");
        expect(result.packets).toHaveLength(0);
        expect(result.remaining).toBe("<incomplete");

        // Second chunk: completes the packet
        result = splitPackets(result.remaining, "/>\0");
        expect(result.packets).toHaveLength(1);
        expect(result.packets[0]).toBe("<incomplete/>");
        expect(result.remaining).toBe("");
    });

    it("should handle multiple packets with fragmentation", () => {
        // Chunk 1: One complete, one start
        let result = splitPackets("", "<p1/>\0<p2");
        expect(result.packets).toHaveLength(1);
        expect(result.packets[0]).toBe("<p1/>");
        expect(result.remaining).toBe("<p2");

        // Chunk 2: Finish p2, start p3
        result = splitPackets(result.remaining, "/>\0<p3");
        expect(result.packets).toHaveLength(1);
        expect(result.packets[0]).toBe("<p2/>");
        expect(result.remaining).toBe("<p3");

        // Chunk 3: Finish p3
        result = splitPackets(result.remaining, "/>\0");
        expect(result.packets).toHaveLength(1);
        expect(result.packets[0]).toBe("<p3/>");
        expect(result.remaining).toBe("");
    });
});
