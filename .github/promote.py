#!/usr/bin/env python3
"""Run by the "Push update to testers" GitHub Action in cataclysm-game: copy preview/ over the tester build at the root
and write release.json (the What's new pop-up reads it)."""
import json, os, shutil, datetime, pathlib
R = pathlib.Path('.').resolve(); P = R / 'preview'
KEEP = {'.git', '.github', 'preview', 'tests', 'README.md', '.nojekyll'}  # Claude Duet, 2026-12-27: test copies live under tests/ so a tester push no longer deletes them
if not (P / 'index.html').exists(): raise SystemExit('No preview build to push.')
prev = json.loads((R / 'release.json').read_text()) if (R / 'release.json').exists() else {}
for x in R.iterdir():
    if x.name not in KEEP: shutil.rmtree(x) if x.is_dir() else x.unlink()
for x in P.iterdir():
    if x.name in KEEP: continue
    (shutil.copytree if x.is_dir() else shutil.copy2)(x, R / x.name)
ids = prev.get('ids', [])
notes = json.loads((P / 'release-notes.json').read_text()).get('notes', []) if (P / 'release-notes.json').exists() else []
new = [n for n in notes if n['id'] not in ids]
now = datetime.datetime.utcnow().replace(microsecond=0)
rel = {'version': now.strftime('%Y%m%d%H%M%S'), 'date': now.isoformat() + 'Z', 'notes': new, 'ids': ids + [n['id'] for n in new]}
(R / 'release.json').write_text(json.dumps(rel, indent=1))
print(f"Pushed to testers: {len(new)} new note(s)")
