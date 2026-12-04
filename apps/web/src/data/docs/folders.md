Some things do not fit in one file: a webhook verifier with its types, a replay guard and a test helper. A block can ship as a folder. Visitors get a small file explorer right on the block page: a tree, tabs, and a path bar. They can copy one file, copy everything, or download the lot as a **.zip**.

### How it works

- One file stays the **main** file. Options and toggles change that one.
- Every other file sits next to it as plain code, with its own path like `src/verify.ts`.
- Usage and test examples show up as files too, beside the main file.

### Adding a folder

In the editor, open Code, then Files. Drag a folder in or press “Folder”. Binaries, `node_modules` and anything over 200 KB are skipped, and a single wrapping folder is stripped. Then rename, edit or delete any file.

See one: [the webhook receiver](/blocks/webhook-signatures).
