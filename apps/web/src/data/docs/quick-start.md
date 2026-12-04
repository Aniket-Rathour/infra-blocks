There are three ways to take a block. Pick whichever fits how you work.

### 1. Copy it from the site

Open any block, for example the [rate limiter](/blocks/token-bucket), and press **Copy**, or **Download** to get the file. Paste it into your project and you are done.

### 2. Use the command line

The CLI writes the block, and its tests, into your project for you.

$ npx infra-blocks add token-bucket

### 3. Ask your AI

With the [Claude plugin](/tools/claude) installed, describe the problem in plain words and it finds the right block and wires it in.

```login.ts
import { TokenBucket } from "./token-bucket";

const limiter = new TokenBucket(5, 5 / 60);

app.post("/login", (req, res, next) => {
  if (!limiter.take()) return res.status(429).end();
  next();
});
```
