# Forth 2012 Reference

An offline glossary of the Forth 2012 standard, with the chapters on contents, notation, usage, documentation, rationale, implementation, and the early years of Forth.

Search a word (`DUP`, `!`) or a pronunciation (`store`). Reset, to the left of the box, clears the text. The search list under the box stays available while you type. Any leaves the page empty until the box has text, and then lists every match. A category button lists the words in that set, narrowed to the search text when the box is not empty. Share opens a choice to share or print. Print prints the list or entry on the page. Sharing a search result includes that page's text and a link. With the search box empty, Share sends https://win32forth.github.io/forth-reference/. Type size and light, dark, or auto theme are remembered on this device.

The text is compiled into the page. After the first open, the app can be read without a network connection.

## Use it

The public copy is [https://win32forth.github.io/forth-reference/](https://win32forth.github.io/forth-reference/).

On iPhone or iPad: open the page in Safari, tap Share, then Add to Home Screen.

On Mac: in Safari, choose File → Add to Dock. Chrome and Edge can install it from the address bar.

A word opens at `#/w/` plus its section number, for example `#/w/6.1.1700` for `IF`. A chapter opens at `#/c/notation`. `#/DUP` and `#/notation` open the same pages.

The glossary is the Forth 2012 standard published at [forth-standard.org](https://forth-standard.org/).

## Rebuild the embedded text

`tools/build_reference.py` reads the plain-text reference kept for EditForth and writes `data/reference.json`.

```bash
python3 tools/build_reference.py
python3 tools/make_icons.py
```
