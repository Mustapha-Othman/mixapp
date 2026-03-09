#!/usr/bin/env node

const expected = process.argv[2];

if (!expected) {
  console.error("Missing expected platform argument (e.g. win32, darwin).");
  process.exit(1);
}

if (process.platform !== expected) {
  console.error(
    [
      `This command must run on ${expected}.`,
      `Current host platform is ${process.platform}.`,
      "",
      "Reason: this app includes native modules (better-sqlite3 and Prisma engines),",
      "and cross-building from another OS can package incompatible binaries.",
    ].join("\n"),
  );
  process.exit(1);
}
