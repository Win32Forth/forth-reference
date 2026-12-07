#!/usr/bin/env python3
"""Turn the EditForth Forth 2012 reference files into data/reference.json.

The glossary and chapters are embedded in the web app. The browser does not
fetch them from the network.
"""

from __future__ import annotations

import html
import json
import re
import sys
from pathlib import Path

SOURCE = Path(
    "/Users/thomaszimmer/Documents/XCodeProjects/EditForth/Forth/Resources/System/Reference"
)
OUT = Path(__file__).resolve().parents[1] / "data" / "reference.json"

GLOSSARY_FILES = [
    "Forth-2012-core.txt",
    "Forth-2012-block.txt",
    "Forth-2012-double.txt",
    "Forth-2012-exception.txt",
    "Forth-2012-facility.txt",
    "Forth-2012-file.txt",
    "Forth-2012-float.txt",
    "Forth-2012-locals.txt",
    "Forth-2012-memory.txt",
    "Forth-2012-search.txt",
    "Forth-2012-string.txt",
    "Forth-2012-tools.txt",
    "Forth-2012-xchar.txt",
]

CHAPTERS = [
    ("contents", "Contents", "Forth-2012-contents.txt", False),
    ("notation", "Notation", "Forth-2012-notation.txt", False),
    ("usage", "Usage", "Forth-2012-usage.txt", False),
    ("documentation", "Documentation", "Forth-2012-doc.txt", False),
    ("rationale", "Rationale", "Forth-2012-rationale.txt", False),
    ("implementation", "Implementation", "Forth-2012-implement.txt", False),
    ("early-years", "Early Years", "Forth-Early-Years.md", True),
]

SECTION_RE = re.compile(r"^\d+(?:\.\d+){2,}$")
HEADING_RE = re.compile(
    r"^(?:Annex\s+[A-Z]\b|[A-Z]\.\d+(?:\.\d+)*|\d+(?:\.\d+)*)(?:\s+\S.*)?$"
)
LABELS = {"Interpretation", "Compilation", "Run-time", "Execution"}
HEADS = {"See", "Testing", "Rationale", "Implementation"}


def norm(line: str) -> str:
    return line.replace("\u00a0", " ").replace("\u2003", " ").strip()


def is_wordset(line: str) -> bool:
    if not line or not line[0].isupper():
        return False
    return all(ch.isupper() or ch in " -" for ch in line)


def is_stack_line(line: str, stack_open: bool) -> bool:
    if line == "or":
        return stack_open
    if line.startswith("("):
        return True
    return "--" in line and "(" in line


def is_code_line(line: str) -> bool:
    return line.startswith(("T{", "-->", ": ", ":")) and (
        line.startswith(("T{", "-->", ": ")) or (line.startswith(":") and " " in line)
    )


def skip_blank(lines: list[str], index: int) -> int:
    while index < len(lines) and not norm(lines[index]):
        index += 1
    return index


def parse_section(lines: list[str]) -> tuple[list[dict], list[dict]]:
    stacks: list[dict] = []
    blocks: list[dict] = []
    label = ""
    stack_buf: list[str] = []
    para: list[str] = []
    pre: list[str] = []

    def flush_stack() -> None:
        nonlocal stack_buf
        text = " ".join(norm(part) for part in stack_buf if norm(part))
        stack_buf = []
        if "--" not in text:
            return
        stacks.append({"label": label, "text": re.sub(r"\s+", " ", text)})

    def flush_block() -> None:
        nonlocal para, pre
        if pre:
            blocks.append({"type": "pre", "text": "\n".join(pre)})
            pre = []
        if para:
            blocks.append({"type": "p", "text": re.sub(r"\s+", " ", " ".join(para)).strip()})
            para = []

    for raw in lines:
        line = norm(raw)
        if not line:
            flush_stack()
            flush_block()
            continue
        if line in LABELS:
            flush_stack()
            flush_block()
            blocks.append({"type": "label", "text": line})
            label = line
            continue
        if is_stack_line(line, bool(stack_buf)):
            flush_block()
            stack_buf.append(line)
            continue
        if stack_buf:
            flush_stack()
        if is_code_line(line):
            if para:
                flush_block()
            pre.append(line)
            continue
        if pre:
            flush_block()
        para.append(line)
    flush_stack()
    flush_block()
    return stacks, blocks


