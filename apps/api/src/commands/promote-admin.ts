import { sql } from "../infrastructure/database/postgres";

const email = Bun.argv[2]?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Usage: bun run promote-admin <account-email>");
  process.exitCode = 1;
} else {
  try {
    const updated = await sql`update users set role = 'admin', updated_at = now() where email = ${email} returning id`;
    if (updated.length === 0) {
      console.error(`No account found for ${email}. Register the account first.`);
      process.exitCode = 1;
    } else {
      console.info(`Admin access granted to ${email}. Ask the user to sign in again to refresh their role claim.`);
    }
  } catch (error) {
    console.error("Could not grant admin access:", error);
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}
