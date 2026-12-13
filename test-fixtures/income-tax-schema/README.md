# Czech personal income tax (DPFDP7)

Official XSD downloaded on 2026-11-10:
https://adisspr.mfcr.cz/adis/jepo/schema/dpfdp7_epo2.xsd

Structure version 01.01.02 (2025-09-23), for tax years from 2024:
https://adisspr.mfcr.cz/dpr/adis/idpr_pub/epo2_info/popis_struktury_detail.faces?zkratka=DPFDP7

Calculation references:
- 2025 official instructions: https://financnisprava.gov.cz/assets/tiskopisy/5405-1_33.pdf
- Official income tax FAQ: https://financnisprava.gov.cz/cs/dane/dane/dan-z-prijmu/dotazy-a-odpovedi/dan-z-prijmu-fyzickych-osob/aktualne-k-dani-z-prijmu-fyzickych-osob-2025
- 2026 average wage (48,967 CZK; the progressive threshold is 36 times this): https://www.cssz.gov.cz/web/cz/uvod/-/asset_publisher/GQ48v1KeNe0J/content/id/3203431

Run `npm test` followed by `python3 scripts/validate-income-tax.py` (Python lxml required).
Tests calculate independent business examples, exercise the actual wizard and archive recovery, and write the resulting XML under ignored `output/income-tax/`.

XSD validation establishes structural validity, not acceptance by EPO or individual tax eligibility. The wizard deliberately supports domestic Czech-resident cases with one business expense percentage, basic taxpayer credit and specified deductions. It does not determine exemptions or prepare supporting-document attachments, social/health insurance returns or refund requests. Refer to the in-app help for exclusions. Future tax years are rejected until their rules have been verified.

The EPO browser validator checked on 2026-11-10 rejects tax year 2026 (code 225); XML export remains disabled. Only the 2026 calculation is supported; generated 2026 candidates are tested structurally, not treated as accepted filings. Activity codes come from the official `https://mojedane.gov.cz/dpr/epo_ciselnik?C=okec` API, filtered to entries effective at retrieval; refresh the offline snapshot with `node scripts/update-nace.mjs`. The API does not accept a `PL` parameter for this catalog.

EPO's current form uses the current activity catalog even for tax year 2025: on 2026-11-10, the form offered 621090 (OSTATNÍ POČÍTAČOVÉ PROGRAMOVÁNÍ), while an XML with historical 620100 was rejected with code 1671. The refresh script therefore filters by the retrieval date, not the tax year.

Historical 2025 browser validation on 2026-11-10 (not verification of the supported 2026 year): an actual wizard download (business income 1,000,000 CZK, 60% expenses, tax 29,160 CZK) and the all-sections example (tax 151,560 CZK, balance 71,560 CZK) were loaded into MOJE daně. Neither had critical or serious errors. The simple case had only optional telephone warning 361; the all-sections case additionally requested the deliberately omitted employer, pension and gift attachments (551/554/552). No return was submitted. Regression coverage includes explicit zero on row 77a, which EPO requires even without child bonuses.
