# infra-blocks

A website for browsing, searching, and copying production-ready code blocks. Find a block, copy it or download it, drop it into your project, and ship it.

Each block is a small, self-contained piece of code that solves one real problem well: the kind of code you end up writing again and again, done properly once, with its edge cases handled and its behavior documented.

## How it works

- **Website.** Browse blocks by category, search by problem or keyword, read the docs, and copy or download the code directly. The site is the main product; the repository is where its source lives.
- **Claude plugin (planned).** Lets Claude search the infra-blocks library and pull a block into your project in one step, so the AI works from tested code instead of writing it from scratch.
- **VS Code extension (planned).** Lets you search the library from the editor and import a block straight into your file, with the same search the plugin uses.

## Goals

- **Production-ready by default.** Blocks handle errors, validation, and edge cases instead of showing only the happy path.
- **Small and copy-friendly.** Each block has minimal dependencies and no hidden framework lock-in, so you can take what you need and leave the rest.
- **Easy to understand.** Every block explains what it does, when to use it, and what trade-offs it makes.
- **Tested.** Blocks ship with tests that show how they behave and protect them from regressions.

## What is a block?

A block is a unit of code with:

- **Source**: the implementation, in a single focused module where possible.
- **Description**: what problem it solves and when to reach for it.
- **Usage**: a short example of how to use it.
- **Notes**: assumptions, limits, and trade-offs.
- **Tests**: verification of its behavior.

## Repository layout

The layout will evolve as the library grows. The intended shape is:

```
infra-blocks/
├── apps/
│   ├── web/           # the website (frontend)
│   └── api/           # backend, added when accounts or analytics are needed
└── packages/
    ├── registry/      # block source code and registry.json (source of truth)
    ├── schema/        # block manifest format shared by all packages
    ├── cli/           # `infra add <block>`
    ├── mcp/           # Claude plugin server
    └── vscode/        # VS Code extension
```

## Contributing

Contributions are welcome once the initial structure is in place. A good block is focused, documented, tested, and free of unnecessary dependencies. Open an issue to propose a block before writing a large one.

## Status

Early stage. The website, the first blocks, and the Claude plugin and VS Code extension are still being designed.

## License

To be decided.
