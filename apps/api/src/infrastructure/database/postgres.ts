import postgres from "postgres";
import { env } from "../../config/env";

export const sql = postgres(env.databaseUrl, { max: 10, connect_timeout: 5 });
