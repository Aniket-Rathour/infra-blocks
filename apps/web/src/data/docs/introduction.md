infra-blocks is a library of small, production-ready pieces of backend code. Each one solves a problem you end up solving in every project: hashing passwords, limiting requests, retrying calls, keeping secrets out of logs.

A block is not a framework and not a package you install. It is a single file you copy into your project and own from then on. Read it, change it, delete the parts you do not need.

### Why copy instead of install?

- No dependency to keep upgrading, and no breaking changes landing on you.
- The code is short enough to read in a few minutes, so you know what you are shipping.
- You can adapt it to your codebase instead of adapting your codebase to it.

There are {{blocks}} blocks today across auth, security, reliability and observability. [Browse them all](/browse).
