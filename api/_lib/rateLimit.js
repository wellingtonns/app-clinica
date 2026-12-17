import { redis } from "./redis.js";

// Limite de tentativas por chave (ex.: login por e-mail e por IP).
// Usa o Redis quando configurado; sem Redis, cai para memória da instância (proteção parcial).
const memoryBuckets = globalThis.softSteticRateLimit ?? new Map();
globalThis.softSteticRateLimit = memoryBuckets;

export async function consumeRateLimit(key, limit, windowSeconds) {
  const bucketKey = `steticsoft:rl:${key}`;

  if (redis) {
    try {
      const count = await redis.incr(bucketKey);
      if (count === 1) await redis.expire(bucketKey, windowSeconds);
      return count <= limit;
    } catch (error) {
      console.warn("[rate-limit] Redis indisponível, usando memória", error?.message);
    }
  }

  const now = Date.now();
  const bucket = memoryBuckets.get(bucketKey);
  if (!bucket || bucket.resetAt <= now) {
    memoryBuckets.set(bucketKey, { count: 1, resetAt: now + windowSeconds * 1000 });
    return true;
  }

  bucket.count += 1;
  return bucket.count <= limit;
}

export async function resetRateLimit(key) {
  const bucketKey = `steticsoft:rl:${key}`;
  memoryBuckets.delete(bucketKey);
  if (!redis) return;
  try {
    await redis.del(bucketKey);
  } catch {
    // Sem efeito se o Redis estiver fora: a janela expira sozinha.
  }
}

export function clientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim();
  return forwarded || req.socket?.remoteAddress || "desconhecido";
}
