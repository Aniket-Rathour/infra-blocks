import { Command, CodePanel } from "../components/Page.jsx";
import { Link } from "../lib/route.jsx";
import { blocks } from "./blocks.js";

const L = (...lines) => lines.join("\n");

// The docs, one entry per page. Each body is plain JSX so it can link to
// blocks and pages and show live code panels.
export const DOCS = [
  {
    id: "introduction",
    group: "Start here",
    title: "Introduction",
    summary: "What infra-blocks is, and what it is not.",
    body: (
      <>
        <p>
          infra-blocks is a library of small, production-ready pieces of backend code. Each one solves a problem you end
          up solving in every project: hashing passwords, limiting requests, retrying calls, keeping secrets out of logs.
        </p>
        <p>
          A block is not a framework and not a package you install. It is a single file you copy into your project and
          own from then on. Read it, change it, delete the parts you do not need.
        </p>
        <h3>Why copy instead of install?</h3>
        <ul>
          <li>No dependency to keep upgrading, and no breaking changes landing on you.</li>
          <li>The code is short enough to read in a few minutes, so you know what you are shipping.</li>
          <li>You can adapt it to your codebase instead of adapting your codebase to it.</li>
        </ul>
        <p>
          There are {blocks.length} blocks today across auth, security, reliability and observability.{" "}
          <Link to="/browse">Browse them all</Link>.
        </p>
      </>
    ),
  },
  {
    id: "quick-start",
    group: "Start here",
    title: "Quick start",
    summary: "From a problem to working code in about a minute.",
    body: (
      <>
        <p>There are three ways to take a block. Pick whichever fits how you work.</p>
        <h3>1. Copy it from the site</h3>
        <p>
          Open any block, for example the <Link to="/blocks/token-bucket">rate limiter</Link>, and press <b>Copy</b>,
          or <b>Download</b> to get the file. Paste it into your project and you are done.
        </p>
        <h3>2. Use the command line</h3>
        <p>The CLI writes the block, and its tests, into your project for you.</p>
        <Command text="npx infra-blocks add token-bucket" />
        <h3>3. Ask your AI</h3>
        <p>
          With the <Link to="/tools/claude">Claude plugin</Link> installed, describe the problem in plain words and it
          finds the right block and wires it in.
        </p>
        <CodePanel
          tabs={[
            {
              label: "login.ts",
              code: L(
                'import { TokenBucket } from "./token-bucket";',
                "",
                "const limiter = new TokenBucket(5, 5 / 60);",
                "",
                'app.post("/login", (req, res, next) => {',
                "  if (!limiter.take()) return res.status(429).end();",
                "  next();",
                "});",
              ),
            },
          ]}
        />
      </>
    ),
  },
  {
    id: "anatomy",
    group: "Start here",
    title: "What is in a block",
    summary: "Source, usage, tests and notes. Nothing hidden.",
    body: (
      <>
        <p>Every block ships with the same four parts, so you always know where to look.</p>
        <dl className="doc-dl">
          <dt>Source</dt>
          <dd>One focused module, typed, and commented where it matters.</dd>
          <dt>Usage</dt>
          <dd>A short, realistic example of wiring it into an app.</dd>
          <dt>Tests</dt>
          <dd>Written with the code. They run on their own and show the edge cases.</dd>
          <dt>Notes</dt>
          <dd>When to use it, what it assumes, and what it trades away.</dd>
        </dl>
        <p>
          Dependencies are named up front on every block page. Most blocks use the standard library only.
        </p>
      </>
    ),
  },
  {
    id: "cli",
    group: "Tools",
    title: "Command line",
    summary: "infra add, infra search and infra list.",
    body: (
      <>
        <p>The CLI is the fastest way to bring a block into a project without leaving the terminal.</p>
        <Command text="npx infra-blocks search 'rate limit'" />
        <Command text="npx infra-blocks add token-bucket --dir src/lib" />
        <Command text="npx infra-blocks list --category security" />
        <h3>What add does</h3>
        <ul>
          <li>Writes the source file and its test file into the directory you choose.</li>
          <li>Never overwrites a file you changed without asking first.</li>
          <li>Prints the one line you need to wire the block in.</li>
        </ul>
        <p className="doc-note">
          The CLI is in development. <Link to="/tools/cli">Join the waitlist</Link> to hear when it ships.
        </p>
      </>
    ),
  },
  {
    id: "claude",
    group: "Tools",
    title: "Claude plugin",
    summary: "Let Claude search the library and import blocks for you.",
    body: (
      <>
        <p>
          The plugin gives Claude three tools: <code>search_blocks</code>, <code>get_block</code> and{" "}
          <code>add_block</code>. When you ask for something a block already solves, Claude reaches for tested code
          instead of writing it from memory.
        </p>
        <CodePanel
          tabs={[
            {
              label: "you",
              code: L("Add rate limiting to my login route."),
            },
            {
              label: "claude",
              code: L(
                '// search_blocks("rate limit")      -> 2 blocks',
                '// get_block("token-bucket")        -> 1 file, 18 lines',
                '// add_block("token-bucket")        -> wrote src/token-bucket.ts',
                "// Wired into routes/login.ts: 5 attempts a minute. Tests pass.",
              ),
            },
          ]}
        />
        <p className="doc-note">
          In design. <Link to="/tools/claude">See the demo and join the waitlist</Link>.
        </p>
      </>
    ),
  },
  {
    id: "vscode",
    group: "Tools",
    title: "VS Code extension",
    summary: "Search and insert blocks from the command palette.",
    body: (
      <>
        <p>
          Open the command palette, type <code>infra: add block</code>, pick one, and it lands in your project next to
          the file you are editing.
        </p>
        <ul>
          <li>Search uses the same index as the site and the Claude plugin.</li>
          <li>Inserted blocks are plain files. Uninstalling the extension changes nothing.</li>
        </ul>
        <p className="doc-note">
          In design. <Link to="/tools/vscode">See the demo and join the waitlist</Link>.
        </p>
      </>
    ),
  },
  {
    id: "writing-a-block",
    group: "Contribute",
    title: "Writing a block",
    summary: "What makes a good block, and how to propose one.",
    body: (
      <>
        <p>A good block is focused, documented, tested and free of unnecessary dependencies.</p>
        <h3>The checklist</h3>
        <ul>
          <li>It solves one problem that comes up in many projects.</li>
          <li>The source is one module, ideally under 150 lines.</li>
          <li>The edge cases are handled, not left as an exercise.</li>
          <li>Tests cover the behaviour a user would rely on.</li>
          <li>Notes say what it assumes and what it trades away.</li>
        </ul>
        <h3>The manifest</h3>
        <p>
          A block is one JSON record. It has a main version of the code for each language, and any number of options. This is exactly what the{" "}
          <Link to="/admin">admin workshop</Link> saves and exports.
        </p>
        <CodePanel
          tabs={[
            {
              label: "block.json",
              code: L(
                "{",
                '  "id": "retry-backoff",',
                '  "title": "Retry with backoff",',
                '  "category": "Reliability",',
                '  "languages": ["TypeScript", "Go", "Python"],',
                '  "variants": {',
                '    "TypeScript": { "filename": "retry.ts", "code": "…", "usage": "…", "tests": "…" },',
                '    "Go": { "filename": "retry.go", "code": "…", "usage": "…", "tests": "…" }',
                "  },",
                '  "options": [',
                '    { "id": "jitter", "type": "toggle", "default": "off",',
                '      "patches": { "TypeScript": { "on": [{ "at": 12, "del": 1, "ins": ["…"] }] } } }',
                "  ],",
                '  "published": true',
                "}",
              ),
            },
          ]}
        />
        <p>
          Read <Link to="/docs/options">Options and toggles</Link> for how the patches work.
        </p>
        <p>
          Ready? <Link to="/submit">Submit a block</Link> and it goes into review.
        </p>
      </>
    ),
  },
  {
    id: "options",
    group: "Contribute",
    title: "Options and toggles",
    summary: "How a block changes its code when a visitor flips a switch.",
    body: (
      <>
        <p>
          Every block can offer options. A <b>toggle</b> is a switch, like “Add jitter”. A <b>choice</b> is a pick of one, like Exponential, Linear or Fixed.
          When a visitor changes one, the code on the page updates at once, the install command follows, and the link they share remembers it.
        </p>
        <h3>How an admin defines one</h3>
        <ol>
          <li>Write the main version of the code once, per language.</li>
          <li>Add an option and give it a label and a sentence of help.</li>
          <li>Pick a language and a choice, then edit the code the way it should look. That is all.</li>
        </ol>
        <p>
          Only the difference is saved: which lines go away and which come in. So when the main code is edited later, the options move with it, and any
          option whose lines were rewritten is flagged for a look.
        </p>
        <h3>What is stored</h3>
        <CodePanel
          tabs={[
            {
              label: "a patch",
              code: L(
                "// remove 1 line at line 12, put 2 in its place",
                '{ "at": 12, "del": 1, "ins": ["const wait = delay + jitter();", "await sleep(wait);"] }',
              ),
            },
          ]}
        />
        <h3>Good options</h3>
        <ul>
          <li>Small and independent: each one should make sense alone.</li>
          <li>Honest in their help text about the trade-off.</li>
          <li>Available in every language the block ships in. The editor warns when one is missing.</li>
        </ul>
        <p>
          Try it: open the <Link to="/blocks/retry-backoff">retry block</Link> and flip a switch.
        </p>
      </>
    ),
  },
  {
    id: "admin",
    group: "Contribute",
    title: "The admin workshop",
    summary: "Add blocks, languages and options without touching the repo.",
    body: (
      <>
        <p>
          The <Link to="/admin">workshop</Link> is where the library is made. Right now it saves to this browser only; the shape of every record is ready for a
          database.
        </p>
        <h3>Making a block</h3>
        <ul>
          <li>
            <b>Details</b>: title, slug, category, summary and notes.
          </li>
          <li>
            <b>Code</b>: add languages, then the main code, a usage example and tests for each.
          </li>
          <li>
            <b>Options</b>: add toggles and choices, and edit the code for each one. A live difference shows what changes.
          </li>
          <li>
            <b>Preview</b>: use the block exactly as a visitor would, before it goes live.
          </li>
          <li>
            <b>History</b>: every save is a version. Restore any of them.
          </li>
        </ul>
        <h3>The checks</h3>
        <p>
          The panel on the right stops a block that cannot work (an empty file, a clashing slug, an option that no longer fits the code) and gives advice on the
          rest (missing tests, a language with no change for an option).
        </p>
        <h3>Submissions</h3>
        <p>
          Anything sent through <Link to="/submit">Submit a block</Link> lands in the inbox. One click turns it into a draft to finish.
        </p>
        <h3>Backups</h3>
        <p>Export the whole library as JSON at any time, and import it back on another machine.</p>
      </>
    ),
  },
  {
    id: "faq",
    group: "Contribute",
    title: "FAQ",
    summary: "Licensing, updates, languages and more.",
    body: (
      <>
        <h3>Is it free?</h3>
        <p>Yes. The library is built in public and every block is free to copy.</p>
        <h3>How do I get updates to a block?</h3>
        <p>
          You own the copy, so nothing changes under you. The <Link to="/changelog">changelog</Link> lists every change
          so you can pull in the ones you want.
        </p>
        <h3>Which languages?</h3>
        <p>Go and TypeScript today. Python and Rust are on the <Link to="/roadmap">roadmap</Link>.</p>
        <h3>Do I need an account?</h3>
        <p>
          No. An account only keeps your saved blocks and submissions together. Everything else works signed out.
        </p>
      </>
    ),
  },
];

export const docById = (id) => DOCS.find((d) => d.id === id);
