#!/usr/bin/env python3
"""Collect notices shipped by locked production dependencies; never include runtime data."""
import json
from pathlib import Path
root = Path(__file__).resolve().parent.parent
web = root / 'web'
packages = json.loads((root / 'package-lock.json').read_text())['packages']
sections = ['Tvůj Doklad — third-party notices', 'Generated from package-lock.json and installed production packages. UI font notices: /fonts/OFL.txt.']
missing = []
for relative, entry in sorted(packages.items()):
    if not relative or entry.get('dev') or entry.get('link') or not relative.startswith('node_modules/'):
        continue
    directory = root / relative
    manifest = directory / 'package.json'
    if not manifest.is_file():
        continue
    package = json.loads(manifest.read_text())
    name = package.get('name', relative)
    files = [path for path in directory.rglob('*') if path.is_file() and 'node_modules' not in path.relative_to(directory).parts and path.name.lower().startswith(('license', 'licence', 'notice', 'copying'))]
    sections.append(f'\n---\n{name} {package.get("version", "")}\nLicense: {package.get("license", "not declared")}\n{package.get("homepage", "")}')
    if not files:
        if package.get('license') == 'MIT':
            sections.append('Upstream package declares MIT in package.json/README. Attribution: ' + str(package.get('author', 'upstream contributors')) + '. Standard MIT terms are reproduced below.')
        else:
            missing.append(name)
    for path in sorted(files):
        sections.append(f'\n{path.name}\n{path.read_text(errors="replace")}')
mit = (root / 'node_modules/decimal.js/LICENCE.md').read_text()
permission = mit[mit.index('Permission is hereby granted'):]
sections.append('\n---\nStandard MIT terms for packages declaring MIT without a separate bundled license file\n' + permission)
sections.append('\n---\nBrotli decoder includes Copyright 2013 Google Inc. All Rights Reserved., licensed under Apache-2.0. Full Apache terms: fonts/Roboto-APACHE-2.0.txt. Original package source headers retain this notice.')
sections.append('\n---\nRoboto PDF fonts: Google / Roboto contributors, Apache-2.0. See fonts/Roboto-APACHE-2.0.txt. Geist and Geist Mono UI fonts: Vercel and basement.studio, SIL OFL-1.1; see fonts/OFL.txt.')
destination = web / 'public' / 'THIRD_PARTY_NOTICES.txt'
destination.write_text('\n'.join(line.rstrip() for line in '\n'.join(sections).split('\n')))
print(f'Wrote {destination.relative_to(root)}; {len(sections)} sections')
if missing:
    print('Inspect packages without bundled license files: ' + ', '.join(missing))