def parse_glossary(text: str, names: set[str]) -> list[dict]:
    lines = text.splitlines()
    words: list[dict] = []
    index = 0
    while index < len(lines):
        if not SECTION_RE.match(norm(lines[index])):
            index += 1
            continue
        section = norm(lines[index])
        index += 1
        index = skip_blank(lines, index)
        if index >= len(lines):
            break
        name = norm(lines[index])
        if name not in names or " " in name:
            continue
        index += 1
        index = skip_blank(lines, index)
        pronounce = ""
        if index < len(lines):
            nxt = norm(lines[index])
            if nxt and not is_wordset(nxt) and nxt not in LABELS and nxt not in HEADS and not nxt.startswith("("):
                pronounce = nxt
                index += 1
                index = skip_blank(lines, index)
        wordset = ""
        if index < len(lines) and is_wordset(norm(lines[index])):
            wordset = norm(lines[index])
            index += 1
        body: list[str] = []
        while index < len(lines) and not SECTION_RE.match(norm(lines[index])):
            body.append(lines[index])
            index += 1
        kind = "body"
        grouped: dict[str, list[str]] = {"body": []}
        order = ["body"]
        for raw in body:
            head = norm(raw)
            if head in HEADS:
                kind = head.lower()
                if kind not in grouped:
                    grouped[kind] = []
                    order.append(kind)
                continue
            grouped.setdefault(kind, []).append(raw)
        stacks, blocks = parse_section(grouped.get("body", []))
        parts = []
        if blocks:
            parts.append({"kind": "body", "blocks": blocks})
        for part_name in order:
            if part_name == "body":
                continue
            _, part_blocks = parse_section(grouped[part_name])
            if part_blocks:
                parts.append({"kind": part_name, "blocks": part_blocks})
        words.append(
            {
                "section": section,
                "name": name,
                "pronounce": pronounce,
                "wordset": wordset,
                "stacks": stacks,
                "parts": parts,
            }
        )
    return words


def esc(text: str) -> str:
    return html.escape(text, quote=True)


def inline_md(text: str) -> str:
    escaped = esc(text)
    escaped = re.sub(r"`([^`]+)`", r"<code>\1</code>", escaped)
    escaped = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", escaped)
    escaped = re.sub(r"\*([^*]+)\*", r"<em>\1</em>", escaped)
    escaped = re.sub(
        r"(https?://[^\s<]+)",
        r'<a href="\1" target="_blank" rel="noopener noreferrer">\1</a>',
        escaped,
    )
    return escaped


def blocks_to_html(blocks: list[list[str]], markdown: bool) -> str:
    out: list[str] = []
    for block in blocks:
        if len(block) == 1 and HEADING_RE.match(block[0]) and not markdown:
            line = block[0]
            level = 3 if line.count(".") >= 2 else 2
            out.append(f"<h{level}>{esc(line)}</h{level}>")
            continue
        if markdown and len(block) == 1 and block[0].startswith("#"):
            marks = len(block[0]) - len(block[0].lstrip("#"))
            title = block[0][marks:].strip()
            level = 1 if marks <= 1 else 2
            out.append(f"<h{level}>{inline_md(title)}</h{level}>")
            continue
        code = any(is_code_line(line) for line in block) and not any(
            line.endswith(".") and line[:1].isupper() for line in block
        )
        if code and not markdown:
            out.append("<pre>" + esc("\n".join(block)) + "</pre>")
            continue
        text = " ".join(block)
        if markdown:
            out.append("<p>" + inline_md(text) + "</p>")
        else:
            out.append("<p>" + esc(re.sub(r"\s+", " ", text).strip()) + "</p>")
    return "\n".join(out)


def chapter_blocks(text: str, markdown: bool) -> list[list[str]]:
    lines = text.splitlines()
    if not markdown:
        start = 0
        for i, line in enumerate(lines):
            if line.startswith("For Ask Forth") or line.startswith("See Reference/"):
                start = i + 1
                break
        lines = lines[start:]
    cleaned: list[str] = []
    for raw in lines:
        line = norm(raw)
        if not markdown and (
            line.startswith("Forth 200x:")
            or line.startswith("Forth 2012:")
            or line.startswith("< ")
            or (line.endswith(">") and len(line) < 80 and line.count(" ") < 8)
        ):
            continue
        cleaned.append(line)
    blocks: list[list[str]] = []
    current: list[str] = []
    for line in cleaned:
        if not line:
            if current:
                blocks.append(current)
                current = []
            continue
        current.append(line)
    if current:
        blocks.append(current)
    return blocks


