import introduction from "./docs/introduction.md?raw";
import quickStart from "./docs/quick-start.md?raw";
import anatomy from "./docs/anatomy.md?raw";
import cli from "./docs/cli.md?raw";
import claude from "./docs/claude.md?raw";
import vscode from "./docs/vscode.md?raw";
import writing from "./docs/writing-a-block.md?raw";
import options from "./docs/options.md?raw";
import folders from "./docs/folders.md?raw";
import faq from "./docs/faq.md?raw";

// The docs as they ship. Each page is Markdown (see lib/markdown.jsx), so the
// admin can rewrite any of them in the workshop; what they save replaces this list.
export const SEED_DOCS = [
  { id: "introduction", group: "Start here", title: "Introduction", summary: "What infra-blocks is, and what it is not.", body: introduction },
  { id: "quick-start", group: "Start here", title: "Quick start", summary: "From a problem to working code in about a minute.", body: quickStart },
  { id: "anatomy", group: "Start here", title: "What is in a block", summary: "Source, usage, tests and notes. Nothing hidden.", body: anatomy },
  { id: "cli", group: "Tools", title: "Command line", summary: "infra add, infra search and infra list.", body: cli },
  { id: "claude", group: "Tools", title: "Claude plugin", summary: "Let Claude search the library and import blocks for you.", body: claude },
  { id: "vscode", group: "Tools", title: "VS Code extension", summary: "Search and insert blocks from the command palette.", body: vscode },
  { id: "writing-a-block", group: "Contribute", title: "Writing a block", summary: "What makes a good block, and how to propose one.", body: writing },
  { id: "options", group: "Contribute", title: "Options and toggles", summary: "How a block changes its code when a visitor flips a switch.", body: options },
  { id: "folders", group: "Contribute", title: "Blocks with many files", summary: "When one file is not enough, a block can be a whole folder.", body: folders },
  { id: "faq", group: "Contribute", title: "FAQ", summary: "Licensing, updates, languages and more.", body: faq },
];
