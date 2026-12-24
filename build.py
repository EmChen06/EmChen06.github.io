"""Wrap emilee-chen.html into a standalone index.html. Run: py build.py"""
from pathlib import Path

here = Path(__file__).parent
src = (here / "emilee-chen.html").read_text(encoding="utf-8")
head, sep, body = src.partition("</style>")
assert sep, "no </style> found in emilee-chen.html"

page = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<style>body{{margin:0}}[hidden]{{display:none!important}}</style>
{head}{sep}
</head>
<body>
{body.strip()}
</body>
</html>
"""
(here / "index.html").write_text(page, encoding="utf-8")
print("Wrote index.html")