def contents_to_html(text: str) -> str:
    items: list[str] = []
    for raw in text.splitlines():
        line = norm(raw)
        if not line:
            continue
        if (
            line.startswith("Forth ")
            or line.startswith("Source:")
            or line.startswith("For Ask Forth")
            or line.startswith("See Reference")
            or line.startswith("< ")
            or (line.endswith(">") and len(line) < 80)
        ):
            continue
        line = re.sub(r"^(\d+(?:\.\d+)*)(?=[A-Z])", r"\1 ", line)
        items.append("<li>" + esc(line) + "</li>")
    return '<ul class="toc">' + "".join(items) + "</ul>"


def markdown_to_html(text: str) -> str:
    out: list[str] = []
    para: list[str] = []
    items: list[str] = []

    def flush_para() -> None:
        nonlocal para
        if para:
            out.append("<p>" + inline_md(" ".join(para)) + "</p>")
            para = []

    def flush_items() -> None:
        nonlocal items
        if items:
            out.append("<ul>" + "".join("<li>" + inline_md(item) + "</li>" for item in items) + "</ul>")
            items = []

    for raw in text.splitlines():
        line = norm(raw)
        if not line:
            flush_para()
            flush_items()
            continue
        if line.startswith("#"):
            flush_para()
            flush_items()
            marks = len(line) - len(line.lstrip("#"))
            title = line[marks:].strip()
            level = 1 if marks <= 1 else 2
            out.append(f"<h{level}>{inline_md(title)}</h{level}>")
            continue
        if line.startswith("- "):
            flush_para()
            items.append(line[2:].strip())
            continue
        if items and (raw.startswith(" ") or raw.startswith("\t")):
            items[-1] = (items[-1] + " " + line).strip()
            continue
        flush_items()
        para.append(line)
    flush_para()
    flush_items()
    return "\n".join(out)


def check_words(words: list[dict]) -> None:
    by: dict[str, list[dict]] = {}
    for item in words:
        by.setdefault(item["name"], []).append(item)
    store = by["!"][0]
    if store["pronounce"] != "store" or not store["stacks"][0]["text"].startswith("( x a-addr --"):
        raise SystemExit("! did not parse")
    iff = by["IF"][0]
    if not any(stack["label"] == "Compilation" for stack in iff["stacks"]):
        raise SystemExit("IF did not parse")
    if not any(block["type"] == "label" for part in iff["parts"] for block in part["blocks"]):
        raise SystemExit("IF labels missing")
    if len(by["("]) != 2 or len(by["REFILL"]) != 3:
        raise SystemExit("duplicate names did not parse")
    fsin = by["FSIN"][0]
    if "or" not in fsin["stacks"][0]["text"] or fsin["wordset"] != "FLOATING EXT":
        raise SystemExit("FSIN did not parse")
    opened = by["OPEN-FILE"][0]
    if opened["pronounce"] or opened["wordset"] != "FILE":
        raise SystemExit("OPEN-FILE did not parse")


def main() -> int:
    names = set(json.loads((SOURCE / "Forth-2012-word-urls.json").read_text(encoding="utf-8")))
    words: list[dict] = []
    for filename in GLOSSARY_FILES:
        text = (SOURCE / filename).read_text(encoding="utf-8")
        words.extend(parse_glossary(text, names))
    found = {item["name"] for item in words}
    missing = sorted(names - found)
    if missing:
        print("missing words:", ", ".join(missing), file=sys.stderr)
        return 1
    check_words(words)
    chapters = []
    for ident, title, filename, markdown in CHAPTERS:
        text = (SOURCE / filename).read_text(encoding="utf-8")
        if ident == "contents":
            html_text = contents_to_html(text)
        elif markdown:
            html_text = markdown_to_html(text)
        else:
            html_text = blocks_to_html(chapter_blocks(text, markdown), markdown)
        if len(html_text) < 200:
            print("short chapter", ident, file=sys.stderr)
            return 1
        chapters.append({"id": ident, "title": title, "html": html_text})
    payload = {
        "source": "Forth 2012 standard, forth-standard.org, as kept for EditForth.",
        "words": words,
        "chapters": chapters,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    sets: dict[str, int] = {}
    for item in words:
        sets[item["wordset"]] = sets.get(item["wordset"], 0) + 1
    print(f"words {len(words)} names {len(found)} chapters {len(chapters)} bytes {OUT.stat().st_size}")
    for name, count in sorted(sets.items(), key=lambda pair: (-pair[1], pair[0])):
        print(f"  {count:4}  {name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
