package com.pela.shared.domain.generator;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Bộ sinh số giả ngẫu nhiên Mulberry32, băm chuỗi FNV-1a 32-bit và xáo trộn Fisher–Yates.
 * Khớp bit-for-bit với `packages/domain/src/prng.ts`.
 */
public final class Mulberry32 {

    public static final int MAX_BOUND = 0x100000;
    private static final int FNV_OFFSET_BASIS = 0x811c9dc5;
    private static final int FNV_PRIME = 0x01000193;
    private static final int GOLDEN_GAMMA = 0x9e3779b9;

    private int state;

    public Mulberry32(int seed) {
        this.state = seed;
    }

    /** Băm chuỗi sang số nguyên 32-bit có dấu bằng FNV-1a trên mã UTF-16 (`charAt`). */
    public static int fnv1a32(String text) {
        Objects.requireNonNull(text, "text must not be null");
        int h = FNV_OFFSET_BASIS;
        for (int i = 0; i < text.length(); i++) {
            h ^= text.charAt(i);
            h *= FNV_PRIME;
        }
        return h;
    }

    /** Trả số nguyên 32-bit không dấu trong đoạn {@code [0, 2^32 - 1]}. */
    public long nextUint32() {
        state += 0x6d2b79f5;
        int t = (state ^ (state >>> 15)) * (1 | state);
        t = (t + ((t ^ (t >>> 7)) * (61 | t))) ^ t;
        return Integer.toUnsignedLong(t ^ (t >>> 14));
    }

    /** Trả số nguyên trong đoạn {@code [0, bound - 1]}, với {@code 1 <= bound <= 1_048_576}. */
    public int nextInt(int bound) {
        if (bound < 1 || bound > MAX_BOUND) {
            throw new IllegalArgumentException("bound must be in [1, " + MAX_BOUND + "], got " + bound);
        }
        long u = nextUint32();
        return (int) ((u * (long) bound) >>> 32);
    }

    /** Xáo trộn danh sách theo Fisher–Yates từ cuối về đầu, trả danh sách mới. */
    public static <T> List<T> shuffle(List<T> items, Mulberry32 rng) {
        List<T> out = new ArrayList<>(items);
        for (int i = out.size() - 1; i >= 1; i--) {
            int j = rng.nextInt(i + 1);
            T tmp = out.get(i);
            out.set(i, out.get(j));
            out.set(j, tmp);
        }
        return List.copyOf(out);
    }

    /** Sinh UUID dạng v4 tất định từ {@code (seed, position)} bằng luồng PRNG độc lập. */
    public static UUID deterministicQuestionId(int seed, int position) {
        int subSeed = seed ^ (position * GOLDEN_GAMMA);
        Mulberry32 rng = new Mulberry32(subSeed);
        long a = rng.nextUint32();
        long b = (rng.nextUint32() & 0xffff0fffL) | 0x00004000L;
        long c = (rng.nextUint32() & 0x3fffffffL) | 0x80000000L;
        long d = rng.nextUint32();
        long msb = (a << 32) | b;
        long lsb = (c << 32) | d;
        return new UUID(msb, lsb);
    }
}
