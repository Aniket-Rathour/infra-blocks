#!/usr/bin/env node
import { serve } from "../src/server.js";
serve(process.stdin, process.stdout, { cwd: process.env.INFRA_BLOCKS_CWD || process.cwd() });
