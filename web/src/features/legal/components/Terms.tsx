import type { DockConfig } from '../../../shared/api/client';

export function Terms({ config }: { config: DockConfig }) {
  return (
    <>
      <p>
        Tyto podmínky platí pro podnikatele, kteří Tvůj Doklad používají pro své podnikání. Placené
        služby jsou určeny jen podnikatelům s IČO, nikoli spotřebitelům.
      </p>
      <h2 id="rozsah">Co je zdarma a za co platíte</h2>
      <p>
        Program včetně daňových výpočtů můžete používat zdarma pod licencí AGPL-3.0-or-later, bez
        záruky správnosti nebo vhodnosti pro vaše potřeby. Výpočty ani zabezpečení neprošly
        nezávislým odborným ověřením. Provoz bezplatné webové verze na této adrese není zaručen a
        provozovatel jej může kdykoli ukončit. Evidenci v prohlížeči si proto průběžně zálohujte
        stažením archivu; program si můžete spustit i samostatně.
      </p>
      <p>
        S cloudem se šifrovaná evidence ukládá na server a otevřete ji na více zařízeních. Je-li v
        nabídce AI import, je součástí předplatného. Daňové poradenství ani kontrola správnosti
        výpočtů nejsou jeho součástí. U služby není zaručena nepřetržitá dostupnost ani konkrétní
        doba odpovědi na vaše dotazy.
      </p>
      <h2 id="povinnosti">Co je na vás</h2>
      <p>
        Program i AI mohou chybovat, proto importované údaje porovnejte s originálem a všechny
        výstupy před použitím zkontrolujte. Za správnost své evidence, podání a dodržení termínů
        odpovídáte vy. Daňové soubory je potřeba ověřit a podat v MOJE daně.{' '}
        <a href="/docs#danovy-rozsah">Co aplikace podporuje</a>.
      </p>
      <p>
        Mimo pracovní zařízení si uchovávejte vlastní <a href="/docs#zalohy">aktuální zálohu</a>,
        protože uložení v prohlížeči ani v cloudu ji nenahrazuje. K archivu a cloudu si uschovejte
        heslo i obnovovací klíč. Pokud ztratíte obojí, evidenci nelze obnovit ani po změně hesla k
        účtu.
      </p>
      <h2 id="predplatne">Cena a zrušení předplatného</h2>
      <p>
        Měsíční předplatné stojí {config.syncPriceCzk.toLocaleString('cs-CZ')} Kč bez DPH (
        {config.monthlyTotalCzk.toLocaleString('cs-CZ')} Kč včetně DPH), roční{' '}
        {config.annualPriceCzk.toLocaleString('cs-CZ')} Kč bez DPH (
        {config.annualTotalCzk.toLocaleString('cs-CZ')} Kč včetně DPH). Platba probíhá kartou a
        předplatné se automaticky obnovuje.
        {config.aiAvailable &&
          ` AI import má měsíční limit ${config.aiMonthlyLimit} pokusů, do kterého se počítají i neúspěšné pokusy o zpracování.`}
      </p>
      <p>
        <a href="/docs#predplatne">Obnovení můžete kdykoli zrušit.</a> Službu budete moci využívat
        do konce aktivního období, poté se nové změny do cloudu přestanou ukládat. Uložená data si
        můžete stáhnout a pokračovat v práci v bezplatném programu. Evidence zůstane na serveru ke
        stažení nejméně tři měsíce po skončení předplatného. Než ji provozovatel odstraní, upozorní
        vás e-mailem nejméně 30 dní předem.
      </p>
      <p>
        Při zrušení předplatného z vaší strany se zaplacená částka nevrací. Podmínky i cenu může
        provozovatel změnit a oznámí to e-mailem nejméně 30 dní předem. Pokud se změnou
        nesouhlasíte, zrušte obnovení; do konce zaplaceného období platí dosavadní podmínky a cena.
      </p>
      <p>
        Provozovatel může ukončit i provoz placeného cloudu. Oznámí to e-mailem nejméně 30 dní
        předem, zruší automatické obnovení a umožní stažení uložené evidence. Pokud provoz skončí
        před uplynutím již zaplaceného období, vrátí poměrnou část ceny za nevyužitou dobu.
      </p>
      <h2 id="odpovednost">Problémy a odpovědnost</h2>
      <p>
        Pokud narazíte na chybu, chcete službu reklamovat nebo ukončit účet, napište na kontakt
        níže. Skutečné doklady posílejte jen po předchozí dohodě a hesla ani obnovovací klíče nikomu
        nesdělujte.
      </p>
      <p>
        U bezplatného programu platí vyloučení záruk a odpovědnosti podle článků 15 až 17 licence
        AGPL. Pokud provozovateli u placené služby vznikne povinnost nahradit újmu z běžné
        nedbalosti, náhrada nepřesáhne částku, kterou jste za službu zaplatili v předchozích
        dvanácti měsících. Ušlý zisk se nenahrazuje. Tato omezení platí pouze v mezích zákona a
        nevztahují se na úmysl, hrubou nedbalost ani na práva, která nelze smluvně omezit.
      </p>
      <p>
        Nakládání s údaji popisuje stránka <a href="/privacy">Soukromí a cookies</a>. Součástí
        smlouvy o cloudu jsou také{' '}
        <a href="/privacy#zpracovani-evidence">podmínky zpracování evidence</a>. Smlouva se řídí
        českým právem a spory z ní rozhodují české soudy.
      </p>
    </>
  );
}
