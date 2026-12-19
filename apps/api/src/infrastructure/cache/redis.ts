import Redis from "ioredis";
import { env } from "../../config/env";

export const redis = new Redis(env.redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });
