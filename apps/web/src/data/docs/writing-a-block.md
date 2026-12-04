A good block is focused, documented, tested and free of unnecessary dependencies.

### The checklist

- It solves one problem that comes up in many projects.
- The source is one module, ideally under 150 lines.
- The edge cases are handled, not left as an exercise.
- Tests cover the behaviour a user would rely on.
- Notes say what it assumes and what it trades away.

### The manifest

A block is one JSON record. It has a main version of the code for each language, and any number of options.

```block.json
{
  "id": "retry-backoff",
  "title": "Retry with backoff",
  "category": "Reliability",
  "languages": ["TypeScript", "Go", "Python"],
  "variants": {
    "TypeScript": { "filename": "retry.ts", "code": "…", "usage": "…", "tests": "…" },
    "Go": { "filename": "retry.go", "code": "…", "usage": "…", "tests": "…" }
  },
  "options": [
    { "id": "jitter", "type": "toggle", "default": "off",
      "patches": { "TypeScript": { "on": [{ "at": 12, "del": 1, "ins": ["…"] }] } } }
  ],
  "published": true
}
```

Read [Options and toggles](/docs/options) for how the patches work.

Ready? [Submit a block](/submit) and it goes into review.
