import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// drizzle-kit tidak membaca .env.local sendiri.
config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    // Migrasi memakai koneksi langsung (tanpa pooler), sesuai panduan Neon.
    url: process.env.DATABASE_URL_UNPOOLED ?? "",
  },
  strict: true,
  verbose: true,
});
