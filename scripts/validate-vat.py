#!/usr/bin/env python3
"""Validate client/core-generated outputs against the official schema fixtures."""
from pathlib import Path
from lxml import etree
root = Path(__file__).resolve().parent.parent
files = sorted((root / 'output/local-vat').glob('*.xml'))
if len(files) != 8:
    raise SystemExit('Run the VAT golden tests first; expected eight XML outputs.')
for path in files:
    name = 'dphdp3' if path.name.startswith('dph-') else 'dphkh1'
    schema = etree.XMLSchema(etree.parse(str(root / f'test-fixtures/vat-schema/{name}_epo2.xsd')))
    schema.assertValid(etree.parse(str(path)))
    print(path.name, 'VALID')
