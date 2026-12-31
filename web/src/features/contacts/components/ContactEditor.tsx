import { formatCzechZip } from '../../../shared/lib/address';
import { isLocalDraftId } from '../../../shared/editor/useEditorController';
import { IconArrowLeft, IconSave, IconTrash, IconUndo } from '../../../shared/ui/editorIcons';
import { CountrySelect } from '../../../shared/ui/CountrySelect';
import { AresSearch } from '../../../shared/ui/AresSearch';
import { Icon } from '../../../shared/ui/Icon';
import type { ContactEditorState } from '../hooks/useContactEditor';

interface ContactEditorProps {
  contacts: ContactEditorState;
  vatPayer: boolean;
}

export function ContactEditor({ contacts, vatPayer }: ContactEditorProps) {
  const { draft, dirty, deleteBlocked, ares, patch } = contacts;
  if (!draft)
    return (
      <div className="empty-state editor-placeholder">
        <span className="empty-state-icon">
          <Icon name="contacts" />
        </span>
        <p>Vyberte kontakt ze seznamu, nebo vytvořte nový.</p>
      </div>
    );

  return (
    <div className="card editor-card">
      <button
        type="button"
        className="text-button invoice-mobile-back"
        onClick={contacts.backToList}
      >
        <IconArrowLeft />
        Kontakty
      </button>
      <div className="section-head editor-head">
        <h3 className="invoice-editor-title">
          Kontakt
          {draft.companyName.trim() && (
            <span className="invoice-editor-title-suffix">{draft.companyName.trim()}</span>
          )}
          {dirty || isLocalDraftId(draft.id) ? <span className="badge-draft">Koncept</span> : null}
        </h3>
        <div className="toolbar" role="toolbar" aria-label="Úpravy kontaktu">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void contacts.save()}
            disabled={!dirty}
          >
            <IconSave />
            Uložit
          </button>
          <button type="button" className="btn" onClick={() => contacts.cancel()} disabled={!dirty}>
            <IconUndo />
            Zrušit
          </button>
          <span
            className="btn-tooltip-wrap"
            title={
              deleteBlocked ? 'Kontakt nelze smazat, protože k němu patří doklady.' : undefined
            }
          >
            <button
              type="button"
              className="btn btn-danger"
              disabled={deleteBlocked}
              onClick={() => void contacts.remove()}
            >
              <IconTrash />
              Smazat
            </button>
          </span>
        </div>
      </div>

      <section className="editor-section" aria-labelledby="contact-company-title">
        <h4 id="contact-company-title" className="editor-section-title">
          Základní údaje
        </h4>
        <AresSearch
          label="Najít v rejstříku ARES"
          placeholder="Název, jméno, adresa, IČO nebo DIČ"
          onSelect={contacts.fillFromAres}
        />
        <div className="form-grid">
          <label>
            IČO
            <div className="input-with-action">
              <input
                value={draft.ico}
                inputMode="numeric"
                onChange={(e) => contacts.changeIco(e.target.value)}
                onBlur={(e) => ares.lookup(e.target.value)}
              />
              <button
                type="button"
                className="btn"
                onClick={() => ares.lookup()}
                disabled={ares.loading || !draft.ico.trim()}
              >
                {ares.loading ? 'Načítám…' : 'Doplnit z ARES'}
              </button>
            </div>
            {ares.status ? (
              <span
                role="status"
                className={`field-note ${ares.status.succeeded ? 'field-note--success' : 'field-note--error'}`}
              >
                {ares.status.text}
              </span>
            ) : null}
          </label>
          {vatPayer && (
            <label>
              DIČ
              <input value={draft.dic} onChange={(e) => patch('dic', e.target.value)} />
            </label>
          )}
          <label className="full">
            Firma
            <input
              value={draft.companyName}
              onChange={(e) => patch('companyName', e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="editor-section" aria-labelledby="contact-address-title">
        <h4 id="contact-address-title" className="editor-section-title">
          Adresa
        </h4>
        <div className="form-grid">
          <label className="full">
            Ulice
            <input value={draft.street} onChange={(e) => patch('street', e.target.value)} />
          </label>
          <label>
            PSČ
            <input
              inputMode="numeric"
              value={draft.zip}
              onChange={(e) => patch('zip', e.target.value)}
              onBlur={(e) => patch('zip', formatCzechZip(e.target.value))}
            />
          </label>
          <label>
            Město
            <input value={draft.city} onChange={(e) => patch('city', e.target.value)} />
          </label>
          <CountrySelect
            key={draft.id}
            label="Stát"
            value={draft.country}
            onChange={(country) => patch('country', country)}
          />
        </div>
      </section>

      <section className="editor-section" aria-labelledby="contact-reach-title">
        <h4 id="contact-reach-title" className="editor-section-title">
          Spojení
        </h4>
        <div className="form-grid">
          <label>
            E-mail
            <input
              type="email"
              value={draft.email}
              onChange={(e) => patch('email', e.target.value)}
            />
          </label>
          <label>
            Telefon
            <input
              type="tel"
              value={draft.phone}
              onChange={(e) => patch('phone', e.target.value)}
            />
          </label>
        </div>
      </section>
    </div>
  );
}
