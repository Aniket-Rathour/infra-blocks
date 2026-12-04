Every block can offer options. A **toggle** is a switch, like “Add jitter”. A **choice** is a pick of one, like Exponential, Linear or Fixed. When a visitor changes one, the code on the page updates at once, the install command follows, and the link they share remembers it.

### How one is defined

1. Write the main version of the code once, per language.
2. Add an option and give it a label and a sentence of help.
3. Pick a language and a choice, then edit the code the way it should look. That is all.

Only the difference is saved: which lines go away and which come in. So when the main code is edited later, the options move with it, and any option whose lines were rewritten is flagged for a look.

### What is stored

```a patch
// remove 1 line at line 12, put 2 in its place
{ "at": 12, "del": 1, "ins": ["const wait = delay + jitter();", "await sleep(wait);"] }
```

### Good options

- Small and independent: each one should make sense alone.
- Honest in their help text about the trade-off.
- Available in every language the block ships in. The editor warns when one is missing.

Try it: open the [retry block](/blocks/retry-backoff) and flip a switch.
