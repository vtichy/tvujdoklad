import { LedgerError } from '@tvujdoklad/core/errors';
import { formatDateForUi } from '../lib/dates';
const messages = new Map<string, string>([
  ['TEST_PROFILE', 'Před stažením daňových podkladů doplňte vlastní údaje v Profilu.'],
  [
    'DEVICE_STORAGE_FAILED',
    'Evidenci se nepodařilo uložit v tomto prohlížeči. Povolte webu ukládání dat a načtěte aplikaci znovu.',
  ],
  ['SETUP_SOURCE_REQUIRED', 'Dokončete registraci v prohlížeči, ve kterém jste ji začali.'],
  ['INVALID_SETUP', 'V registraci se nepodařilo pokračovat. Přihlaste se znovu.'],
  [
    'INVALID_EXCHANGE_RATE',
    'Zadejte kladný kurz v Kč za jednotku měny. Desetinná místa oddělte tečkou.',
  ],
  [
    'INCOME_TAX_DUPLICATE_OTHER_KIND',
    'Stejný druh ostatních příjmů máte uvedený vícekrát. Sečtěte jeho roční příjmy a výdaje do jednoho řádku a ostatní řádky tohoto druhu odstraňte.',
  ],
  [
    'INCOME_TAX_EXPORT_YEAR_UNAVAILABLE',
    'Přiznání za rok 2026 zatím nelze stáhnout, protože formulář MOJE daně tento rok ještě nepřijímá. Výpočet můžete uložit a stáhnout podklady pro přehledy OSVČ.',
  ],
  [
    'INVALID_INCOME_TAX_INPUT',
    'Některá částka v přiznání není platná. Zadávejte nezáporné částky v Kč s nejvýše dvěma desetinnými místy.',
  ],
  [
    'INCOME_TAX_FOREIGN_RECEIPTS',
    'Některé úhrady jsou v cizí měně a průvodce je sám nepřepočítá. Do pole Celkové příjmy z podnikání zadejte roční příjmy přepočtené na Kč.',
  ],
  [
    'INCOME_TAX_NEGATIVE_RECEIPTS',
    'Součet úhrad za rok je záporný. Takový případ průvodce nespočítá; přiznání připravte přímo v MOJE daně.',
  ],
  ['INCOME_TAX_EXPENSE_RATE_REQUIRED', 'Vyberte výdajový paušál podle své činnosti.'],
  [
    'INCOME_TAX_PENSION_LIMIT',
    'Odpočty za spoření na stáří a pojištění dlouhodobé péče mohou dohromady činit nejvýše 48 000 Kč. Snižte zadané částky.',
  ],
  [
    'INCOME_TAX_MORTGAGE_LIMIT',
    'Úroky překračují limit pro zvolenou bytovou potřebu a počet měsíců. Snižte uplatňovanou částku.',
  ],
  [
    'INCOME_TAX_PROPERTY_RENT',
    'Nájem nemovitostí nemůže být vyšší než celkové příjmy z nájmu. Opravte jednu z částek.',
  ],
  [
    'INCOME_TAX_IDENTITY_REQUIRED',
    'Chybí osobní údaje pro přiznání. Doplňte rodné číslo a v Profilu zkontrolujte jméno, příjmení, českou adresu včetně čísla popisného a PSČ, finanční úřad a územní pracoviště.',
  ],
  ['INCOME_TAX_ACTIVITY_REQUIRED', 'Vyberte hlavní činnost z číselníku CZ-NACE.'],
  ['INCOME_TAX_OTHER_DESCRIPTION', 'Ke každému druhu ostatních příjmů doplňte popis.'],
  [
    'STALE_INCOME_TAX_EXPORT',
    'Údaje přiznání se od posledního výpočtu změnily. Uložte rozpracované přiznání, zkontrolujte výsledek a stáhněte soubor znovu.',
  ],
  ['PRICE_CHANGED', 'Cena se změnila. Zkontrolujte novou částku a znovu potvrďte objednávku.'],
  [
    'PAYMENT_PENDING',
    'Předchozí platba ještě není uzavřená. Ověřte její stav a zkuste to později.',
  ],
  [
    'SUBSCRIPTION_ACTIVE',
    'Předplatné už máte aktivní. Jeho aktuální stav uvidíte po novém načtení stránky.',
  ],
  ['PAYMENT_PROVIDER_ERROR', 'S platební bránou se nepodařilo spojit. Zkuste to za chvíli znovu.'],
  ['PASSWORD_MISMATCH', 'Zadaná hesla se neshodují.'],
  ['ACCOUNT_VAULT_MISSING', 'Evidenci účtu se nepodařilo načíst. Přihlaste se znovu.'],
  ['WEAK_ACCOUNT_PASSWORD', 'Heslo k účtu musí mít 14 až 256 znaků.'],
  ['ACCOUNT_VAULT_EXISTS', 'Evidence už je v účtu uložená. Přihlaste se a otevřete ji.'],
  [
    'VAULT_NOT_FOUND',
    'Evidenci se nepodařilo najít. Načtěte aplikaci znovu, případně evidenci načtěte ze zálohy.',
  ],
  [
    'ATTACHMENT_NOT_FOUND',
    'Přílohu se nepodařilo najít. Otevřete doklad znovu a zkontrolujte jeho přílohy.',
  ],
  [
    'EDITOR_STATE_TOO_LARGE',
    'Rozepsaných změn je příliš mnoho na průběžné ukládání. Uložte rozpracované doklady tlačítkem Uložit.',
  ],
  [
    'ATTACHMENTS_REQUIRE_ARCHIVE',
    'Tento soubor neobsahuje přílohy. Pro obnovu vyberte úplný archiv evidence.',
  ],
  [
    'KH_NOT_REQUIRED',
    'Za toto období nejsou v evidenci žádné doklady, které se uvádějí v kontrolním hlášení.',
  ],
  [
    'SHV_NOT_REQUIRED',
    'V tomto období nemáte v evidenci žádnou fakturu za službu do EU, která se uvádí v souhrnném hlášení.',
  ],
  [
    'LOCAL_VAULT_CHANGED',
    'Mezitím jste otevřeli jinou evidenci, proto se změna neuložila. Akci zopakujte v evidenci, do které patří.',
  ],
  [
    'STALE_RECORD',
    'Záznam se mezitím změnil v jiné kartě nebo na jiném zařízení. Načtěte aplikaci znovu a úpravu zopakujte.',
  ],
  [
    'LOCAL_WRITE_CONFLICT',
    'Evidence se mezitím změnila v jiné kartě. Načtěte aplikaci znovu a zkontrolujte poslední změny.',
  ],
  ['VAULT_LOCKED', 'Evidence je zamčená. Odemkněte ji a akci zopakujte.'],
  [
    'LOCAL_STORAGE_FAILED',
    'Změnu se nepodařilo uložit. Zařízení nemá dost místa, nebo prohlížeč ukládání nepovolil.',
  ],
  [
    'INVALID_PAYMENT_AMOUNT',
    'Částka úhrady musí být nenulová a nesmí přesáhnout zbývající částku dokladu. Vrácení peněz k dobropisu zadejte záporně.',
  ],
  ['INVALID_VAT_PERIOD', 'Zvolte platný měsíc nebo čtvrtletí a rok 2024 až 2099.'],
  [
    'INVALID_VAT_PROFILE',
    'Pro přiznání chybí údaje v Profilu. Doplňte platné DIČ, jméno, příjmení, adresu, PSČ, finanční úřad a územní pracoviště.',
  ],
  [
    'INVALID_VAT_DOCUMENT_NUMBER',
    'Doklad nemá evidenční číslo, nebo je číslo delší než 60 znaků. Opište číslo z daňového dokladu.',
  ],
  [
    'VAT_NOT_REGISTERED',
    'Přiznání k DPH a kontrolní hlášení připravíte jen jako plátce DPH. Režim DPH nastavíte v Profilu.',
  ],
  [
    'VAT_DEDUCTION_EXPIRED',
    'U tohoto dokladu už uplynula lhůta pro uplatnění odpočtu DPH. Nastavte u něj poměrný odpočet 0 % a výpočet zopakujte.',
  ],
  [
    'VAT_ADVANCE_PAYMENT',
    'K vydanému dokladu je zapsaná úhrada před datem plnění. Přijaté zálohy aplikace do přiznání nezahrnuje; zkontrolujte datum úhrady a datum plnění, nebo toto období zpracujte mimo aplikaci.',
  ],
  [
    'VAT_RECONCILIATION_MISMATCH',
    'Součty přiznání k DPH a kontrolního hlášení si neodpovídají, proto se soubory nepřipravily. Zkontrolujte doklady v období a zkuste výpočet znovu.',
  ],
  ['INVALID_VAT_DEDUCTION', 'Poměrný odpočet musí být v rozmezí 0 až 100 %.'],
  [
    'UNSUPPORTED_VAT_RATE',
    'Doklad obsahuje jinou sazbu než 0, 12 nebo 21 %. Takový doklad aplikace do přiznání nezařadí; zpracujte ho mimo aplikaci.',
  ],
  [
    'REVERSE_CHARGE_HAS_FOREIGN_VAT',
    'Doklad v režimu samovyměření obsahuje částku DPH. Zahraniční dodavatel daň v tomto režimu neúčtuje; zkontrolujte režim a částky podle dokladu.',
  ],
  [
    'UNSUPPORTED_ZERO_RATE_SALE',
    'Vydaný doklad obsahuje položku bez DPH. Osvobozená plnění, tuzemské přenesení daňové povinnosti ani prodej zboží do zahraničí aplikace do přiznání nezařadí; zpracujte je mimo aplikaci. U služby pro podnikatele v jiné zemi EU zvolte na faktuře v poli Režim DPH možnost Služba do EU, daň odvede zákazník, u služby pro firmu z jiné země možnost Služba pro firmu mimo EU.',
  ],
  [
    'INVALID_EU_SERVICE_PARTNER',
    'U faktury za službu do EU chybí platné DIČ odběratele z jiné země EU. Doplňte ho v kontaktu, na faktuře zvolte Použít aktuální údaje kontaktu a uložte ji.',
  ],
  [
    'SERVICE_ABROAD_MUST_BE_ZERO_VAT',
    'Faktura za službu pro firmu v zahraničí musí mít u všech položek sazbu DPH 0 % a žádnou daň.',
  ],
  [
    'INVALID_NON_EU_CUSTOMER_COUNTRY',
    'U služby pro firmu mimo EU musí mít odběratel vyplněnou zemi, která není v EU. Opravte ji v kontaktu. Pokud už je faktura uložená, zvolte na ní Použít aktuální údaje kontaktu a uložte ji znovu.',
  ],
  [
    'FOREIGN_STANDARD_VAT',
    'Doklad od zahraničního dodavatele má běžný režim DPH. Jde-li o zboží z EU nebo o službu ze zahraničí, změňte režim na samovyměření. Zahraniční DPH nelze odečíst jako českou.',
  ],
  [
    'VAT_CZK_AMOUNTS_REQUIRED',
    'Doklad s českou DPH je v cizí měně. Zadejte ho v Kč podle částek na daňovém dokladu. Automatický přepočet kurzem funguje jen u samovyměření.',
  ],
  [
    'MISSING_VAT_PARTNER_DIC',
    'U dokladu chybí platné české DIČ partnera, které kontrolní hlášení vyžaduje. Doplňte ho v kontaktu, nebo zkontrolujte režim DPH dokladu. Na dokladu potom zvolte Použít aktuální údaje kontaktu a uložte ho.',
  ],
  [
    'DUPLICATE_VAT_DOCUMENT',
    'U stejného partnera jsou v období dva doklady se stejným číslem. Zkontrolujte, zda jeden z nich není zapsaný dvakrát.',
  ],
  ['INVALID_MONTH', 'Vyberte platný měsíc.'],
  [
    'INVALID_PARTY_DETAILS',
    'Některý identifikační nebo platební údaj není platný. IČO má 8 číslic, číslo účtu má tvar 123456789 nebo 19-123456789, kód banky 4 číslice, IBAN začíná kódem země a e-mail obsahuje @. Opravte ho a uložte znovu.',
  ],
  [
    'INVALID_DIC',
    'DIČ nemá platný tvar. České DIČ má tvar CZ a 8 až 10 číslic, DIČ z jiné země EU začíná kódem země. Opravte ho a uložte znovu.',
  ],
  [
    'CONTACT_IDENTITY_CONFLICT',
    'IČO a DIČ patří v evidenci dvěma různým kontaktům. Zkontrolujte údaje dodavatele.',
  ],
  ['CONTACT_HAS_DOCUMENTS', 'Kontakt nelze smazat, protože k němu patří doklady.'],
  ['INVALID_DOCUMENT_TYPE', 'Tento typ dokladu zde nelze použít. Vyberte jiný typ.'],
  ['INVALID_RECEIVED_DATE', 'Zadejte platné datum přijetí dokladu.'],
  [
    'INCONSISTENT_DOCUMENT_TOTALS',
    'Rozpoznané částky dokladu si navzájem neodpovídají, proto se nic neuložilo. Zadejte doklad ručně podle originálu.',
  ],
  [
    'EXCHANGE_RATE_NOT_FOUND',
    'K dokladu chybí kurz ČNB. Načtěte chybějící kurzy, nebo kurz zadejte ručně v části Použité kurzy a ruční úprava.',
  ],
  [
    'DOCUMENT_ALREADY_EXISTS',
    'Doklad s tímto číslem už v evidenci je. Zkontrolujte číslo dokladu.',
  ],
  [
    'INVOICE_SEQUENCE_EXHAUSTED',
    'Číselná řada faktur pro tento rok je vyčerpaná. Zadejte číslo faktury ručně.',
  ],
  ['INVOICE_NOT_FOUND', 'Doklad se nepodařilo najít. Možná byl mezitím smazán.'],
  ['PAYMENT_REQUIRES_ISSUED_INVOICE', 'Úhradu lze zapsat jen k vydanému dokladu.'],
  ['MISSING_PARTNER_ID', 'Vyberte odběratele nebo dodavatele.'],
  [
    'INVALID_EU_REVERSE_CHARGE_PARTNER',
    'Režim DPH neodpovídá DIČ dodavatele. Služba nebo zboží z EU vyžaduje DIČ jiného členského státu včetně kódu země. Dodavatel bez takového DIČ patří do režimu služby mimo EU. Když DIČ opravíte v kontaktu, zvolte na dokladu Použít aktuální údaje kontaktu a uložte ho.',
  ],
  ['INVALID_REVERSE_CHARGE_VAT_RATE', 'U samovyměření vyberte českou sazbu DPH 12 % nebo 21 %.'],
  ['MISSING_INVOICE_LINES', 'Doklad musí mít alespoň jednu položku.'],
  [
    'INVALID_LINE_TOTAL',
    'U položky nesouhlasí částky: základ a DPH musí dát dohromady částku s DPH.',
  ],
  ['INVALID_LINE_SIGN', 'Základ, DPH a částka s DPH musí mít u položky stejné znaménko.'],
  [
    'INVALID_CORRECTION',
    'Dobropis není úplný. Zkontrolujte původní doklad, datum a důvod opravy a záporné částky.',
  ],
  [
    'CORRECTION_ORIGINAL_NOT_FOUND',
    'K dobropisu chybí původní doklad. Nejprve ho zapište do evidence.',
  ],
  [
    'CORRECTION_MISMATCH',
    'Dobropis musí mít stejného partnera, měnu a režim DPH jako původní doklad. Datum opravy nesmí být dřívější než datum plnění původního dokladu.',
  ],
  [
    'CORRECTION_EXCEEDS_ORIGINAL',
    'Dobropisy dohromady vracejí víc, než kolik činí původní doklad. Zkontrolujte dříve zapsané dobropisy.',
  ],
  [
    'INVOICE_HAS_CORRECTIONS',
    'K dokladu patří dobropisy. Proto ho nelze smazat ani měnit jeho částky, data a režim DPH.',
  ],
  [
    'PAYMENT_ALREADY_EXISTS',
    'K tomuto dokladu už je úhrada zapsaná. Nejprve smažte úhradu, potom doklad.',
  ],
  ['VAT_PAYER_DIC_REQUIRED', 'Jako plátce DPH doplňte v Profilu DIČ. Tiskne se na faktury.'],
  ['BAD_REQUEST', 'Některý údaj chybí nebo není platný. Zkontrolujte formulář a zkuste to znovu.'],
  ['NOT_FOUND', 'Záznam se nepodařilo najít. Možná byl mezitím smazán.'],
  ['AUTHENTICATION_REQUIRED', 'Přihlášení vypršelo. Přihlaste se k účtu znovu.'],
  [
    'INVALID_EMAIL_CODE',
    'Kód nesouhlasí, nebo už neplatí. Použijte kód z nejnovějšího e-mailu, případně si nechte poslat nový.',
  ],
  ['MAIL_UNAVAILABLE', 'E-mail s kódem se nepodařilo odeslat. Zkuste to za chvíli znovu.'],
  ['INVALID_CREDENTIALS', 'E-mail nebo heslo nesouhlasí.'],
  [
    'ACCOUNT_EXISTS',
    'Účet s tímto e-mailem už existuje. Přihlaste se, nebo zvolte Zapomenuté heslo k účtu.',
  ],
  ['REGISTRATION_CLOSED', 'Nové účty teď nelze vytvářet. Evidenci můžete používat bez účtu.'],
  ['TERMS_REQUIRED', 'Pro pokračování potvrďte podmínky služby.'],
  ['RATE_LIMITED', 'Příliš mnoho pokusů za sebou. Chvíli počkejte a zkuste to znovu.'],
  [
    'BILLING_DISABLED',
    'Platby jsou teď vypnuté, proto akci nelze dokončit. Zkuste to později, nebo napište provozovateli.',
  ],
  [
    'STALE_VAT_EXPORT',
    'Doklady se od posledního výpočtu změnily. Spočítejte období znovu a soubor stáhněte potom.',
  ],
  [
    'AI_MONTHLY_LIMIT',
    'Měsíční počet pokusů AI importu je vyčerpaný. Doklady můžete dál zadávat ručně.',
  ],
  ['AI_DISABLED', 'AI import teď není dostupný. Doklad zadejte ručně.'],
  ['AI_BUSY', 'Právě se zpracovává jiný doklad. Zkuste import za chvíli.'],
  [
    'AI_USAGE_LIMIT',
    'Služba pro rozpoznání dokladů teď omezuje počet požadavků. Zkuste import později.',
  ],
  [
    'AI_EXTRACTION_FAILED',
    'Údaje z dokladu se nepodařilo rozpoznat. Zkuste čitelnější soubor, nebo doklad zadejte ručně.',
  ],
  ['AI_RESPONSE_TOO_LARGE', 'Doklad je na AI import příliš rozsáhlý. Zadejte ho ručně.'],
  [
    'AI_INCOMPLETE',
    'Rozpoznané údaje nejsou úplné, proto se doklad neuložil. Zkuste čitelnější soubor, nebo ho zadejte ručně.',
  ],
  [
    'AI_DOCUMENT_INCOMPLETE',
    'Na dokladu se nepodařilo přečíst měnu, datum, dodavatele nebo částky DPH. Zadejte ho ručně.',
  ],
  [
    'INVALID_EXTRACTION',
    'Rozpoznané údaje si odporují, proto se doklad neuložil. Zadejte ho ručně.',
  ],
  [
    'ISDOC_UNSUPPORTED',
    'Tento ISDOC aplikace načíst neumí. Načte faktury, dobropisy a\u00a0zjednodušené daňové doklady v\u00a0Kč od tuzemských dodavatelů, které nejsou v\u00a0režimu přenesení daňové povinnosti.',
  ],
  ['HISTORY_VERSION_NOT_FOUND', 'Tato verze už v historii není.'],
  [
    'HISTORY_ATTACHMENT_CONFLICT',
    'Příloha v historii má jiný obsah než příloha v evidenci. Obnova se zastavila a nic se nezměnilo.',
  ],
  ['INVALID_DOCUMENT', 'Soubor musí být neprázdný a nejvýše 20 MB.'],
  [
    'IMPORT_TOO_MANY_PAGES',
    'PDF má více než 12 stran. AI import zpracuje nejvýše 12 stran. Rozdělte soubor, nebo doklad zadejte ručně.',
  ],
  [
    'IMPORT_PDF_UNREADABLE',
    'PDF se nepodařilo otevřít. Zkontrolujte, zda není poškozené nebo chráněné heslem.',
  ],
  [
    'ATTACHMENT_MISSING',
    'V archivu chybí některá příloha, proto se evidence nepřepsala. Použijte úplný archiv.',
  ],
  ['ATTACHMENT_TOO_LARGE', 'Příloha může mít nejvýše 20 MB.'],
  ['VAULT_UNLOCK_FAILED', 'Heslo nebo obnovovací klíč nesouhlasí.'],
  [
    'VAULT_INTEGRITY_FAILED',
    'Archiv je poškozený nebo byl změněn, proto se nenačetl. Použijte jinou zálohu.',
  ],
  ['ATTACHMENT_INTEGRITY_FAILED', 'Příloha je poškozená nebo byla změněna. Obnovte ji ze zálohy.'],
  [
    'INVALID_VAULT',
    'Tento soubor není archiv aplikace Tvůj Doklad. Vyberte soubor s příponou .vault.',
  ],
  [
    'REMOTE_VAULT_INVALID',
    'Doklady v účtu se nepodařilo otevřít v této verzi aplikace. Ověřte verzi aplikace a přihlaste se znovu.',
  ],
  ['UNSUPPORTED_VAULT_VERSION', 'Tento archiv má formát, který tato verze aplikace neumí otevřít.'],
  ['WEAK_VAULT_PASSWORD', 'Heslo musí mít 14 až 256 znaků.'],
  [
    'VAULT_ALREADY_EXISTS',
    'V tomto prohlížeči už evidence je. Než ji nahradíte, stáhněte si její zálohu.',
  ],
  [
    'VAULT_TOO_LARGE',
    'Evidence je větší, než aplikace dovoluje: nejvýše 20 MB záznamů a 1 GB včetně příloh. Odstraňte nepotřebné přílohy.',
  ],
  [
    'REMOTE_WRITE_CONFLICT',
    'Doklady se mezitím změnily na jiném zařízení, proto se změna neuložila. Aplikace načetla aktuální stav; rozepsané změny zůstávají ve formuláři a můžete je uložit znovu.',
  ],
  [
    'REMOTE_VAULT_MISMATCH',
    'Otevřená evidence neodpovídá evidenci uložené v účtu. Odhlaste se a přihlaste se znovu.',
  ],
  [
    'REMOTE_VAULT_MISSING',
    'V tomto účtu není žádná evidence. Zkontrolujte, zda jste přihlášeni ke správnému účtu.',
  ],
  [
    'ACCOUNT_CHANGED',
    'Přihlášený účet se mezitím změnil. Přihlaste se znovu k účtu, se kterým chcete pracovat.',
  ],
  [
    'SUBSCRIPTION_REQUIRED',
    'K tomu potřebujete aktivní předplatné. Evidenci uloženou v účtu si můžete stáhnout i bez něj.',
  ],
  [
    'STORAGE_QUOTA_EXCEEDED',
    'Evidence se do úložiště účtu už nevejde, proto se změna neuložila. Odstraňte nepotřebné přílohy a uložte ji znovu.',
  ],
  [
    'QUOTA_EXCEEDED',
    'Evidence se do úložiště účtu už nevejde, proto se změna neuložila. Odstraňte nepotřebné přílohy a zkuste to znovu.',
  ],
  [
    'TOO_MANY_OBJECTS',
    'Evidence má víc příloh, než účet dovoluje, proto se změna neuložila. Odstraňte nepotřebné přílohy.',
  ],
  [
    'REQUEST_TOO_LARGE',
    'Změna je větší, než účet najednou přijme, proto se neuložila. Rozdělte ji na menší kroky.',
  ],
  [
    'PAYLOAD_TOO_LARGE',
    'Evidence je větší, než účet najednou přijme, proto se neuložila. Stáhněte si zálohu a odstraňte nepotřebné přílohy.',
  ],
  ['VAULT_SESSION_EXPIRED', 'Evidence se mezitím zamkla. Odemkněte ji a akci zopakujte.'],
  [
    'REMOTE_OBJECT_CONFLICT',
    'Příloha se neshoduje s přílohou, která už je v účtu uložená. Nic se nepřepsalo. Načtěte aplikaci znovu a přílohu přiložte ještě jednou.',
  ],
  [
    'REMOTE_REQUEST_FAILED',
    'Cloud teď není dostupný. Zkontrolujte připojení k internetu a zkuste to znovu.',
  ],
]);
export function messageForCode(code: string | undefined, fallback: string): string {
  return code ? (messages.get(code) ?? fallback) : fallback;
}
export function localMessage(error: unknown): string {
  if (error instanceof Error && [...messages.values()].includes(error.message))
    return error.message;
  const message = messageForCode(
    error instanceof Error ? error.message : undefined,
    'Akci se nepodařilo dokončit. Zkuste to znovu.',
  );
  if (!(error instanceof LedgerError)) return message;
  const paid = error.paymentDate ? ` Datum úhrady: ${formatDateForUi(error.paymentDate)}.` : '';
  return `${error.documentNumber ? `${error.documentNumber}: ` : ''}${message}${paid}`;
}
