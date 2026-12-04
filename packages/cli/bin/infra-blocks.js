#!/usr/bin/env node
import { main } from "../src/cli.js";

main(process.argv.slice(2)).then(
  (code) => process.exit(code || 0),
  (err) => {
    console.error("\x1b[31m✖\x1b[0m " + (err && err.message ? err.message : err));
    if (process.env.DEBUG) console.error(err);
    process.exit(1);
  },
);
