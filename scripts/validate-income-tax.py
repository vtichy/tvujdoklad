#!/usr/bin/env python3
"""Validate DPFO outputs produced by the core and UI workflow tests."""
from pathlib import Path
from lxml import etree

root = Path(__file__).resolve().parent.parent
expected = {'all-sections-2026', 'progressive-2026', 'rental-loss', 'deductions', 'wizard'}
files = [root / 'output/income-tax' / f'{name}.xml' for name in sorted(expected | {'other-income-totals'})]
if not all(path.is_file() for path in files):
    raise SystemExit('Run core income-tax and web income-tax workflow tests first.')
schema = etree.XMLSchema(etree.parse(str(root / 'test-fixtures/income-tax-schema/dpfdp7_epo2.xsd')))
for path in files:
    schema.assertValid(etree.parse(str(path)))
    print(path.name, 'VALID')
